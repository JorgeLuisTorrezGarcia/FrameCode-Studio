import React from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
} from '../engine/remotionContext';
import {
  Easing,
  interpolate,
  seededRandom,
  spring,
} from '../engine/remotionMath';
import { Avatar3D } from './Avatar3D';

export { Avatar3D };

export const AnimatedTitle: React.FC<{
  title?: string;
  subtitle?: string;
  accentColor?: string;
  textColor?: string;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
  xOffset?: number;
  yOffset?: number;
  scale?: number;
}> = ({
  title = 'FrameCode Studio',
  subtitle = 'Producción audiovisual programática con TSX',
  accentColor = '#2563EB',
  textColor = '#F8FAFC',
  fontSize = 68,
  align = 'center',
  xOffset = 0,
  yOffset = 0,
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });
  const opacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const barWidth = interpolate(frame, [2, 22], [0, 92 * baseUnit], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const justify =
    align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  const scaledFont = fontSize * baseUnit;

  return (
    <AbsoluteFill
      style={{
        padding: `${80 * baseUnit}px`,
        justifyContent: 'center',
        alignItems: justify,
      }}
    >
      <div
        style={{
          transform: `translate(${xOffset * baseUnit}px, ${(yOffset + (1 - enter) * 40) * baseUnit}px) scale(${scale})`,
          opacity,
          textAlign: align,
          maxWidth: width * 0.84,
          display: 'flex',
          flexDirection: 'column',
          alignItems: justify,
        }}
      >
        <div
          style={{
            width: barWidth,
            height: Math.max(3, 5 * baseUnit),
            backgroundColor: accentColor,
            borderRadius: 3,
            marginBottom: 24 * baseUnit,
          }}
        />
        <h1
          style={{
            margin: 0,
            fontSize: scaledFont,
            lineHeight: 1.08,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: textColor,
            fontFamily: 'Plus Jakarta Sans, sans-serif',
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <p
            style={{
              margin: `${18 * baseUnit}px 0 0 0`,
              fontSize: Math.max(18, scaledFont * 0.38),
              lineHeight: 1.45,
              fontWeight: 400,
              color: '#94A3B8',
              maxWidth: width * 0.72,
              fontFamily: 'Plus Jakarta Sans, sans-serif',
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
    </AbsoluteFill>
  );
};

export const GridBackdrop: React.FC<{
  baseColor?: string;
  gridColor?: string;
  glowColor?: string;
  cellSize?: number;
  particleCount?: number;
  showGlow?: boolean;
}> = ({
  baseColor = '#0B1120',
  gridColor = '#1E293B',
  glowColor = '#2563EB',
  cellSize = 64,
  particleCount = 14,
  showGlow = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const scaledCell = Math.max(24, cellSize * baseUnit);
  const driftX = (frame * 0.35 * baseUnit) % scaledCell;
  const driftY = (frame * 0.2 * baseUnit) % scaledCell;

  const nodes = Array.from({ length: Math.max(0, Math.min(40, particleCount)) }).map(
    (_, idx) => {
      const rx = seededRandom(`grid-x-${idx}`);
      const ry = seededRandom(`grid-y-${idx}`);
      const speed = 0.4 + seededRandom(`grid-s-${idx}`) * 0.8;
      const radius = (2 + seededRandom(`grid-r-${idx}`) * 3) * baseUnit;
      const x = ((rx * width + frame * speed * baseUnit) % width + width) % width;
      const y =
        ((ry * height - frame * speed * 0.5 * baseUnit) % height + height) %
        height;
      const alpha = 0.2 + 0.35 * Math.abs(Math.sin(frame * 0.04 + idx));
      return { idx, x, y, radius, alpha };
    }
  );

  return (
    <AbsoluteFill style={{ backgroundColor: baseColor }}>
      <div
        style={{
          position: 'absolute',
          inset: -scaledCell,
          backgroundImage: `linear-gradient(to right, ${gridColor}55 1px, transparent 1px), linear-gradient(to bottom, ${gridColor}55 1px, transparent 1px)`,
          backgroundSize: `${scaledCell}px ${scaledCell}px`,
          transform: `translate(${driftX}px, ${driftY}px)`,
        }}
      />
      {showGlow && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 42%, ${glowColor}29 0%, transparent 64%)`,
          }}
        />
      )}
      <svg
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {nodes.map((n) => (
          <circle
            key={n.idx}
            cx={n.x}
            cy={n.y}
            r={n.radius}
            fill={glowColor}
            opacity={n.alpha}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const BrowserMockup: React.FC<{
  url?: string;
  headline?: string;
  metricLabel?: string;
  metricValue?: string;
  accentColor?: string;
  cursorX?: number;
  cursorY?: number;
  scale?: number;
}> = ({
  url = 'https://simu.movilidad.local/panel',
  headline = 'Monitoreo de Rutas en Tiempo Real',
  metricLabel = 'Unidades activas',
  metricValue = '142 buses',
  accentColor = '#10B981',
  cursorX = 62,
  cursorY = 54,
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 115 },
  });
  const cardWidth = Math.min(width * 0.84, 1280 * baseUnit);
  const cardHeight = Math.min(height * 0.62, 680 * baseUnit);

  const animatedCursorX = interpolate(frame, [10, 50], [22, cursorX], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const animatedCursorY = interpolate(frame, [10, 50], [74, cursorY], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const clickPulse =
    frame >= 50 && frame <= 68
      ? interpolate(frame, [50, 58, 68], [1, 0.86, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  return (
    <AbsoluteFill>
      <div
        style={{
          width: cardWidth,
          height: cardHeight,
          backgroundColor: '#0F172A',
          border: '1px solid rgba(148,163,184,0.22)',
          borderRadius: 18 * baseUnit,
          overflow: 'hidden',
          boxShadow: '0 32px 72px rgba(0,0,0,0.55)',
          transform: `scale(${(0.92 + enter * 0.08) * scale}) translateY(${(1 - enter) * 32 * baseUnit}px)`,
          opacity: interpolate(frame, [0, 12], [0, 1], {
            extrapolateRight: 'clamp',
          }),
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            height: 48 * baseUnit,
            backgroundColor: '#1E293B',
            borderBottom: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            alignItems: 'center',
            padding: `0 ${20 * baseUnit}px`,
            gap: 14 * baseUnit,
          }}
        >
          <div style={{ display: 'flex', gap: 8 * baseUnit }}>
            <span style={{ width: 10 * baseUnit, height: 10 * baseUnit, borderRadius: '50%', backgroundColor: '#475569' }} />
            <span style={{ width: 10 * baseUnit, height: 10 * baseUnit, borderRadius: '50%', backgroundColor: '#475569' }} />
            <span style={{ width: 10 * baseUnit, height: 10 * baseUnit, borderRadius: '50%', backgroundColor: '#475569' }} />
          </div>
          <div
            style={{
              flex: 1,
              backgroundColor: '#0B1120',
              borderRadius: 8 * baseUnit,
              padding: `${6 * baseUnit}px ${14 * baseUnit}px`,
              fontSize: 15 * baseUnit,
              color: '#94A3B8',
              fontFamily: 'JetBrains Mono, monospace',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {url}
          </div>
        </div>

        <div
          style={{
            flex: 1,
            padding: 36 * baseUnit,
            display: 'grid',
            gridTemplateColumns: width >= height ? '1.35fr 1fr' : '1fr',
            gap: 28 * baseUnit,
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 * baseUnit }}>
            <div style={{ fontSize: 14 * baseUnit, color: accentColor, fontWeight: 600 }}>
              SISTEMA EN OPERACIÓN
            </div>
            <div
              style={{
                fontSize: 36 * baseUnit,
                lineHeight: 1.15,
                fontWeight: 700,
                color: '#F8FAFC',
              }}
            >
              {headline}
            </div>
            <div style={{ display: 'flex', gap: 14 * baseUnit, marginTop: 8 * baseUnit }}>
              <div
                style={{
                  backgroundColor: '#1E293B',
                  borderRadius: 12 * baseUnit,
                  padding: `${16 * baseUnit}px ${22 * baseUnit}px`,
                  border: '1px solid rgba(148,163,184,0.16)',
                }}
              >
                <div style={{ fontSize: 13 * baseUnit, color: '#94A3B8' }}>
                  {metricLabel}
                </div>
                <div
                  style={{
                    fontSize: 28 * baseUnit,
                    fontWeight: 700,
                    color: '#F8FAFC',
                    fontFamily: 'JetBrains Mono, monospace',
                    marginTop: 4 * baseUnit,
                  }}
                >
                  {metricValue}
                </div>
              </div>
              <div
                style={{
                  backgroundColor: accentColor,
                  color: '#04120C',
                  borderRadius: 12 * baseUnit,
                  padding: `${16 * baseUnit}px ${22 * baseUnit}px`,
                  fontSize: 16 * baseUnit,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  transform: `scale(${clickPulse})`,
                }}
              >
                Despachar Corredor
              </div>
            </div>
          </div>

          <div
            style={{
              height: '100%',
              minHeight: 200 * baseUnit,
              backgroundColor: '#111827',
              borderRadius: 14 * baseUnit,
              border: '1px solid rgba(148,163,184,0.14)',
              padding: 20 * baseUnit,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontSize: 13 * baseUnit, color: '#94A3B8' }}>
              Corredor Troncal Norte-Sur
            </div>
            <svg viewBox="0 0 280 120" style={{ width: '100%', height: 140 * baseUnit }}>
              <path
                d="M16 92 C 70 92, 95 36, 150 48 C 205 60, 220 24, 264 26"
                fill="none"
                stroke={accentColor}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle
                cx={interpolate(frame, [0, 120], [20, 258], { extrapolateRight: 'clamp' })}
                cy={interpolate(frame, [0, 60, 120], [92, 48, 26], { extrapolateRight: 'clamp' })}
                r="7"
                fill="#F8FAFC"
                stroke={accentColor}
                strokeWidth="3"
              />
            </svg>
            <div
              style={{
                fontSize: 13 * baseUnit,
                color: '#CBD5E1',
                fontFamily: 'JetBrains Mono, monospace',
              }}
            >
              Puntualidad: 96.4% · Frecuencia: 4 min
            </div>
          </div>
        </div>

        {/* Deterministic animated pointer */}
        <svg
          width={28 * baseUnit}
          height={28 * baseUnit}
          viewBox="0 0 24 24"
          style={{
            position: 'absolute',
            left: `${animatedCursorX}%`,
            top: `${animatedCursorY}%`,
            transform: `translate(-4px, -4px) scale(${clickPulse})`,
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.6))',
            pointerEvents: 'none',
          }}
        >
          <path
            d="M4 2L20 11L12.5 13.5L9.5 21L4 2Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
};

export const CodeHighlighter: React.FC<{
  filename?: string;
  codeSnippet?: string;
  highlightLine?: number;
  accentColor?: string;
  fontSize?: number;
}> = ({
  filename = 'train_model.py',
  codeSnippet = 'def gradient_step(w, grad, lr=0.01):\n    loss = compute_mse(w)\n    return w - lr * grad, loss',
  highlightLine = 2,
  accentColor = '#3B82F6',
  fontSize = 22,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const lines = codeSnippet.split('\n');
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ padding: 64 * baseUnit }}>
      <div
        style={{
          width: Math.min(width * 0.86, 1120 * baseUnit),
          backgroundColor: '#0F172A',
          borderRadius: 16 * baseUnit,
          border: '1px solid rgba(148,163,184,0.22)',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
          transform: `translateY(${(1 - enter) * 28 * baseUnit}px)`,
          opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' }),
        }}
      >
        <div
          style={{
            padding: `${12 * baseUnit}px ${22 * baseUnit}px`,
            backgroundColor: '#1E293B',
            borderBottom: '1px solid rgba(148,163,184,0.16)',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 14 * baseUnit,
            color: '#94A3B8',
          }}
        >
          {filename}
        </div>
        <div style={{ padding: `${24 * baseUnit}px 0` }}>
          {lines.map((line, i) => {
            const lineNum = i + 1;
            const isHighlighted = lineNum === highlightLine;
            const reveal = interpolate(frame, [i * 6, i * 6 + 12], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: `${6 * baseUnit}px ${24 * baseUnit}px`,
                  backgroundColor: isHighlighted ? `${accentColor}24` : 'transparent',
                  borderLeft: isHighlighted
                    ? `${4 * baseUnit}px solid ${accentColor}`
                    : `${4 * baseUnit}px solid transparent`,
                  opacity: reveal,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: fontSize * baseUnit,
                  lineHeight: 1.5,
                }}
              >
                <span
                  style={{
                    width: 44 * baseUnit,
                    color: isHighlighted ? accentColor : '#64748B',
                    userSelect: 'none',
                  }}
                >
                  {lineNum}
                </span>
                <span style={{ color: '#F1F5F9', whiteSpace: 'pre-wrap' }}>
                  {line || ' '}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const MathFormulaCard: React.FC<{
  label?: string;
  formula?: string;
  caption?: string;
  accentColor?: string;
  yOffset?: number;
}> = ({
  label = 'Descenso de Gradiente',
  formula = 'θ_{t+1} = θ_t − η · ∇J(θ_t)',
  caption = 'Actualización iterativa de parámetros minimizando la función de costo.',
  accentColor = '#F59E0B',
  yOffset = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ padding: 64 * baseUnit }}>
      <div
        style={{
          width: Math.min(width * 0.82, 980 * baseUnit),
          backgroundColor: '#111827',
          border: '1px solid rgba(148,163,184,0.22)',
          borderRadius: 18 * baseUnit,
          padding: `${42 * baseUnit}px ${48 * baseUnit}px`,
          transform: `translateY(${(yOffset + (1 - enter) * 28) * baseUnit}px)`,
          opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' }),
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 16 * baseUnit,
            fontWeight: 600,
            color: accentColor,
            marginBottom: 18 * baseUnit,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 48 * baseUnit,
            fontWeight: 600,
            color: '#F8FAFC',
            fontFamily: 'JetBrains Mono, monospace',
            padding: `${24 * baseUnit}px`,
            backgroundColor: '#0B1120',
            borderRadius: 12 * baseUnit,
            border: `1px solid ${accentColor}44`,
          }}
        >
          {formula}
        </div>
        <p
          style={{
            margin: `${22 * baseUnit}px auto 0 auto`,
            maxWidth: 720 * baseUnit,
            fontSize: 22 * baseUnit,
            lineHeight: 1.5,
            color: '#94A3B8',
          }}
        >
          {caption}
        </p>
      </div>
    </AbsoluteFill>
  );
};

export const MetricBarChart: React.FC<{
  heading?: string;
  series?: string;
  unit?: string;
  barColor?: string;
}> = ({
  heading = 'Reducción de Tiempos de Espera',
  series = 'Línea A:84,Línea B:68,Línea C:92,Expreso:76',
  unit = '%',
  barColor = '#2563EB',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;

  const parsed = series
    .split(',')
    .map((item) => {
      const [label, rawVal] = item.split(':');
      return {
        label: (label ?? '').trim(),
        value: Math.max(0, Math.min(100, Number(rawVal ?? 0) || 0)),
      };
    })
    .filter((d) => d.label);

  return (
    <AbsoluteFill style={{ padding: 64 * baseUnit }}>
      <div
        style={{
          width: Math.min(width * 0.84, 960 * baseUnit),
          backgroundColor: '#0F172A',
          border: '1px solid rgba(148,163,184,0.2)',
          borderRadius: 18 * baseUnit,
          padding: 40 * baseUnit,
        }}
      >
        <div
          style={{
            fontSize: 32 * baseUnit,
            fontWeight: 700,
            color: '#F8FAFC',
            marginBottom: 28 * baseUnit,
          }}
        >
          {heading}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 * baseUnit }}>
          {parsed.map((item, idx) => {
            const growth = spring({
              frame,
              fps,
              delay: idx * 6,
              config: { damping: 16, stiffness: 105 },
            });
            const animatedVal = Math.round(item.value * growth);
            return (
              <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: 8 * baseUnit }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 18 * baseUnit,
                    color: '#E2E8F0',
                  }}
                >
                  <span>{item.label}</span>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                    {animatedVal}
                    {unit}
                  </span>
                </div>
                <div
                  style={{
                    height: 16 * baseUnit,
                    backgroundColor: '#1E293B',
                    borderRadius: 8 * baseUnit,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${item.value * growth}%`,
                      height: '100%',
                      backgroundColor: barColor,
                      borderRadius: 8 * baseUnit,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const LowerThird: React.FC<{
  name?: string;
  role?: string;
  accentColor?: string;
  align?: 'left' | 'right';
}> = ({
  name = 'Módulo de Despacho SIMU',
  role = 'Control Predictivo de Flota',
  accentColor = '#0EA5E9',
  align = 'left',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const slide = spring({ frame, fps, config: { damping: 16, stiffness: 130 } });
  const offset = (1 - slide) * (align === 'left' ? -60 : 60) * baseUnit;

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: align === 'left' ? 'flex-start' : 'flex-end',
        padding: `${64 * baseUnit}px`,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          border: '1px solid rgba(148, 163, 184, 0.24)',
          borderRadius: 12 * baseUnit,
          padding: `${16 * baseUnit}px ${24 * baseUnit}px`,
          transform: `translateX(${offset}px)`,
          opacity: interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' }),
          display: 'flex',
          alignItems: 'center',
          gap: 16 * baseUnit,
        }}
      >
        <div
          style={{
            width: 5 * baseUnit,
            height: 44 * baseUnit,
            borderRadius: 4,
            backgroundColor: accentColor,
          }}
        />
        <div>
          <div style={{ fontSize: 22 * baseUnit, fontWeight: 700, color: '#F8FAFC' }}>
            {name}
          </div>
          <div style={{ fontSize: 15 * baseUnit, color: '#94A3B8', marginTop: 2 * baseUnit }}>
            {role}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const KineticCaptions: React.FC<{
  transcript?: string;
  highlightColor?: string;
  fontSize?: number;
  yOffset?: number;
}> = ({
  transcript = 'Visualiza rutas urbanas con precisión programática en cada fotograma',
  highlightColor = '#10B981',
  fontSize = 34,
  yOffset = 240,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const progress = frame / Math.max(1, durationInFrames - 1);
  const activeIndex = Math.min(
    words.length - 1,
    Math.floor(progress * words.length)
  );

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div
        style={{
          transform: `translateY(${yOffset * baseUnit}px)`,
          backgroundColor: 'rgba(11, 15, 23, 0.85)',
          border: '1px solid rgba(148,163,184,0.2)',
          padding: `${14 * baseUnit}px ${26 * baseUnit}px`,
          borderRadius: 12 * baseUnit,
          maxWidth: width * 0.84,
          textAlign: 'center',
          lineHeight: 1.4,
          fontSize: fontSize * baseUnit,
          fontWeight: 600,
        }}
      >
        {words.map((word, idx) => {
          const isCurrent = idx === activeIndex;
          const isPast = idx < activeIndex;
          return (
            <span
              key={`${word}-${idx}`}
              style={{
                color: isCurrent
                  ? highlightColor
                  : isPast
                    ? '#F8FAFC'
                    : '#64748B',
                marginRight: `${10 * baseUnit}px`,
                display: 'inline-block',
                transform: isCurrent ? 'scale(1.06)' : 'scale(1)',
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const CallToActionBadge: React.FC<{
  headline?: string;
  ctaText?: string;
  domain?: string;
  accentColor?: string;
}> = ({
  headline = 'Disponible para tu ciudad',
  ctaText = 'Solicitar demostración',
  domain = 'simu.movilidad.local',
  accentColor = '#2563EB',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ padding: 64 * baseUnit }}>
      <div
        style={{
          textAlign: 'center',
          transform: `scale(${0.9 + enter * 0.1})`,
          opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' }),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24 * baseUnit,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: 52 * baseUnit,
            fontWeight: 700,
            color: '#F8FAFC',
          }}
        >
          {headline}
        </h2>
        <div
          style={{
            backgroundColor: accentColor,
            color: '#FFFFFF',
            padding: `${18 * baseUnit}px ${38 * baseUnit}px`,
            borderRadius: 12 * baseUnit,
            fontSize: 24 * baseUnit,
            fontWeight: 600,
          }}
        >
          {ctaText}
        </div>
        <div
          style={{
            fontSize: 18 * baseUnit,
            color: '#94A3B8',
            fontFamily: 'JetBrains Mono, monospace',
          }}
        >
          {domain}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const PhoneMockup: React.FC<{
  appName?: string;
  city?: string;
  statusMode?: 'offline' | 'search' | 'route-map' | 'point-to-point';
  screenTitle?: string;
  screenSubtitle?: string;
  badgeText?: string;
  items?: string;
  pointA?: string;
  pointB?: string;
  accentColor?: string;
  highlightColor?: string;
  positionPreset?: 'center' | 'right' | 'left';
  scale?: number;
  yOffset?: number;
}> = ({
  appName = 'Simu',
  city = 'Santa Cruz de la Sierra',
  statusMode = 'offline',
  screenTitle = 'Modo Sin Conexión',
  screenSubtitle = 'Todo el mapa urbano disponible sin datos',
  badgeText = 'OFFLINE ACTIVO',
  items = 'Línea 18 · Plan 3000 - Centro,Línea 72 · 4to Anillo Norte,Línea 1 · 1er Anillo Express,Línea 9 · Campus UAGRM',
  pointA = 'Plaza 24 de Septiembre',
  pointB = 'Cristo Redentor · 2do Anillo',
  accentColor = '#10B981',
  highlightColor = '#F59E0B',
  positionPreset = 'right',
  scale = 1,
  yOffset = -18,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const baseUnit = Math.min(width, height) / 1080;

  const zoom = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 125 },
  });
  const opacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const phoneW = Math.min(width * 0.44, 440 * baseUnit) * scale;
  const phoneH = phoneW * 1.84;
  const shiftX =
    positionPreset === 'right'
      ? width * 0.21
      : positionPreset === 'left'
        ? -width * 0.21
        : 0;
  const zoomScale = 0.84 + zoom * 0.16;

  const parsedItems = items
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  const routeProgress = interpolate(frame, [6, 95], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const activeSearchIdx = Math.min(
    Math.max(0, parsedItems.length - 1),
    Math.floor((frame / 22) % Math.max(1, parsedItems.length))
  );

  // Bezier point along Santa Cruz ring route path
  const busX =
    (1 - routeProgress) * (1 - routeProgress) * 58 +
    2 * (1 - routeProgress) * routeProgress * 158 +
    routeProgress * routeProgress * 226;
  const busY =
    (1 - routeProgress) * (1 - routeProgress) * 196 +
    2 * (1 - routeProgress) * routeProgress * 78 +
    routeProgress * routeProgress * 92;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div
        style={{
          width: phoneW,
          height: phoneH,
          transform: `translate(${shiftX}px, ${(yOffset + (1 - zoom) * 34) * baseUnit}px) scale(${zoomScale})`,
          opacity,
          borderRadius: 42 * baseUnit,
          padding: 12 * baseUnit,
          background: 'linear-gradient(155deg, #334155 0%, #0F172A 55%, #1E293B 100%)',
          boxShadow: `0 32px 76px rgba(0,0,0,0.6), 0 0 42px ${accentColor}33`,
          border: `2px solid ${highlightColor}66`,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        <div
          style={{
            flex: 1,
            backgroundColor: '#0B1324',
            borderRadius: 32 * baseUnit,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            padding: 20 * baseUnit,
            gap: 14 * baseUnit,
            position: 'relative',
          }}
        >
          {/* Phone status bar & speaker pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 13 * baseUnit,
              color: '#CBD5E1',
              fontFamily: 'JetBrains Mono, monospace',
            }}
          >
            <span>10:15</span>
            <div
              style={{
                width: 84 * baseUnit,
                height: 18 * baseUnit,
                borderRadius: 999,
                backgroundColor: '#020617',
              }}
            />
            <span
              style={{
                color: statusMode === 'offline' ? '#FBBF24' : accentColor,
                fontWeight: 700,
              }}
            >
              {statusMode === 'offline' ? 'SIN RED' : 'OFFLINE ✓'}
            </span>
          </div>

          {/* App header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8 * baseUnit,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 22 * baseUnit,
                  fontWeight: 800,
                  color: '#F8FAFC',
                  letterSpacing: '-0.02em',
                }}
              >
                {appName}{' '}
                <span style={{ color: accentColor, fontSize: 14 * baseUnit, fontWeight: 600 }}>
                  {city.split(' ')[0]} {city.split(' ')[1] ?? ''}
                </span>
              </div>
              <div style={{ fontSize: 13 * baseUnit, color: '#94A3B8' }}>
                {city}
              </div>
            </div>
            <div
              style={{
                padding: `${5 * baseUnit}px ${10 * baseUnit}px`,
                borderRadius: 999,
                backgroundColor:
                  statusMode === 'offline' ? `${highlightColor}26` : `${accentColor}26`,
                border: `1px solid ${statusMode === 'offline' ? highlightColor : accentColor}`,
                color: statusMode === 'offline' ? '#FCD34D' : '#6EE7B7',
                fontSize: 11 * baseUnit,
                fontWeight: 700,
                fontFamily: 'JetBrains Mono, monospace',
              }}
            >
              {badgeText}
            </div>
          </div>

          {/* Title & subtitle */}
          <div
            style={{
              backgroundColor: '#131F37',
              borderRadius: 16 * baseUnit,
              padding: 14 * baseUnit,
              border: '1px solid rgba(148,163,184,0.18)',
            }}
          >
            <div
              style={{
                fontSize: 19 * baseUnit,
                fontWeight: 700,
                color: '#F8FAFC',
              }}
            >
              {screenTitle}
            </div>
            <div
              style={{
                fontSize: 13 * baseUnit,
                color: '#94A3B8',
                marginTop: 4 * baseUnit,
              }}
            >
              {screenSubtitle}
            </div>
          </div>

          {/* Mode-specific interactive visual */}
          {statusMode === 'offline' && (
            <div
              style={{
                flex: 1,
                backgroundColor: '#111B30',
                borderRadius: 20 * baseUnit,
                border: `1px solid ${highlightColor}55`,
                padding: 20 * baseUnit,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14 * baseUnit,
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  width: 84 * baseUnit,
                  height: 84 * baseUnit,
                  borderRadius: '50%',
                  backgroundColor: `${highlightColor}22`,
                  border: `2px solid ${highlightColor}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 28 * baseUnit,
                  fontWeight: 800,
                  color: '#FCD34D',
                }}
              >
                0 MB
              </div>
              <div style={{ fontSize: 18 * baseUnit, fontWeight: 700, color: '#FEF3C7' }}>
                Sin señal de internet
              </div>
              <div style={{ fontSize: 14 * baseUnit, color: '#CBD5E1', lineHeight: 1.4 }}>
                ¡Tranqui! Simu guardó todas las líneas de micros y anillos cruceños en tu teléfono.
              </div>
              <div
                style={{
                  marginTop: 4 * baseUnit,
                  padding: `${8 * baseUnit}px ${16 * baseUnit}px`,
                  borderRadius: 12 * baseUnit,
                  backgroundColor: accentColor,
                  color: '#04120C',
                  fontSize: 14 * baseUnit,
                  fontWeight: 800,
                }}
              >
                Modo Offline Listo ✓
              </div>
            </div>
          )}

          {statusMode === 'search' && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 * baseUnit }}>
              <div
                style={{
                  padding: `${10 * baseUnit}px ${14 * baseUnit}px`,
                  borderRadius: 12 * baseUnit,
                  backgroundColor: '#172542',
                  border: `1px solid ${accentColor}`,
                  fontSize: 14 * baseUnit,
                  color: '#E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>Buscar línea de micro...</span>
                <span style={{ color: accentColor, fontWeight: 700 }}>18</span>
              </div>
              {parsedItems.map((item, idx) => {
                const isActive = idx === activeSearchIdx;
                return (
                  <div
                    key={item}
                    style={{
                      padding: `${12 * baseUnit}px ${14 * baseUnit}px`,
                      borderRadius: 14 * baseUnit,
                      backgroundColor: isActive ? `${accentColor}28` : '#131E36',
                      border: `1px solid ${isActive ? accentColor : 'rgba(148,163,184,0.16)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10 * baseUnit,
                      transform: isActive ? 'scale(1.02)' : 'scale(1)',
                    }}
                  >
                    <span style={{ fontSize: 14 * baseUnit, fontWeight: 600, color: '#F8FAFC' }}>
                      {item}
                    </span>
                    <span
                      style={{
                        fontSize: 11 * baseUnit,
                        fontWeight: 700,
                        color: isActive ? '#34D399' : '#94A3B8',
                        fontFamily: 'JetBrains Mono, monospace',
                      }}
                    >
                      VER →
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {(statusMode === 'route-map' || statusMode === 'point-to-point') && (
            <div
              style={{
                flex: 1,
                backgroundColor: '#0E1A30',
                borderRadius: 20 * baseUnit,
                border: `1px solid ${accentColor}44`,
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: 14 * baseUnit,
              }}
            >
              {/* Concentric Santa Cruz rings illustrative map */}
              <svg
                viewBox="0 0 280 260"
                style={{ width: '100%', height: 260 * baseUnit }}
              >
                <circle cx="140" cy="130" r="108" fill="none" stroke="#1E3A5F" strokeWidth="1.5" strokeDasharray="4 4" />
                <circle cx="140" cy="130" r="74" fill="none" stroke="#254B75" strokeWidth="1.5" />
                <circle cx="140" cy="130" r="40" fill="none" stroke="#2E5F8F" strokeWidth="1.5" />
                <line x1="20" y1="130" x2="260" y2="130" stroke="#1E3A5F" strokeWidth="1" />
                <line x1="140" y1="14" x2="140" y2="246" stroke="#1E3A5F" strokeWidth="1" />
                <text x="140" y="134" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="monospace">
                  1er Anillo
                </text>
                <text x="140" y="50" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="monospace">
                  2do Anillo
                </text>

                {/* Bus / Route trajectory */}
                <path
                  d="M 58 196 Q 158 78 226 92"
                  fill="none"
                  stroke={statusMode === 'point-to-point' ? highlightColor : accentColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                />

                {/* Point A */}
                <circle cx="58" cy="196" r="10" fill={accentColor} />
                <text x="58" y="200" textAnchor="middle" fill="#04120C" fontSize="11" fontWeight="bold">
                  A
                </text>

                {/* Point B */}
                <circle cx="226" cy="92" r="10" fill={highlightColor} />
                <text x="226" y="96" textAnchor="middle" fill="#1E1304" fontSize="11" fontWeight="bold">
                  B
                </text>

                {/* Animated moving micro marker */}
                <circle
                  cx={busX}
                  cy={busY}
                  r="8"
                  fill="#FFFFFF"
                  stroke={accentColor}
                  strokeWidth="3.5"
                />
              </svg>

              <div
                style={{
                  backgroundColor: '#13213B',
                  borderRadius: 12 * baseUnit,
                  padding: `${10 * baseUnit}px ${12 * baseUnit}px`,
                  border: '1px solid rgba(148,163,184,0.2)',
                  fontSize: 12 * baseUnit,
                  color: '#E2E8F0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4 * baseUnit,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#34D399', fontWeight: 700 }}>A: {pointA}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#FBBF24', fontWeight: 700 }}>B: {pointB}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const SHARED_ELEMENT_COMPONENTS: Record<
  string,
  React.FC<Record<string, unknown>>
> = {
  AnimatedTitle: AnimatedTitle as React.FC<Record<string, unknown>>,
  GridBackdrop: GridBackdrop as React.FC<Record<string, unknown>>,
  BrowserMockup: BrowserMockup as React.FC<Record<string, unknown>>,
  PhoneMockup: PhoneMockup as React.FC<Record<string, unknown>>,
  CodeHighlighter: CodeHighlighter as React.FC<Record<string, unknown>>,
  MathFormulaCard: MathFormulaCard as React.FC<Record<string, unknown>>,
  MetricBarChart: MetricBarChart as React.FC<Record<string, unknown>>,
  LowerThird: LowerThird as React.FC<Record<string, unknown>>,
  KineticCaptions: KineticCaptions as React.FC<Record<string, unknown>>,
  CallToActionBadge: CallToActionBadge as React.FC<Record<string, unknown>>,
  Avatar3D: Avatar3D as unknown as React.FC<Record<string, unknown>>,
};
