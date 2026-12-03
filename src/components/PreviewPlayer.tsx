import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Scaling,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { CompositionStage } from '../engine/compositionEvaluator';
import { formatTimecode } from '../engine/remotionMath';
import type { CompositionConfig } from '../types/studio';

interface PreviewPlayerProps {
  composition: CompositionConfig;
  frame: number;
  isPlaying: boolean;
  compiledComponent: React.FC | null;
  selectedElementIndex: number | null;
  autoAdaptLayout?: boolean;
  onToggleAutoAdapt?: () => void;
  onFrameChange: (nextFrame: number) => void;
  onTogglePlay: () => void;
  onChangeResolution: (width: number, height: number) => void;
  showLeftPanel?: boolean;
  showBottomPanel?: boolean;
  showRightPanel?: boolean;
  onToggleLeftPanel?: () => void;
  onToggleBottomPanel?: () => void;
  onToggleRightPanel?: () => void;
}

export const PreviewPlayer: React.FC<PreviewPlayerProps> = ({
  composition,
  frame,
  isPlaying,
  compiledComponent,
  selectedElementIndex,
  autoAdaptLayout = true,
  onToggleAutoAdapt,
  onFrameChange,
  onTogglePlay,
  onChangeResolution,
  showLeftPanel = true,
  showBottomPanel = true,
  showRightPanel = true,
  onToggleLeftPanel,
  onToggleBottomPanel,
  onToggleRightPanel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState({ width: 800, height: 420 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setBoxSize({
        width: Math.max(240, el.clientWidth - 32),
        height: Math.max(180, el.clientHeight - 24),
      });
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const scale = Math.min(
    boxSize.width / composition.width,
    boxSize.height / composition.height,
    1
  );

  const aspectLabel =
    composition.width > composition.height
      ? '16:9'
      : composition.width < composition.height
        ? '9:16'
        : '1:1';

  return (
    <div
      data-tour="studio-preview"
      className="flex-1 min-h-0 flex flex-col bg-[#080B12]"
    >
      {/* Viewport toolbar */}
      <div className="h-10 shrink-0 px-4 border-b border-slate-800/80 bg-[#0D131F] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="font-medium text-slate-200 truncate max-w-[200px]">
            {composition.name}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {composition.width}×{composition.height}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{composition.fps} FPS</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-0.5 bg-[#161E2E] rounded-lg border border-slate-800">
            {[
              { label: '16:9', w: 1920, h: 1080 },
              { label: '9:16', w: 1080, h: 1920 },
              { label: '1:1', w: 1080, h: 1080 },
            ].map((fmt) => {
              const active = aspectLabel === fmt.label;
              return (
                <button
                  key={fmt.label}
                  type="button"
                  onClick={() => onChangeResolution(fmt.w, fmt.h)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>

          {onToggleAutoAdapt && (
            <button
              type="button"
              onClick={onToggleAutoAdapt}
              aria-pressed={autoAdaptLayout}
              title="Adapta automáticamente tamaños, posiciones 3D y subtítulos al cambiar entre 16:9, 9:16 y 1:1"
              className={`px-2 py-1 text-[11px] font-medium rounded-md border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                autoAdaptLayout
                  ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#161E2E] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scaling className="w-3 h-3" />
              <span>Auto-adaptar</span>
            </button>
          )}

          <div
            data-tour="studio-panel-toggles"
            className="flex items-center gap-1 p-0.5 bg-[#161E2E] rounded-lg border border-slate-800"
            role="group"
            aria-label="Visibilidad de paneles"
          >
            {onToggleLeftPanel && (
              <button
                type="button"
                onClick={onToggleLeftPanel}
                aria-pressed={showLeftPanel}
                aria-label={
                  showLeftPanel
                    ? 'Ocultar panel explorador'
                    : 'Mostrar panel explorador'
                }
                title={showLeftPanel ? 'Ocultar explorador' : 'Mostrar explorador'}
                className={`p-1.5 rounded-md transition-colors ${
                  showLeftPanel
                    ? 'bg-slate-700/80 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {onToggleBottomPanel && (
              <button
                type="button"
                onClick={onToggleBottomPanel}
                aria-pressed={showBottomPanel}
                aria-label={
                  showBottomPanel
                    ? 'Ocultar panel timeline y TSX'
                    : 'Mostrar panel timeline y TSX'
                }
                title={showBottomPanel ? 'Ocultar timeline' : 'Mostrar timeline'}
                className={`p-1.5 rounded-md transition-colors ${
                  showBottomPanel
                    ? 'bg-slate-700/80 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PanelBottom className="w-3.5 h-3.5" />
              </button>
            )}
            {onToggleRightPanel && (
              <button
                type="button"
                onClick={onToggleRightPanel}
                aria-pressed={showRightPanel}
                aria-label={
                  showRightPanel
                    ? 'Ocultar panel inspector'
                    : 'Mostrar panel inspector'
                }
                title={showRightPanel ? 'Ocultar inspector' : 'Mostrar inspector'}
                className={`p-1.5 rounded-md transition-colors ${
                  showRightPanel
                    ? 'bg-slate-700/80 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scaled Remotion Stage */}
      <div
        ref={containerRef}
        data-testid="preview-viewport"
        className="flex-1 min-h-0 flex items-center justify-center overflow-hidden p-3"
      >
        <div
          style={{
            width: composition.width * scale,
            height: composition.height * scale,
          }}
          className="relative rounded-lg overflow-hidden border border-slate-800 shadow-2xl bg-black shrink-0"
        >
          <div
            style={{
              width: composition.width,
              height: composition.height,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <CompositionStage
              composition={composition}
              frame={frame}
              isPlaying={isPlaying}
              compiledComponent={compiledComponent}
              selectedElementIndex={selectedElementIndex}
            />
          </div>
        </div>
      </div>

      {/* Deterministic Transport Bar */}
      <div className="h-12 shrink-0 px-4 border-t border-slate-800/90 bg-[#0D131F] flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFrameChange(0)}
            aria-label="Ir al primer fotograma"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800/70"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onFrameChange(Math.max(0, frame - 1))}
            aria-label="Retroceder un fotograma"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800/70"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar previsualización' : 'Reproducir previsualización'}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Reproducir</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              onFrameChange(
                Math.min(composition.durationInFrames - 1, frame + 1)
              )
            }
            aria-label="Avanzar un fotograma"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800/70"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onFrameChange(composition.durationInFrames - 1)}
            aria-label="Ir al último fotograma"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800/70"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-3">
          <input
            type="range"
            aria-label="Cabezal de tiempo en fotogramas"
            min={0}
            max={Math.max(1, composition.durationInFrames - 1)}
            value={frame}
            onChange={(e) => onFrameChange(Number(e.target.value))}
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap shrink-0">
          <span data-testid="timecode-display">
            {formatTimecode(frame, composition.fps)}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          <span className="text-slate-400" data-testid="frame-counter">
            {frame} / {composition.durationInFrames} f
          </span>
        </div>
      </div>
    </div>
  );
};
