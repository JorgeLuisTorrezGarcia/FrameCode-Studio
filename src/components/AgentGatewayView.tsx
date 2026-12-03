import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  Check,
  FileText,
  Mic,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { extractCuesFromTsx } from '../engine/subtitles';
import type {
  CompositionConfig,
  ProjectAsset,
  StudioProject,
  TsxValidationResult,
  UnifiedGenerationResult,
} from '../types/studio';

function formatAgentError(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string };
        message?: string;
      };
      if (parsed?.error?.message) {
        return parsed.error.code
          ? `Error de Gemini API (${parsed.error.code}): ${parsed.error.message}`
          : parsed.error.message;
      }
      if (parsed?.message) return parsed.message;
    } catch {
      // Keep original text if not JSON
    }
  }
  return trimmed;
}

interface AgentGatewayViewProps {
  projectId: string;
  composition: CompositionConfig;
  hasGeminiKey: boolean;
  hasPiperTts: boolean;
  onConvertCaptionsToAudio?: (options?: {
    ttsProvider?: 'gemini' | 'piper';
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voiceStyle?: string;
    lengthScale?: number;
    returnToStudio?: boolean;
  }) => Promise<void>;
  onProjectUpdated: (project: StudioProject) => void;
  onInsertGeneratedAudio: (
    project: StudioProject,
    asset: ProjectAsset
  ) => Promise<void>;
  onApplyApprovedTsx: (tsxCode: string) => Promise<void>;
  onApplyApprovedUnified: (payload: {
    tsxCode: string;
    durationInFrames: number;
    assets: ProjectAsset[];
  }) => Promise<void>;
}

export const AgentGatewayView: React.FC<AgentGatewayViewProps> = ({
  projectId,
  composition,
  hasGeminiKey,
  hasPiperTts,
  onConvertCaptionsToAudio,
  onProjectUpdated,
  onInsertGeneratedAudio,
  onApplyApprovedTsx,
  onApplyApprovedUnified,
}) => {
  const [mode, setMode] = useState<'unified' | 'tts' | 'tsx' | 'storyboard'>(
    !hasGeminiKey && hasPiperTts ? 'tts' : 'unified'
  );
  const [prompt, setPrompt] = useState('');
  const [durationSec, setDurationSec] = useState(12);
  const [useCase, setUseCase] = useState('Demostración de software');
  const [ttsProvider, setTtsProvider] = useState<'gemini' | 'piper'>(
    hasPiperTts || !hasGeminiKey ? 'piper' : 'gemini'
  );

  useEffect(() => {
    if (hasPiperTts && !hasGeminiKey) {
      setTtsProvider('piper');
      setMode('tts');
    }
  }, [hasPiperTts, hasGeminiKey]);

  const captionCues = useMemo(
    () => extractCuesFromTsx(composition.tsxCode, composition.fps),
    [composition.tsxCode, composition.fps]
  );
  const [voiceName, setVoiceName] = useState<
    'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'
  >('Kore');
  const [voiceStyle, setVoiceStyle] = useState(
    'Clara, cercana y profesional en español'
  );
  const [lengthScale, setLengthScale] = useState(1.0);
  const [ttsFilename, setTtsFilename] = useState('locucion-guion');
  const [generateTts, setGenerateTts] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [unifiedResult, setUnifiedResult] =
    useState<UnifiedGenerationResult | null>(null);

  const [standaloneTtsResult, setStandaloneTtsResult] = useState<{
    asset: ProjectAsset;
    project: StudioProject;
  } | null>(null);

  const [generatedResult, setGeneratedResult] = useState<{
    tsxCode: string;
    summary: string;
    validation: TsxValidationResult;
  } | null>(null);

  const [storyboard, setStoryboard] = useState<{
    title: string;
    scenes: Array<{
      order: number;
      name: string;
      durationSec: number;
      recommendedElement: string;
      narration: string;
      visualNote: string;
    }>;
  } | null>(null);

  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const handleGenerateUnified = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 4) {
      setError('Describe brevemente el video y lo que quieres narrar.');
      return;
    }
    setLoading(true);
    setError(null);
    setAppliedNotice(null);
    try {
      const res = await fetch('/api/agent/generate-unified', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          prompt: prompt.trim(),
          compositionName: composition.name,
          width: composition.width,
          height: composition.height,
          fps: composition.fps,
          targetDurationSec: durationSec,
          ttsProvider,
          voiceName,
          voiceStyle: voiceStyle.trim(),
          lengthScale,
          generateTts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || 'Error generando TSX + Guion + Voz TTS.'
        );
      }
      setUnifiedResult(data as UnifiedGenerationResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateStandaloneTts = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 2) {
      setError('Escribe el guion que deseas convertir a voz WAV.');
      return;
    }
    if (ttsProvider === 'piper' && trimmed.length > 2000) {
      setError(
        'El servicio Piper local admite un máximo de 2,000 caracteres por petición.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setAppliedNotice(null);
    try {
      const res = await fetch('/api/agent/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          text: trimmed,
          filename: ttsFilename.trim() || undefined,
          ttsProvider,
          voiceName,
          voiceStyle: voiceStyle.trim() || undefined,
          lengthScale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error sintetizando audio TTS.');
      }
      const result = {
        asset: data.asset as ProjectAsset,
        project: data.project as StudioProject,
      };
      setStandaloneTtsResult(result);
      onProjectUpdated(result.project);
      setAppliedNotice(
        `Audio "${result.asset.name}" guardado en los recursos del proyecto.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setLoading(false);
    }
  };

  const handleConvertAllCaptions = async () => {
    if (!onConvertCaptionsToAudio || captionCues.length === 0) return;
    setLoading(true);
    setError(null);
    setAppliedNotice(null);
    try {
      await onConvertCaptionsToAudio({
        ttsProvider,
        voiceName,
        voiceStyle: voiceStyle.trim() || undefined,
        lengthScale,
        returnToStudio: true,
      });
      setAppliedNotice(
        `${captionCues.length} bloque(s) de KineticCaptions convertidos a audio e insertados en Timeline.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error convirtiendo subtítulos KineticCaptions a audio.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateTsx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 4) {
      setError('Describe brevemente las escenas que deseas generar.');
      return;
    }
    setLoading(true);
    setError(null);
    setAppliedNotice(null);
    try {
      const res = await fetch('/api/agent/generate-tsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          compositionName: composition.name,
          width: composition.width,
          height: composition.height,
          fps: composition.fps,
          durationInFrames: composition.durationInFrames,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error generando código TSX.');
      }
      setGeneratedResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateStoryboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 3) {
      setError('Indica el tema principal del video.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/agent/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: prompt.trim(),
          durationSec,
          useCase,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error generando guion.');
      }
      setStoryboard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveAndApply = async () => {
    if (!generatedResult?.tsxCode) return;
    await onApplyApprovedTsx(generatedResult.tsxCode);
    setAppliedNotice(
      'Código aprobado e insertado en la composición activa. Puedes editarlo en Studio.'
    );
  };

  const handleApproveAndApplyUnified = async () => {
    if (!unifiedResult?.tsxCode) return;
    const assets = unifiedResult.scenes
      .map((s) => s.audioAsset)
      .filter((a): a is ProjectAsset => Boolean(a));
    await onApplyApprovedUnified({
      tsxCode: unifiedResult.tsxCode,
      durationInFrames: unifiedResult.adjustedDurationInFrames,
      assets,
    });
    setAppliedNotice(
      'Composición TSX, audios TTS y duración ajustada aplicados al proyecto.'
    );
  };

  const renderTtsEngineControls = (prefix: string) => (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div>
        <label
          htmlFor={`${prefix}-provider`}
          className="block text-xs text-slate-400 mb-1"
        >
          Motor de Voz TTS
        </label>
        <select
          id={`${prefix}-provider`}
          value={ttsProvider}
          onChange={(e) =>
            setTtsProvider(e.target.value as 'gemini' | 'piper')
          }
          className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
        >
          <option value="gemini">
            Gemini TTS {hasGeminiKey ? '' : '(requiere GEMINI_API_KEY)'}
          </option>
          <option value="piper">
            Piper Local ONNX {hasPiperTts ? '(conectado)' : '(requiere PIPER_TTS_URL)'}
          </option>
        </select>
      </div>

      {ttsProvider === 'gemini' ? (
        <>
          <div>
            <label
              htmlFor={`${prefix}-voice`}
              className="block text-xs text-slate-400 mb-1"
            >
              Voz TTS (Gemini)
            </label>
            <select
              id={`${prefix}-voice`}
              value={voiceName}
              onChange={(e) =>
                setVoiceName(
                  e.target.value as
                    | 'Kore'
                    | 'Puck'
                    | 'Charon'
                    | 'Fenrir'
                    | 'Zephyr'
                )
              }
              className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
            >
              <option value="Kore">Kore (Equilibrada)</option>
              <option value="Puck">Puck (Dinámica)</option>
              <option value="Charon">Charon (Profunda)</option>
              <option value="Fenrir">Fenrir (Firme)</option>
              <option value="Zephyr">Zephyr (Cálida)</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${prefix}-style`}
              className="block text-xs text-slate-400 mb-1"
            >
              Estilo de locución
            </label>
            <input
              id={`${prefix}-style`}
              type="text"
              value={voiceStyle}
              onChange={(e) => setVoiceStyle(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
        </>
      ) : (
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <label htmlFor={`${prefix}-length-scale`}>
              Ritmo Piper (<span className="font-mono">length_scale</span>)
            </label>
            <span className="font-mono text-emerald-300 tabular-nums">
              {lengthScale.toFixed(2)}x{' '}
              {lengthScale < 0.95
                ? '(más rápido)'
                : lengthScale > 1.05
                  ? '(más pausado)'
                  : '(normal)'}
            </span>
          </div>
          <input
            id={`${prefix}-length-scale`}
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={lengthScale}
            onChange={(e) => setLengthScale(Number(e.target.value))}
            className="w-full accent-emerald-500 mt-1.5"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0F17] p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">
              Asistencia IA · Código TSX, Guion y Voz TTS
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Genera composiciones con{' '}
              <span className="font-mono text-slate-300">@framecode/elements</span>,
              sintetiza locuciones con Gemini TTS o Piper Local (ONNX) y ajusta
              automáticamente los fotogramas con{' '}
              <span className="font-mono text-slate-300">ffprobe</span>.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#121826] border border-slate-800 rounded-lg shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setMode('unified');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'unified'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>TSX + Guion + Voz TTS</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('tts');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'tts'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <AudioWaveform className="w-3.5 h-3.5" />
              <span>Solo Voz TTS (WAV)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('tsx');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'tsx'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Solo TSX</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('storyboard');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'storyboard'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Guion y Escenas</span>
            </button>
          </div>
        </div>

        {!hasGeminiKey && !hasPiperTts && (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-800/60 text-xs text-amber-200">
            El servidor no detectó <span className="font-mono">GEMINI_API_KEY</span> ni{' '}
            <span className="font-mono">PIPER_TTS_URL</span>. El estudio local (subida multimedia con ffprobe, modelos 3D .glb, edición visual, TSX y reproducción de &lt;Audio&gt;) funciona completo; para generar voz o TSX automático configura al menos uno de los dos motores en el entorno.
          </div>
        )}

        {!hasGeminiKey && hasPiperTts && (
          <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-200">
            Servidor local <strong>Piper TTS (ONNX)</strong> conectado vía{' '}
            <span className="font-mono">PIPER_TTS_URL</span>. Puedes sintetizar guiones a WAV sin límites en <strong>Solo Voz TTS (WAV)</strong> sin API key de Gemini.
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-950/50 border border-red-800 text-xs text-red-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formatAgentError(error)}</span>
          </div>
        )}

        {appliedNotice && (
          <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-800 text-xs text-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{appliedNotice}</span>
          </div>
        )}

        <form
          onSubmit={
            mode === 'unified'
              ? handleGenerateUnified
              : mode === 'tts'
                ? handleGenerateStandaloneTts
                : mode === 'tsx'
                  ? handleGenerateTsx
                  : handleGenerateStoryboard
          }
          className="bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="agent-prompt"
                className="block text-xs font-medium text-slate-300"
              >
                {mode === 'unified'
                  ? `Idea del video para "${composition.name}" (${composition.width}×${composition.height}, ${composition.fps} FPS) — generará guion, TSX determinista y audio TTS`
                  : mode === 'tts'
                    ? `Guion exacto a sintetizar como archivo WAV para "${composition.name}"`
                    : mode === 'tsx'
                      ? `Describe la composición para "${composition.name}" (${composition.width}×${composition.height}, ${composition.durationInFrames} fotogramas)`
                      : 'Tema y objetivo del video'}
              </label>
              {mode === 'tts' && (
                <div className="flex items-center gap-3">
                  {captionCues.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPrompt(captionCues.map((c) => c.text).join(' '))
                      }
                      className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-2"
                    >
                      Importar texto de KineticCaptions ({captionCues.length})
                    </button>
                  )}
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {prompt.length} / {ttsProvider === 'piper' ? 2000 : 4000} car.
                  </span>
                </div>
              )}
            </div>
            <textarea
              id="agent-prompt"
              rows={mode === 'tts' ? 4 : 3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'unified'
                  ? 'Ej. Presentación de 3 escenas sobre nuestro sistema de monitoreo urbano: introducción de marca, métricas clave de puntualidad y llamado a la acción.'
                  : mode === 'tts'
                    ? 'Ej. ¿No sabés qué micro tomar? ¡Preguntale a Simu como si estuvieras hablando con un amigo!'
                    : mode === 'tsx'
                      ? 'Ej. Intro para SIMU con fondo de retícula, título cinético verde esmeralda y mockup de navegador mostrando 142 buses.'
                      : 'Ej. Explicación visual de cómo funciona el algoritmo de descenso de gradiente en 3 escenas.'
              }
              className="w-full p-3 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {mode === 'unified' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="uni-dur"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Duración objetivo (segundos)
                  </label>
                  <input
                    id="uni-dur"
                    type="number"
                    min={4}
                    max={180}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value) || 12)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={generateTts}
                      onChange={(e) => setGenerateTts(e.target.checked)}
                      className="rounded border-slate-600 accent-emerald-500"
                    />
                    <span>
                      Sintetizar audio TTS por escena y reajustar fotogramas automáticamente con ffprobe
                    </span>
                  </label>
                </div>
              </div>

              {generateTts && renderTtsEngineControls('uni')}
            </div>
          )}

          {mode === 'tts' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="tts-filename"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Nombre del archivo WAV (en public/)
                </label>
                <input
                  id="tts-filename"
                  type="text"
                  value={ttsFilename}
                  onChange={(e) => setTtsFilename(e.target.value)}
                  placeholder="locucion-simu"
                  className="w-full sm:w-72 px-3 py-2 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                />
              </div>

              {renderTtsEngineControls('solo-tts')}
            </div>
          )}

          {mode === 'storyboard' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sb-dur"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Duración estimada (segundos)
                </label>
                <input
                  id="sb-dur"
                  type="number"
                  min={5}
                  max={180}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="sb-case"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Caso de uso
                </label>
                <select
                  id="sb-case"
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                >
                  <option value="Demostración de software">
                    Demostración de software
                  </option>
                  <option value="Educación técnica">Educación técnica</option>
                  <option value="Redes sociales">Redes sociales</option>
                  <option value="Publicidad de producto">
                    Publicidad de producto
                  </option>
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 ${
                mode === 'unified' || mode === 'tts'
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              {loading
                ? mode === 'unified'
                  ? 'Generando TSX, guion y locución TTS...'
                  : mode === 'tts'
                    ? 'Sintetizando audio WAV...'
                    : 'Generando propuesta...'
                : mode === 'unified'
                  ? 'Generar TSX + Guion + Audio TTS'
                  : mode === 'tts'
                    ? 'Sintetizar audio WAV'
                    : mode === 'tsx'
                      ? 'Proponer código TSX'
                      : 'Planificar escenas'}
            </button>
          </div>
        </form>

        {mode === 'tts' && captionCues.length > 0 && onConvertCaptionsToAudio && (
          <div className="bg-[#121826] border border-emerald-800/50 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                  <AudioWaveform className="w-4 h-4" />
                  <span>
                    Subtítulos &lt;KineticCaptions&gt; → Audio en Timeline ({captionCues.length} bloques)
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Sintetiza cada bloque de <span className="font-mono text-slate-300">&lt;KineticCaptions&gt;</span> de “{composition.name}” en un archivo <span className="font-mono text-slate-300">.wav</span> separado usando {ttsProvider === 'piper' ? 'Piper Local ONNX' : `Gemini (${voiceName})`}, lo guarda en <span className="font-mono text-slate-300">public/</span>, inserta cada pista <span className="font-mono text-slate-300">&lt;Audio&gt;</span> sincronizada y vincula los <span className="font-mono text-slate-300">&lt;Avatar3D&gt;</span>.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleConvertAllCaptions()}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {loading
                  ? 'Sintetizando subtítulos...'
                  : `Convertir ${captionCues.length} subtítulos a Timeline`}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {captionCues.map((cue) => (
                <div
                  key={cue.index}
                  className="px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs flex items-start justify-between gap-2"
                >
                  <span className="text-slate-200 line-clamp-2">
                    <span className="font-mono text-emerald-400 mr-1.5">
                      #{cue.index}
                    </span>
                    “{cue.text}”
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                    {cue.startSec.toFixed(1)}s–{cue.endSec.toFixed(1)}s
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'tts' && standaloneTtsResult && (
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  {standaloneTtsResult.asset.name}
                </h2>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  {standaloneTtsResult.asset.note ?? 'Audio WAV generado'} ·{' '}
                  {standaloneTtsResult.asset.sampleRate
                    ? `${standaloneTtsResult.asset.sampleRate} Hz · `
                    : ''}
                  {(standaloneTtsResult.asset.sizeBytes
                    ? standaloneTtsResult.asset.sizeBytes / 1024
                    : 0
                  ).toFixed(1)}{' '}
                  KB
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  void onInsertGeneratedAudio(
                    standaloneTtsResult.project,
                    standaloneTtsResult.asset
                  )
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg whitespace-nowrap shrink-0"
              >
                Insertar &lt;Audio&gt; en composición y abrir Studio
              </button>
            </div>

            <audio
              controls
              src={standaloneTtsResult.asset.url}
              className="w-full h-9"
            />
          </div>
        )}

        {mode === 'unified' && unifiedResult && (
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  {unifiedResult.scriptTitle}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {unifiedResult.summary}
                </p>
                <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded bg-emerald-950/50 border border-emerald-800/60 text-[11px] font-mono text-emerald-300">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    Duración sincronizada: {unifiedResult.initialDurationInFrames}f estimados →{' '}
                    {unifiedResult.adjustedDurationInFrames}f reales (
                    {(unifiedResult.adjustedDurationInFrames / unifiedResult.fps).toFixed(1)}s @{' '}
                    {unifiedResult.fps} FPS)
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!unifiedResult.validation?.valid}
                onClick={handleApproveAndApplyUnified}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Aprobar e insertar en composición
              </button>
            </div>

            {unifiedResult.ttsError && (
              <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-800/70 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Aviso durante la síntesis TTS: {unifiedResult.ttsError}
                </span>
              </div>
            )}

            {!unifiedResult.validation?.valid && (
              <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
                {unifiedResult.validation.errors.join(' ')}
              </div>
            )}

            <div className="space-y-3">
              {unifiedResult.scenes.map((scene) => (
                <div
                  key={scene.order}
                  className="p-4 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">
                      {String(scene.order).padStart(2, '0')}. {scene.name}
                    </span>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {scene.fromFrame}f → {scene.fromFrame + scene.durationInFrames}f (
                      {scene.durationInFrames}f
                      {scene.measuredDurationSec
                        ? ` · voz ${scene.measuredDurationSec.toFixed(2)}s`
                        : ` · est ${scene.estimatedDurationSec}s`}
                      )
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    “{scene.narration}”
                  </p>
                  <p className="text-[11px] text-slate-500">{scene.visualNote}</p>
                  {scene.audioUrl && (
                    <audio
                      controls
                      src={scene.audioUrl}
                      className="w-full h-8 mt-1"
                    />
                  )}
                </div>
              ))}
            </div>

            <pre className="p-4 text-xs font-mono bg-[#080B12] border border-slate-800 rounded-lg text-slate-200 overflow-x-auto max-h-80">
              {unifiedResult.tsxCode}
            </pre>
          </div>
        )}

        {mode === 'tsx' && generatedResult && (
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Propuesta generada (pendiente de revisión)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {generatedResult.summary}
                </p>
              </div>

              <button
                type="button"
                disabled={!generatedResult.validation?.valid}
                onClick={handleApproveAndApply}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Aprobar e insertar en composición
              </button>
            </div>

            {!generatedResult.validation?.valid && (
              <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
                {generatedResult.validation.errors.join(' ')}
              </div>
            )}

            <pre className="p-4 text-xs font-mono bg-[#080B12] border border-slate-800 rounded-lg text-slate-200 overflow-x-auto max-h-80">
              {generatedResult.tsxCode}
            </pre>
          </div>
        )}

        {mode === 'storyboard' && storyboard && (
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              {storyboard.title}
            </h2>
            <div className="space-y-3">
              {storyboard.scenes.map((scene) => (
                <div
                  key={scene.order}
                  className="p-4 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      0{scene.order}. {scene.name}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {scene.durationSec}s · {scene.recommendedElement}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{scene.narration}</p>
                  <p className="text-[11px] text-slate-500">
                    {scene.visualNote}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
