import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header, type StudioTab } from './components/Header';
import { ProjectExplorer } from './components/ProjectExplorer';
import { PreviewPlayer } from './components/PreviewPlayer';
import { TimelineAndCodePanel } from './components/TimelineAndCodePanel';
import { VisualInspector } from './components/VisualInspector';
import { SharedLibraryView } from './components/SharedLibraryView';
import { BrandsView } from './components/BrandsView';
import { LaboratoryView } from '../laboratory/LaboratoryView';
import { AgentGatewayView } from './components/AgentGatewayView';
import { NewProjectModal } from './components/NewProjectModal';
import { RenderExportModal } from './components/RenderExportModal';
import { Model3dPreviewModal } from './components/Model3dPreviewModal';
import { buildExecutableComponentFromJs } from './engine/compositionEvaluator';
import {
  hasSeenStudioTour,
  startStudioTour,
  type TourHandle,
} from './engine/tourGuide';
import {
  insertAudioSequenceIntoTsx,
  secondsToFrames,
} from './engine/audioTiming';
import { adaptTsxForAspectRatio } from './engine/aspectAdapter';
import {
  buildSceneTemplateFromElements,
  insertSceneTemplateIntoTsx,
} from './engine/sceneTemplates';
import {
  insertSubtitleCuesIntoTsx,
  parseSubtitleFile,
} from './engine/subtitles';
import {
  computeMaxSequenceEndFrame,
  createEmptyCompositionTsx,
  extractExplicitElements,
  insertLibraryElementIntoTsx,
  removeElementFromTsx,
  updateElementPropInTsx,
  updateSequenceTimingInTsx,
  validateTsxDeterminism,
} from './engine/tsxSync';
import type {
  BrandIdentity,
  CompositionConfig,
  LibraryElement,
  ParsedJsxElement,
  ProjectAsset,
  ProjectSourceFile,
  SceneTemplate,
  StudioProject,
  TsxValidationResult,
} from './types/studio';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [hasPiperTts, setHasPiperTts] = useState(false);

  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('simu');
  const [activeCompId, setActiveCompId] = useState<string>('');

  const [libraryElements, setLibraryElements] = useState<LibraryElement[]>([]);
  const [usageMap, setUsageMap] = useState<Record<string, string[]>>({});
  const [sceneTemplates, setSceneTemplates] = useState<SceneTemplate[]>([]);
  const [brands, setBrands] = useState<BrandIdentity[]>([]);

  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [frame, setFrame] = useState(24);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdaptLayout, setAutoAdaptLayout] = useState(true);
  const [selectedElementIndex, setSelectedElementIndex] = useState<number | null>(
    1
  );

  const [compiledComponent, setCompiledComponent] = useState<React.FC | null>(
    null
  );
  const [tsxValidation, setTsxValidation] = useState<TsxValidationResult>({
    valid: true,
    errors: [],
    warnings: [],
  });
  const [sourceFiles, setSourceFiles] = useState<ProjectSourceFile[]>([]);
  const [resolvedImports, setResolvedImports] = useState<string[]>([]);
  const [editingModule, setEditingModule] = useState<{
    path: string;
    content: string;
  } | null>(null);

  // Undo / Redo stacks for TSX & composition edits (RF-15)
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const [showNewProject, setShowNewProject] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [previewModel3dAsset, setPreviewModel3dAsset] =
    useState<ProjectAsset | null>(null);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showBottomPanel, setShowBottomPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const activeTourRef = useRef<TourHandle | null>(null);
  const autoTourStartedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const res = await fetch('/api/library');
    if (res.ok) {
      const data = await res.json();
      setLibraryElements(data.elements ?? []);
      setUsageMap(data.usageMap ?? {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [healthRes, projRes, libRes, brandRes, tplRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/projects'),
          fetch('/api/library'),
          fetch('/api/brands'),
          fetch('/api/templates'),
        ]);

        if (!projRes.ok || !libRes.ok || !brandRes.ok) {
          throw new Error('No se pudo inicializar el entorno local de FrameCode.');
        }

        const healthData = healthRes.ok ? await healthRes.json() : {};
        const projData = await projRes.json();
        const libData = await libRes.json();
        const brandData = await brandRes.json();
        const tplData = tplRes.ok ? await tplRes.json() : { templates: [] };

        if (cancelled) return;

        const loadedProjects: StudioProject[] = projData.projects ?? [];
        setHasGeminiKey(Boolean(healthData.hasGeminiKey));
        setHasPiperTts(Boolean(healthData.hasPiperTts));
        setProjects(loadedProjects);
        setLibraryElements(libData.elements ?? []);
        setUsageMap(libData.usageMap ?? {});
        setSceneTemplates(tplData.templates ?? []);
        setBrands(brandData.brands ?? []);

        const defaultProj =
          loadedProjects.find((p) => p.meta.id === 'simu') ?? loadedProjects[0];
        if (defaultProj) {
          setActiveProjectId(defaultProj.meta.id);
          const firstComp = defaultProj.compositions[0];
          setActiveCompId(firstComp?.id ?? '');
          const els = firstComp
            ? extractExplicitElements(firstComp.tsxCode)
            : [];
          setFrame(els.length > 0 ? 24 : 0);
          setSelectedElementIndex(els.length > 1 ? 1 : els.length > 0 ? 0 : null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Error cargando datos del estudio.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const launchStudioTour = useCallback(() => {
    setIsPlaying(false);
    activeTourRef.current?.destroy();
    activeTourRef.current = startStudioTour({
      ensureStudioView: () => setActiveTab('studio'),
      ensurePanelsVisible: ({ left, bottom, right }) => {
        if (left) setShowLeftPanel(true);
        if (bottom) setShowBottomPanel(true);
        if (right) setShowRightPanel(true);
      },
      onComplete: () => {
        activeTourRef.current = null;
      },
    });
  }, []);

  // Automatically launch Driver.js guided tour on first launch of the Studio
  useEffect(() => {
    if (
      loading ||
      loadError ||
      autoTourStartedRef.current ||
      activeTab !== 'studio' ||
      hasSeenStudioTour()
    ) {
      return;
    }
    autoTourStartedRef.current = true;
    const timer = window.setTimeout(() => {
      launchStudioTour();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loading, loadError, activeTab, launchStudioTour]);

  useEffect(() => {
    return () => {
      activeTourRef.current?.destroy();
    };
  }, []);

  const activeProject = useMemo(
    () =>
      projects.find((p) => p.meta.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const activeComposition = useMemo(() => {
    if (!activeProject) return null;
    return (
      activeProject.compositions.find((c) => c.id === activeCompId) ??
      activeProject.compositions[0] ??
      null
    );
  }, [activeProject, activeCompId]);

  const parsedElements = useMemo(
    () =>
      activeComposition
        ? extractExplicitElements(activeComposition.tsxCode)
        : [],
    [activeComposition]
  );

  const selectedElement =
    selectedElementIndex !== null
      ? parsedElements[selectedElementIndex] ?? null
      : null;

  const refreshSourceFiles = useCallback(async (projectId: string) => {
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/files`
      );
      if (res.ok) {
        const data = await res.json();
        setSourceFiles((data.files as ProjectSourceFile[]) ?? []);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  // Deterministic multi-file TSX compilation via /api/compile-tsx (esbuild.build)
  const compileTsxCode = useCallback(
    async (code: string, projectId?: string, entryFile?: string) => {
      const localCheck = validateTsxDeterminism(code);
      setTsxValidation(localCheck);
      if (!localCheck.valid) {
        setCompiledComponent(null);
        setResolvedImports([]);
        return;
      }

      try {
        const res = await fetch('/api/compile-tsx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, projectId, entryFile }),
        });
        const data = await res.json();
        setTsxValidation(data.validation ?? localCheck);
        setResolvedImports(
          Array.isArray(data.resolvedImports) ? data.resolvedImports : []
        );
        if (data.ok && data.compiledJs) {
          const exportMatch = code.match(
            /export\s+(?:const|function)\s+([A-Z]\w*)/
          );
          const comp = buildExecutableComponentFromJs(
            data.compiledJs,
            exportMatch?.[1]
          );
          setCompiledComponent(() => comp);
        } else {
          setCompiledComponent(null);
        }
      } catch {
        setCompiledComponent(null);
        setResolvedImports([]);
      }
    },
    []
  );

  useEffect(() => {
    if (activeProject?.meta.id) {
      void refreshSourceFiles(activeProject.meta.id);
    }
  }, [activeProject?.meta.id, refreshSourceFiles]);

  useEffect(() => {
    if (activeComposition && activeProject) {
      void compileTsxCode(
        activeComposition.tsxCode,
        activeProject.meta.id,
        activeComposition.entryFile
      );
    }
  }, [
    activeProject?.meta.id,
    activeComposition?.id,
    activeComposition?.entryFile,
    activeComposition?.tsxCode,
    compileTsxCode,
  ]);

  // Deterministic FPS playback loop synced to requestAnimationFrame clock
  useEffect(() => {
    if (!isPlaying || !activeComposition) return;
    const safeFps = Math.max(1, activeComposition.fps);
    const frameMs = 1000 / safeFps;
    const totalFrames = Math.max(1, activeComposition.durationInFrames);
    let rafId = 0;
    let lastTime = performance.now();
    let accMs = 0;

    const tick = (now: number) => {
      const delta = Math.min(250, Math.max(0, now - lastTime));
      lastTime = now;
      accMs += delta;
      const advance = Math.floor(accMs / frameMs);
      if (advance > 0) {
        accMs -= advance * frameMs;
        setFrame((prev) => (prev + advance) % totalFrames);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, activeComposition?.fps, activeComposition?.durationInFrames]);

  const persistProject = useCallback(
    async (nextProject: StudioProject, immediate = false) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.meta.id === nextProject.meta.id ? nextProject : p
        )
      );

      const doSave = async () => {
        await fetch(
          `/api/projects/${encodeURIComponent(nextProject.meta.id)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nextProject),
          }
        );
        void refreshLibrary();
        void refreshSourceFiles(nextProject.meta.id);
      };

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (immediate) {
        await doSave();
      } else {
        saveTimerRef.current = window.setTimeout(() => {
          void doSave();
        }, 350);
      }
    },
    [refreshLibrary]
  );

  const updateActiveCompositionTsx = useCallback(
    (nextTsx: string, recordUndo = true, immediate = false) => {
      if (!activeProject || !activeComposition) return;
      if (recordUndo && nextTsx !== activeComposition.tsxCode) {
        setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
        setRedoStack([]);
      }
      const maxSeqEnd = computeMaxSequenceEndFrame(nextTsx);
      const nextDuration = Math.min(
        18000,
        Math.max(activeComposition.durationInFrames, maxSeqEnd)
      );
      const nextProject: StudioProject = {
        ...activeProject,
        compositions: activeProject.compositions.map((c) =>
          c.id === activeComposition.id
            ? { ...c, durationInFrames: nextDuration, tsxCode: nextTsx }
            : c
        ),
      };
      void persistProject(nextProject, immediate);
    },
    [activeProject, activeComposition, persistProject]
  );

  const handleUndo = () => {
    if (!activeComposition || undoStack.length === 0) return;
    const prevCode = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activeComposition.tsxCode]);
    updateActiveCompositionTsx(prevCode, false, true);
  };

  const handleRedo = () => {
    if (!activeComposition || redoStack.length === 0) return;
    const nextCode = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activeComposition.tsxCode]);
    updateActiveCompositionTsx(nextCode, false, true);
  };

  const handleSelectProject = (projectId: string) => {
    const target = projects.find((p) => p.meta.id === projectId);
    if (!target) return;
    setIsPlaying(false);
    setFrame(0);
    setUndoStack([]);
    setRedoStack([]);
    setEditingModule(null);
    setActiveProjectId(target.meta.id);
    setActiveCompId(target.compositions[0]?.id ?? '');
    setSelectedElementIndex(0);
  };

  const handleOpenSourceFile = async (filePath: string | null) => {
    if (!activeProject || !activeComposition) return;
    if (
      !filePath ||
      filePath === activeComposition.entryFile.replace(/^\/+/, '')
    ) {
      setEditingModule(null);
      return;
    }
    const matchedComp = activeProject.compositions.find(
      (c) => c.entryFile.replace(/^\/+/, '') === filePath
    );
    if (matchedComp) {
      setEditingModule(null);
      setIsPlaying(false);
      setFrame(0);
      setActiveCompId(matchedComp.id);
      return;
    }
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/files/content?path=${encodeURIComponent(filePath)}`
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'No se pudo abrir el módulo.');
      return;
    }
    setShowBottomPanel(true);
    setEditingModule({ path: data.path, content: data.content });
  };

  const handleCreateSourceFile = async (filePath: string, content: string) => {
    if (!activeProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/files/content`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: filePath, content }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error creando módulo.');
    }
    setSourceFiles(data.files ?? []);
    setShowBottomPanel(true);
    setEditingModule({ path: data.path, content });
    showToast(`Módulo local "${data.path}" creado en src/.`);
  };

  const handleSaveSourceFile = async (filePath: string, content: string) => {
    if (!activeProject || !activeComposition) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/files/content`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: filePath, content }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Error guardando módulo.');
      return;
    }
    setSourceFiles(data.files ?? []);
    setEditingModule({ path: data.path, content });
    await compileTsxCode(
      activeComposition.tsxCode,
      activeProject.meta.id,
      activeComposition.entryFile
    );
    showToast(`Módulo "${data.path}" guardado y bundle recompilado.`);
  };

  const handleDeleteSourceFile = async (filePath: string) => {
    if (!activeProject || !activeComposition) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/files/content?path=${encodeURIComponent(filePath)}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Error eliminando módulo.');
      return;
    }
    setSourceFiles(data.files ?? []);
    if (editingModule?.path === filePath) {
      setEditingModule(null);
    }
    await compileTsxCode(
      activeComposition.tsxCode,
      activeProject.meta.id,
      activeComposition.entryFile
    );
    showToast(`Módulo "${filePath}" eliminado.`);
  };

  const handleCreateProject = async (payload: {
    name: string;
    description: string;
    category: string;
    brandId: string;
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  }) => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error al crear proyecto.');
    }
    const created: StudioProject = data.project;
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.meta.id);
    setActiveCompId(created.compositions[0]?.id ?? '');
    setSelectedElementIndex(null);
    setFrame(0);
    setIsPlaying(false);
    showToast(`Proyecto "${created.meta.name}" creado con composición vacía.`);
  };

  const handleCreateEmptyComposition = () => {
    if (!activeProject) return;
    const idx = activeProject.compositions.length + 1;
    const compId = `comp-${Date.now()}`;
    const symbolName = `Escena${idx}`;
    const newComp: CompositionConfig = {
      id: compId,
      name: `Composición Vacía ${idx}`,
      width: 1920,
      height: 1080,
      fps: 30,
      durationInFrames: 180,
      entryFile: `src/Compositions/${symbolName}.tsx`,
      backgroundColor: '#0B0F17',
      tsxCode: createEmptyCompositionTsx(symbolName),
    };
    const nextProject: StudioProject = {
      ...activeProject,
      compositions: [...activeProject.compositions, newComp],
    };
    void persistProject(nextProject, true);
    setActiveCompId(compId);
    setSelectedElementIndex(null);
    setFrame(0);
    showToast(`Composición vacía "${newComp.name}" registrada en TSX.`);
  };

  const handleUpdateCompositionMeta = (patch: Partial<CompositionConfig>) => {
    if (!activeProject || !activeComposition) return;
    const nextProject: StudioProject = {
      ...activeProject,
      compositions: activeProject.compositions.map((c) =>
        c.id === activeComposition.id ? { ...c, ...patch } : c
      ),
    };
    void persistProject(nextProject);
  };

  const handleUpdateElementProp = (
    elementIndex: number,
    propName: string,
    value: string | number | boolean
  ) => {
    if (!activeComposition) return;
    const nextTsx = updateElementPropInTsx(
      activeComposition.tsxCode,
      elementIndex,
      propName,
      value
    );
    updateActiveCompositionTsx(nextTsx);
  };

  const handleUpdateSequenceTiming = (
    elementIndex: number,
    from: number,
    durationInFrames: number
  ) => {
    if (!activeComposition) return;
    const nextTsx = updateSequenceTimingInTsx(
      activeComposition.tsxCode,
      elementIndex,
      from,
      durationInFrames
    );
    updateActiveCompositionTsx(nextTsx);
  };

  const handleInsertLibraryElement = (el: LibraryElement) => {
    if (!activeComposition) return;
    const startFrame = Math.min(
      Math.max(0, frame),
      Math.max(0, activeComposition.durationInFrames - 60)
    );
    const nextTsx = insertLibraryElementIntoTsx(
      activeComposition.tsxCode,
      el.importName,
      el.defaults,
      startFrame,
      Math.min(120, activeComposition.durationInFrames - startFrame)
    );
    updateActiveCompositionTsx(nextTsx, true, true);
    const nextElements = extractExplicitElements(nextTsx);
    setSelectedElementIndex(Math.max(0, nextElements.length - 1));
    setActiveTab('studio');
    showToast(`${el.importName} importado desde @framecode/elements.`);
  };

  const handleRemoveElement = (elementIndex: number) => {
    if (!activeComposition) return;
    const nextTsx = removeElementFromTsx(activeComposition.tsxCode, elementIndex);
    updateActiveCompositionTsx(nextTsx, true, true);
    const remaining = extractExplicitElements(nextTsx);
    setSelectedElementIndex(remaining.length > 0 ? 0 : null);
    showToast('Nodo eliminado de la composición TSX.');
  };

  const handlePromoteSelected = async (element: ParsedJsxElement) => {
    const base = libraryElements.find(
      (l) => l.importName === element.componentName
    );
    if (!base) {
      showToast('Solo componentes compatibles pueden promoverse al catálogo.');
      return;
    }
    const updated: LibraryElement = {
      ...base,
      defaults: { ...base.defaults, ...element.props },
      version: base.version.replace(/(\d+)$/, (m) => String(Number(m) + 1)),
    };
    await handleUpdateLibraryElement(updated);
    showToast(
      `Valores predeterminados de ${base.importName} promovidos a v${updated.version}.`
    );
  };

  const handleUpdateLibraryElement = async (el: LibraryElement) => {
    const res = await fetch('/api/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(el),
    });
    if (res.ok) {
      await refreshLibrary();
    }
  };

  const handleAddAsset = (asset: ProjectAsset) => {
    if (!activeProject) return;
    const nextProject: StudioProject = {
      ...activeProject,
      assets: [...activeProject.assets, asset],
    };
    void persistProject(nextProject, true);
    showToast(`Recurso "${asset.name}" añadido al proyecto.`);
  };

  const handleUploadAsset = async (file: File) => {
    if (!activeProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/assets/upload?filename=${encodeURIComponent(file.name)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'x-filename': encodeURIComponent(file.name),
        },
        body: file,
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error subiendo recurso multimedia.');
    }
    const updatedProject = data.project as StudioProject;
    const uploadedAsset = data.asset as ProjectAsset;
    setProjects((prev) =>
      prev.map((p) =>
        p.meta.id === updatedProject.meta.id ? updatedProject : p
      )
    );
    showToast(
      `Recurso "${uploadedAsset.name}" subido${uploadedAsset.durationSec ? ` (${uploadedAsset.durationSec.toFixed(2)}s)` : ''}.`
    );
  };

  const handleChangeResolution = (width: number, height: number) => {
    if (!activeProject || !activeComposition) return;
    if (!autoAdaptLayout) {
      handleUpdateCompositionMeta({ width, height });
      showToast(`Formato cambiado a ${width}×${height}.`);
      return;
    }

    const adapted = adaptTsxForAspectRatio(
      activeComposition.tsxCode,
      width,
      height
    );
    if (
      adapted.adjustedCount > 0 &&
      adapted.tsxCode !== activeComposition.tsxCode
    ) {
      setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
      setRedoStack([]);
    }

    const nextProject: StudioProject = {
      ...activeProject,
      compositions: activeProject.compositions.map((c) =>
        c.id === activeComposition.id
          ? { ...c, width, height, tsxCode: adapted.tsxCode }
          : c
      ),
    };
    void persistProject(nextProject, true);
    showToast(
      adapted.adjustedCount > 0
        ? `Formato ${adapted.targetPreset} (${width}×${height}) · ${adapted.adjustedCount} ajuste(s) automático(s).`
        : `Formato ${adapted.targetPreset} (${width}×${height}).`
    );
  };

  const handleRenameAsset = async (asset: ProjectAsset, nextName: string) => {
    if (!activeProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/assets/${encodeURIComponent(asset.id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nextName }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error renombrando recurso.');
    }
    const updatedProject = data.project as StudioProject;
    setProjects((prev) =>
      prev.map((p) =>
        p.meta.id === updatedProject.meta.id ? updatedProject : p
      )
    );
    showToast(`Recurso renombrado a "${data.asset?.name ?? nextName}".`);
  };

  const handleDeleteAsset = async (asset: ProjectAsset) => {
    if (!activeProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/assets/${encodeURIComponent(asset.id)}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error eliminando recurso.');
    }
    const updatedProject = data.project as StudioProject;
    setProjects((prev) =>
      prev.map((p) =>
        p.meta.id === updatedProject.meta.id ? updatedProject : p
      )
    );
    showToast(`Recurso "${asset.name}" eliminado del proyecto.`);
  };

  const handleInsertAudioAsset = (
    asset: ProjectAsset,
    options?: { role?: 'narration' | 'music' }
  ) => {
    if (!activeProject || !activeComposition) return;
    const isMusic = options?.role === 'music';
    const startFrame = isMusic
      ? 0
      : Math.min(
          Math.max(0, frame),
          Math.max(0, activeComposition.durationInFrames - 30)
        );
    const rawAudioFrames =
      asset.durationSec && asset.durationSec > 0
        ? secondsToFrames(asset.durationSec, activeComposition.fps, 0.2, 30)
        : Math.min(180, activeComposition.durationInFrames - startFrame);

    const audioFrames = isMusic
      ? Math.max(
          30,
          Math.min(rawAudioFrames, activeComposition.durationInFrames)
        )
      : rawAudioFrames;

    const requiredTotal = isMusic
      ? activeComposition.durationInFrames
      : Math.max(activeComposition.durationInFrames, startFrame + audioFrames);

    const nextTsx = insertAudioSequenceIntoTsx(
      activeComposition.tsxCode,
      asset.url,
      startFrame,
      audioFrames,
      isMusic
        ? { role: 'music', volume: 0.45, ducking: true, duckVolume: 0.22 }
        : { role: 'narration', volume: 1 }
    );

    const nextProject: StudioProject = {
      ...activeProject,
      compositions: activeProject.compositions.map((c) =>
        c.id === activeComposition.id
          ? { ...c, durationInFrames: requiredTotal, tsxCode: nextTsx }
          : c
      ),
    };
    setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
    setRedoStack([]);
    void persistProject(nextProject, true);
    const nextEls = extractExplicitElements(nextTsx);
    setSelectedElementIndex(Math.max(0, nextEls.length - 1));
    showToast(
      isMusic
        ? `Música de fondo "${asset.name}" con ducking automático insertada (${audioFrames}f).`
        : `Pista <Audio> "${asset.name}" insertada (${audioFrames}f a partir de ${startFrame}f).`
    );
  };

  const handleInsertSubtitleAsset = async (asset: ProjectAsset) => {
    if (!activeProject || !activeComposition) return;
    try {
      const res = await fetch(asset.url);
      if (!res.ok) {
        throw new Error('No se pudo leer el archivo de subtítulos.');
      }
      const rawText = await res.text();
      const cues = parseSubtitleFile(rawText);
      if (cues.length === 0) {
        showToast('El archivo no contiene bloques .srt/.vtt válidos.');
        return;
      }

      const inserted = insertSubtitleCuesIntoTsx(
        activeComposition.tsxCode,
        cues,
        activeComposition.fps
      );
      const requiredTotal = Math.max(
        activeComposition.durationInFrames,
        inserted.maxEndFrame
      );
      const nextProject: StudioProject = {
        ...activeProject,
        compositions: activeProject.compositions.map((c) =>
          c.id === activeComposition.id
            ? { ...c, durationInFrames: requiredTotal, tsxCode: inserted.tsxCode }
            : c
        ),
      };
      setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
      setRedoStack([]);
      await persistProject(nextProject, true);
      const nextEls = extractExplicitElements(inserted.tsxCode);
      setSelectedElementIndex(Math.max(0, nextEls.length - 1));
      showToast(
        `${inserted.insertedCount} subtítulo(s) sincronizado(s) desde "${asset.name}".`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error importando subtítulos.'
      );
    }
  };

  const handleSaveSceneAsTemplate = async (
    name: string,
    description: string,
    category: string
  ) => {
    if (!activeComposition) return;
    const tpl = buildSceneTemplateFromElements(
      name,
      description,
      category,
      parsedElements
    );
    const res = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tpl),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'No se pudo guardar la plantilla.');
    }
    setSceneTemplates(data.templates ?? []);
    showToast(`Plantilla "${tpl.name}" guardada en Biblioteca.`);
  };

  const handleInsertSceneTemplate = (template: SceneTemplate) => {
    if (!activeProject || !activeComposition) return;
    const insertAt = Math.min(
      Math.max(0, frame),
      Math.max(0, activeComposition.durationInFrames - 15)
    );
    const knownImports = new Set(libraryElements.map((el) => el.importName));
    const inserted = insertSceneTemplateIntoTsx(
      activeComposition.tsxCode,
      template,
      insertAt,
      knownImports
    );
    const requiredTotal = Math.max(
      activeComposition.durationInFrames,
      inserted.endFrame
    );
    const nextProject: StudioProject = {
      ...activeProject,
      compositions: activeProject.compositions.map((c) =>
        c.id === activeComposition.id
          ? { ...c, durationInFrames: requiredTotal, tsxCode: inserted.tsxCode }
          : c
      ),
    };
    setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
    setRedoStack([]);
    void persistProject(nextProject, true);
    const nextEls = extractExplicitElements(inserted.tsxCode);
    setSelectedElementIndex(Math.max(0, nextEls.length - 1));
    setActiveTab('studio');
    showToast(
      `Plantilla "${template.name}" (${template.elements.length} bloques) insertada en ${insertAt}f.`
    );
  };

  const handleDeleteSceneTemplate = async (templateId: string) => {
    const res = await fetch(
      `/api/templates/${encodeURIComponent(templateId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      const data = await res.json();
      setSceneTemplates(data.templates ?? []);
      showToast('Plantilla eliminada de Biblioteca.');
    }
  };

  const handleInsertModel3dAsset = (asset: ProjectAsset) => {
    if (!activeProject || !activeComposition) return;
    const startFrame = Math.min(
      Math.max(0, frame),
      Math.max(0, activeComposition.durationInFrames - 30)
    );
    const existingElements = extractExplicitElements(activeComposition.tsxCode);
    const activeAudioSeq =
      existingElements.find(
        (el) =>
          el.componentName === 'Audio' &&
          el.props.role !== 'music' &&
          startFrame >= el.from &&
          startFrame < el.from + el.durationInFrames
      ) ??
      existingElements.find(
        (el) => el.componentName === 'Audio' && el.props.role !== 'music'
      );

    const fallbackAudioAsset = activeProject.assets.find(
      (a) => a.type === 'audio'
    );
    const matchedAudioUrl = activeAudioSeq
      ? String(activeAudioSeq.props.src ?? '')
      : fallbackAudioAsset?.url ?? '';
    const matchedAudioOffset = activeAudioSeq ? activeAudioSeq.from : startFrame;
    const avatarDuration = activeAudioSeq
      ? Math.max(30, activeAudioSeq.durationInFrames)
      : Math.max(60, activeComposition.durationInFrames - startFrame);

    const nextTsx = insertLibraryElementIntoTsx(
      activeComposition.tsxCode,
      'Avatar3D',
      {
        src: asset.url,
        audioSrc: matchedAudioUrl,
        audioOffsetFrames: matchedAudioOffset,
        speaking: true,
        talkIntensity: 1,
        gestureStrength: 0.8,
        cameraPreset: 'bust',
        positionPreset: 'bottom-right',
        scale: 1,
        accentColor: '#10B981',
        showBackdropCard: true,
        showSpeechRing: true,
      },
      startFrame,
      avatarDuration
    );

    updateActiveCompositionTsx(nextTsx, true, true);
    const nextEls = extractExplicitElements(nextTsx);
    setSelectedElementIndex(Math.max(0, nextEls.length - 1));
    showToast(
      `Presentador 3D "${asset.name}" insertado${matchedAudioUrl ? ' y sincronizado con audio' : ''}.`
    );
  };

  const handleConvertCaptionsToAudio = async (options?: {
    captionElementIndex?: number;
    ttsProvider?: 'gemini' | 'piper';
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voiceStyle?: string;
    lengthScale?: number;
    returnToStudio?: boolean;
  }) => {
    if (!activeProject || !activeComposition) return;
    const provider =
      options?.ttsProvider ??
      (hasPiperTts ? 'piper' : 'gemini');

    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.meta.id)}/captions-to-audio`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId: activeComposition.id,
          captionElementIndex: options?.captionElementIndex,
          ttsProvider: provider,
          voiceName: options?.voiceName ?? 'Kore',
          voiceStyle: options?.voiceStyle,
          lengthScale: options?.lengthScale ?? 1.0,
          autoBindAvatar: true,
          tsxCode: activeComposition.tsxCode,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data.error || 'No se pudieron convertir los subtítulos KineticCaptions a audio.'
      );
    }

    const updatedProject = data.project as StudioProject;
    const updatedComp = data.composition as CompositionConfig;
    setUndoStack((prev) => [...prev.slice(-24), activeComposition.tsxCode]);
    setRedoStack([]);
    setProjects((prev) =>
      prev.map((p) =>
        p.meta.id === updatedProject.meta.id ? updatedProject : p
      )
    );
    await refreshSourceFiles(updatedProject.meta.id);
    await compileTsxCode(
      updatedComp.tsxCode,
      updatedProject.meta.id,
      updatedComp.entryFile
    );
    if (options?.returnToStudio) {
      setActiveTab('studio');
    }
    const avatarSuffix =
      data.boundAvatarCount > 0
        ? ` · ${data.boundAvatarCount} Avatar3D sincronizado(s)`
        : '';
    showToast(
      `${data.generatedCount} audio(s) de subtítulos guardado(s) e insertado(s) en Timeline${avatarSuffix}.`
    );
  };

  const handleSaveBrands = async (nextBrands: BrandIdentity[]) => {
    setBrands(nextBrands);
    await fetch('/api/brands', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brands: nextBrands }),
    });
  };

  const handleApplyBrandToProject = (brand: BrandIdentity) => {
    if (!activeProject || !activeComposition) return;
    let nextTsx = activeComposition.tsxCode;
    const els = extractExplicitElements(nextTsx);
    els.forEach((el) => {
      if ('accentColor' in el.props) {
        nextTsx = updateElementPropInTsx(
          nextTsx,
          el.index,
          'accentColor',
          brand.palette.accent
        );
      }
      if ('baseColor' in el.props) {
        nextTsx = updateElementPropInTsx(
          nextTsx,
          el.index,
          'baseColor',
          brand.palette.background
        );
      }
      if ('barColor' in el.props) {
        nextTsx = updateElementPropInTsx(
          nextTsx,
          el.index,
          'barColor',
          brand.palette.primary
        );
      }
    });

    const nextProject: StudioProject = {
      ...activeProject,
      meta: { ...activeProject.meta, brandId: brand.id },
      compositions: activeProject.compositions.map((c) =>
        c.id === activeComposition.id
          ? {
              ...c,
              backgroundColor: brand.palette.background,
              tsxCode: nextTsx,
            }
          : c
      ),
    };
    void persistProject(nextProject, true);
    setActiveTab('studio');
    showToast(`Identidad "${brand.name}" aplicada al proyecto.`);
  };

  if (loading) {
    return (
      <div className="h-screen bg-[#0B0F17] flex items-center justify-center text-sm text-slate-400">
        Inicializando FrameCode Studio y biblioteca compartida...
      </div>
    );
  }

  if (loadError || !activeProject || !activeComposition) {
    return (
      <div className="h-screen bg-[#0B0F17] flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="text-base font-semibold text-red-400">
          {loadError || 'No hay proyectos disponibles en el espacio de trabajo.'}
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#0B0F17] text-slate-100 overflow-hidden">
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setIsPlaying(false);
          setActiveTab(tab);
        }}
        onOpenExport={() => {
          setIsPlaying(false);
          setShowExportModal(true);
        }}
        onStartTour={launchStudioTour}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#161E2E] border border-blue-500/40 text-xs text-slate-100 shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      {activeTab === 'studio' && (
        <main className="flex-1 min-h-0 flex overflow-hidden">
          <ProjectExplorer
            projects={projects}
            activeProject={activeProject}
            activeCompositionId={activeComposition.id}
            elements={parsedElements}
            sourceFiles={sourceFiles}
            activeCodeFilePath={
              editingModule?.path ?? activeComposition.entryFile
            }
            selectedElementIndex={selectedElementIndex}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onSelectProject={handleSelectProject}
            onOpenNewProject={() => setShowNewProject(true)}
            onSelectComposition={(cid) => {
              setIsPlaying(false);
              setFrame(0);
              setEditingModule(null);
              setActiveCompId(cid);
              setSelectedElementIndex(0);
            }}
            onCreateEmptyComposition={handleCreateEmptyComposition}
            onSelectElement={setSelectedElementIndex}
            onOpenSourceFile={(p) => void handleOpenSourceFile(p)}
            onCreateSourceFile={handleCreateSourceFile}
            onDeleteSourceFile={handleDeleteSourceFile}
            onAddAsset={handleAddAsset}
            onUploadAsset={handleUploadAsset}
            onRenameAsset={handleRenameAsset}
            onDeleteAsset={handleDeleteAsset}
            onInsertAudioAsset={handleInsertAudioAsset}
            onInsertModel3dAsset={handleInsertModel3dAsset}
            onPreviewModel3d={(asset) => setPreviewModel3dAsset(asset)}
            onInsertSubtitleAsset={handleInsertSubtitleAsset}
            onSaveSceneAsTemplate={handleSaveSceneAsTemplate}
            onUndo={handleUndo}
            onRedo={handleRedo}
            isCollapsed={!showLeftPanel}
            onToggleCollapse={() => setShowLeftPanel(false)}
          />

          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            <PreviewPlayer
              composition={activeComposition}
              frame={frame}
              isPlaying={isPlaying}
              compiledComponent={compiledComponent}
              selectedElementIndex={selectedElementIndex}
              autoAdaptLayout={autoAdaptLayout}
              onToggleAutoAdapt={() => setAutoAdaptLayout((v) => !v)}
              onFrameChange={(f) => {
                setIsPlaying(false);
                setFrame(f);
              }}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onChangeResolution={handleChangeResolution}
              showLeftPanel={showLeftPanel}
              showBottomPanel={showBottomPanel}
              showRightPanel={showRightPanel}
              onToggleLeftPanel={() => setShowLeftPanel((v) => !v)}
              onToggleBottomPanel={() => setShowBottomPanel((v) => !v)}
              onToggleRightPanel={() => setShowRightPanel((v) => !v)}
            />

            <TimelineAndCodePanel
              composition={activeComposition}
              frame={frame}
              elements={parsedElements}
              assets={activeProject.assets}
              sourceFiles={sourceFiles}
              resolvedImports={resolvedImports}
              editingModule={editingModule}
              selectedElementIndex={selectedElementIndex}
              validation={tsxValidation}
              onSelectFrame={(f) => {
                setIsPlaying(false);
                setFrame(f);
              }}
              onSelectElement={setSelectedElementIndex}
              onUpdateSequenceTiming={handleUpdateSequenceTiming}
              onApplyTsxCode={async (code) => {
                updateActiveCompositionTsx(code, true, true);
                await compileTsxCode(
                  code,
                  activeProject.meta.id,
                  activeComposition.entryFile
                );
                showToast('Código TSX compilado y guardado en disco.');
              }}
              onSelectCodeTarget={(p) => void handleOpenSourceFile(p)}
              onSaveModuleFile={handleSaveSourceFile}
              hasGeminiKey={hasGeminiKey}
              hasPiperTts={hasPiperTts}
              onConvertCaptionsToAudio={handleConvertCaptionsToAudio}
              isCollapsed={!showBottomPanel}
              onToggleCollapse={() => setShowBottomPanel(false)}
            />
          </div>

          <VisualInspector
            composition={activeComposition}
            selectedElement={selectedElement}
            libraryElements={libraryElements}
            assets={activeProject.assets}
            captionCount={
              parsedElements.filter(
                (el) =>
                  el.componentName === 'KineticCaptions' &&
                  String(el.props.transcript ?? '').trim().length > 0
              ).length
            }
            hasGeminiKey={hasGeminiKey}
            hasPiperTts={hasPiperTts}
            onConvertCaptionsToAudio={handleConvertCaptionsToAudio}
            onUpdateCompositionMeta={handleUpdateCompositionMeta}
            onUpdateElementProp={handleUpdateElementProp}
            onUpdateSequenceTiming={handleUpdateSequenceTiming}
            onOpenLibraryInsert={() => setActiveTab('library')}
            onPromoteSelected={handlePromoteSelected}
            onRemoveElement={handleRemoveElement}
            isCollapsed={!showRightPanel}
            onToggleCollapse={() => setShowRightPanel(false)}
          />
        </main>
      )}

      {activeTab === 'library' && (
        <SharedLibraryView
          elements={libraryElements}
          usageMap={usageMap}
          templates={sceneTemplates}
          activeProjectName={activeProject.meta.name}
          onInsertIntoActiveComposition={handleInsertLibraryElement}
          onUpdateLibraryElement={handleUpdateLibraryElement}
          onInsertTemplate={handleInsertSceneTemplate}
          onDeleteTemplate={handleDeleteSceneTemplate}
        />
      )}

      {activeTab === 'brands' && (
        <BrandsView
          brands={brands}
          activeProjectBrandId={activeProject.meta.brandId}
          activeProjectName={activeProject.meta.name}
          onApplyBrandToProject={handleApplyBrandToProject}
          onSaveBrands={handleSaveBrands}
        />
      )}

      {activeTab === 'laboratory' && (
        <LaboratoryView
          activeProject={activeProject}
          usageMap={usageMap}
          libraryElements={libraryElements}
        />
      )}

      {activeTab === 'agent' && (
        <AgentGatewayView
          projectId={activeProject.meta.id}
          composition={activeComposition}
          hasGeminiKey={hasGeminiKey}
          hasPiperTts={hasPiperTts}
          onConvertCaptionsToAudio={handleConvertCaptionsToAudio}
          onProjectUpdated={(updatedProject) => {
            setProjects((prev) =>
              prev.map((p) =>
                p.meta.id === updatedProject.meta.id ? updatedProject : p
              )
            );
          }}
          onInsertGeneratedAudio={async (updatedProject, asset) => {
            const targetComp =
              updatedProject.compositions.find(
                (c) => c.id === activeComposition.id
              ) ?? updatedProject.compositions[0];
            if (!targetComp) return;
            const startFrame = Math.min(
              Math.max(0, frame),
              Math.max(0, targetComp.durationInFrames - 30)
            );
            const audioFrames =
              asset.durationSec && asset.durationSec > 0
                ? secondsToFrames(asset.durationSec, targetComp.fps, 0.2, 30)
                : Math.min(180, targetComp.durationInFrames - startFrame);
            const requiredTotal = Math.max(
              targetComp.durationInFrames,
              startFrame + audioFrames
            );
            const nextTsx = insertAudioSequenceIntoTsx(
              targetComp.tsxCode,
              asset.url,
              startFrame,
              audioFrames
            );
            const nextProject: StudioProject = {
              ...updatedProject,
              compositions: updatedProject.compositions.map((c) =>
                c.id === targetComp.id
                  ? { ...c, durationInFrames: requiredTotal, tsxCode: nextTsx }
                  : c
              ),
            };
            setUndoStack((prev) => [...prev.slice(-24), targetComp.tsxCode]);
            setRedoStack([]);
            await persistProject(nextProject, true);
            await compileTsxCode(
              nextTsx,
              nextProject.meta.id,
              targetComp.entryFile
            );
            const nextEls = extractExplicitElements(nextTsx);
            setSelectedElementIndex(Math.max(0, nextEls.length - 1));
            setActiveTab('studio');
            showToast(
              `Pista <Audio> "${asset.name}" insertada (${audioFrames}f a partir de ${startFrame}f).`
            );
          }}
          onApplyApprovedTsx={async (code) => {
            updateActiveCompositionTsx(code, true, true);
            await compileTsxCode(
              code,
              activeProject.meta.id,
              activeComposition.entryFile
            );
            setActiveTab('studio');
            showToast('TSX aprobado e integrado en la composición.');
          }}
          onApplyApprovedUnified={async ({
            tsxCode,
            durationInFrames,
            assets,
          }) => {
            const existingUrls = new Set(assets.map((a) => a.url));
            const mergedAssets = [
              ...activeProject.assets.filter((a) => !existingUrls.has(a.url)),
              ...assets,
            ];
            const nextProject: StudioProject = {
              ...activeProject,
              assets: mergedAssets,
              compositions: activeProject.compositions.map((c) =>
                c.id === activeComposition.id
                  ? { ...c, durationInFrames, tsxCode }
                  : c
              ),
            };
            setUndoStack((prev) => [
              ...prev.slice(-24),
              activeComposition.tsxCode,
            ]);
            setRedoStack([]);
            await persistProject(nextProject, true);
            await compileTsxCode(
              tsxCode,
              activeProject.meta.id,
              activeComposition.entryFile
            );
            setFrame(0);
            setSelectedElementIndex(0);
            setActiveTab('studio');
            showToast(
              `TSX, ${assets.length} audio(s) TTS y duración (${durationInFrames}f) integrados.`
            );
          }}
        />
      )}

      <NewProjectModal
        isOpen={showNewProject}
        brands={brands}
        onClose={() => setShowNewProject(false)}
        onCreate={handleCreateProject}
      />

      <RenderExportModal
        isOpen={showExportModal}
        project={activeProject}
        composition={activeComposition}
        onClose={() => setShowExportModal(false)}
      />

      <Model3dPreviewModal
        asset={previewModel3dAsset}
        onClose={() => setPreviewModel3dAsset(null)}
        onInsert={(asset) => {
          setPreviewModel3dAsset(null);
          handleInsertModel3dAsset(asset);
        }}
      />
    </div>
  );
}
