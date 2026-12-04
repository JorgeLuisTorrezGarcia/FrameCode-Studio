import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Captions,
  Download,
  Film,
  Package,
  Square,
  X,
} from 'lucide-react';
import {
  formatTimecode,
  interpolate,
  seededRandom,
  spring,
} from '../engine/remotionMath';
import { RemotionProvider } from '../engine/remotionContext';
import {
  extractCuesFromTsx,
  formatAsSrt,
  formatAsVtt,
} from '../engine/subtitles';
import { preloadSpeechEnvelope } from '../engine/speechAudioEnvelope';
import { computeMaxSequenceEndFrame, extractExplicitElements } from '../engine/tsxSync';
import {
  createWebCodecsMp4Session,
  createWebCodecsWebmSession,
  probeWebCodecsMp4Support,
  probeWebCodecsWebmSupport,
} from '../engine/webcodecsExporter';
import { Avatar3D } from '../library/Avatar3D';
import type {
  CompositionConfig,
  Mp4AudioTrackInput,
  StudioProject,
} from '../types/studio';

interface RenderExportModalProps {
  isOpen: boolean;
  project: StudioProject;
  composition: CompositionConfig;
  onClose: () => void;
}

interface OffscreenAvatarState {
  localFrame: number;
  durationInFrames: number;
  renderNonce: number;
  props: Record<string, unknown>;
}

const MAX_EXPORT_FRAMES = 18000;
const STREAM_CHUNK_FRAMES = 12;

function yieldWithoutTimerClamp(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'function') {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(null);
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

function evenDim(n: number): number {
  return Math.max(2, Math.floor(n / 2) * 2);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function packLengthPrefixedFrames(frames: Uint8Array[]): Uint8Array {
  const totalBytes = frames.reduce((acc, buf) => acc + 4 + buf.byteLength, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  let offset = 0;
  for (const frame of frames) {
    view.setUint32(offset, frame.byteLength, false);
    offset += 4;
    out.set(frame, offset);
    offset += frame.byteLength;
  }
  return out;
}

function extractMp4AudioTracks(
  tsxCode: string
): Mp4AudioTrackInput[] {
  const elements = extractExplicitElements(tsxCode);
  return elements
    .filter(
      (el) =>
        el.componentName === 'Audio' &&
        typeof el.props.src === 'string' &&
        String(el.props.src).trim().length > 0
    )
    .map((el) => ({
      src: String(el.props.src).trim(),
      from: Math.max(0, el.from),
      durationInFrames: Math.max(1, el.durationInFrames),
      startFrom: Math.max(0, Number(el.props.startFrom ?? 0) || 0),
      volume: Number(el.props.volume ?? 1),
      playbackRate: Number(el.props.playbackRate ?? 1),
      muted: Boolean(el.props.muted),
      role: el.props.role === 'music' ? 'music' : 'narration',
      ducking: el.props.ducking !== false,
      duckVolume: Number(el.props.duckVolume ?? 0.22),
    }));
}

export const RenderExportModal: React.FC<RenderExportModalProps> = ({
  isOpen,
  project,
  composition,
  onClose,
}) => {
  const [tab, setTab] = useState<'render' | 'export'>('render');
  const [renderFormat, setRenderFormat] = useState<'mp4' | 'webm'>('mp4');
  const [renderState, setRenderState] = useState<
    'idle' | 'rendering' | 'encoding' | 'done' | 'cancelled' | 'error'
  >('idle');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [progressFrame, setProgressFrame] = useState(0);
  const [renderEngineLabel, setRenderEngineLabel] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [outputFormat, setOutputFormat] = useState<'mp4' | 'webm'>('mp4');
  const [avatarState, setAvatarState] = useState<OffscreenAvatarState | null>(
    null
  );

  const cancelRef = useRef(false);
  const avatarHostRef = useRef<HTMLDivElement | null>(null);
  const avatarNonceRef = useRef(0);
  const streamSessionIdRef = useRef<string | null>(null);
  const avatarWaiterRef = useRef<{
    nonce: number;
    resolve: () => void;
    reject: (err: Error) => void;
    timeoutId: number;
  } | null>(null);

  const [exportMode, setExportMode] = useState<'self-contained' | 'workspace'>(
    'self-contained'
  );
  const [exportPayload, setExportPayload] = useState<{
    resolvedSymbolCount: number;
    resolvedSymbols: string[];
    files: Record<string, string>;
  } | null>(null);
  const [exporting, setExporting] = useState(false);

  const subtitleCues = useMemo(
    () => extractCuesFromTsx(composition.tsxCode, composition.fps),
    [composition.tsxCode, composition.fps]
  );

  const audioTrackCount = useMemo(
    () => extractMp4AudioTracks(composition.tsxCode).filter((t) => !t.muted).length,
    [composition.tsxCode]
  );

  useEffect(() => {
    return () => {
      if (avatarWaiterRef.current) {
        window.clearTimeout(avatarWaiterRef.current.timeoutId);
        avatarWaiterRef.current = null;
      }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  if (!isOpen) return null;

  const effectiveDurationFrames = Math.max(
    composition.durationInFrames,
    computeMaxSequenceEndFrame(composition.tsxCode)
  );
  const totalFramesToRender = Math.min(
    effectiveDurationFrames,
    MAX_EXPORT_FRAMES
  );

  const clearPendingAvatarWaiter = (reason?: string) => {
    if (!avatarWaiterRef.current) return;
    const pending = avatarWaiterRef.current;
    avatarWaiterRef.current = null;
    window.clearTimeout(pending.timeoutId);
    if (reason) {
      pending.reject(new Error(reason));
    }
  };

  const handleAvatarFrameDrawn = (info: {
    renderNonce: number;
    src: string;
    frame: number;
    ok: boolean;
    error?: string;
  }) => {
    const waiter = avatarWaiterRef.current;
    if (!waiter || waiter.nonce !== info.renderNonce) return;
    window.clearTimeout(waiter.timeoutId);
    avatarWaiterRef.current = null;
    if (info.ok) {
      waiter.resolve();
    } else {
      waiter.reject(
        new Error(
          `No se pudo renderizar el modelo 3D (${info.src || 'procedural'}): ${info.error || 'error cargando escena 3D'}`
        )
      );
    }
  };

  const waitForAvatarRender = (
    localFrame: number,
    durationInFrames: number,
    props: Record<string, unknown>
  ) =>
    new Promise<void>((resolve, reject) => {
      clearPendingAvatarWaiter('Captura 3D reemplazada por un nuevo fotograma.');
      const nonce = ++avatarNonceRef.current;
      const timeoutId = window.setTimeout(() => {
        if (avatarWaiterRef.current?.nonce === nonce) {
          avatarWaiterRef.current = null;
          reject(
            new Error(
              'Tiempo de espera agotado al cargar o renderizar el modelo 3D (<Avatar3D>).'
            )
          );
        }
      }, 15000);
      avatarWaiterRef.current = { nonce, resolve, reject, timeoutId };
      setAvatarState({
        localFrame,
        durationInFrames,
        renderNonce: nonce,
        props,
      });
    });

  const drawFrame2D = async (
    ctx: CanvasRenderingContext2D,
    f: number,
    renderW: number,
    renderH: number,
    elements: ReturnType<typeof extractExplicitElements>
  ) => {
    const baseUnit = Math.min(renderW, renderH) / 1080;

    // Base canvas background
    ctx.fillStyle = composition.backgroundColor || '#0B0F17';
    ctx.fillRect(0, 0, renderW, renderH);

    // Subtle default studio grid if no explicit GridBackdrop exists
    const hasExplicitBackdrop = elements.some(
      (el) =>
        el.componentName === 'GridBackdrop' &&
        f >= el.from &&
        f < el.from + el.durationInFrames
    );

    if (!hasExplicitBackdrop) {
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.lineWidth = 1;
      const step = 64 * baseUnit;
      for (let x = 0; x < renderW; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, renderH);
        ctx.stroke();
      }
      for (let y = 0; y < renderH; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(renderW, y);
        ctx.stroke();
      }
    }

    for (const el of elements) {
      if (f < el.from || f >= el.from + el.durationInFrames) continue;
      const localF = f - el.from;
      const enter = spring({
        frame: localF,
        fps: composition.fps,
        config: { damping: 14, stiffness: 120 },
      });
      const opacity = interpolate(localF, [0, 12], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

      if (el.componentName === 'Audio') continue;

      if (el.componentName === 'GridBackdrop') {
        const baseColor = String(el.props.baseColor ?? '#0B1120');
        const gridColor = String(el.props.gridColor ?? '#1E293B');
        const glowColor = String(el.props.glowColor ?? '#2563EB');
        const cellSize = Math.max(24, Number(el.props.cellSize ?? 64) * baseUnit);
        const particleCount = Math.max(
          0,
          Math.min(40, Number(el.props.particleCount ?? 14))
        );
        const showGlow = el.props.showGlow !== false;

        ctx.save();
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, renderW, renderH);

        const driftX = (localF * 0.35 * baseUnit) % cellSize;
        const driftY = (localF * 0.2 * baseUnit) % cellSize;
        ctx.strokeStyle = `${gridColor}55`;
        ctx.lineWidth = 1;
        for (let x = driftX - cellSize; x < renderW + cellSize; x += cellSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, renderH);
          ctx.stroke();
        }
        for (let y = driftY - cellSize; y < renderH + cellSize; y += cellSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(renderW, y);
          ctx.stroke();
        }

        if (showGlow) {
          const grad = ctx.createRadialGradient(
            renderW * 0.5,
            renderH * 0.42,
            0,
            renderW * 0.5,
            renderH * 0.42,
            Math.max(renderW, renderH) * 0.48
          );
          grad.addColorStop(0, `${glowColor}29`);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, renderW, renderH);
        }

        for (let idx = 0; idx < particleCount; idx++) {
          const rx = seededRandom(`grid-x-${idx}`);
          const ry = seededRandom(`grid-y-${idx}`);
          const speed = 0.4 + seededRandom(`grid-s-${idx}`) * 0.8;
          const radius = (2 + seededRandom(`grid-r-${idx}`) * 3) * baseUnit;
          const px =
            ((rx * renderW + localF * speed * baseUnit) % renderW + renderW) %
            renderW;
          const py =
            ((ry * renderH - localF * speed * 0.5 * baseUnit) % renderH +
              renderH) %
            renderH;
          const alpha = 0.2 + 0.35 * Math.abs(Math.sin(localF * 0.04 + idx));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      if (el.componentName === 'Avatar3D') {
        await waitForAvatarRender(localF, el.durationInFrames, el.props);
        if (cancelRef.current) return;

        const hostEl = avatarHostRef.current;
        const avatarCanvas = hostEl?.querySelector('canvas');
        if (
          hostEl &&
          avatarCanvas &&
          avatarCanvas.width > 0 &&
          avatarCanvas.height > 0
        ) {
          const hostRect = hostEl.getBoundingClientRect();
          const canvasRect = avatarCanvas.getBoundingClientRect();
          if (
            hostRect.width > 0 &&
            hostRect.height > 0 &&
            canvasRect.width > 0 &&
            canvasRect.height > 0
          ) {
            const dx =
              ((canvasRect.left - hostRect.left) / hostRect.width) * renderW;
            const dy =
              ((canvasRect.top - hostRect.top) / hostRect.height) * renderH;
            const dw = (canvasRect.width / hostRect.width) * renderW;
            const dh = (canvasRect.height / hostRect.height) * renderH;

            ctx.save();
            const showBackdropCard = Boolean(el.props.showBackdropCard);
            const accentColor = String(el.props.accentColor ?? '#10B981');
            const radius = showBackdropCard
              ? 22 * baseUnit
              : el.props.positionPreset === 'center'
                ? 0
                : 16 * baseUnit;
            if (radius > 0 || showBackdropCard) {
              drawRoundedRect(ctx, dx, dy, dw, dh, radius);
              if (showBackdropCard) {
                ctx.fillStyle = 'rgba(11, 15, 23, 0.84)';
                ctx.fill();
                ctx.strokeStyle = `${accentColor}66`;
                ctx.lineWidth = Math.max(1, baseUnit * 1.5);
                ctx.stroke();
              }
              ctx.clip();
            }
            ctx.drawImage(avatarCanvas, dx, dy, dw, dh);
            ctx.restore();
          }
        }
        continue;
      }

      ctx.save();
      ctx.globalAlpha = opacity;

      if (el.componentName === 'AnimatedTitle') {
        const title = String(el.props.title ?? 'FrameCode Studio');
        const subtitle = String(el.props.subtitle ?? '');
        const accentColor = String(el.props.accentColor ?? '#2563EB');
        const textColor = String(el.props.textColor ?? '#F8FAFC');
        const align = String(el.props.align ?? 'center') as
          | 'left'
          | 'center'
          | 'right';
        const fontSize = Number(el.props.fontSize ?? 68) * baseUnit;
        const xOff = Number(el.props.xOffset ?? 0) * baseUnit;
        const yOff = (Number(el.props.yOffset ?? 0) + (1 - enter) * 40) * baseUnit;
        const sc = Number(el.props.scale ?? 1);

        const padX = 80 * baseUnit;
        const anchorX =
          align === 'left'
            ? padX
            : align === 'right'
              ? renderW - padX
              : renderW / 2;
        const barW = interpolate(localF, [2, 22], [0, 92 * baseUnit], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

        ctx.translate(anchorX + xOff, renderH / 2 + yOff);
        ctx.scale(sc, sc);
        ctx.textAlign = align;

        const barX =
          align === 'left' ? 0 : align === 'right' ? -barW : -barW / 2;
        ctx.fillStyle = accentColor;
        drawRoundedRect(ctx, barX, -fontSize * 0.9, barW, Math.max(3, 5 * baseUnit), 3);
        ctx.fill();

        ctx.fillStyle = textColor;
        ctx.font = `700 ${Math.round(fontSize)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(title, 0, -4 * baseUnit, renderW * 0.84);

        if (subtitle) {
          ctx.fillStyle = '#94A3B8';
          ctx.font = `400 ${Math.max(12, Math.round(fontSize * 0.38))}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(subtitle, 0, fontSize * 0.56, renderW * 0.72);
        }
      } else if (el.componentName === 'BrowserMockup') {
        const url = String(el.props.url ?? 'https://framecode.local');
        const headline = String(el.props.headline ?? 'Panel en Tiempo Real');
        const metricLabel = String(el.props.metricLabel ?? 'Métrica');
        const metricValue = String(el.props.metricValue ?? '99.4%');
        const accentColor = String(el.props.accentColor ?? '#10B981');
        const sc = (0.92 + enter * 0.08) * Number(el.props.scale ?? 1);
        const cardW = Math.min(renderW * 0.84, 1280 * baseUnit) * sc;
        const cardH = Math.min(renderH * 0.62, 680 * baseUnit) * sc;
        const cardX = (renderW - cardW) / 2;
        const cardY = (renderH - cardH) / 2 + (1 - enter) * 32 * baseUnit;

        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18 * baseUnit);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.stroke();

        // Top browser bar
        const barH = 44 * baseUnit;
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(cardX, cardY, cardW, barH);
        ctx.fillStyle = '#94A3B8';
        ctx.font = `${Math.round(14 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'left';
        ctx.fillText(url, cardX + 64 * baseUnit, cardY + barH * 0.65, cardW - 96 * baseUnit);

        ctx.fillStyle = accentColor;
        ctx.font = `600 ${Math.round(14 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText('SISTEMA EN OPERACIÓN', cardX + 36 * baseUnit, cardY + barH + 54 * baseUnit);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(32 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(
          headline,
          cardX + 36 * baseUnit,
          cardY + barH + 104 * baseUnit,
          cardW - 72 * baseUnit
        );

        // Metric badge
        drawRoundedRect(
          ctx,
          cardX + 36 * baseUnit,
          cardY + cardH - 120 * baseUnit,
          Math.min(260 * baseUnit, cardW * 0.44),
          82 * baseUnit,
          12 * baseUnit
        );
        ctx.fillStyle = '#1E293B';
        ctx.fill();
        ctx.fillStyle = '#94A3B8';
        ctx.font = `${Math.round(13 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(metricLabel, cardX + 54 * baseUnit, cardY + cardH - 88 * baseUnit);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(24 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.fillText(metricValue, cardX + 54 * baseUnit, cardY + cardH - 54 * baseUnit);
      } else if (el.componentName === 'CodeHighlighter') {
        const filename = String(el.props.filename ?? 'module.ts');
        const lines = String(el.props.codeSnippet ?? '').split('\n');
        const highlightLine = Number(el.props.highlightLine ?? 2);
        const accentColor = String(el.props.accentColor ?? '#3B82F6');
        const fontSize = Number(el.props.fontSize ?? 22) * baseUnit;

        const boxW = Math.min(renderW * 0.86, 1120 * baseUnit);
        const lineH = fontSize * 1.65;
        const boxH = 56 * baseUnit + Math.max(2, lines.length) * lineH;
        const bx = (renderW - boxW) / 2;
        const by = (renderH - boxH) / 2 + (1 - enter) * 28 * baseUnit;

        drawRoundedRect(ctx, bx, by, boxW, boxH, 16 * baseUnit);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.stroke();

        ctx.fillStyle = '#1E293B';
        ctx.fillRect(bx, by, boxW, 40 * baseUnit);
        ctx.fillStyle = '#94A3B8';
        ctx.font = `${Math.round(14 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'left';
        ctx.fillText(filename, bx + 20 * baseUnit, by + 25 * baseUnit);

        lines.forEach((line, i) => {
          const lineNum = i + 1;
          const isHl = lineNum === highlightLine;
          const ly = by + 54 * baseUnit + i * lineH;
          if (isHl) {
            ctx.fillStyle = `${accentColor}24`;
            ctx.fillRect(bx, ly, boxW, lineH);
            ctx.fillStyle = accentColor;
            ctx.fillRect(bx, ly, 4 * baseUnit, lineH);
          }
          ctx.fillStyle = isHl ? accentColor : '#64748B';
          ctx.font = `${Math.round(fontSize)}px "JetBrains Mono", monospace`;
          ctx.fillText(String(lineNum), bx + 24 * baseUnit, ly + fontSize * 1.1);
          ctx.fillStyle = '#F1F5F9';
          ctx.fillText(line, bx + 68 * baseUnit, ly + fontSize * 1.1, boxW - 92 * baseUnit);
        });
      } else if (el.componentName === 'MathFormulaCard') {
        const label = String(el.props.label ?? 'Fórmula');
        const formula = String(el.props.formula ?? 'f(x) = x');
        const caption = String(el.props.caption ?? '');
        const accentColor = String(el.props.accentColor ?? '#F59E0B');
        const yOff = Number(el.props.yOffset ?? 0) * baseUnit;

        const boxW = Math.min(renderW * 0.82, 980 * baseUnit);
        const boxH = 320 * baseUnit;
        const bx = (renderW - boxW) / 2;
        const by = (renderH - boxH) / 2 + yOff + (1 - enter) * 28 * baseUnit;

        drawRoundedRect(ctx, bx, by, boxW, boxH, 18 * baseUnit);
        ctx.fillStyle = '#111827';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = accentColor;
        ctx.font = `600 ${Math.round(16 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(label, renderW / 2, by + 56 * baseUnit);

        drawRoundedRect(
          ctx,
          bx + 42 * baseUnit,
          by + 84 * baseUnit,
          boxW - 84 * baseUnit,
          112 * baseUnit,
          12 * baseUnit
        );
        ctx.fillStyle = '#0B1120';
        ctx.fill();
        ctx.strokeStyle = `${accentColor}44`;
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `600 ${Math.round(42 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.fillText(formula, renderW / 2, by + 154 * baseUnit, boxW - 120 * baseUnit);

        ctx.fillStyle = '#94A3B8';
        ctx.font = `400 ${Math.round(20 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(caption, renderW / 2, by + 248 * baseUnit, boxW - 96 * baseUnit);
      } else if (el.componentName === 'MetricBarChart') {
        const heading = String(el.props.heading ?? 'Métricas');
        const seriesStr = String(el.props.series ?? 'A:80,B:65');
        const unit = String(el.props.unit ?? '%');
        const barColor = String(el.props.barColor ?? '#2563EB');

        const parsed = seriesStr
          .split(',')
          .map((item) => {
            const [lbl, val] = item.split(':');
            return {
              label: (lbl ?? '').trim(),
              value: Math.max(0, Math.min(100, Number(val ?? 0) || 0)),
            };
          })
          .filter((d) => d.label);

        const boxW = Math.min(renderW * 0.84, 960 * baseUnit);
        const rowH = 56 * baseUnit;
        const boxH = 120 * baseUnit + Math.max(1, parsed.length) * rowH;
        const bx = (renderW - boxW) / 2;
        const by = (renderH - boxH) / 2;

        drawRoundedRect(ctx, bx, by, boxW, boxH, 18 * baseUnit);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.2)';
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(30 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(heading, bx + 40 * baseUnit, by + 62 * baseUnit);

        parsed.forEach((item, idx) => {
          const growth = spring({
            frame: localF,
            fps: composition.fps,
            delay: idx * 6,
            config: { damping: 16, stiffness: 105 },
          });
          const ry = by + 94 * baseUnit + idx * rowH;
          const barFullW = boxW - 80 * baseUnit;
          ctx.fillStyle = '#E2E8F0';
          ctx.textAlign = 'left';
          ctx.font = `${Math.round(18 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(item.label, bx + 40 * baseUnit, ry + 16 * baseUnit);

          ctx.textAlign = 'right';
          ctx.font = `${Math.round(18 * baseUnit)}px "JetBrains Mono", monospace`;
          ctx.fillText(
            `${Math.round(item.value * growth)}${unit}`,
            bx + boxW - 40 * baseUnit,
            ry + 16 * baseUnit
          );

          drawRoundedRect(ctx, bx + 40 * baseUnit, ry + 24 * baseUnit, barFullW, 14 * baseUnit, 7 * baseUnit);
          ctx.fillStyle = '#1E293B';
          ctx.fill();

          const fillW = Math.max(4, barFullW * ((item.value * growth) / 100));
          drawRoundedRect(ctx, bx + 40 * baseUnit, ry + 24 * baseUnit, fillW, 14 * baseUnit, 7 * baseUnit);
          ctx.fillStyle = barColor;
          ctx.fill();
        });
      } else if (el.componentName === 'PhoneMockup') {
        const appName = String(el.props.appName ?? 'Simu');
        const city = String(el.props.city ?? 'Santa Cruz de la Sierra');
        const statusMode = String(el.props.statusMode ?? 'offline');
        const screenTitle = String(el.props.screenTitle ?? 'Modo Sin Conexión');
        const screenSubtitle = String(el.props.screenSubtitle ?? '');
        const badgeText = String(el.props.badgeText ?? 'OFFLINE');
        const itemsStr = String(
          el.props.items ?? 'Línea 18 · Plan 3000,Línea 72 · 4to Anillo'
        );
        const pointA = String(el.props.pointA ?? 'Plaza 24 de Septiembre');
        const pointB = String(el.props.pointB ?? 'Cristo Redentor · 2do Anillo');
        const accentColor = String(el.props.accentColor ?? '#10B981');
        const highlightColor = String(el.props.highlightColor ?? '#F59E0B');
        const pos = String(el.props.positionPreset ?? 'right');
        const userScale = Number(el.props.scale ?? 1);
        const yOff = Number(el.props.yOffset ?? -18);

        const zoom = spring({
          frame: localF,
          fps: composition.fps,
          config: { damping: 14, stiffness: 125 },
        });
        const zoomScale = 0.84 + zoom * 0.16;
        const phoneW = Math.min(renderW * 0.44, 440 * baseUnit) * userScale * zoomScale;
        const phoneH = phoneW * 1.84;
        const shiftX =
          pos === 'right'
            ? renderW * 0.21
            : pos === 'left'
              ? -renderW * 0.21
              : 0;
        const px = renderW / 2 + shiftX - phoneW / 2;
        const py = renderH / 2 + (yOff + (1 - zoom) * 34) * baseUnit - phoneH / 2;

        // Outer titanium bezel
        drawRoundedRect(ctx, px, py, phoneW, phoneH, 40 * baseUnit);
        ctx.fillStyle = '#1E293B';
        ctx.fill();
        ctx.strokeStyle = `${highlightColor}88`;
        ctx.lineWidth = Math.max(1.5, 2 * baseUnit);
        ctx.stroke();

        const pad = 12 * baseUnit;
        const sx = px + pad;
        const sy = py + pad;
        const sw = phoneW - pad * 2;
        const sh = phoneH - pad * 2;
        drawRoundedRect(ctx, sx, sy, sw, sh, 30 * baseUnit);
        ctx.fillStyle = '#0B1324';
        ctx.fill();

        // Top notch & status
        ctx.textAlign = 'left';
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `${Math.round(13 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.fillText('10:15', sx + 18 * baseUnit, sy + 28 * baseUnit);
        ctx.textAlign = 'right';
        ctx.fillStyle = statusMode === 'offline' ? '#FBBF24' : accentColor;
        ctx.fillText(
          statusMode === 'offline' ? 'SIN RED' : 'OFFLINE ✓',
          sx + sw - 18 * baseUnit,
          sy + 28 * baseUnit
        );

        // App Header
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `800 ${Math.round(22 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(appName, sx + 18 * baseUnit, sy + 64 * baseUnit);
        ctx.fillStyle = '#94A3B8';
        ctx.font = `400 ${Math.round(12 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(city, sx + 18 * baseUnit, sy + 82 * baseUnit, sw * 0.56);

        // Badge
        const bW = Math.min(130 * baseUnit, sw * 0.42);
        drawRoundedRect(ctx, sx + sw - bW - 16 * baseUnit, sy + 48 * baseUnit, bW, 24 * baseUnit, 12 * baseUnit);
        ctx.fillStyle = statusMode === 'offline' ? `${highlightColor}33` : `${accentColor}33`;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = statusMode === 'offline' ? '#FCD34D' : '#6EE7B7';
        ctx.font = `700 ${Math.round(10 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.fillText(badgeText, sx + sw - bW / 2 - 16 * baseUnit, sy + 64 * baseUnit, bW - 8 * baseUnit);

        // Screen Title Card
        const cardY = sy + 98 * baseUnit;
        drawRoundedRect(ctx, sx + 16 * baseUnit, cardY, sw - 32 * baseUnit, 64 * baseUnit, 14 * baseUnit);
        ctx.fillStyle = '#131F37';
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(18 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(screenTitle, sx + 28 * baseUnit, cardY + 28 * baseUnit, sw - 56 * baseUnit);
        ctx.fillStyle = '#94A3B8';
        ctx.font = `400 ${Math.round(12 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(screenSubtitle, sx + 28 * baseUnit, cardY + 48 * baseUnit, sw - 56 * baseUnit);

        // Main Screen Body
        const bodyY = cardY + 78 * baseUnit;
        const bodyH = sy + sh - bodyY - 18 * baseUnit;
        if (statusMode === 'offline') {
          drawRoundedRect(ctx, sx + 16 * baseUnit, bodyY, sw - 32 * baseUnit, bodyH, 18 * baseUnit);
          ctx.fillStyle = '#111B30';
          ctx.fill();
          ctx.strokeStyle = `${highlightColor}55`;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx + sw / 2, bodyY + bodyH * 0.3, 40 * baseUnit, 0, Math.PI * 2);
          ctx.fillStyle = `${highlightColor}28`;
          ctx.fill();
          ctx.strokeStyle = highlightColor;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = '#FCD34D';
          ctx.font = `800 ${Math.round(24 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText('0 MB', sx + sw / 2, bodyY + bodyH * 0.32);

          ctx.fillStyle = '#FEF3C7';
          ctx.font = `700 ${Math.round(17 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText('Sin señal de internet', sx + sw / 2, bodyY + bodyH * 0.54);

          drawRoundedRect(ctx, sx + 38 * baseUnit, bodyY + bodyH * 0.72, sw - 76 * baseUnit, 38 * baseUnit, 10 * baseUnit);
          ctx.fillStyle = accentColor;
          ctx.fill();
          ctx.fillStyle = '#04120C';
          ctx.font = `800 ${Math.round(14 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText('Modo Offline Listo ✓', sx + sw / 2, bodyY + bodyH * 0.72 + 24 * baseUnit);
        } else if (statusMode === 'search') {
          const parsedItems = itemsStr.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
          const activeIdx = Math.min(Math.max(0, parsedItems.length - 1), Math.floor((localF / 22) % Math.max(1, parsedItems.length)));
          drawRoundedRect(ctx, sx + 16 * baseUnit, bodyY, sw - 32 * baseUnit, 38 * baseUnit, 10 * baseUnit);
          ctx.fillStyle = '#172542';
          ctx.fill();
          ctx.strokeStyle = accentColor;
          ctx.stroke();
          ctx.textAlign = 'left';
          ctx.fillStyle = '#E2E8F0';
          ctx.font = `500 ${Math.round(13 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText('Buscar línea de micro...', sx + 28 * baseUnit, bodyY + 24 * baseUnit);

          parsedItems.forEach((item, idx) => {
            const iy = bodyY + 50 * baseUnit + idx * 54 * baseUnit;
            const active = idx === activeIdx;
            drawRoundedRect(ctx, sx + 16 * baseUnit, iy, sw - 32 * baseUnit, 44 * baseUnit, 12 * baseUnit);
            ctx.fillStyle = active ? `${accentColor}2D` : '#131E36';
            ctx.fill();
            ctx.strokeStyle = active ? accentColor : 'rgba(148,163,184,0.18)';
            ctx.stroke();
            ctx.fillStyle = '#F8FAFC';
            ctx.font = `600 ${Math.round(13 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillText(item, sx + 28 * baseUnit, iy + 27 * baseUnit, sw - 60 * baseUnit);
          });
        } else {
          // route-map or point-to-point
          drawRoundedRect(ctx, sx + 16 * baseUnit, bodyY, sw - 32 * baseUnit, bodyH, 18 * baseUnit);
          ctx.fillStyle = '#0E1A30';
          ctx.fill();
          const mapCx = sx + sw / 2;
          const mapCy = bodyY + bodyH * 0.4;
          [92, 62, 32].forEach((r) => {
            ctx.beginPath();
            ctx.arc(mapCx, mapCy, r * baseUnit, 0, Math.PI * 2);
            ctx.strokeStyle = '#254B75';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          });

          const ax = mapCx - 66 * baseUnit;
          const ay = mapCy + 52 * baseUnit;
          const cx = mapCx + 12 * baseUnit;
          const cy = mapCy - 44 * baseUnit;
          const bx2 = mapCx + 68 * baseUnit;
          const by2 = mapCy - 28 * baseUnit;

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.quadraticCurveTo(cx, cy, bx2, by2);
          ctx.strokeStyle = statusMode === 'point-to-point' ? highlightColor : accentColor;
          ctx.lineWidth = Math.max(3, 5 * baseUnit);
          ctx.stroke();

          const t = interpolate(localF, [6, 95], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const dotX = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx2;
          const dotY = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by2;

          ctx.beginPath();
          ctx.arc(ax, ay, 9 * baseUnit, 0, Math.PI * 2);
          ctx.fillStyle = accentColor;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(bx2, by2, 9 * baseUnit, 0, Math.PI * 2);
          ctx.fillStyle = highlightColor;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(dotX, dotY, 7 * baseUnit, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();

          const footY = bodyY + bodyH - 64 * baseUnit;
          drawRoundedRect(ctx, sx + 26 * baseUnit, footY, sw - 52 * baseUnit, 52 * baseUnit, 10 * baseUnit);
          ctx.fillStyle = '#13213B';
          ctx.fill();
          ctx.textAlign = 'left';
          ctx.fillStyle = '#34D399';
          ctx.font = `700 ${Math.round(11 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(`A: ${pointA}`, sx + 36 * baseUnit, footY + 20 * baseUnit, sw - 72 * baseUnit);
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(`B: ${pointB}`, sx + 36 * baseUnit, footY + 40 * baseUnit, sw - 72 * baseUnit);
        }
      } else if (el.componentName === 'LowerThird') {
        const name = String(el.props.name ?? 'Presentador');
        const role = String(el.props.role ?? '');
        const accentColor = String(el.props.accentColor ?? '#0EA5E9');
        const align = el.props.align === 'right' ? 'right' : 'left';
        const slide = spring({
          frame: localF,
          fps: composition.fps,
          config: { damping: 16, stiffness: 130 },
        });
        const cardW = Math.min(renderW * 0.72, 460 * baseUnit);
        const cardH = 84 * baseUnit;
        const margin = 56 * baseUnit;
        const offset = (1 - slide) * (align === 'left' ? -60 : 60) * baseUnit;
        const cx =
          align === 'left' ? margin + offset : renderW - margin - cardW + offset;
        const cy = renderH - margin - cardH;

        drawRoundedRect(ctx, cx, cy, cardW, cardH, 12 * baseUnit);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.stroke();

        ctx.fillStyle = accentColor;
        drawRoundedRect(
          ctx,
          cx + 18 * baseUnit,
          cy + 18 * baseUnit,
          5 * baseUnit,
          cardH - 36 * baseUnit,
          3
        );
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(22 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(name, cx + 38 * baseUnit, cy + 38 * baseUnit, cardW - 56 * baseUnit);

        ctx.fillStyle = '#94A3B8';
        ctx.font = `400 ${Math.round(15 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(role, cx + 38 * baseUnit, cy + 62 * baseUnit, cardW - 56 * baseUnit);
      } else if (el.componentName === 'KineticCaptions') {
        const transcript = String(el.props.transcript ?? '').trim();
        const highlightColor = String(el.props.highlightColor ?? '#10B981');
        const fontSize = Number(el.props.fontSize ?? 34) * baseUnit;
        const yOff = Number(el.props.yOffset ?? 240) * baseUnit;
        const words = transcript.split(/\s+/).filter(Boolean);
        const progress = localF / Math.max(1, el.durationInFrames - 1);
        const activeIdx = Math.min(
          Math.max(0, words.length - 1),
          Math.floor(progress * words.length)
        );

        const boxW = renderW * 0.84;
        const boxH = Math.max(54 * baseUnit, fontSize * 2.1);
        const bx = (renderW - boxW) / 2;
        const by = renderH / 2 + yOff - boxH / 2;

        drawRoundedRect(ctx, bx, by, boxW, boxH, 12 * baseUnit);
        ctx.fillStyle = 'rgba(11, 15, 23, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.stroke();

        ctx.font = `600 ${Math.round(fontSize)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        const spaceW = ctx.measureText(' ').width;
        const totalLineW = words.reduce(
          (sum, w, i) => sum + ctx.measureText(w).width + (i > 0 ? spaceW : 0),
          0
        );
        let cursorX = Math.max(bx + 20 * baseUnit, renderW / 2 - totalLineW / 2);
        const textY = by + boxH * 0.62;
        for (let i = 0; i < words.length; i++) {
          const w = words[i];
          ctx.fillStyle =
            i === activeIdx
              ? highlightColor
              : i < activeIdx
                ? '#F8FAFC'
                : '#64748B';
          ctx.fillText(w, cursorX, textY);
          cursorX += ctx.measureText(w).width + spaceW;
          if (cursorX > bx + boxW - 24 * baseUnit) break;
        }
      } else if (el.componentName === 'CallToActionBadge') {
        const headline = String(el.props.headline ?? 'Disponible ahora');
        const ctaText = String(el.props.ctaText ?? 'Comenzar');
        const domain = String(el.props.domain ?? 'framecode.local');
        const accentColor = String(el.props.accentColor ?? '#2563EB');

        ctx.translate(renderW / 2, renderH / 2);
        const s = 0.9 + enter * 0.1;
        ctx.scale(s, s);
        ctx.textAlign = 'center';

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(48 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(headline, 0, -44 * baseUnit, renderW * 0.84);

        const btnW = 320 * baseUnit;
        const btnH = 60 * baseUnit;
        drawRoundedRect(ctx, -btnW / 2, -8 * baseUnit, btnW, btnH, 12 * baseUnit);
        ctx.fillStyle = accentColor;
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.round(22 * baseUnit)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(ctaText, 0, 29 * baseUnit);

        ctx.fillStyle = '#94A3B8';
        ctx.font = `400 ${Math.round(18 * baseUnit)}px "JetBrains Mono", monospace`;
        ctx.fillText(domain, 0, 86 * baseUnit);
      }

      ctx.restore();
    }

    // Timecode watermark in bottom corner
    ctx.fillStyle = 'rgba(148,163,184,0.75)';
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `${formatTimecode(f, composition.fps)} · f${f}`,
      renderW - 20,
      renderH - 16
    );
  };

  const computeRenderDimensions = () => {
    if (composition.height > composition.width) {
      const renderH = evenDim(Math.min(1280, composition.height));
      const renderW = evenDim(
        Math.round((renderH / composition.height) * composition.width)
      );
      return { renderW, renderH };
    }
    const renderW = evenDim(Math.min(1280, composition.width));
    const renderH = evenDim(
      Math.round((renderW / composition.width) * composition.height)
    );
    return { renderW, renderH };
  };

  const abortActiveServerStream = () => {
    const sid = streamSessionIdRef.current;
    if (!sid) return;
    streamSessionIdRef.current = null;
    void fetch(
      `/api/projects/${encodeURIComponent(project.meta.id)}/render-mp4/${encodeURIComponent(sid)}/cancel`,
      { method: 'POST' }
    ).catch(() => {});
  };

  const startLocalRender = async () => {
    cancelRef.current = false;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setRenderError(null);
    setRenderState('rendering');
    setProgressFrame(0);
    setRenderEngineLabel('');
    setOutputFormat(renderFormat);

    const { renderW, renderH } = computeRenderDimensions();
    const canvas = document.createElement('canvas');
    canvas.width = renderW;
    canvas.height = renderH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setRenderError('No se pudo inicializar el contexto gráfico 2D.');
      setRenderState('error');
      return;
    }

    const elements = extractExplicitElements(composition.tsxCode);
    const updateProgressThrottled = (doneFrames: number) => {
      if (
        doneFrames === 1 ||
        doneFrames % 4 === 0 ||
        doneFrames >= totalFramesToRender
      ) {
        setProgressFrame(doneFrames);
      }
    };

    try {
      const avatarAudioSources = Array.from(
        new Set(
          elements
            .filter(
              (el) =>
                el.componentName === 'Avatar3D' &&
                typeof el.props.audioSrc === 'string' &&
                String(el.props.audioSrc).trim().length > 0
            )
            .map((el) => String(el.props.audioSrc).trim())
        )
      );
      if (avatarAudioSources.length > 0) {
        await Promise.all(avatarAudioSources.map((src) => preloadSpeechEnvelope(src)));
      }
      if (cancelRef.current) {
        setRenderState('cancelled');
        return;
      }

      if (renderFormat === 'mp4') {
        const audioTracks = extractMp4AudioTracks(composition.tsxCode);
        const activeAudioCount = audioTracks.filter((t) => !t.muted).length;
        const wcSupport = await probeWebCodecsMp4Support({
          width: renderW,
          height: renderH,
          fps: composition.fps,
          hasAudio: activeAudioCount > 0,
        });

        let wcSession: Awaited<ReturnType<typeof createWebCodecsMp4Session>> | null = null;
        if (
          wcSupport.supported &&
          wcSupport.videoCodec &&
          wcSupport.hardwareAcceleration
        ) {
          try {
            wcSession = await createWebCodecsMp4Session({
              width: renderW,
              height: renderH,
              fps: composition.fps,
              totalFrames: totalFramesToRender,
              audioTracks,
              videoCodec: wcSupport.videoCodec,
              hardwareAcceleration: wcSupport.hardwareAcceleration,
            });
          } catch {
            wcSession = null;
          }
        }

        // Tier A: Direct GPU WebCodecs + mp4-muxer (falls back cleanly to FFmpeg if encoding/muxing fails)
        if (wcSession) {
          setRenderEngineLabel('GPU WebCodecs');
          try {
            for (let f = 0; f < totalFramesToRender; f++) {
              if (cancelRef.current) {
                wcSession.abort();
                clearPendingAvatarWaiter();
                setAvatarState(null);
                setRenderState('cancelled');
                return;
              }
              await drawFrame2D(ctx, f, renderW, renderH, elements);
              if (cancelRef.current) {
                wcSession.abort();
                clearPendingAvatarWaiter();
                setAvatarState(null);
                setRenderState('cancelled');
                return;
              }
              await wcSession.encodeCanvasFrame(canvas, f);
              updateProgressThrottled(f + 1);
              if ((f + 1) % 4 === 0) {
                await yieldWithoutTimerClamp();
              }
            }

            clearPendingAvatarWaiter();
            setAvatarState(null);
            if (cancelRef.current) {
              wcSession.abort();
              setRenderState('cancelled');
              return;
            }

            setRenderState('encoding');
            const mp4Blob = await wcSession.finalize();
            if (!cancelRef.current) {
              setVideoUrl(URL.createObjectURL(mp4Blob));
              setRenderState('done');
            }
            return;
          } catch (wcErr) {
            wcSession.abort();
            clearPendingAvatarWaiter();
            setAvatarState(null);
            if (cancelRef.current) {
              setRenderState('cancelled');
              return;
            }
            console.warn('WebCodecs MP4 falló, cambiando a Streaming FFmpeg:', wcErr);
            setRenderState('rendering');
            setProgressFrame(0);
          }
        }

        // Tier B: Streaming FFmpeg image2pipe (capture & H.264/AAC encoding run in parallel)
        setRenderEngineLabel('Streaming FFmpeg');
        const startRes = await fetch(
          `/api/projects/${encodeURIComponent(project.meta.id)}/render-mp4/start`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fps: composition.fps,
              totalFrames: totalFramesToRender,
              filename: `${project.meta.id}-${composition.id}`,
              audioTracks,
            }),
          }
        );

        if (!startRes.ok) {
          const errData = await startRes.json().catch(() => ({}));
          throw new Error(
            errData.error || 'No se pudo iniciar el pipeline streaming FFmpeg.'
          );
        }

        const { sessionId } = (await startRes.json()) as { sessionId: string };
        streamSessionIdRef.current = sessionId;

        let pendingBatch: Uint8Array[] = [];
        let pendingUpload: Promise<void> = Promise.resolve();
        let uploadError: Error | null = null;

        const enqueueBatchUpload = (batch: Uint8Array[]) => {
          if (batch.length === 0) return;
          const packed = packLengthPrefixedFrames(batch);
          pendingUpload = pendingUpload.then(async () => {
            if (cancelRef.current || uploadError) return;
            const chunkRes = await fetch(
              `/api/projects/${encodeURIComponent(project.meta.id)}/render-mp4/${encodeURIComponent(sessionId)}/chunk`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: new Blob([packed.slice()], {
                  type: 'application/octet-stream',
                }),
              }
            );
            if (!chunkRes.ok) {
              const errData = await chunkRes.json().catch(() => ({}));
              throw new Error(
                errData.error || 'Error enviando bloque de fotogramas a FFmpeg.'
              );
            }
          }).catch((err) => {
            if (!uploadError) {
              uploadError = err instanceof Error ? err : new Error(String(err));
            }
          });
        };

        for (let f = 0; f < totalFramesToRender; f++) {
          if (uploadError) throw uploadError;
          if (cancelRef.current) {
            abortActiveServerStream();
            clearPendingAvatarWaiter();
            setAvatarState(null);
            setRenderState('cancelled');
            return;
          }
          await drawFrame2D(ctx, f, renderW, renderH, elements);
          if (cancelRef.current) {
            abortActiveServerStream();
            clearPendingAvatarWaiter();
            setAvatarState(null);
            setRenderState('cancelled');
            return;
          }
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
          );
          if (!blob) {
            throw new Error(`No se pudo capturar el fotograma ${f}`);
          }
          pendingBatch.push(new Uint8Array(await blob.arrayBuffer()));
          if (pendingBatch.length >= STREAM_CHUNK_FRAMES) {
            const toSend = pendingBatch;
            pendingBatch = [];
            enqueueBatchUpload(toSend);
          }
          updateProgressThrottled(f + 1);
          if ((f + 1) % 4 === 0) {
            await yieldWithoutTimerClamp();
          }
        }

        if (pendingBatch.length > 0) {
          enqueueBatchUpload(pendingBatch);
          pendingBatch = [];
        }

        clearPendingAvatarWaiter();
        setAvatarState(null);
        if (cancelRef.current) {
          abortActiveServerStream();
          setRenderState('cancelled');
          return;
        }

        setRenderState('encoding');
        await pendingUpload;
        if (uploadError) throw uploadError;

        const finishRes = await fetch(
          `/api/projects/${encodeURIComponent(project.meta.id)}/render-mp4/${encodeURIComponent(sessionId)}/finish`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: `${project.meta.id}-${composition.id}`,
            }),
          }
        );
        streamSessionIdRef.current = null;

        if (!finishRes.ok) {
          const errData = await finishRes.json().catch(() => ({}));
          throw new Error(
            errData.error || 'Error codificando MP4 en servidor FFmpeg.'
          );
        }

        const mp4Blob = await finishRes.blob();
        if (!cancelRef.current) {
          setVideoUrl(URL.createObjectURL(mp4Blob));
          setRenderState('done');
        }
        return;
      }

      // Tier A WebM: Deterministic WebCodecs VP9/VP8 + webm-muxer (exact frame timestamps, zero dropped frames)
      const webmWcSupport = await probeWebCodecsWebmSupport({
        width: renderW,
        height: renderH,
        fps: composition.fps,
      });
      if (
        webmWcSupport.supported &&
        webmWcSupport.videoCodec &&
        webmWcSupport.hardwareAcceleration
      ) {
        let webmSession: ReturnType<typeof createWebCodecsWebmSession> | null =
          null;
        try {
          webmSession = createWebCodecsWebmSession({
            width: renderW,
            height: renderH,
            fps: composition.fps,
            videoCodec: webmWcSupport.videoCodec,
            hardwareAcceleration: webmWcSupport.hardwareAcceleration,
          });
          setRenderEngineLabel('GPU WebCodecs WebM');
          for (let f = 0; f < totalFramesToRender; f++) {
            if (cancelRef.current) {
              webmSession.abort();
              clearPendingAvatarWaiter();
              setAvatarState(null);
              setRenderState('cancelled');
              return;
            }
            await drawFrame2D(ctx, f, renderW, renderH, elements);
            if (cancelRef.current) {
              webmSession.abort();
              clearPendingAvatarWaiter();
              setAvatarState(null);
              setRenderState('cancelled');
              return;
            }
            await webmSession.encodeCanvasFrame(canvas, f);
            updateProgressThrottled(f + 1);
            if ((f + 1) % 4 === 0) {
              await yieldWithoutTimerClamp();
            }
          }
          clearPendingAvatarWaiter();
          setAvatarState(null);
          if (cancelRef.current) {
            webmSession.abort();
            setRenderState('cancelled');
            return;
          }
          setRenderState('encoding');
          const webmBlob = await webmSession.finalize();
          if (!cancelRef.current) {
            setVideoUrl(URL.createObjectURL(webmBlob));
            setRenderState('done');
          }
          return;
        } catch (webmWcErr) {
          webmSession?.abort();
          clearPendingAvatarWaiter();
          setAvatarState(null);
          if (cancelRef.current) {
            setRenderState('cancelled');
            return;
          }
          console.warn(
            'WebCodecs WebM falló, usando captura MediaRecorder:',
            webmWcErr
          );
          setRenderState('rendering');
          setProgressFrame(0);
        }
      }

      // Fallback WebM in browser (for browsers without WebCodecs VideoEncoder)
      setRenderEngineLabel('WebM navegador');
      const captureCanvas = document.createElement('canvas');
      captureCanvas.width = renderW;
      captureCanvas.height = renderH;
      const captureCtx = captureCanvas.getContext('2d', { alpha: false });
      if (!captureCtx) {
        throw new Error('No se pudo inicializar el lienzo de captura WebM.');
      }

      const stream = captureCanvas.captureStream(0);
      const videoTrack = stream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 6_000_000,
        });
      } catch {
        recorder = new MediaRecorder(stream, { mimeType });
      }
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const finishedPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(chunks, { type: 'video/webm' }));
        };
      });

      const frameIntervalMs = 1000 / Math.max(1, composition.fps);
      recorder.start();
      let nextDeadline = performance.now();

      for (let f = 0; f < totalFramesToRender; f++) {
        if (cancelRef.current) {
          recorder.stop();
          clearPendingAvatarWaiter();
          setAvatarState(null);
          setRenderState('cancelled');
          return;
        }
        await drawFrame2D(ctx, f, renderW, renderH, elements);
        if (cancelRef.current) {
          recorder.stop();
          clearPendingAvatarWaiter();
          setAvatarState(null);
          setRenderState('cancelled');
          return;
        }

        const nowBeforeEmit = performance.now();
        const waitMs = nextDeadline - nowBeforeEmit;
        if (waitMs > 1) {
          await new Promise((r) => window.setTimeout(r, waitMs));
        }
        if (cancelRef.current) {
          recorder.stop();
          clearPendingAvatarWaiter();
          setAvatarState(null);
          setRenderState('cancelled');
          return;
        }

        captureCtx.drawImage(canvas, 0, 0);
        if (typeof videoTrack?.requestFrame === 'function') {
          videoTrack.requestFrame();
        }
        const emitTime = performance.now();
        nextDeadline = Math.max(
          nextDeadline + frameIntervalMs,
          emitTime + frameIntervalMs * 0.65
        );
        updateProgressThrottled(f + 1);
      }

      // Hold the last frame briefly before stopping MediaRecorder so its duration is preserved
      await new Promise((r) =>
        window.setTimeout(r, Math.max(80, Math.ceil(frameIntervalMs * 2)))
      );
      clearPendingAvatarWaiter();
      setAvatarState(null);
      recorder.stop();
      const webmBlob = await finishedPromise;
      if (!cancelRef.current) {
        setVideoUrl(URL.createObjectURL(webmBlob));
        setRenderState('done');
      }
    } catch (err) {
      abortActiveServerStream();
      clearPendingAvatarWaiter();
      setAvatarState(null);
      if (!cancelRef.current) {
        setRenderError(
          err instanceof Error ? err.message : 'Error durante el renderizado.'
        );
        setRenderState('error');
      }
    }
  };

  const cancelRender = () => {
    cancelRef.current = true;
    abortActiveServerStream();
    clearPendingAvatarWaiter('Renderizado cancelado por el usuario.');
    setAvatarState(null);
    setRenderState('cancelled');
  };

  const handleDownloadSubtitles = (format: 'srt' | 'vtt') => {
    if (subtitleCues.length === 0) return;
    const text =
      format === 'srt'
        ? formatAsSrt(subtitleCues)
        : formatAsVtt(subtitleCues);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.meta.id}-${composition.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGeneratePortableBundle = async () => {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(project.meta.id)}/export`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: exportMode }),
        }
      );
      const data = await res.json();
      setExportPayload(data);
    } finally {
      setExporting(false);
    }
  };

  const downloadExportBundle = () => {
    if (!exportPayload) return;
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.meta.id}-${exportMode}-bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pct = Math.round(
    (progressFrame / Math.max(1, totalFramesToRender)) * 100
  );
  const { renderW, renderH } = computeRenderDimensions();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      {/* In-viewport layered 3D stage at renderW x renderH so Chromium never occlusion-culls WebGL */}
      {(renderState === 'rendering' || renderState === 'encoding') && avatarState && (
        <div
          ref={avatarHostRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            width: renderW,
            height: renderH,
            opacity: 0.01,
            zIndex: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          <RemotionProvider
            frame={avatarState.localFrame}
            config={{
              ...composition,
              width: renderW,
              height: renderH,
              durationInFrames: avatarState.durationInFrames,
            }}
          >
            <Avatar3D
              src={
                typeof avatarState.props.src === 'string'
                  ? avatarState.props.src
                  : ''
              }
              audioSrc={
                typeof avatarState.props.audioSrc === 'string'
                  ? avatarState.props.audioSrc
                  : ''
              }
              audioOffsetFrames={Number(
                avatarState.props.audioOffsetFrames ?? 0
              )}
              speaking={avatarState.props.speaking !== false}
              talkIntensity={Number(avatarState.props.talkIntensity ?? 1)}
              gestureStrength={Number(avatarState.props.gestureStrength ?? 0.8)}
              cameraPreset={
                (avatarState.props.cameraPreset as
                  | 'closeup'
                  | 'bust'
                  | 'full') || 'bust'
              }
              positionPreset={
                (avatarState.props.positionPreset as
                  | 'center'
                  | 'right'
                  | 'left'
                  | 'bottom-right'
                  | 'bottom-left') || 'center'
              }
              scale={Number(avatarState.props.scale ?? 1)}
              rotationY={Number(avatarState.props.rotationY ?? 0)}
              accentColor={String(avatarState.props.accentColor ?? '#10B981')}
              rimLightColor={String(
                avatarState.props.rimLightColor ?? '#38BDF8'
              )}
              showBackdropCard={Boolean(avatarState.props.showBackdropCard)}
              showSpeechRing={avatarState.props.showSpeechRing !== false}
              animationName={
                typeof avatarState.props.animationName === 'string'
                  ? avatarState.props.animationName
                  : ''
              }
              syncRender={true}
              renderNonce={avatarState.renderNonce}
              onFrameDrawn={handleAvatarFrameDrawn}
            />
          </RemotionProvider>
        </div>
      )}

      {/* Modal backdrop above hidden WebGL capture layer */}
      <div className="fixed inset-0 bg-black/75 z-[5]" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-2xl bg-[#121826] border border-slate-800 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h2
            id="export-modal-title"
            className="text-base font-semibold text-slate-100"
          >
            Exportación y renderizado local
          </h2>
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
              abortActiveServerStream();
              clearPendingAvatarWaiter('Modal de exportación cerrado.');
              setAvatarState(null);
              onClose();
            }}
            aria-label="Cerrar modal de exportación"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4 flex items-center gap-2 border-b border-slate-800 pb-3 shrink-0">
          <button
            type="button"
            onClick={() => setTab('render')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 ${
              tab === 'render'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Renderizar video local</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 ${
              tab === 'export'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Exportar paquete TSX portable</span>
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {tab === 'render' ? (
            <>
              <div className="grid grid-cols-3 gap-4 text-xs bg-[#0B0F17] p-4 rounded-lg border border-slate-800">
                <div>
                  <div className="text-slate-400">Composición</div>
                  <div className="text-slate-100 font-medium mt-0.5 truncate">
                    {composition.name}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Salida y FPS</div>
                  <div className="text-slate-100 font-mono tabular-nums mt-0.5">
                    {renderW}×{renderH} · {composition.fps} fps
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Fotogramas / Audio</div>
                  <div className="text-slate-100 font-mono tabular-nums mt-0.5">
                    {totalFramesToRender}f · {audioTrackCount} pista(s)
                  </div>
                </div>
              </div>

              {/* Format selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={renderState === 'rendering' || renderState === 'encoding'}
                  onClick={() => setRenderFormat('mp4')}
                  className={`p-3 text-left rounded-lg border transition-colors ${
                    renderFormat === 'mp4'
                      ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    <span>MP4 H.264 + Audio (FFmpeg)</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                      Con audio + 3D
                    </span>
                  </div>
                  <div className="text-[11px] mt-1 opacity-80">
                    Codifica video H.264, mezcla pistas &lt;Audio&gt; con ducking automático y captura &lt;Avatar3D&gt;.
                  </div>
                </button>
                <button
                  type="button"
                  disabled={renderState === 'rendering' || renderState === 'encoding'}
                  onClick={() => setRenderFormat('webm')}
                  className={`p-3 text-left rounded-lg border transition-colors ${
                    renderFormat === 'webm'
                      ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    <span>WebM rápido (Solo navegador)</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      Silencioso
                    </span>
                  </div>
                  <div className="text-[11px] mt-1 opacity-80">
                    Grabación directa sin usar el servidor FFmpeg para pruebas visuales rápidas.
                  </div>
                </button>
              </div>

              {effectiveDurationFrames > MAX_EXPORT_FRAMES && (
                <div className="px-3 py-2 rounded-lg bg-amber-950/30 border border-amber-700/40 text-[11px] text-amber-200">
                  La composición dura {effectiveDurationFrames}f; esta exportación procesará los primeros {MAX_EXPORT_FRAMES} fotogramas ({(MAX_EXPORT_FRAMES / Math.max(1, composition.fps)).toFixed(1)}s).
                </div>
              )}

              {renderState !== 'idle' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-300">
                      {renderState === 'rendering'
                        ? `Capturando fotograma ${progressFrame} / ${totalFramesToRender}${renderEngineLabel ? ` (${renderEngineLabel})` : ''}`
                        : renderState === 'encoding'
                          ? `Finalizando MP4 (${renderEngineLabel || 'FFmpeg'})...`
                          : renderState === 'done'
                            ? `Renderizado ${outputFormat.toUpperCase()} completado${renderEngineLabel ? ` (${renderEngineLabel})` : ''}`
                            : renderState === 'error'
                              ? 'Error durante la exportación'
                              : 'Renderizado cancelado (recursos liberados)'}
                    </span>
                    <span className="text-blue-400">
                      {renderState === 'encoding' ? 'Finalizando...' : `${pct}%`}
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#0B0F17] rounded-full overflow-hidden border border-slate-800">
                    <div
                      style={{
                        width: `${renderState === 'encoding' ? 100 : pct}%`,
                      }}
                      className={`h-full transition-all ${
                        renderState === 'cancelled'
                          ? 'bg-amber-500'
                          : renderState === 'error'
                            ? 'bg-red-500'
                            : renderState === 'done'
                              ? 'bg-emerald-500'
                              : renderState === 'encoding'
                                ? 'bg-blue-500 animate-pulse'
                                : 'bg-blue-600'
                      }`}
                    />
                  </div>
                </div>
              )}

              {renderError && renderState === 'error' && (
                <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{renderError}</span>
                </div>
              )}

              {videoUrl && renderState === 'done' && (
                <div className="space-y-3">
                  <video
                    src={videoUrl}
                    controls
                    className="w-full max-h-56 rounded-lg border border-slate-800 bg-black"
                  />
                  <a
                    href={videoUrl}
                    download={`${project.meta.id}-${composition.id}.${outputFormat}`}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Descargar {outputFormat.toUpperCase()} generado
                    </span>
                  </a>
                </div>
              )}

              {/* Subtitles export strip (.SRT / .VTT) */}
              <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <Captions className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-slate-200 font-medium">
                      Subtítulos de la composición
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {subtitleCues.length > 0
                        ? `${subtitleCues.length} bloque(s) <KineticCaptions> listos para exportar`
                        : 'Agrega nodos <KineticCaptions> o importa un .srt/.vtt desde el Explorador'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={subtitleCues.length === 0}
                    onClick={() => handleDownloadSubtitles('srt')}
                    className="px-2.5 py-1.5 text-xs font-medium bg-[#161E2E] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-md disabled:opacity-40"
                  >
                    Descargar .SRT
                  </button>
                  <button
                    type="button"
                    disabled={subtitleCues.length === 0}
                    onClick={() => handleDownloadSubtitles('vtt')}
                    className="px-2.5 py-1.5 text-xs font-medium bg-[#161E2E] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-md disabled:opacity-40"
                  >
                    Descargar .VTT
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                {renderState === 'rendering' || renderState === 'encoding' ? (
                  <button
                    type="button"
                    onClick={cancelRender}
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Cancelar renderizado (QA-09)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startLocalRender()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    Iniciar renderizado {renderFormat.toUpperCase()}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setExportMode('self-contained')}
                  className={`p-3.5 text-left rounded-lg border ${
                    exportMode === 'self-contained'
                      ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">
                    Autocontenido portable (QA-07)
                  </div>
                  <div className="text-[11px] mt-1 opacity-80">
                    Resuelve e incluye los archivos de @framecode/elements para ejecutar fuera de FrameCode.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExportMode('workspace')}
                  className={`p-3.5 text-left rounded-lg border ${
                    exportMode === 'workspace'
                      ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">
                    Referencia a workspace compartido
                  </div>
                  <div className="text-[11px] mt-1 opacity-80">
                    Conserva importaciones directas a @framecode/elements sin copiar código.
                  </div>
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleGeneratePortableBundle}
                  disabled={exporting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                >
                  {exporting
                    ? 'Resolviendo dependencias...'
                    : 'Resolver dependencias y empaquetar'}
                </button>
              </div>

              {exportPayload && (
                <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-4 space-y-3">
                  <div className="text-xs text-slate-300">
                    Símbolos resueltos de{' '}
                    <span className="font-mono">@framecode/elements</span>:{' '}
                    <span className="font-mono text-emerald-400">
                      {exportPayload.resolvedSymbols.join(', ') || 'Ninguno'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-400 space-y-1 max-h-36 overflow-y-auto">
                    {Object.keys(exportPayload.files).map((filePath) => (
                      <div key={filePath}>{filePath}</div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={downloadExportBundle}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Descargar paquete ({Object.keys(exportPayload.files).length}{' '}
                      archivos)
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
