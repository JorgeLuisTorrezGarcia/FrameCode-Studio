import React, { createContext, useContext, useEffect, useRef } from 'react';
import type { AudioSpeechWindow } from '../types/studio';

export interface VideoConfig {
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  id: string;
}

interface RemotionFrameContextValue {
  frame: number;
  globalFrame: number;
  config: VideoConfig;
  isPlaying: boolean;
  speechWindows: AudioSpeechWindow[];
}

const RemotionFrameContext = createContext<RemotionFrameContextValue>({
  frame: 0,
  globalFrame: 0,
  config: {
    width: 1920,
    height: 1080,
    fps: 30,
    durationInFrames: 300,
    id: 'main',
  },
  isPlaying: false,
  speechWindows: [],
});

export const RemotionProvider: React.FC<{
  frame: number;
  config: VideoConfig;
  isPlaying?: boolean;
  speechWindows?: AudioSpeechWindow[];
  children: React.ReactNode;
}> = ({
  frame,
  config,
  isPlaying = false,
  speechWindows = [],
  children,
}) => {
  return (
    <RemotionFrameContext.Provider
      value={{
        frame,
        globalFrame: frame,
        config,
        isPlaying,
        speechWindows,
      }}
    >
      {children}
    </RemotionFrameContext.Provider>
  );
};

export function useCurrentFrame(): number {
  return useContext(RemotionFrameContext).frame;
}

export function useVideoConfig(): VideoConfig {
  return useContext(RemotionFrameContext).config;
}

export function useIsPlaying(): boolean {
  return useContext(RemotionFrameContext).isPlaying;
}

export const AbsoluteFill: React.FC<{
  style?: React.CSSProperties;
  className?: string;
  children?: React.ReactNode;
}> = ({ style, className, children }) => {
  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Sequence: React.FC<{
  from?: number;
  durationInFrames?: number;
  name?: string;
  children?: React.ReactNode;
}> = ({ from = 0, durationInFrames = Infinity, children }) => {
  const { frame, globalFrame, config, isPlaying, speechWindows } = useContext(
    RemotionFrameContext
  );
  if (frame < from || frame >= from + durationInFrames) {
    return null;
  }
  const localFrame = frame - from;
  const effectiveDuration = Number.isFinite(durationInFrames)
    ? durationInFrames
    : Math.max(1, config.durationInFrames - from);
  return (
    <RemotionFrameContext.Provider
      value={{
        frame: localFrame,
        globalFrame,
        config: { ...config, durationInFrames: effectiveDuration },
        isPlaying,
        speechWindows,
      }}
    >
      <AbsoluteFill>{children}</AbsoluteFill>
    </RemotionFrameContext.Provider>
  );
};

export const Loop: React.FC<{
  durationInFrames: number;
  times?: number;
  children?: React.ReactNode;
}> = ({ durationInFrames, times = Infinity, children }) => {
  const { frame, globalFrame, config, isPlaying, speechWindows } = useContext(
    RemotionFrameContext
  );
  const safeDuration = Math.max(1, durationInFrames);
  const iteration = Math.floor(frame / safeDuration);
  if (iteration >= times) return null;
  const localFrame = frame % safeDuration;
  return (
    <RemotionFrameContext.Provider
      value={{
        frame: localFrame,
        globalFrame,
        config: { ...config, durationInFrames: safeDuration },
        isPlaying,
        speechWindows,
      }}
    >
      {children}
    </RemotionFrameContext.Provider>
  );
};

export interface AudioProps {
  src: string;
  volume?: number;
  startFrom?: number;
  playbackRate?: number;
  muted?: boolean;
  role?: 'narration' | 'music';
  ducking?: boolean;
  duckVolume?: number;
}

function computeDuckingMultiplier(
  globalFrame: number,
  speechWindows: AudioSpeechWindow[],
  duckVolume: number
): number {
  if (speechWindows.length === 0) return 1;
  const safeDuck = Math.max(0.05, Math.min(1, duckVolume));
  const fadeFrames = 6;
  let minGain = 1;

  for (const w of speechWindows) {
    if (globalFrame >= w.from && globalFrame <= w.to) {
      return safeDuck;
    }
    if (globalFrame >= w.from - fadeFrames && globalFrame < w.from) {
      const t = (globalFrame - (w.from - fadeFrames)) / fadeFrames;
      minGain = Math.min(minGain, 1 - t * (1 - safeDuck));
    } else if (globalFrame > w.to && globalFrame <= w.to + fadeFrames) {
      const t = (globalFrame - w.to) / fadeFrames;
      minGain = Math.min(minGain, safeDuck + t * (1 - safeDuck));
    }
  }
  return minGain;
}

export const Audio: React.FC<AudioProps> = ({
  src,
  volume = 1,
  startFrom = 0,
  playbackRate = 1,
  muted = false,
  role = 'narration',
  ducking = true,
  duckVolume = 0.22,
}) => {
  const { frame, globalFrame, config, isPlaying, speechWindows } = useContext(
    RemotionFrameContext
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeFps = Math.max(1, config.fps);
  const safeRate = Math.max(0.25, Math.min(4, Number(playbackRate) || 1));
  const targetTime = Math.max(0, ((frame + startFrom) / safeFps) * safeRate);

  const baseVolume = Math.max(0, Math.min(1, Number(volume) || 0));
  const duckGain =
    role === 'music' && ducking
      ? computeDuckingMultiplier(globalFrame, speechWindows, duckVolume)
      : 1;
  const effectiveVolume = muted ? 0 : Math.max(0, Math.min(1, baseVolume * duckGain));

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !src) return;

    el.volume = effectiveVolume;
    el.muted = Boolean(muted);
    el.playbackRate = safeRate;

    if (isPlaying) {
      if (el.paused) {
        if (Math.abs(el.currentTime - targetTime) > 0.08) {
          try {
            el.currentTime = targetTime;
          } catch {
            // Ignore seek before metadata loaded
          }
        }
        el.play().catch(() => {
          // Browser autoplay policy may block until user interaction
        });
      } else if (Math.abs(el.currentTime - targetTime) > 0.28) {
        try {
          el.currentTime = targetTime;
        } catch {
          // Ignore seek errors
        }
      }
    } else {
      if (!el.paused) {
        el.pause();
      }
      if (Math.abs(el.currentTime - targetTime) > 0.05) {
        try {
          el.currentTime = targetTime;
        } catch {
          // Ignore seek before metadata loaded
        }
      }
    }
  }, [src, frame, targetTime, isPlaying, effectiveVolume, muted, safeRate]);

  if (!src) return null;

  return (
    <audio
      ref={audioRef}
      src={src}
      preload="auto"
      data-framecode-audio={src}
      data-audio-role={role}
      style={{ display: 'none' }}
    />
  );
};
