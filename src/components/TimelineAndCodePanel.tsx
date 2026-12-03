import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Code2,
  Film,
  PanelBottomClose,
  Play,
  X,
} from 'lucide-react';
import { extractImportedLibrarySymbols } from '../engine/tsxSync';
import type {
  CompositionConfig,
  ParsedJsxElement,
  ProjectAsset,
  ProjectSourceFile,
  TsxValidationResult,
} from '../types/studio';

interface DragPreviewState {
  elementIndex: number;
  mode: 'move' | 'resize-left' | 'resize-right';
  startClientX: number;
  trackWidth: number;
  origFrom: number;
  origDuration: number;
  previewFrom: number;
  previewDuration: number;
  hasMoved: boolean;
}

interface TimelineAndCodePanelProps {
  composition: CompositionConfig;
  frame: number;
  elements: ParsedJsxElement[];
  assets?: ProjectAsset[];
  sourceFiles?: ProjectSourceFile[];
  resolvedImports?: string[];
  editingModule?: { path: string; content: string } | null;
  selectedElementIndex: number | null;
  validation: TsxValidationResult;
  onSelectFrame: (f: number) => void;
  onSelectElement: (idx: number | null) => void;
  onUpdateSequenceTiming: (idx: number, from: number, duration: number) => void;
  onApplyTsxCode: (nextCode: string) => Promise<void>;
  onSelectCodeTarget?: (filePath: string | null) => void;
  onSaveModuleFile?: (filePath: string, content: string) => Promise<void>;
  hasGeminiKey?: boolean;
  hasPiperTts?: boolean;
  onConvertCaptionsToAudio?: (options?: {
    ttsProvider?: 'gemini' | 'piper';
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    lengthScale?: number;
  }) => Promise<void>;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const TimelineAndCodePanel: React.FC<TimelineAndCodePanelProps> = ({
  composition,
  frame,
  elements,
  assets = [],
  sourceFiles = [],
  resolvedImports = [],
  editingModule = null,
  selectedElementIndex,
  validation,
  onSelectFrame,
  onSelectElement,
  onUpdateSequenceTiming,
  onApplyTsxCode,
  onSelectCodeTarget,
  onSaveModuleFile,
  hasGeminiKey = false,
  hasPiperTts = false,
  onConvertCaptionsToAudio,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [bottomTab, setBottomTab] = useState<'timeline' | 'tsx'>('timeline');
  const [draftCode, setDraftCode] = useState(
    editingModule ? editingModule.content : composition.tsxCode
  );
  const [dirtyCode, setDirtyCode] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [showCaptionsTtsBar, setShowCaptionsTtsBar] = useState(false);
  const [captionsTtsProvider, setCaptionsTtsProvider] = useState<'gemini' | 'piper'>(
    hasPiperTts || !hasGeminiKey ? 'piper' : 'gemini'
  );
  const [captionsVoiceName, setCaptionsVoiceName] = useState<
    'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'
  >('Kore');
  const [captionsLengthScale, setCaptionsLengthScale] = useState(1.0);
  const [convertingCaptions, setConvertingCaptions] = useState(false);
  const [captionsTtsError, setCaptionsTtsError] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragPreviewState | null>(null);
  const dragStateRef = useRef<DragPreviewState | null>(null);
  const suppressNextBarClickRef = useRef(false);

  dragStateRef.current = dragState;

  useEffect(() => {
    if (editingModule) {
      setBottomTab('tsx');
      setDraftCode(editingModule.content);
      setDirtyCode(false);
    } else {
      setDraftCode(composition.tsxCode);
      setDirtyCode(false);
    }
  }, [composition.id, composition.tsxCode, editingModule]);

  useEffect(() => {
    if (!dragState) return;
    const totalFrames = Math.max(1, composition.durationInFrames);

    const handlePointerMove = (ev: PointerEvent) => {
      const cur = dragStateRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startClientX;
      const hasMoved = cur.hasMoved || Math.abs(dx) >= 3;
      const deltaFrames = Math.round((dx / Math.max(40, cur.trackWidth)) * totalFrames);

      let nextFrom = cur.origFrom;
      let nextDuration = cur.origDuration;

      if (cur.mode === 'move') {
        nextFrom = Math.max(0, cur.origFrom + deltaFrames);
      } else if (cur.mode === 'resize-right') {
        nextDuration = Math.max(15, cur.origDuration + deltaFrames);
      } else if (cur.mode === 'resize-left') {
        const endFrame = cur.origFrom + cur.origDuration;
        nextFrom = Math.max(0, Math.min(endFrame - 15, cur.origFrom + deltaFrames));
        nextDuration = Math.max(15, endFrame - nextFrom);
      }

      setDragState({
        ...cur,
        hasMoved,
        previewFrom: nextFrom,
        previewDuration: nextDuration,
      });
    };

    const handlePointerUp = () => {
      const cur = dragStateRef.current;
      setDragState(null);
      if (!cur) return;
      if (cur.hasMoved) {
        suppressNextBarClickRef.current = true;
        window.setTimeout(() => {
          suppressNextBarClickRef.current = false;
        }, 60);
        if (
          cur.previewFrom !== cur.origFrom ||
          cur.previewDuration !== cur.origDuration
        ) {
          onUpdateSequenceTiming(
            cur.elementIndex,
            cur.previewFrom,
            cur.previewDuration
          );
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState !== null, composition.durationInFrames, onUpdateSequenceTiming]);

  const importedSymbols = useMemo(
    () => extractImportedLibrarySymbols(composition.tsxCode),
    [composition.tsxCode]
  );

  const captionElementsCount = useMemo(
    () =>
      elements.filter(
        (el) =>
          el.componentName === 'KineticCaptions' &&
          String(el.props.transcript ?? '').trim().length > 0
      ).length,
    [elements]
  );

  useEffect(() => {
    setCaptionsTtsProvider(hasPiperTts || !hasGeminiKey ? 'piper' : 'gemini');
  }, [hasPiperTts, hasGeminiKey]);

  const handleRunCaptionsToAudio = async () => {
    if (!onConvertCaptionsToAudio || convertingCaptions) return;
    setConvertingCaptions(true);
    setCaptionsTtsError(null);
    try {
      await onConvertCaptionsToAudio({
        ttsProvider: captionsTtsProvider,
        voiceName: captionsVoiceName,
        lengthScale: captionsLengthScale,
      });
      setShowCaptionsTtsBar(false);
    } catch (err) {
      const raw =
        err instanceof Error
          ? err.message
          : 'No se pudo convertir subtítulos a audio.';
      let formatted = raw;
      if (raw.trim().startsWith('{')) {
        try {
          const p = JSON.parse(raw) as { error?: { message?: string }; message?: string };
          formatted = p?.error?.message || p?.message || raw;
        } catch {
          // ignore
        }
      }
      setCaptionsTtsError(formatted);
    } finally {
      setConvertingCaptions(false);
    }
  };

  const handleCompile = async () => {
    setCompiling(true);
    try {
      if (editingModule && onSaveModuleFile) {
        await onSaveModuleFile(editingModule.path, draftCode);
      } else {
        await onApplyTsxCode(draftCode);
      }
      setDirtyCode(false);
    } finally {
      setCompiling(false);
    }
  };

  const playheadPercent =
    (frame / Math.max(1, composition.durationInFrames)) * 100;

  return (
    <section
      aria-label="Timeline y editor TSX"
      data-tour="studio-timeline"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className={
        isCollapsed
          ? 'hidden'
          : 'h-64 shrink-0 border-t border-slate-800/90 bg-[#0D131F] flex flex-col min-h-0'
      }
    >
      {/* Tab bar */}
      <div className="h-10 shrink-0 px-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setBottomTab('timeline')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              bottomTab === 'timeline'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => setBottomTab('tsx')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              bottomTab === 'tsx'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Código TSX</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {bottomTab === 'timeline' &&
            captionElementsCount > 0 &&
            onConvertCaptionsToAudio && (
              <button
                type="button"
                onClick={() => {
                  setShowCaptionsTtsBar((v) => !v);
                  setCaptionsTtsError(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                  showCaptionsTtsBar
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-700/60'
                }`}
              >
                <AudioWaveform className="w-3.5 h-3.5" />
                <span>Subtítulos → Voz ({captionElementsCount})</span>
              </button>
            )}
          {dragState && dragState.hasMoved && (
            <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-200 font-mono text-[11px] tabular-nums">
              f{dragState.previewFrom} → +{dragState.previewDuration}f
            </span>
          )}
          {importedSymbols.length > 0 && (
            <span className="hidden md:inline text-slate-400 font-mono truncate max-w-xs">
              @framecode/elements: {importedSymbols.join(', ')}
            </span>
          )}
          {resolvedImports.length > 0 && (
            <span className="hidden sm:inline px-2 py-0.5 rounded bg-blue-950/60 border border-blue-500/40 text-blue-300 font-mono text-[11px] whitespace-nowrap shrink-0">
              +{resolvedImports.length} módulo{resolvedImports.length > 1 ? 's' : ''} local{resolvedImports.length > 1 ? 'es' : ''}
            </span>
          )}
          {validation.valid ? (
            <span className="flex items-center gap-1.5 text-emerald-400 whitespace-nowrap shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>TSX determinista</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-red-400 whitespace-nowrap shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{validation.errors.length} error(es) TSX</span>
            </span>
          )}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Ocultar timeline y editor TSX"
              title="Ocultar timeline"
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 shrink-0"
            >
              <PanelBottomClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {bottomTab === 'timeline' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {showCaptionsTtsBar && onConvertCaptionsToAudio && (
            <div className="shrink-0 px-4 py-2 bg-[#111927] border-b border-emerald-800/50 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-emerald-300 font-medium">
                  Convertir {captionElementsCount} subtítulo(s) KineticCaptions a audio WAV + pistas &lt;Audio&gt;:
                </span>
                <select
                  aria-label="Motor TTS para subtítulos"
                  value={captionsTtsProvider}
                  onChange={(e) =>
                    setCaptionsTtsProvider(e.target.value as 'gemini' | 'piper')
                  }
                  className="px-2 py-1 text-[11px] bg-[#0B0F17] border border-slate-700 rounded text-slate-100"
                >
                  <option value="piper">
                    Piper Local ONNX {hasPiperTts ? '(conectado)' : '(sin PIPER_TTS_URL)'}
                  </option>
                  <option value="gemini">
                    Gemini TTS {hasGeminiKey ? '' : '(requiere API key)'}
                  </option>
                </select>
                {captionsTtsProvider === 'piper' ? (
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span>Ritmo:</span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.5}
                      step={0.05}
                      value={captionsLengthScale}
                      onChange={(e) =>
                        setCaptionsLengthScale(Number(e.target.value))
                      }
                      className="w-20 accent-emerald-500"
                    />
                    <span className="font-mono text-emerald-300 tabular-nums">
                      {captionsLengthScale.toFixed(2)}x
                    </span>
                  </label>
                ) : (
                  <select
                    aria-label="Voz Gemini para subtítulos"
                    value={captionsVoiceName}
                    onChange={(e) =>
                      setCaptionsVoiceName(
                        e.target.value as
                          | 'Kore'
                          | 'Puck'
                          | 'Charon'
                          | 'Fenrir'
                          | 'Zephyr'
                      )
                    }
                    className="px-2 py-1 text-[11px] bg-[#0B0F17] border border-slate-700 rounded text-slate-100"
                  >
                    <option value="Kore">Kore</option>
                    <option value="Puck">Puck</option>
                    <option value="Charon">Charon</option>
                    <option value="Fenrir">Fenrir</option>
                    <option value="Zephyr">Zephyr</option>
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={convertingCaptions}
                  onClick={() => void handleRunCaptionsToAudio()}
                  className="px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded disabled:opacity-50"
                >
                  {convertingCaptions
                    ? 'Sintetizando e insertando...'
                    : 'Generar audios e insertar en Timeline'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCaptionsTtsBar(false)}
                  aria-label="Cerrar barra de subtítulos a voz"
                  className="p-1 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {captionsTtsError && (
                <div className="w-full px-2.5 py-1.5 rounded bg-red-950/60 border border-red-800/70 text-[11px] text-red-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{captionsTtsError}</span>
                </div>
              )}
            </div>
          )}

          {/* Multitrack lanes */}
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 relative select-none">
            {/* Ruler */}
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500 pb-1 border-b border-slate-800/70">
              <div className="w-44 shrink-0">Secuencia / Arrastrar</div>
              <div className="flex-1 flex justify-between">
                <span>0f</span>
                <span>{Math.round(composition.durationInFrames * 0.25)}f</span>
                <span>{Math.round(composition.durationInFrames * 0.5)}f</span>
                <span>{Math.round(composition.durationInFrames * 0.75)}f</span>
                <span>{composition.durationInFrames}f</span>
              </div>
            </div>

            {elements.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No hay secuencias en el lienzo. Inserta un elemento desde la Biblioteca para poblar el timeline.
              </div>
            ) : (
              elements.map((el) => {
                const isSelected = selectedElementIndex === el.index;
                const activeDrag =
                  dragState && dragState.elementIndex === el.index
                    ? dragState
                    : null;
                const shownFrom = activeDrag ? activeDrag.previewFrom : el.from;
                const shownDuration = activeDrag
                  ? activeDrag.previewDuration
                  : el.durationInFrames;

                const leftPct =
                  (shownFrom / Math.max(1, composition.durationInFrames)) * 100;
                const widthPct = Math.max(
                  4,
                  (shownDuration / Math.max(1, composition.durationInFrames)) *
                    100
                );
                const isAudio = el.componentName === 'Audio';
                const isMusic = isAudio && el.props.role === 'music';
                const isAvatar3d = el.componentName === 'Avatar3D';
                const audioAsset = isAudio
                  ? assets.find((a) => a.url === String(el.props.src ?? ''))
                  : undefined;
                const avatarAsset = isAvatar3d
                  ? assets.find((a) => a.url === String(el.props.src ?? ''))
                  : undefined;

                const startBarDrag = (
                  e: React.PointerEvent<HTMLElement>,
                  mode: DragPreviewState['mode']
                ) => {
                  e.stopPropagation();
                  if (e.button !== 0) return;
                  const trackEl = e.currentTarget.closest(
                    '[data-timeline-lane]'
                  ) as HTMLElement | null;
                  const trackWidth = trackEl
                    ? trackEl.getBoundingClientRect().width
                    : 600;
                  onSelectElement(el.index);
                  setDragState({
                    elementIndex: el.index,
                    mode,
                    startClientX: e.clientX,
                    trackWidth,
                    origFrom: el.from,
                    origDuration: el.durationInFrames,
                    previewFrom: el.from,
                    previewDuration: el.durationInFrames,
                    hasMoved: false,
                  });
                };

                return (
                  <div
                    key={`${el.componentName}-${el.index}`}
                    className="flex items-center gap-3 group"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectElement(el.index)}
                      className={`w-44 shrink-0 text-left px-2.5 py-1 rounded text-xs truncate transition-colors ${
                        isSelected
                          ? isMusic
                            ? 'bg-amber-600/20 text-amber-300 border border-amber-500/40'
                            : isAudio
                              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                              : isAvatar3d
                                ? 'bg-cyan-600/20 text-cyan-300 border border-cyan-500/40'
                                : 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                          : isMusic
                            ? 'text-amber-300/90 hover:bg-slate-800/70 border border-transparent'
                            : isAudio
                              ? 'text-emerald-300/90 hover:bg-slate-800/70 border border-transparent'
                              : isAvatar3d
                                ? 'text-cyan-300/90 hover:bg-slate-800/70 border border-transparent'
                                : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                      }`}
                    >
                      {isMusic && audioAsset
                        ? `Música · ${audioAsset.name}`
                        : isAudio && audioAsset
                          ? `Audio · ${audioAsset.name}`
                          : isAvatar3d && avatarAsset
                            ? `Avatar3D · ${avatarAsset.name}`
                            : el.componentName}
                    </button>

                    <div
                      data-timeline-lane="true"
                      className="flex-1 h-6 bg-[#090D16] rounded border border-slate-800/80 relative overflow-hidden cursor-pointer"
                      onClick={(e) => {
                        if (suppressNextBarClickRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(
                          0,
                          Math.min(1, (e.clientX - rect.left) / rect.width)
                        );
                        onSelectFrame(
                          Math.round(ratio * (composition.durationInFrames - 1))
                        );
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => startBarDrag(e, 'move')}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!suppressNextBarClickRef.current) {
                            onSelectElement(el.index);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectElement(el.index);
                          }
                        }}
                        aria-label={`Seleccionar o arrastrar secuencia ${el.componentName}`}
                        style={{
                          left: `${Math.min(98, leftPct)}%`,
                          width: `${Math.max(2, Math.min(100 - leftPct, widthPct))}%`,
                        }}
                        className={`absolute top-1 bottom-1 rounded px-2 text-[11px] font-mono tabular-nums flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing ${
                          isMusic
                            ? isSelected
                              ? 'bg-amber-600 text-white'
                              : 'bg-amber-900/70 text-amber-100 border border-amber-500/40 hover:bg-amber-800/80'
                            : isAudio
                              ? isSelected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-emerald-900/70 text-emerald-100 border border-emerald-500/40 hover:bg-emerald-800/80'
                              : isAvatar3d
                                ? isSelected
                                  ? 'bg-cyan-600 text-white'
                                  : 'bg-cyan-900/70 text-cyan-100 border border-cyan-500/40 hover:bg-cyan-800/80'
                                : isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-700/80 text-slate-200 hover:bg-slate-600/80'
                        }`}
                      >
                        {/* Left resize handle */}
                        <span
                          aria-label={`Redimensionar inicio de ${el.componentName}`}
                          onPointerDown={(e) => startBarDrag(e, 'resize-left')}
                          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-20"
                        />

                        {isAudio && audioAsset?.waveformPeaks && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center gap-[1px] px-1 opacity-35 pointer-events-none"
                          >
                            {audioAsset.waveformPeaks.map((peak, pIdx) => (
                              <span
                                key={pIdx}
                                style={{
                                  height: `${Math.max(18, Math.round(peak * 100))}%`,
                                }}
                                className="flex-1 bg-white rounded-full"
                              />
                            ))}
                          </span>
                        )}
                        <span
                          className={`truncate relative z-10 pointer-events-none ${
                            isAudio && audioAsset?.waveformPeaks
                              ? 'bg-[#0B0F17]/80 px-1 rounded text-emerald-100'
                              : ''
                          }`}
                        >
                          {shownFrom}f
                        </span>
                        <span
                          className={`truncate relative z-10 pointer-events-none ${
                            isAudio && audioAsset?.waveformPeaks
                              ? 'bg-[#0B0F17]/80 px-1 rounded text-emerald-100'
                              : 'opacity-80'
                          }`}
                        >
                          +{shownDuration}f
                        </span>

                        {/* Right resize handle */}
                        <span
                          aria-label={`Redimensionar duración de ${el.componentName}`}
                          onPointerDown={(e) => startBarDrag(e, 'resize-right')}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-20"
                        />
                      </div>

                      {/* Playhead line */}
                      <div
                        style={{ left: `${playheadPercent}%` }}
                        className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none z-30"
                      />
                    </div>

                    <div className="hidden lg:flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSequenceTiming(
                            el.index,
                            Math.max(0, el.from - 15),
                            el.durationInFrames
                          )
                        }
                        aria-label={`Mover ${el.componentName} 15 fotogramas antes`}
                        className="px-1.5 py-1 text-[11px] font-mono text-slate-400 hover:text-slate-100 bg-slate-800/60 rounded"
                      >
                        -15f
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSequenceTiming(
                            el.index,
                            el.from + 15,
                            el.durationInFrames
                          )
                        }
                        aria-label={`Mover ${el.componentName} 15 fotogramas después`}
                        className="px-1.5 py-1 text-[11px] font-mono text-slate-400 hover:text-slate-100 bg-slate-800/60 rounded"
                      >
                        +15f
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col p-3 gap-2 bg-[#090D16]">
          {!validation.valid && (
            <div className="px-3 py-2 rounded bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{validation.errors[0]}</div>
            </div>
          )}

          <div className="flex-1 min-h-0 flex gap-3">
            <textarea
              aria-label="Editor de código TSX"
              spellCheck={false}
              value={draftCode}
              onChange={(e) => {
                setDraftCode(e.target.value);
                setDirtyCode(true);
              }}
              className="flex-1 h-full resize-none p-3 text-xs leading-relaxed font-mono bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <div className="w-52 shrink-0 flex flex-col justify-between gap-2">
              <div className="space-y-2 text-[11px] text-slate-400">
                <div className="font-semibold text-slate-300">
                  Sandbox multi-archivo (esbuild)
                </div>
                {onSelectCodeTarget && (
                  <select
                    aria-label="Seleccionar archivo de código en edición"
                    value={editingModule ? editingModule.path : ''}
                    onChange={(e) =>
                      onSelectCodeTarget(e.target.value || null)
                    }
                    className="w-full px-2 py-1 text-[11px] font-mono bg-[#0B0F17] border border-slate-700 rounded text-slate-200"
                  >
                    <option value="">{composition.entryFile} (principal)</option>
                    {sourceFiles
                      .filter(
                        (f) => f.path !== composition.entryFile.replace(/^\/+/, '')
                      )
                      .map((f) => (
                        <option key={f.path} value={f.path}>
                          {f.path}
                        </option>
                      ))}
                  </select>
                )}
                <p>
                  Editando{' '}
                  <span className="font-mono text-slate-300 break-all">
                    {editingModule ? editingModule.path : composition.entryFile}
                  </span>
                  . Soporta imports relativos dentro de <span className="font-mono text-slate-300">src/</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCompile}
                disabled={compiling}
                className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {compiling
                    ? 'Compilando...'
                    : editingModule
                      ? 'Guardar módulo y compilar'
                      : dirtyCode
                        ? 'Aplicar y guardar TSX'
                        : 'Revalidar TSX'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
