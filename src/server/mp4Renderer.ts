import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  maxFrames = 360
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

export async function renderMp4WithFfmpeg(params: {
  projectId: string;
  packedFrames: Buffer;
  fps: number;
  audioTracks: Mp4AudioTrackInput[];
}): Promise<Buffer> {
  const safeFps = Math.max(12, Math.min(60, Math.round(params.fps || 30)));
  const frames = unpackFrameStream(params.packedFrames, 480);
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
        startSec: Math.max(0, t.from / safeFps),
        endSec: Math.max(0, (t.from + t.durationInFrames) / safeFps),
      }))
      .filter((w) => w.endSec > w.startSec);

    const outputPath = path.join(tempDir, 'output.mp4');
    const args: string[] = [
      '-y',
      '-v',
      'error',
      '-framerate',
      String(safeFps),
      '-i',
      path.join(tempDir, 'frame-%05d.jpg'),
    ];

    const filterParts: string[] = [];
    const mixInputs: string[] = [];

    activeTracks.forEach((track, idx) => {
      const inputIdx = idx + 1;
      const startFromSec = Math.max(0, (track.startFrom ?? 0) / safeFps);
      if (startFromSec > 0) {
        args.push('-ss', startFromSec.toFixed(3));
      }
      args.push('-i', track.absPath);

      const durSec = Math.max(0.05, track.durationInFrames / safeFps);
      const rate = Math.max(0.5, Math.min(2.0, track.playbackRate ?? 1));
      const baseVol = Math.max(0, Math.min(2, track.volume ?? 1));
      const delayMs = Math.max(0, Math.round((track.from / safeFps) * 1000));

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

    args.push(
      '-vf',
      `fps=${safeFps},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'veryfast',
      '-crf',
      '20'
    );

    if (mixInputs.length > 0) {
      filterParts.push(
        `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:dropout_transition=0:normalize=0,atrim=0:${totalDurationSec.toFixed(3)},alimiter=limit=0.98[aout]`
      );
      args.push(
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
        '-t',
        totalDurationSec.toFixed(3)
      );
    } else {
      args.push('-an');
    }

    args.push('-movflags', '+faststart', outputPath);

    await execFileAsync('ffmpeg', args, {
      timeout: 60000,
      maxBuffer: 8 * 1024 * 1024,
    });

    return fs.readFileSync(outputPath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
