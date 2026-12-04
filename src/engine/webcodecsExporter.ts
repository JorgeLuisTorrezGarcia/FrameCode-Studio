import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  ArrayBufferTarget as WebmArrayBufferTarget,
  Muxer as WebmMuxer,
} from 'webm-muxer';
import type { Mp4AudioTrackInput } from '../types/studio';

export interface WebCodecsCapability {
  supported: boolean;
  videoCodec?: string;
  hardwareAcceleration?: HardwareAcceleration;
  reason?: string;
}

const H264_CANDIDATES = [
  'avc1.42e02a', // Constrained Baseline L4.2 (zero B-frames)
  'avc1.42002a', // Baseline L4.2 (zero B-frames)
  'avc1.420028', // Baseline L4.0 (zero B-frames)
  'avc1.42001f', // Baseline L3.1 (zero B-frames)
  'avc1.4d002a', // Main Profile L4.2 (with latencyMode: realtime)
  'avc1.64002a', // High Profile L4.2 (with latencyMode: realtime)
];

function waitMacrotask(ms = 4): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function probeWebCodecsMp4Support(params: {
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}): Promise<WebCodecsCapability> {
  if (
    typeof VideoEncoder !== 'function' ||
    typeof VideoFrame !== 'function'
  ) {
    return { supported: false, reason: 'VideoEncoder no disponible' };
  }

  let chosenCodec: string | undefined;
  let chosenHw: HardwareAcceleration = 'no-preference';

  const accelModes: HardwareAcceleration[] = [
    'prefer-hardware',
    'no-preference',
  ];

  outer: for (const hw of accelModes) {
    for (const codec of H264_CANDIDATES) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width: params.width,
          height: params.height,
          bitrate: 4_500_000,
          framerate: params.fps,
          hardwareAcceleration: hw,
          latencyMode: 'realtime',
        });
        if (res.supported) {
          chosenCodec = codec;
          chosenHw = hw;
          break outer;
        }
      } catch {
        // Try next candidate
      }
    }
  }

  if (!chosenCodec) {
    return { supported: false, reason: 'Códec H.264 no soportado en WebCodecs' };
  }

  if (params.hasAudio) {
    if (
      typeof AudioEncoder !== 'function' ||
      typeof AudioData !== 'function' ||
      typeof OfflineAudioContext !== 'function'
    ) {
      return {
        supported: false,
        reason: 'AudioEncoder / OfflineAudioContext no disponible',
      };
    }
    try {
      const aacCheck = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate: 44100,
        numberOfChannels: 2,
        bitrate: 192_000,
      });
      if (!aacCheck.supported) {
        return {
          supported: false,
          reason: 'Codificación AAC no soportada en este navegador',
        };
      }
    } catch {
      return { supported: false, reason: 'AudioEncoder AAC no disponible' };
    }
  }

  return {
    supported: true,
    videoCodec: chosenCodec,
    hardwareAcceleration: chosenHw,
  };
}

async function mixAudioTracksOffline(params: {
  audioTracks: Mp4AudioTrackInput[];
  totalFrames: number;
  fps: number;
}): Promise<AudioBuffer | null> {
  const activeTracks = params.audioTracks.filter(
    (t) => !t.muted && t.durationInFrames > 0 && t.src.trim().length > 0
  );
  if (activeTracks.length === 0) return null;

  const sampleRate = 44100;
  const durationSec = Math.max(0.1, params.totalFrames / params.fps);
  const totalSamples = Math.max(1, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const speechWindows = activeTracks
    .filter((t) => t.role !== 'music')
    .map((t) => ({
      startSec: Math.max(0, t.from / params.fps),
      endSec: Math.max(0, (t.from + t.durationInFrames) / params.fps),
    }))
    .filter((w) => w.endSec > w.startSec);

  const decodedBuffers = await Promise.all(
    activeTracks.map(async (track) => {
      const res = await fetch(track.src);
      if (!res.ok) {
        throw new Error(`No se pudo descargar audio ${track.src}`);
      }
      const arr = await res.arrayBuffer();
      const decoded = await offline.decodeAudioData(arr);
      return { track, decoded };
    })
  );

  const masterGain = offline.createGain();
  masterGain.gain.value = 1;
  masterGain.connect(offline.destination);

  for (const { track, decoded } of decodedBuffers) {
    const srcNode = offline.createBufferSource();
    srcNode.buffer = decoded;
    const rate = Math.max(0.5, Math.min(2.0, track.playbackRate ?? 1));
    srcNode.playbackRate.value = rate;

    const gainNode = offline.createGain();
    const baseVol = Math.max(0, Math.min(2, track.volume ?? 1));
    gainNode.gain.setValueAtTime(baseVol, 0);

    if (
      track.role === 'music' &&
      track.ducking !== false &&
      speechWindows.length > 0
    ) {
      const duckRatio = Math.max(0.05, Math.min(1, track.duckVolume ?? 0.22));
      const duckVol = baseVol * duckRatio;
      const ramp = 0.08;
      for (const w of speechWindows) {
        const downStart = Math.max(0, w.startSec - ramp);
        const upEnd = Math.min(durationSec, w.endSec + ramp);
        gainNode.gain.setValueAtTime(baseVol, downStart);
        gainNode.gain.linearRampToValueAtTime(duckVol, w.startSec);
        gainNode.gain.setValueAtTime(duckVol, w.endSec);
        gainNode.gain.linearRampToValueAtTime(baseVol, upEnd);
      }
    }

    srcNode.connect(gainNode);
    gainNode.connect(masterGain);

    const whenSec = Math.max(0, track.from / params.fps);
    const offsetSec = Math.max(0, (track.startFrom ?? 0) / params.fps);
    const playDurSec = Math.max(0.05, track.durationInFrames / params.fps);
    // Web Audio start(when, offset, duration) measures duration in output context seconds
    srcNode.start(whenSec, offsetSec, playDurSec);
  }

  return await offline.startRendering();
}

export interface WebCodecsMp4Session {
  encodeCanvasFrame: (
    canvas: HTMLCanvasElement,
    frameIndex: number
  ) => Promise<void>;
  finalize: () => Promise<Blob>;
  abort: () => void;
}

export async function createWebCodecsMp4Session(params: {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audioTracks: Mp4AudioTrackInput[];
  videoCodec: string;
  hardwareAcceleration: HardwareAcceleration;
}): Promise<WebCodecsMp4Session> {
  const activeAudio = params.audioTracks.filter(
    (t) => !t.muted && t.durationInFrames > 0 && t.src.trim().length > 0
  );
  const mixedAudioBuffer =
    activeAudio.length > 0
      ? await mixAudioTracksOffline({
          audioTracks: activeAudio,
          totalFrames: params.totalFrames,
          fps: params.fps,
        })
      : null;

  const hasAudioTrack = Boolean(mixedAudioBuffer);

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width: params.width,
      height: params.height,
      frameRate: params.fps,
    },
    audio: hasAudioTrack
      ? {
          codec: 'aac',
          numberOfChannels: 2,
          sampleRate: 44100,
        }
      : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'strict',
  });

  let encoderError: Error | null = null;
  let closed = false;
  let encodedVideoChunks = 0;
  let lastVideoTimestampUs = -1;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (chunk.timestamp <= lastVideoTimestampUs) {
        encoderError = new Error(
          'El codificador WebCodecs emitió fotogramas desordenados (B-frames); usando FFmpeg determinista.'
        );
        return;
      }
      lastVideoTimestampUs = chunk.timestamp;
      encodedVideoChunks += 1;
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: params.videoCodec,
    width: params.width,
    height: params.height,
    bitrate: 4_500_000,
    framerate: params.fps,
    hardwareAcceleration: params.hardwareAcceleration,
    latencyMode: 'realtime',
  });

  let audioEncoder: AudioEncoder | null = null;
  if (hasAudioTrack) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitrate: 192_000,
    });
  }

  const frameDurationUs = Math.round(1_000_000 / Math.max(1, params.fps));
  const keyInterval = Math.max(15, Math.round(params.fps * 2));
  let submittedFrames = 0;

  return {
    encodeCanvasFrame: async (
      canvas: HTMLCanvasElement,
      frameIndex: number
    ) => {
      if (closed) throw new Error('Codificador WebCodecs cerrado.');
      if (encoderError) throw encoderError;

      while (videoEncoder.encodeQueueSize > 4) {
        await waitMacrotask(4);
        if (closed) throw new Error('Codificador WebCodecs cerrado.');
        if (encoderError) throw encoderError;
      }

      const timestampUs = Math.round(
        (frameIndex / Math.max(1, params.fps)) * 1_000_000
      );
      const vf = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      try {
        videoEncoder.encode(vf, {
          keyFrame: frameIndex % keyInterval === 0,
        });
        submittedFrames += 1;
      } finally {
        vf.close();
      }
    },

    finalize: async () => {
      if (encoderError) throw encoderError;

      if (mixedAudioBuffer && audioEncoder) {
        const ch0 = mixedAudioBuffer.getChannelData(0);
        const ch1 =
          mixedAudioBuffer.numberOfChannels > 1
            ? mixedAudioBuffer.getChannelData(1)
            : ch0;
        const totalSamples = mixedAudioBuffer.length;
        const chunkFrames = 1024;
        const planar = new Float32Array(chunkFrames * 2);

        for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
          while (audioEncoder.encodeQueueSize > 16) {
            await waitMacrotask(4);
            if (encoderError) throw encoderError;
          }
          const count = Math.min(chunkFrames, totalSamples - offset);
          const buf =
            count === chunkFrames ? planar : new Float32Array(count * 2);
          for (let i = 0; i < count; i++) {
            const s0 = ch0[offset + i] ?? 0;
            const s1 = ch1[offset + i] ?? 0;
            buf[i] = Math.max(-0.98, Math.min(0.98, s0));
            buf[count + i] = Math.max(-0.98, Math.min(0.98, s1));
          }
          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: 44100,
            numberOfFrames: count,
            numberOfChannels: 2,
            timestamp: Math.round((offset / 44100) * 1_000_000),
            data: buf,
          });
          audioEncoder.encode(audioData);
          audioData.close();
        }
        await audioEncoder.flush();
      }

      await videoEncoder.flush();
      if (encoderError) throw encoderError;

      if (encodedVideoChunks < submittedFrames) {
        throw new Error(
          `WebCodecs perdió fotogramas (${encodedVideoChunks}/${submittedFrames}); usando FFmpeg determinista.`
        );
      }

      closed = true;
      videoEncoder.close();
      audioEncoder?.close();
      muxer.finalize();

      return new Blob([muxer.target.buffer], { type: 'video/mp4' });
    },

    abort: () => {
      if (closed) return;
      closed = true;
      try {
        if (videoEncoder.state !== 'closed') videoEncoder.close();
      } catch {
        // Ignore close errors
      }
      try {
        if (audioEncoder && audioEncoder.state !== 'closed') {
          audioEncoder.close();
        }
      } catch {
        // Ignore close errors
      }
    },
  };
}

const WEBM_CODEC_CANDIDATES: Array<{
  webCodec: string;
  muxerCodec: 'V_VP9' | 'V_VP8';
}> = [
  { webCodec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
  { webCodec: 'vp8', muxerCodec: 'V_VP8' },
];

export async function probeWebCodecsWebmSupport(params: {
  width: number;
  height: number;
  fps: number;
}): Promise<WebCodecsCapability> {
  if (
    typeof VideoEncoder !== 'function' ||
    typeof VideoFrame !== 'function'
  ) {
    return { supported: false, reason: 'VideoEncoder no disponible' };
  }

  const accelModes: HardwareAcceleration[] = [
    'prefer-hardware',
    'no-preference',
  ];

  for (const hw of accelModes) {
    for (const cand of WEBM_CODEC_CANDIDATES) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec: cand.webCodec,
          width: params.width,
          height: params.height,
          bitrate: 5_000_000,
          framerate: params.fps,
          hardwareAcceleration: hw,
          latencyMode: 'realtime',
        });
        if (res.supported) {
          return {
            supported: true,
            videoCodec: cand.webCodec,
            hardwareAcceleration: hw,
          };
        }
      } catch {
        // Try next candidate
      }
    }
  }

  return { supported: false, reason: 'Códecs VP9/VP8 no soportados en WebCodecs' };
}

export function createWebCodecsWebmSession(params: {
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  hardwareAcceleration: HardwareAcceleration;
}): WebCodecsMp4Session {
  const muxerCodec = params.videoCodec.startsWith('vp8') ? 'V_VP8' : 'V_VP9';
  const muxer = new WebmMuxer({
    target: new WebmArrayBufferTarget(),
    video: {
      codec: muxerCodec,
      width: params.width,
      height: params.height,
      frameRate: params.fps,
    },
    type: 'webm',
    firstTimestampBehavior: 'strict',
  });

  let encoderError: Error | null = null;
  let closed = false;
  let encodedVideoChunks = 0;
  let lastVideoTimestampUs = -1;
  let submittedFrames = 0;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (chunk.timestamp <= lastVideoTimestampUs) {
        encoderError = new Error(
          'El codificador WebCodecs WebM emitió fotogramas desordenados.'
        );
        return;
      }
      lastVideoTimestampUs = chunk.timestamp;
      encodedVideoChunks += 1;
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: params.videoCodec,
    width: params.width,
    height: params.height,
    bitrate: 5_000_000,
    framerate: params.fps,
    hardwareAcceleration: params.hardwareAcceleration,
    latencyMode: 'realtime',
  });

  const frameDurationUs = Math.round(1_000_000 / Math.max(1, params.fps));
  const keyInterval = Math.max(15, Math.round(params.fps * 2));

  return {
    encodeCanvasFrame: async (
      canvas: HTMLCanvasElement,
      frameIndex: number
    ) => {
      if (closed) throw new Error('Codificador WebCodecs WebM cerrado.');
      if (encoderError) throw encoderError;

      while (videoEncoder.encodeQueueSize > 4) {
        await waitMacrotask(4);
        if (closed) throw new Error('Codificador WebCodecs WebM cerrado.');
        if (encoderError) throw encoderError;
      }

      const timestampUs = Math.round(
        (frameIndex / Math.max(1, params.fps)) * 1_000_000
      );
      const vf = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      try {
        videoEncoder.encode(vf, {
          keyFrame: frameIndex % keyInterval === 0,
        });
        submittedFrames += 1;
      } finally {
        vf.close();
      }
    },

    finalize: async () => {
      if (encoderError) throw encoderError;
      await videoEncoder.flush();
      if (encoderError) throw encoderError;

      if (encodedVideoChunks < submittedFrames) {
        throw new Error(
          `WebCodecs WebM perdió fotogramas (${encodedVideoChunks}/${submittedFrames}).`
        );
      }

      closed = true;
      videoEncoder.close();
      muxer.finalize();
      return new Blob([muxer.target.buffer], { type: 'video/webm' });
    },

    abort: () => {
      if (closed) return;
      closed = true;
      try {
        if (videoEncoder.state !== 'closed') videoEncoder.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}
