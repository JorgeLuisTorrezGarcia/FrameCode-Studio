import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { promisify } from 'node:util';
import { resolveConfinedPath, WORKSPACE_DIR } from './storage';
import type { Mp4AudioTrackInput } from '../types/studio';

const execFileAsync = promisify(execFile);

/**
 * Unpacks a compact length-prefixed JPEG frame stream:
 * [uint32 BE byteLen][jpeg bytes]...
 */
export function unpackFrameStream(
  packed: Buffer,
  maxFrames = 1800
): Buffer[] {
  const frames: Buffer[] = [];
  let offset = 0;

  while (offset + 4 <= packed.length && frames.length < maxFrames) {
    const len = packed.readUInt32BE(offset);
    offset += 4;
    if (len === 0 || offset + len > packed.length) {
      throw new Error('Secuencia binaria de fotogramas corrupta o incompleta.');
    }
    frames.push(packed.subarray(offset, offset + len));
    offset += len;
  }

  if (frames.length === 0) {
    throw new Error('No se recibieron fotogramas válidos para renderizar MP4.');
  }

  return frames;
}

function resolveProjectAudioPath(
  projectId: string,
  srcUrl: string
): string | null {
  const prefix = `/workspace/${projectId}/public/`;
  if (!srcUrl.startsWith(prefix)) return null;
  const rel = srcUrl.slice(prefix.length).split('?')[0];
  if (!rel) return null;
  const publicDir = resolveConfinedPath(WORKSPACE_DIR, projectId, 'public');
  const absPath = resolveConfinedPath(publicDir, rel);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    return null;
  }
  return absPath;
}

function buildAudioFilterPipeline(params: {
  projectId: string;
  safeFps: number;
  audioTracks: Mp4AudioTrackInput[];
  totalDurationSec?: number;
  padToShortestVideo?: boolean;
}): {
  inputArgs: string[];
  outputAudioArgs: string[];
} {
  const activeTracks = params.audioTracks
    .filter((t) => !t.muted && t.durationInFrames > 0)
    .map((t) => ({
      ...t,
      absPath: resolveProjectAudioPath(params.projectId, t.src),
    }))
    .filter(
      (t): t is Mp4AudioTrackInput & { absPath: string } =>
        Boolean(t.absPath)
    );

  const speechWindows = activeTracks
    .filter((t) => t.role !== 'music')
    .map((t) => ({
      startSec: Math.max(0, t.from / params.safeFps),
      endSec: Math.max(0, (t.from + t.durationInFrames) / params.safeFps),
    }))
    .filter((w) => w.endSec > w.startSec);

  const inputArgs: string[] = [];
  const filterParts: string[] = [];
  const mixInputs: string[] = [];

  activeTracks.forEach((track, idx) => {
    const inputIdx = idx + 1;
    const startFromSec = Math.max(0, (track.startFrom ?? 0) / params.safeFps);
    if (startFromSec > 0) {
      inputArgs.push('-ss', startFromSec.toFixed(3));
    }
    inputArgs.push('-i', track.absPath);

    const durSec = Math.max(0.05, track.durationInFrames / params.safeFps);
    const rate = Math.max(0.5, Math.min(2.0, track.playbackRate ?? 1));
    const baseVol = Math.max(0, Math.min(2, track.volume ?? 1));
    const delayMs = Math.max(0, Math.round((track.from / params.safeFps) * 1000));

    const chain: string[] = [
      `atrim=0:${(durSec * rate).toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
    ];
    if (Math.abs(rate - 1) > 0.01) {
      chain.push(`atempo=${rate.toFixed(3)}`);
    }

    if (
      track.role === 'music' &&
      track.ducking !== false &&
      speechWindows.length > 0
    ) {
      const duckRatio = Math.max(
        0.05,
        Math.min(1, track.duckVolume ?? 0.22)
      );
      const duckedVol = (baseVol * duckRatio).toFixed(3);
      const betweenExpr = speechWindows
        .map(
          (w) => `between(t,${w.startSec.toFixed(3)},${w.endSec.toFixed(3)})`
        )
        .join('+');
      chain.push(
        `volume='if(${betweenExpr},${duckedVol},${baseVol.toFixed(3)})':eval=frame`
      );
    } else {
      chain.push(`volume=${baseVol.toFixed(3)}`);
    }

    if (delayMs > 0) {
      chain.push(`adelay=${delayMs}:all=1`);
    }
    chain.push('aformat=sample_rates=44100:channel_layouts=stereo');

    const outLabel = `a${idx}`;
    filterParts.push(`[${inputIdx}:a]${chain.join(',')}[${outLabel}]`);
    mixInputs.push(`[${outLabel}]`);
  });

  if (mixInputs.length === 0) {
    return {
      inputArgs,
      outputAudioArgs: ['-an'],
    };
  }

  const mixChain = [`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:dropout_transition=0:normalize=0`];
  if (params.totalDurationSec !== undefined) {
    mixChain.push(`atrim=0:${params.totalDurationSec.toFixed(3)}`);
  }
  mixChain.push('alimiter=limit=0.98');
  if (params.padToShortestVideo) {
    mixChain.push('apad');
  }
  filterParts.push(`${mixChain.join(',')}[aout]`);

  const outputAudioArgs: string[] = [
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '0:v',
    '-map',
    '[aout]',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
  ];
  if (params.totalDurationSec !== undefined) {
    outputAudioArgs.push('-t', params.totalDurationSec.toFixed(3));
  } else if (params.padToShortestVideo) {
    outputAudioArgs.push('-shortest');
  }

  return { inputArgs, outputAudioArgs };
}

export async function renderMp4WithFfmpeg(params: {
  projectId: string;
  packedFrames: Buffer;
  fps: number;
  audioTracks: Mp4AudioTrackInput[];
}): Promise<Buffer> {
  const safeFps = Math.max(12, Math.min(60, Math.round(params.fps || 30)));
  const frames = unpackFrameStream(params.packedFrames, 18000);
  const totalDurationSec = frames.length / safeFps;

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framecode-mp4-'));
  try {
    for (let i = 0; i < frames.length; i++) {
      const frameFile = path.join(
        tempDir,
        `frame-${String(i).padStart(5, '0')}.jpg`
      );
      fs.writeFileSync(frameFile, frames[i]);
    }

    const { inputArgs, outputAudioArgs } = buildAudioFilterPipeline({
      projectId: params.projectId,
      safeFps,
      audioTracks: params.audioTracks,
      totalDurationSec,
    });

    const outputPath = path.join(tempDir, 'output.mp4');
    const args: string[] = [
      '-y',
      '-v',
      'error',
      '-framerate',
      String(safeFps),
      '-i',
      path.join(tempDir, 'frame-%05d.jpg'),
      ...inputArgs,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-vsync',
      'cfr',
      '-r',
      String(safeFps),
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      ...outputAudioArgs,
      '-movflags',
      '+faststart',
      outputPath,
    ];

    await execFileAsync('ffmpeg', args, {
      timeout: 180000,
      maxBuffer: 16 * 1024 * 1024,
    });

    return fs.readFileSync(outputPath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export interface StreamingMp4Session {
  id: string;
  projectId: string;
  framesWritten: number;
  writeChunk: (packedFrames: Buffer) => Promise<number>;
  finish: () => Promise<Buffer>;
  abort: () => void;
}

const activeStreamingSessions = new Map<string, StreamingMp4Session>();

export function getStreamingMp4Session(
  sessionId: string
): StreamingMp4Session | undefined {
  return activeStreamingSessions.get(sessionId);
}

export function createStreamingMp4Session(params: {
  projectId: string;
  fps: number;
  audioTracks: Mp4AudioTrackInput[];
  totalFrames?: number;
}): StreamingMp4Session {
  const safeFps = Math.max(12, Math.min(60, Math.round(params.fps || 30)));
  const expectedTotalFrames =
    typeof params.totalFrames === 'number' && params.totalFrames > 0
      ? Math.round(params.totalFrames)
      : undefined;
  const totalDurationSec = expectedTotalFrames
    ? expectedTotalFrames / safeFps
    : undefined;
  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'framecode-stream-mp4-')
  );
  const outputPath = path.join(tempDir, 'output.mp4');
  const sessionId = randomUUID();

  const { inputArgs, outputAudioArgs } = buildAudioFilterPipeline({
    projectId: params.projectId,
    safeFps,
    audioTracks: params.audioTracks,
    totalDurationSec,
    padToShortestVideo: totalDurationSec === undefined,
  });

  const args: string[] = [
    '-y',
    '-v',
    'error',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-framerate',
    String(safeFps),
    '-i',
    'pipe:0',
    ...inputArgs,
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-vsync',
    'cfr',
    '-r',
    String(safeFps),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    ...outputAudioArgs,
    '-movflags',
    '+faststart',
    outputPath,
  ];

  const proc: ChildProcessByStdio<Writable, null, Readable> = spawn(
    'ffmpeg',
    args,
    {
      stdio: ['pipe', 'ignore', 'pipe'],
    }
  );

  let stderrBuf = '';
  let closed = false;
  let cleaned = false;

  proc.stderr.on('data', (chunk: Buffer) => {
    stderrBuf = (stderrBuf + chunk.toString('utf8')).slice(-4000);
  });

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    activeStreamingSessions.delete(sessionId);
    windowTimerClear();
    fs.rmSync(tempDir, { recursive: true, force: true });
  };

  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const windowTimerClear = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };
  const resetIdleTimer = () => {
    windowTimerClear();
    idleTimer = setTimeout(() => {
      session.abort();
    }, 5 * 60 * 1000);
  };

  const exitPromise = new Promise<void>((resolve, reject) => {
    proc.once('error', (err) => {
      closed = true;
      reject(err);
    });
    proc.once('close', (code) => {
      closed = true;
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            stderrBuf.trim() || `FFmpeg finalizó con código ${code ?? 'desconocido'}.`
          )
        );
      }
    });
  });
  exitPromise.catch(() => {});

  const session: StreamingMp4Session = {
    id: sessionId,
    projectId: params.projectId,
    framesWritten: 0,
    writeChunk: async (packedFrames: Buffer) => {
      resetIdleTimer();
      if (closed) {
        throw new Error(
          stderrBuf.trim() || 'El proceso FFmpeg de streaming ya finalizó.'
        );
      }
      const frames = unpackFrameStream(packedFrames, 18000);
      for (const jpg of frames) {
        if (closed) {
          throw new Error(
            stderrBuf.trim() || 'El proceso FFmpeg se cerró inesperadamente.'
          );
        }
        const ok = proc.stdin.write(jpg);
        session.framesWritten += 1;
        if (!ok) {
          await new Promise<void>((resolve, reject) => {
            const onDrain = () => {
              cleanupListeners();
              resolve();
            };
            const onErr = (err: Error) => {
              cleanupListeners();
              reject(err);
            };
            const cleanupListeners = () => {
              proc.stdin.off('drain', onDrain);
              proc.stdin.off('error', onErr);
            };
            proc.stdin.once('drain', onDrain);
            proc.stdin.once('error', onErr);
          });
        }
      }
      return session.framesWritten;
    },
    finish: async () => {
      windowTimerClear();
      try {
        if (session.framesWritten === 0) {
          throw new Error('No se recibieron fotogramas en el stream MP4.');
        }
        if (
          expectedTotalFrames !== undefined &&
          session.framesWritten !== expectedTotalFrames
        ) {
          throw new Error(
            `Conteo de fotogramas incompleto en stream MP4 (${session.framesWritten}/${expectedTotalFrames}).`
          );
        }
        if (!proc.stdin.writableEnded) {
          proc.stdin.end();
        }
        await exitPromise;
        return fs.readFileSync(outputPath);
      } finally {
        if (!closed) {
          try {
            proc.stdin.destroy();
            proc.kill('SIGKILL');
          } catch {
            // Ignore kill errors
          }
        }
        cleanup();
      }
    },
    abort: () => {
      windowTimerClear();
      if (!closed) {
        try {
          proc.stdin.destroy();
          proc.kill('SIGKILL');
        } catch {
          // Ignore kill errors
        }
      }
      cleanup();
    },
  };

  resetIdleTimer();
  activeStreamingSessions.set(sessionId, session);
  return session;
}
