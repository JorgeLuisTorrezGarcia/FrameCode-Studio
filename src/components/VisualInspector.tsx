import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  Layers,
  PanelRightClose,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CompositionConfig,
  LibraryElement,
  ParsedJsxElement,
  ProjectAsset,
} from '../types/studio';

interface VisualInspectorProps {
  composition: CompositionConfig;
  selectedElement: ParsedJsxElement | null;
  libraryElements: LibraryElement[];
  assets?: ProjectAsset[];
  captionCount?: number;
  hasGeminiKey?: boolean;
  hasPiperTts?: boolean;
  onConvertCaptionsToAudio?: (options?: {
    captionElementIndex?: number;
    ttsProvider?: 'gemini' | 'piper';
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    lengthScale?: number;
  }) => Promise<void>;
  onUpdateCompositionMeta: (patch: Partial<CompositionConfig>) => void;
  onUpdateElementProp: (
    elementIndex: number,
    propName: string,
    value: string | number | boolean
  ) => void;
  onUpdateSequenceTiming: (
    elementIndex: number,
    from: number,
    durationInFrames: number
  ) => void;
  onOpenLibraryInsert: () => void;
  onPromoteSelected: (element: ParsedJsxElement) => void;
  onRemoveElement: (elementIndex: number) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const AUDIO_BUILTIN_SCHEMA: LibraryElement = {
  id: 'builtin-audio',
  name: 'Pista de Audio',
  importName: 'Audio',
  family: 'Audio & Captions',
  version: '1.0.0',
  description: 'Pista de audio sincronizada deterministamente por frame.',
  tags: ['audio'],
  compatibleResolutions: ['16:9', '9:16', '1:1'],
  defaults: {
    src: '',
    volume: 1,
    startFrom: 0,
    playbackRate: 1,
    muted: false,
    role: 'narration',
    ducking: true,
    duckVolume: 0.22,
  },
  schemaFields: [
    { key: 'src', label: 'Archivo / URL de audio', group: 'Contenido', type: 'string', defaultValue: '' },
    { key: 'role', label: 'Rol de pista', group: 'Contenido', type: 'select', options: ['narration', 'music'], defaultValue: 'narration' },
    { key: 'volume', label: 'Volumen', group: 'Efectos', type: 'number', defaultValue: 1, min: 0, max: 1, step: 0.05 },
    { key: 'ducking', label: 'Auto-ducking (música)', group: 'Efectos', type: 'boolean', defaultValue: true },
    { key: 'duckVolume', label: 'Nivel durante voz', group: 'Efectos', type: 'number', defaultValue: 0.22, min: 0.05, max: 1, step: 0.05 },
    { key: 'startFrom', label: 'Desfase inicial (frames)', group: 'Tiempo', type: 'number', defaultValue: 0, min: 0, max: 900, step: 5 },
    { key: 'playbackRate', label: 'Velocidad', group: 'Animación', type: 'number', defaultValue: 1, min: 0.5, max: 2, step: 0.1 },
    { key: 'muted', label: 'Silenciado', group: 'Efectos', type: 'boolean', defaultValue: false },
  ],
  code: '',
  readme: '',
  updatedAt: '2026-12-01',
};

export const VisualInspector: React.FC<VisualInspectorProps> = ({
  composition,
  selectedElement,
  libraryElements,
  assets = [],
  captionCount = 0,
  hasGeminiKey = false,
  hasPiperTts = false,
  onConvertCaptionsToAudio,
  onUpdateCompositionMeta,
  onUpdateElementProp,
  onUpdateSequenceTiming,
  onOpenLibraryInsert,
  onPromoteSelected,
  onRemoveElement,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [ttsProvider, setTtsProvider] = useState<'gemini' | 'piper'>(
    hasPiperTts || !hasGeminiKey ? 'piper' : 'gemini'
  );
  const [lengthScale, setLengthScale] = useState(1.0);
  const [convertingTts, setConvertingTts] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  useEffect(() => {
    setTtsProvider(hasPiperTts || !hasGeminiKey ? 'piper' : 'gemini');
  }, [hasPiperTts, hasGeminiKey]);

  const handleConvertCaption = async (all: boolean) => {
    if (!selectedElement || !onConvertCaptionsToAudio || convertingTts) return;
    setConvertingTts(true);
    setTtsError(null);
    try {
      await onConvertCaptionsToAudio({
        captionElementIndex: all ? undefined : selectedElement.index,
        ttsProvider,
        lengthScale,
      });
    } catch (err) {
      const raw =
        err instanceof Error
          ? err.message
          : 'Error sintetizando subtítulo a audio.';
      let formatted = raw;
      if (raw.trim().startsWith('{')) {
        try {
          const p = JSON.parse(raw) as { error?: { message?: string }; message?: string };
          formatted = p?.error?.message || p?.message || raw;
        } catch {
          // ignore
        }
      }
      setTtsError(formatted);
    } finally {
      setConvertingTts(false);
    }
  };

  const schemaDef = selectedElement
    ? selectedElement.componentName === 'Audio'
      ? AUDIO_BUILTIN_SCHEMA
      : libraryElements.find(
          (el) => el.importName === selectedElement.componentName
        )
    : undefined;

  return (
    <aside
      aria-label="Inspector visual de propiedades"
      data-tour="studio-inspector"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className={
        isCollapsed
          ? 'hidden'
          : 'w-76 shrink-0 border-l border-slate-800/90 bg-[#0D131F] flex flex-col min-h-0'
      }
    >
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-200 truncate">
            {selectedElement
              ? selectedElement.componentName
              : 'Propiedades de composición'}
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLibraryInsert}
            className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Insertar</span>
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Ocultar inspector visual"
              title="Ocultar inspector"
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {!selectedElement ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              Selecciona un elemento en el explorador o timeline para editar sus props directamente en TSX, o ajusta la configuración general de la composición.
            </p>

            <div>
              <label htmlFor="comp-name" className="block text-xs text-slate-400 mb-1">
                Nombre de composición
              </label>
              <input
                id="comp-name"
                type="text"
                value={composition.name}
                onChange={(e) =>
                  onUpdateCompositionMeta({ name: e.target.value })
                }
                className="w-full px-3 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="comp-width" className="block text-xs text-slate-400 mb-1">
                  Ancho (px)
                </label>
                <input
                  id="comp-width"
                  type="number"
                  min={320}
                  max={3840}
                  value={composition.width}
                  onChange={(e) =>
                    onUpdateCompositionMeta({
                      width: Math.max(320, Number(e.target.value) || 1920),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="comp-height" className="block text-xs text-slate-400 mb-1">
                  Alto (px)
                </label>
                <input
                  id="comp-height"
                  type="number"
                  min={320}
                  max={3840}
                  value={composition.height}
                  onChange={(e) =>
                    onUpdateCompositionMeta({
                      height: Math.max(320, Number(e.target.value) || 1080),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="comp-fps" className="block text-xs text-slate-400 mb-1">
                  FPS
                </label>
                <select
                  id="comp-fps"
                  value={composition.fps}
                  onChange={(e) =>
                    onUpdateCompositionMeta({ fps: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                >
                  <option value={24}>24</option>
                  <option value={30}>30</option>
                  <option value={60}>60</option>
                </select>
              </div>
              <div>
                <label htmlFor="comp-duration" className="block text-xs text-slate-400 mb-1">
                  Fotogramas
                </label>
                <input
                  id="comp-duration"
                  type="number"
                  min={30}
                  max={18000}
                  value={composition.durationInFrames}
                  onChange={(e) =>
                    onUpdateCompositionMeta({
                      durationInFrames: Math.max(
                        30,
                        Number(e.target.value) || 180
                      ),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="comp-bg" className="block text-xs text-slate-400 mb-1">
                Fondo de composición
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="comp-bg"
                  type="color"
                  value={composition.backgroundColor}
                  onChange={(e) =>
                    onUpdateCompositionMeta({ backgroundColor: e.target.value })
                  }
                  className="w-9 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-300">
                  {composition.backgroundColor}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Timing controls */}
            <div className="space-y-3 pb-4 border-b border-slate-800/80">
              <div className="text-xs font-semibold text-slate-300">
                Tiempo en secuencia
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="seq-from" className="block text-xs text-slate-400 mb-1">
                    Inicio (frame)
                  </label>
                  <input
                    id="seq-from"
                    type="number"
                    min={0}
                    max={composition.durationInFrames - 1}
                    value={selectedElement.from}
                    onChange={(e) =>
                      onUpdateSequenceTiming(
                        selectedElement.index,
                        Number(e.target.value) || 0,
                        selectedElement.durationInFrames
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="seq-dur" className="block text-xs text-slate-400 mb-1">
                    Duración (frames)
                  </label>
                  <input
                    id="seq-dur"
                    type="number"
                    min={1}
                    max={composition.durationInFrames}
                    value={selectedElement.durationInFrames}
                    onChange={(e) =>
                      onUpdateSequenceTiming(
                        selectedElement.index,
                        selectedElement.from,
                        Math.max(1, Number(e.target.value) || 30)
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Typed schema fields from Shared Library */}
            {schemaDef ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">
                    Props tipadas
                  </span>
                  <span className="text-slate-500 font-mono">
                    v{schemaDef.version}
                  </span>
                </div>
                {schemaDef.schemaFields.map((field) => {
                  const val =
                    selectedElement.props[field.key] ?? field.defaultValue;
                  const inputId = `prop-${selectedElement.index}-${field.key}`;
                  return (
                    <div key={field.key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={inputId}
                          className="text-xs text-slate-300"
                        >
                          {field.label}
                        </label>
                        <span className="text-[11px] text-slate-500">
                          {field.group}
                        </span>
                      </div>

                      {field.type === 'string' && (
                        <div className="space-y-1.5">
                          <input
                            id={inputId}
                            type="text"
                            value={String(val)}
                            onChange={(e) =>
                              onUpdateElementProp(
                                selectedElement.index,
                                field.key,
                                e.target.value
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                          />
                          {selectedElement.componentName === 'Avatar3D' &&
                            field.key === 'src' && (
                              <select
                                aria-label="Elegir modelo GLB del proyecto"
                                value={String(val)}
                                onChange={(e) =>
                                  onUpdateElementProp(
                                    selectedElement.index,
                                    'src',
                                    e.target.value
                                  )
                                }
                                className="w-full px-2 py-1 text-[11px] bg-[#121826] border border-slate-700 rounded text-cyan-200"
                              >
                                <option value="">
                                  Avatar procedural 3D (integrado)
                                </option>
                                {assets
                                  .filter((a) => a.type === 'model3d')
                                  .map((a) => (
                                    <option key={a.id} value={a.url}>
                                      GLB: {a.name}
                                    </option>
                                  ))}
                              </select>
                            )}
                          {((selectedElement.componentName === 'Avatar3D' &&
                            field.key === 'audioSrc') ||
                            (selectedElement.componentName === 'Audio' &&
                              field.key === 'src')) &&
                            assets.some((a) => a.type === 'audio') && (
                              <select
                                aria-label="Elegir audio del proyecto"
                                value={String(val)}
                                onChange={(e) =>
                                  onUpdateElementProp(
                                    selectedElement.index,
                                    field.key,
                                    e.target.value
                                  )
                                }
                                className="w-full px-2 py-1 text-[11px] bg-[#121826] border border-slate-700 rounded text-emerald-200"
                              >
                                <option value="">
                                  {selectedElement.componentName === 'Avatar3D'
                                    ? 'Sin pista (habla cadencial automática)'
                                    : 'Selecciona archivo de audio...'}
                                </option>
                                {assets
                                  .filter((a) => a.type === 'audio')
                                  .map((a) => (
                                    <option key={a.id} value={a.url}>
                                      Audio: {a.name}
                                    </option>
                                  ))}
                              </select>
                            )}
                        </div>
                      )}

                      {field.type === 'number' && (
                        <div className="flex items-center gap-2">
                          <input
                            id={inputId}
                            type="range"
                            min={field.min ?? 0}
                            max={field.max ?? 200}
                            step={field.step ?? 1}
                            value={Number(val)}
                            onChange={(e) =>
                              onUpdateElementProp(
                                selectedElement.index,
                                field.key,
                                Number(e.target.value)
                              )
                            }
                            className="flex-1 accent-blue-500"
                          />
                          <span className="w-12 text-right text-xs font-mono tabular-nums text-slate-300">
                            {Number(val)}
                          </span>
                        </div>
                      )}

                      {field.type === 'color' && (
                        <div className="flex items-center gap-2">
                          <input
                            id={inputId}
                            type="color"
                            value={String(val)}
                            onChange={(e) =>
                              onUpdateElementProp(
                                selectedElement.index,
                                field.key,
                                e.target.value
                              )
                            }
                            className="w-8 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                          <input
                            type="text"
                            aria-label={`${field.label} código hexadecimal`}
                            value={String(val)}
                            onChange={(e) =>
                              onUpdateElementProp(
                                selectedElement.index,
                                field.key,
                                e.target.value
                              )
                            }
                            className="flex-1 px-2 py-1 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded text-slate-200"
                          />
                        </div>
                      )}

                      {field.type === 'select' && (
                        <select
                          id={inputId}
                          value={String(val)}
                          onChange={(e) =>
                            onUpdateElementProp(
                              selectedElement.index,
                              field.key,
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                        >
                          {(field.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      )}

                      {field.type === 'boolean' && (
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              onUpdateElementProp(
                                selectedElement.index,
                                field.key,
                                e.target.checked
                              )
                            }
                            className="rounded border-slate-600 accent-blue-500"
                          />
                          <span>{Boolean(val) ? 'Activado' : 'Desactivado'}</span>
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-300">
                  Atributos JSX detectados
                </div>
                {Object.entries(selectedElement.props).map(([k, v]) => (
                  <div key={k}>
                    <label
                      htmlFor={`raw-${k}`}
                      className="block text-xs text-slate-400 mb-1"
                    >
                      {k}
                    </label>
                    <input
                      id={`raw-${k}`}
                      type="text"
                      value={String(v)}
                      onChange={(e) =>
                        onUpdateElementProp(
                          selectedElement.index,
                          k,
                          typeof v === 'number' && !Number.isNaN(Number(e.target.value))
                            ? Number(e.target.value)
                            : e.target.value
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded text-slate-100"
                    />
                  </div>
                ))}
              </div>
            )}

            {selectedElement.componentName === 'KineticCaptions' &&
              onConvertCaptionsToAudio && (
                <div className="p-3 rounded-lg bg-emerald-950/25 border border-emerald-800/50 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                      <AudioWaveform className="w-3.5 h-3.5" />
                      <span>Convertir subtítulo a voz</span>
                    </span>
                  </div>

                  <div className="space-y-2">
                    <select
                      aria-label="Motor de voz para subtítulo"
                      value={ttsProvider}
                      onChange={(e) =>
                        setTtsProvider(e.target.value as 'gemini' | 'piper')
                      }
                      className="w-full px-2 py-1.5 text-[11px] bg-[#0B0F17] border border-slate-700 rounded text-slate-100"
                    >
                      <option value="piper">
                        Piper Local ONNX {hasPiperTts ? '(conectado)' : '(sin PIPER_TTS_URL)'}
                      </option>
                      <option value="gemini">
                        Gemini TTS {hasGeminiKey ? '' : '(requiere API key)'}
                      </option>
                    </select>

                    {ttsProvider === 'piper' && (
                      <div className="flex items-center gap-2 text-[11px] text-slate-300">
                        <span>Ritmo</span>
                        <input
                          type="range"
                          min={0.7}
                          max={1.5}
                          step={0.05}
                          value={lengthScale}
                          onChange={(e) =>
                            setLengthScale(Number(e.target.value))
                          }
                          className="flex-1 accent-emerald-500"
                        />
                        <span className="font-mono text-emerald-300 tabular-nums">
                          {lengthScale.toFixed(2)}x
                        </span>
                      </div>
                    )}
                  </div>

                  {ttsError && (
                    <div className="p-2 rounded bg-red-950/60 border border-red-800/70 text-[11px] text-red-200 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{ttsError}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={
                        convertingTts ||
                        !String(selectedElement.props.transcript ?? '').trim()
                      }
                      onClick={() => void handleConvertCaption(false)}
                      className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md disabled:opacity-50"
                    >
                      {convertingTts
                        ? 'Sintetizando...'
                        : 'Generar audio de este subtítulo'}
                    </button>
                    {captionCount > 1 && (
                      <button
                        type="button"
                        disabled={convertingTts}
                        onClick={() => void handleConvertCaption(true)}
                        className="w-full px-3 py-1.5 text-[11px] font-medium text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/60 rounded-md disabled:opacity-50"
                      >
                        Convertir todos los subtítulos ({captionCount})
                      </button>
                    )}
                  </div>
                </div>
              )}

            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <button
                type="button"
                onClick={() => onPromoteSelected(selectedElement)}
                className="w-full px-3 py-2 text-xs font-medium text-slate-200 bg-[#161E2E] hover:bg-slate-800 border border-slate-700 rounded-lg flex items-center justify-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>Promover variante a biblioteca</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveElement(selectedElement.index)}
                className="w-full px-3 py-2 text-xs font-medium text-red-300 bg-red-950/30 hover:bg-red-950/60 border border-red-900/60 rounded-lg flex items-center justify-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar nodo de escena</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
