import type { KeyframeNode } from '../types/studio';

export function frameToSeconds(frame: number, fps: number): number {
  if (fps <= 0) return 0;
  return frame / fps;
}

export function formatTimecode(frame: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const clamped = Math.max(0, Math.floor(frame));
  const ff = clamped % safeFps;
  const totalSeconds = Math.floor(clamped / safeFps);
  const ss = totalSeconds % 60;
  const mm = Math.floor(totalSeconds / 60) % 60;
  const hh = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export const Easing = {
  linear: (t: number): number => t,
  quad: (t: number): number => t * t,
  cubic: (t: number): number => t * t * t,
  ease: (t: number): number => Easing.bezier(0.25, 0.1, 0.25, 1)(t),
  in:
    (fn: (t: number) => number) =>
    (t: number): number =>
      fn(t),
  out:
    (fn: (t: number) => number) =>
    (t: number): number =>
      1 - fn(1 - t),
  inOut:
    (fn: (t: number) => number) =>
    (t: number): number =>
      t < 0.5 ? fn(t * 2) / 2 : 1 - fn((1 - t) * 2) / 2,
  bezier:
    (x1: number, y1: number, x2: number, y2: number) =>
    (t: number): number => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      const sampleCurveX = (u: number) =>
        ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
      const sampleCurveY = (u: number) =>
        ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
      const sampleDerivativeX = (u: number) =>
        (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;

      let u = t;
      for (let i = 0; i < 8; i++) {
        const err = sampleCurveX(u) - t;
        if (Math.abs(err) < 1e-6) break;
        const d = sampleDerivativeX(u);
        if (Math.abs(d) < 1e-6) break;
        u -= err / d;
      }
      u = Math.min(1, Math.max(0, u));
      return sampleCurveY(u);
    },
};

export interface InterpolateOptions {
  extrapolateLeft?: 'clamp' | 'extend' | 'identity';
  extrapolateRight?: 'clamp' | 'extend' | 'identity';
  easing?: (t: number) => number;
}

export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options: InterpolateOptions = {}
): number {
  if (inputRange.length !== outputRange.length || inputRange.length < 2) {
    throw new Error('inputRange and outputRange must have equal length >= 2');
  }

  const extrapolateLeft = options.extrapolateLeft ?? 'extend';
  const extrapolateRight = options.extrapolateRight ?? 'extend';
  const easing = options.easing ?? Easing.linear;

  if (input <= inputRange[0]) {
    if (extrapolateLeft === 'identity') return input;
    if (extrapolateLeft === 'clamp') return outputRange[0];
  }

  const last = inputRange.length - 1;
  if (input >= inputRange[last]) {
    if (extrapolateRight === 'identity') return input;
    if (extrapolateRight === 'clamp') return outputRange[last];
  }

  let seg = 0;
  for (let i = 0; i < inputRange.length - 1; i++) {
    if (input >= inputRange[i] && input <= inputRange[i + 1]) {
      seg = i;
      break;
    }
    if (input > inputRange[i + 1]) {
      seg = i;
    }
  }

  const inMin = inputRange[seg];
  const inMax = inputRange[seg + 1];
  const outMin = outputRange[seg];
  const outMax = outputRange[seg + 1];

  if (inMax === inMin) return outMax;
  const rawProgress = (input - inMin) / (inMax - inMin);
  const easedProgress =
    rawProgress >= 0 && rawProgress <= 1 ? easing(rawProgress) : rawProgress;

  return outMin + easedProgress * (outMax - outMin);
}

function parseHexColor(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b, 1];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b, 1];
  }
  if (clean.length === 8) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const a = parseInt(clean.slice(6, 8), 16) / 255;
    return [r, g, b, a];
  }
  return [255, 255, 255, 1];
}

export function interpolateColors(
  input: number,
  inputRange: readonly number[],
  outputColors: readonly string[]
): string {
  if (inputRange.length !== outputColors.length || inputRange.length < 2) {
    throw new Error('inputRange and outputColors must have equal length >= 2');
  }
  const parsed = outputColors.map(parseHexColor);
  const r = Math.round(
    interpolate(input, inputRange, parsed.map((c) => c[0]), {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );
  const g = Math.round(
    interpolate(input, inputRange, parsed.map((c) => c[1]), {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );
  const b = Math.round(
    interpolate(input, inputRange, parsed.map((c) => c[2]), {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );
  const a = interpolate(input, inputRange, parsed.map((c) => c[3]), {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

export interface SpringParams {
  frame: number;
  fps: number;
  config?: {
    damping?: number;
    stiffness?: number;
    mass?: number;
    overshootClamping?: boolean;
  };
  delay?: number;
  from?: number;
  to?: number;
  durationInFrames?: number;
}

/**
 * Closed-form deterministic damped harmonic oscillator matching Remotion's spring physics.
 * Guarantees identical output whether evaluated sequentially or out-of-order.
 */
export function spring({
  frame,
  fps,
  config = {},
  delay = 0,
  from = 0,
  to = 1,
  durationInFrames,
}: SpringParams): number {
  const damping = config.damping ?? 10;
  const stiffness = config.stiffness ?? 100;
  const mass = config.mass ?? 1;
  const overshootClamping = config.overshootClamping ?? false;

  const adjustedFrame = frame - delay;
  if (adjustedFrame <= 0) return from;

  let t = adjustedFrame / Math.max(1, fps);
  if (durationInFrames && durationInFrames > 0) {
    const progress = Math.min(1, adjustedFrame / durationInFrames);
    t = progress * (durationInFrames / Math.max(1, fps));
  }

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  let displacement: number;
  if (zeta < 1) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega0 * t);
    displacement =
      1 -
      envelope *
        (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
  } else if (Math.abs(zeta - 1) < 1e-6) {
    const envelope = Math.exp(-omega0 * t);
    displacement = 1 - envelope * (1 + omega0 * t);
  } else {
    const s1 = -omega0 * (zeta - Math.sqrt(zeta * zeta - 1));
    const s2 = -omega0 * (zeta + Math.sqrt(zeta * zeta - 1));
    displacement = 1 - (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1);
  }

  if (overshootClamping) {
    displacement = Math.min(1, Math.max(0, displacement));
  }

  return from + displacement * (to - from);
}

/**
 * Deterministic PRNG seeded by string or number (FNV-1a + Mulberry32).
 */
export function seededRandom(seed: string | number): number {
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let t = (h += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getEasingFn(
  easing: KeyframeNode['easing']
): (t: number) => number {
  switch (easing) {
    case 'easeIn':
      return Easing.in(Easing.cubic);
    case 'easeOut':
      return Easing.out(Easing.cubic);
    case 'easeInOut':
      return Easing.inOut(Easing.cubic);
    case 'spring':
      return (t: number) =>
        spring({
          frame: t * 30,
          fps: 30,
          config: { damping: 14, stiffness: 120 },
        });
    case 'linear':
    default:
      return Easing.linear;
  }
}

export function evaluateKeyframes(
  keyframes: KeyframeNode[],
  frame: number,
  fps: number
): number {
  if (keyframes.length === 0) return 0;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0].value;
  if (frame >= sorted[sorted.length - 1].frame) {
    return sorted[sorted.length - 1].value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      if (b.easing === 'spring') {
        const localFrame = frame - a.frame;
        const span = Math.max(1, b.frame - a.frame);
        const s = spring({
          frame: localFrame,
          fps,
          durationInFrames: span,
          config: { damping: 14, stiffness: 120 },
        });
        return a.value + s * (b.value - a.value);
      }
      return interpolate(frame, [a.frame, b.frame], [a.value, b.value], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: getEasingFn(b.easing),
      });
    }
  }
  return sorted[sorted.length - 1].value;
}
