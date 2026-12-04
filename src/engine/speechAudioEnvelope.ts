import { useEffect, useState } from 'react';

const ENVELOPE_RATE_HZ = 60;
const envelopeCache = new Map<string, Float32Array>();
const pendingDecodes = new Map<string, Promise<Float32Array | null>>();

function computeEnvelopeFromAudioBuffer(audioBuffer: AudioBuffer): Float32Array {
  const duration = Math.max(0.05, audioBuffer.duration);
  const frameCount = Math.max(1, Math.ceil(duration * ENVELOPE_RATE_HZ));
  const envelope = new Float32Array(frameCount);

  const channelCount = Math.max(1, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const samplesPerBin = Math.max(1, Math.floor(sampleRate / ENVELOPE_RATE_HZ));
  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let globalMax = 0.001;
  const rawRms = new Float32Array(frameCount);

  for (let idx = 0; idx < frameCount; idx++) {
    const start = idx * samplesPerBin;
    const end = Math.min(audioBuffer.length, start + samplesPerBin);
    let sumSq = 0;
    let count = 0;
    for (let s = start; s < end; s++) {
      let mixed = 0;
      for (let c = 0; c < channelCount; c++) {
        mixed += channels[c][s] ?? 0;
      }
      mixed /= channelCount;
      sumSq += mixed * mixed;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rawRms[idx] = rms;
    if (rms > globalMax) globalMax = rms;
  }

  // Normalize with gentle noise gate + 2-tap smoothing for natural jaw motion
  const normFactor = 1 / Math.max(0.04, globalMax * 0.85);
  let prev = 0;
  for (let i = 0; i < frameCount; i++) {
    const scaled = Math.min(1, Math.max(0, (rawRms[i] * normFactor - 0.04) / 0.96));
    const boosted = Math.pow(scaled, 0.72);
    const smoothed = prev * 0.35 + boosted * 0.65;
    envelope[i] = smoothed;
    prev = smoothed;
  }

  return envelope;
}

async function decodeEnvelope(audioSrc: string): Promise<Float32Array | null> {
  if (envelopeCache.has(audioSrc)) {
    return envelopeCache.get(audioSrc)!;
  }
  if (pendingDecodes.has(audioSrc)) {
    return pendingDecodes.get(audioSrc)!;
  }

  const task = (async () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const res = await fetch(audioSrc);
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrayBuf);
        const env = computeEnvelopeFromAudioBuffer(decoded);
        envelopeCache.set(audioSrc, env);
        return env;
      } finally {
        await ctx.close().catch(() => {});
      }
    } catch {
      return null;
    } finally {
      pendingDecodes.delete(audioSrc);
    }
  })();

  pendingDecodes.set(audioSrc, task);
  return task;
}

export async function preloadSpeechEnvelope(audioSrc?: string): Promise<void> {
  const cleanSrc = audioSrc?.trim() || '';
  if (!cleanSrc) return;
  await decodeEnvelope(cleanSrc);
}

export function useAudioSpeechEnvelope(audioSrc?: string): {
  envelope: Float32Array | null;
  sampleRateHz: number;
} {
  const cleanSrc = audioSrc?.trim() || '';
  const [envelope, setEnvelope] = useState<Float32Array | null>(() =>
    cleanSrc && envelopeCache.has(cleanSrc)
      ? envelopeCache.get(cleanSrc)!
      : null
  );

  useEffect(() => {
    if (!cleanSrc) {
      setEnvelope(null);
      return;
    }
    if (envelopeCache.has(cleanSrc)) {
      setEnvelope(envelopeCache.get(cleanSrc)!);
      return;
    }

    let cancelled = false;
    void decodeEnvelope(cleanSrc).then((env) => {
      if (!cancelled) {
        setEnvelope(env);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cleanSrc]);

  return { envelope, sampleRateHz: ENVELOPE_RATE_HZ };
}

/**
 * Computes deterministic speech energy [0..1] for the given frame.
 * Uses real decoded audio RMS envelope when available, and otherwise
 * generates natural syllabic cadence with brief breathing pauses.
 */
export function sampleSpeechAmplitude(params: {
  frame: number;
  fps: number;
  envelope: Float32Array | null;
  sampleRateHz: number;
  audioOffsetFrames?: number;
  speaking?: boolean;
  talkIntensity?: number;
}): number {
  const {
    frame,
    fps,
    envelope,
    sampleRateHz,
    audioOffsetFrames = 0,
    speaking = true,
    talkIntensity = 1,
  } = params;

  const safeFps = Math.max(1, fps);
  const gain = Math.max(0, Math.min(2.2, talkIntensity));

  if (envelope && envelope.length > 0) {
    const audioTimeSec = (frame - audioOffsetFrames) / safeFps;
    if (audioTimeSec < 0) return 0;
    const sampleIdx = Math.floor(audioTimeSec * sampleRateHz);
    if (sampleIdx >= envelope.length) return 0;
    return Math.min(1, envelope[sampleIdx] * gain);
  }

  if (!speaking) return 0;

  const t = Math.max(0, frame / safeFps);
  // Phrasing gate gives realistic 0.35s pauses every ~2.9s instead of robotic looping
  const phraseCycle = (t % 2.9) / 2.9;
  const phraseGate = phraseCycle > 0.87 ? 0.08 : 1;

  const syllablePrimary = Math.max(0, Math.sin(t * Math.PI * 4.4));
  const syllableSecondary = Math.max(0, Math.sin(t * Math.PI * 7.1 + 1.2)) * 0.55;
  const stressEnvelope = 0.55 + 0.45 * Math.sin(t * 2.1 + 0.4);

  const raw = (syllablePrimary * 0.65 + syllableSecondary * 0.35) * stressEnvelope * phraseGate;
  return Math.min(1, Math.max(0, raw * gain));
}
