import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  FolderGit2,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { runLabExperiment } from './labValidators';
import { SEED_LAB_EXPERIMENTS } from './seedLabExperiments';
import type {
  LabExperiment,
  LabPhase,
  LabStatus,
  LibraryElement,
  StudioProject,
} from '../src/types/studio';

interface LaboratoryViewProps {
  activeProject: StudioProject;
  usageMap: Record<string, string[]>;
  libraryElements?: LibraryElement[];
}

const PHASES: Array<'Todas' | LabPhase> = [
  'Todas',
  'Fundamentos',
  'Motion',
  'Especialización',
  'Integración',
];

const PHASE_STYLES: Record<LabPhase, string> = {
  Fundamentos: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  Motion: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
  Especialización: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  Integración: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
};

export const LaboratoryView: React.FC<LaboratoryViewProps> = ({
  activeProject,
  usageMap,
  libraryElements = [],
}) => {
  const [experiments, setExperiments] =
    useState<LabExperiment[]>(SEED_LAB_EXPERIMENTS);
  const [envPath, setEnvPath] = useState('laboratory/experiments.json');
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('LAB-01');
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | LabPhase>('Todas');
  const [statusFilter, setStatusFilter] = useState<'all' | LabStatus>('all');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/lab/experiments');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data.experiments)) {
            setExperiments(data.experiments);
            if (typeof data.environmentPath === 'string') {
              setEnvPath(data.environmentPath);
            }
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedExperiment = useMemo(
    () =>
      experiments.find((item) => item.id === selectedId) ?? experiments[0] ?? null,
    [experiments, selectedId]
  );

  useEffect(() => {
    setNotesDraft(selectedExperiment?.notes ?? '');
  }, [selectedExperiment?.id, selectedExperiment?.notes]);

  const compileTsxInSandbox = useCallback(async (code: string) => {
    const res = await fetch('/api/compile-tsx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    return {
      ok: Boolean(data.ok),
      error: data.validation?.errors?.[0] as string | undefined,
    };
  }, []);

  const persistSingle = useCallback(
    async (id: string, patch: Partial<LabExperiment>) => {
      const res = await fetch(`/api/lab/experiments/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.experiments)) {
          setExperiments(data.experiments);
        }
      }
    },
    []
  );

  const handleRunSingle = async (exp: LabExperiment) => {
    setSelectedId(exp.id);
    setRunningId(exp.id);
    try {
      const outcome = await runLabExperiment(exp, {
        activeProject,
        usageMap,
        libraryElements,
        compileTsx: compileTsxInSandbox,
      });
      const patch: Partial<LabExperiment> = {
        status: outcome.passed ? 'passed' : 'failed',
        durationMs: outcome.durationMs,
        lastRunAt: new Date().toISOString(),
        evidence: outcome.evidence,
      };
      setExperiments((prev) =>
        prev.map((item) => (item.id === exp.id ? { ...item, ...patch } : item))
      );
      await persistSingle(exp.id, patch);
      showFeedback(
        `${exp.id} ${outcome.passed ? 'validado correctamente' : 'reportó fallos'}.`
      );
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    try {
      const updated: LabExperiment[] = [];
      for (const exp of experiments) {
        setRunningId(exp.id);
        const outcome = await runLabExperiment(exp, {
          activeProject,
          usageMap,
          libraryElements,
          compileTsx: compileTsxInSandbox,
        });
        updated.push({
          ...exp,
          status: outcome.passed ? 'passed' : 'failed',
          durationMs: outcome.durationMs,
          lastRunAt: new Date().toISOString(),
          evidence: outcome.evidence,
        });
      }
      setExperiments(updated);
      await fetch('/api/lab/experiments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ experiments: updated }),
      });
      showFeedback(
        `Suite completa ejecutada: ${updated.filter((e) => e.status === 'passed').length}/${updated.length} aprobados.`
      );
    } finally {
      setRunningId(null);
      setRunningAll(false);
    }
  };

  const handleResetAll = async () => {
    const res = await fetch('/api/lab/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearNotes: false }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.experiments)) {
        setExperiments(data.experiments);
        showFeedback('Experimentos reiniciados a estado pendiente.');
      }
    }
  };

  const handleSetManualStatus = async (
    exp: LabExperiment,
    status: LabStatus
  ) => {
    const patch: Partial<LabExperiment> = {
      status,
      lastRunAt:
        status === 'pending' ? undefined : new Date().toISOString(),
      evidence:
        status === 'pending'
          ? []
          : exp.evidence && exp.evidence.length > 0
            ? exp.evidence
            : ['Estado confirmado manualmente en revisión de laboratorio.'],
    };
    setExperiments((prev) =>
      prev.map((item) => (item.id === exp.id ? { ...item, ...patch } : item))
    );
    await persistSingle(exp.id, patch);
    showFeedback(
      `${exp.id} marcado como ${status === 'passed' ? 'aprobado' : status === 'failed' ? 'fallido' : 'pendiente'}.`
    );
  };

  const handleSaveNotes = async () => {
    if (!selectedExperiment) return;
    setSavingNotes(true);
    try {
      setExperiments((prev) =>
        prev.map((item) =>
          item.id === selectedExperiment.id
            ? { ...item, notes: notesDraft }
            : item
        )
      );
      await persistSingle(selectedExperiment.id, { notes: notesDraft });
      showFeedback(`Notas guardadas en ${selectedExperiment.id}.`);
    } finally {
      setSavingNotes(false);
    }
  };

  const counts = useMemo(() => {
    const passed = experiments.filter((e) => e.status === 'passed').length;
    const failed = experiments.filter((e) => e.status === 'failed').length;
    const pending = experiments.filter((e) => e.status === 'pending').length;
    return { total: experiments.length, passed, failed, pending };
  }, [experiments]);

  const filteredExperiments = useMemo(() => {
    return experiments.filter((exp) => {
      if (phaseFilter !== 'Todas' && exp.phase !== phaseFilter) return false;
      if (statusFilter !== 'all' && exp.status !== statusFilter) return false;
      return true;
    });
  }, [experiments, phaseFilter, statusFilter]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0F17] p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Entorno separado de producción · {envPath} (independiente de{' '}
                /workspace/)
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-100">
              Planificación del laboratorio técnico
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-3xl">
              Entorno aislado de los proyectos de producción para validar
              hipótesis arquitectónicas de Remotion, edición visual,
              bibliotecas compartidas, motores de animación, multimedia,
              portabilidad y generación agéntica.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              disabled={runningAll}
              className="px-3 py-2 text-xs font-medium text-slate-300 bg-[#121826] hover:bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar pendientes</span>
            </button>
            <button
              type="button"
              onClick={handleRunAll}
              disabled={runningAll}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {runningAll
                  ? `Validando ${runningId ?? ''}...`
                  : `Ejecutar suite (${counts.total})`}
              </span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-lg bg-[#161E2E] border border-blue-500/40 text-xs text-slate-100"
          >
            {feedback}
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Hipótesis registradas</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-100 mt-1">
              {counts.total}
            </div>
          </div>
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Pendientes</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-1">
              {counts.pending}
            </div>
          </div>
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Validadas (Aprobadas)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {counts.passed}
            </div>
          </div>
          <div className="bg-[#121826] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Contexto de referencia</div>
            <div className="text-sm font-medium text-slate-200 mt-1.5 flex items-center gap-1.5 truncate">
              <FolderGit2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{activeProject.meta.name}</span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Filtrar por fase del laboratorio"
          >
            {PHASES.map((phase) => {
              const active = phaseFilter === phase;
              const phaseCount =
                phase === 'Todas'
                  ? experiments.length
                  : experiments.filter((e) => e.phase === phase).length;
              return (
                <button
                  key={phase}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPhaseFilter(phase)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600/20 border-blue-500/60 text-blue-200'
                      : 'bg-[#121826] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {phase} ({phaseCount})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="lab-status-filter" className="text-xs text-slate-400">
              Estado:
            </label>
            <select
              id="lab-status-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | LabStatus)
              }
              className="px-2.5 py-1.5 text-xs bg-[#121826] border border-slate-800 rounded-lg text-slate-200"
            >
              <option value="all">Todos</option>
              <option value="pending">Pendientes</option>
              <option value="passed">Aprobados</option>
              <option value="failed">Fallidos</option>
            </select>
          </div>
        </div>

        {/* Master-Detail Grid */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Cargando planificación del laboratorio técnico...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Experiments List */}
            <div className="lg:col-span-7 space-y-2.5">
              {filteredExperiments.length === 0 ? (
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                  No hay experimentos que coincidan con el filtro seleccionado.
                </div>
              ) : (
                filteredExperiments.map((exp) => {
                  const selected = selectedExperiment?.id === exp.id;
                  const isRunning = runningId === exp.id;
                  return (
                    <div
                      key={exp.id}
                      className={`rounded-xl border transition-colors p-4 ${
                        selected
                          ? 'bg-[#161E2E] border-blue-500/60'
                          : 'bg-[#121826] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedId(exp.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono font-semibold text-slate-200">
                              {exp.id}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${PHASE_STYLES[exp.phase]}`}
                            >
                              {exp.phase}
                            </span>
                            {exp.durationMs !== undefined && (
                              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                                {exp.durationMs} ms
                              </span>
                            )}
                          </div>
                          <h2 className="text-sm font-semibold text-slate-100 mt-1.5">
                            {exp.name}
                          </h2>
                          <p className="text-xs text-slate-400 mt-1">
                            {exp.goal}
                          </p>
                          <div className="text-[11px] font-mono text-slate-500 mt-2 truncate">
                            Herramientas: {exp.tools}
                          </div>
                        </button>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          {exp.status === 'passed' ? (
                            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Aprobado</span>
                            </span>
                          ) : exp.status === 'failed' ? (
                            <span className="flex items-center gap-1 text-xs font-semibold text-red-400 whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Fallido</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-xs text-amber-300/90 whitespace-nowrap">
                              <FlaskConical className="w-3.5 h-3.5" />
                              <span>Pendiente</span>
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRunSingle(exp)}
                            disabled={runningAll || isRunning}
                            aria-label={`Validar ${exp.id}`}
                            className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-md whitespace-nowrap"
                          >
                            {isRunning ? 'Validando...' : 'Validar'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Detail Workbench */}
            {selectedExperiment && (
              <aside
                aria-label="Detalle y validación de hipótesis"
                className="lg:col-span-5 bg-[#121826] border border-slate-800 rounded-xl p-5 space-y-5 lg:sticky lg:top-6"
              >
                <div className="border-b border-slate-800 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-blue-400">
                        {selectedExperiment.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${PHASE_STYLES[selectedExperiment.phase]}`}
                      >
                        {selectedExperiment.phase}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-400">
                      status: {selectedExperiment.status}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-100 mt-2">
                    {selectedExperiment.name}
                  </h2>
                  <div className="text-xs font-mono text-slate-400 mt-1">
                    Stack: {selectedExperiment.tools}
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-slate-400 font-medium mb-1">
                      Objetivo arquitectónico
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {selectedExperiment.goal}
                    </p>
                  </div>
                  <div>
                    <div className="text-slate-400 font-medium mb-1">
                      Criterio de aceptación
                    </div>
                    <p className="text-emerald-300/90 bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-2.5 leading-relaxed">
                      {selectedExperiment.accept}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRunSingle(selectedExperiment)}
                    disabled={runningAll || runningId === selectedExperiment.id}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {runningId === selectedExperiment.id
                        ? 'Ejecutando...'
                        : 'Ejecutar validación'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSetManualStatus(selectedExperiment, 'passed')
                    }
                    className="px-2.5 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg whitespace-nowrap shrink-0"
                  >
                    Marcar aprobado
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSetManualStatus(selectedExperiment, 'pending')
                    }
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg whitespace-nowrap shrink-0"
                  >
                    Pendiente
                  </button>
                </div>

                {/* Evidence Output */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium">Evidencia de validación</span>
                    {selectedExperiment.lastRunAt && (
                      <span className="font-mono text-[11px]">
                        {new Date(
                          selectedExperiment.lastRunAt
                        ).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  {selectedExperiment.evidence &&
                  selectedExperiment.evidence.length > 0 ? (
                    <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 space-y-1.5 text-xs font-mono text-slate-300">
                      {selectedExperiment.evidence.map((line, idx) => (
                        <div key={idx} className="leading-relaxed">
                          • {line}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-[#0B0F17] border border-dashed border-slate-800 rounded-lg p-3 text-xs text-slate-500">
                      Aún no se ha ejecutado una validación automática para{' '}
                      {selectedExperiment.id}. Pulsa «Ejecutar validación» para
                      registrar métricas aisladas.
                    </div>
                  )}
                </div>

                {/* Persistent Architectural Notes */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <label
                    htmlFor="lab-notes"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Notas arquitectónicas y hallazgos
                  </label>
                  <textarea
                    id="lab-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Documenta decisiones, benchmark comparativo o hallazgos de compatibilidad..."
                    className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                      className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingNotes ? 'Guardando...' : 'Guardar notas'}</span>
                    </button>
                  </div>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
