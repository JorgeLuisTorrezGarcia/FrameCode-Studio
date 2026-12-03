import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  Check,
  Eye,
  FileCode2,
  FileJson,
  FilePlus2,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Music,
  PanelLeftClose,
  Pencil,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ParsedJsxElement,
  ProjectAsset,
  ProjectSourceFile,
  StudioProject,
} from '../types/studio';

interface ProjectExplorerProps {
  projects: StudioProject[];
  activeProject: StudioProject;
  activeCompositionId: string;
  elements: ParsedJsxElement[];
  sourceFiles?: ProjectSourceFile[];
  activeCodeFilePath?: string | null;
  selectedElementIndex: number | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onSelectComposition: (compId: string) => void;
  onCreateEmptyComposition: () => void;
  onSelectElement: (idx: number | null) => void;
  onOpenSourceFile?: (filePath: string) => void;
  onCreateSourceFile?: (filePath: string, content: string) => Promise<void>;
  onDeleteSourceFile?: (filePath: string) => Promise<void>;
  onAddAsset: (asset: ProjectAsset) => void;
  onUploadAsset: (file: File) => Promise<void>;
  onRenameAsset?: (asset: ProjectAsset, nextName: string) => Promise<void>;
  onDeleteAsset?: (asset: ProjectAsset) => Promise<void>;
  onInsertAudioAsset: (
    asset: ProjectAsset,
    options?: { role?: 'narration' | 'music' }
  ) => void;
  onInsertModel3dAsset?: (asset: ProjectAsset) => void;
  onPreviewModel3d?: (asset: ProjectAsset) => void;
  onInsertSubtitleAsset?: (asset: ProjectAsset) => Promise<void>;
  onSaveSceneAsTemplate?: (
    name: string,
    description: string,
    category: string
  ) => Promise<void>;
  onUndo: () => void;
  onRedo: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const ProjectExplorer: React.FC<ProjectExplorerProps> = ({
  projects,
  activeProject,
  activeCompositionId,
  elements,
  sourceFiles = [],
  activeCodeFilePath = null,
  selectedElementIndex,
  canUndo,
  canRedo,
  onSelectProject,
  onOpenNewProject,
  onSelectComposition,
  onCreateEmptyComposition,
  onSelectElement,
  onOpenSourceFile,
  onCreateSourceFile,
  onDeleteSourceFile,
  onAddAsset,
  onUploadAsset,
  onRenameAsset,
  onDeleteAsset,
  onInsertAudioAsset,
  onInsertModel3dAsset,
  onPreviewModel3d,
  onInsertSubtitleAsset,
  onSaveSceneAsTemplate,
  onUndo,
  onRedo,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [showAssetForm, setShowAssetForm] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<ProjectAsset['type']>('image');
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showNewModuleForm, setShowNewModuleForm] = useState(false);
  const [newModulePath, setNewModulePath] = useState('Compositions/Escena2.tsx');
  const [moduleError, setModuleError] = useState<string | null>(null);

  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);

  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAsset(true);
    setUploadError(null);
    try {
      await onUploadAsset(file);
      setShowAssetForm(false);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Error subiendo archivo'
      );
    } finally {
      setUploadingAsset(false);
      e.target.value = '';
    }
  };

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    onAddAsset({
      id: `asset-${Date.now()}`,
      name: assetName.trim(),
      type: assetType,
      url: `/workspace/${activeProject.meta.id}/public/${assetName.trim()}`,
      note: 'Recurso local registrado',
    });
    setAssetName('');
    setShowAssetForm(false);
  };

  return (
    <aside
      aria-label="Explorador de proyecto"
      data-tour="studio-explorer"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className={
        isCollapsed
          ? 'hidden'
          : 'w-64 shrink-0 border-r border-slate-800/90 bg-[#0D131F] flex flex-col min-h-0'
      }
    >
      {/* Project selector + Undo/Redo */}
      <div className="p-3 border-b border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="active-project-select"
            className="text-xs font-semibold text-slate-300"
          >
            Proyecto activo
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Deshacer cambio"
              className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 rounded hover:bg-slate-800"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Rehacer cambio"
              className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 rounded hover:bg-slate-800"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Ocultar explorador de proyecto"
                title="Ocultar explorador"
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <select
          id="active-project-select"
          value={activeProject.meta.id}
          onChange={(e) => onSelectProject(e.target.value)}
          className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
        >
          {projects.map((p) => (
            <option key={p.meta.id} value={p.meta.id}>
              {p.meta.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenNewProject}
          className="w-full px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#161E2E] hover:bg-slate-800 border border-slate-700/80 rounded-md flex items-center justify-center gap-1.5"
        >
          <FolderPlus className="w-3.5 h-3.5 text-blue-400" />
          <span>Nuevo proyecto</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {/* Compositions */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">
              Composiciones
            </span>
            <button
              type="button"
              onClick={onCreateEmptyComposition}
              aria-label="Crear nueva composición vacía"
              className="px-2 py-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 flex items-center gap-1 rounded hover:bg-slate-800/60"
            >
              <Plus className="w-3 h-3" />
              <span>Vacía</span>
            </button>
          </div>
          <div className="space-y-1">
            {activeProject.compositions.map((comp) => {
              const active = comp.id === activeCompositionId;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onSelectComposition(comp.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                      : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{comp.name}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    {comp.width}×{comp.height}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scene elements */}
        <div>
          <div className="flex items-center justify-between mb-2 gap-1">
            <span className="text-xs font-semibold text-slate-400">
              Nodos JSX en escena
            </span>
            <div className="flex items-center gap-1.5">
              {onSaveSceneAsTemplate && elements.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowTemplateForm((v) => !v)}
                  aria-label="Guardar escena como plantilla"
                  title="Guardar como plantilla reutilizable"
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Plantilla</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectElement(null)}
                className="text-[11px] text-slate-500 hover:text-slate-300"
              >
                Ver raíz
              </button>
            </div>
          </div>

          {showTemplateForm && onSaveSceneAsTemplate && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!tplName.trim()) return;
                setSavingTpl(true);
                try {
                  await onSaveSceneAsTemplate(
                    tplName.trim(),
                    tplDesc.trim(),
                    'Personalizada'
                  );
                  setTplName('');
                  setTplDesc('');
                  setShowTemplateForm(false);
                } finally {
                  setSavingTpl(false);
                }
              }}
              className="mb-2 p-2 bg-[#0B0F17] border border-emerald-500/30 rounded-md space-y-1.5"
            >
              <input
                type="text"
                aria-label="Nombre de plantilla de escena"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Nombre de plantilla..."
                className="w-full px-2 py-1 text-[11px] bg-[#121826] border border-slate-700 rounded text-slate-100"
              />
              <input
                type="text"
                aria-label="Descripción de plantilla"
                value={tplDesc}
                onChange={(e) => setTplDesc(e.target.value)}
                placeholder="Descripción breve (opcional)"
                className="w-full px-2 py-1 text-[11px] bg-[#121826] border border-slate-700 rounded text-slate-100"
              />
              <button
                type="submit"
                disabled={savingTpl || !tplName.trim()}
                className="w-full px-2 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded disabled:opacity-50"
              >
                {savingTpl ? 'Guardando...' : 'Guardar en Plantillas'}
              </button>
            </form>
          )}

          {elements.length === 0 ? (
            <div className="text-xs text-slate-500 px-2 py-2 border border-dashed border-slate-800 rounded-md">
              Composición vacía sin nodos aún.
            </div>
          ) : (
            <div className="space-y-1">
              {elements.map((el) => {
                const selected = selectedElementIndex === el.index;
                return (
                  <button
                    key={`${el.componentName}-${el.index}`}
                    type="button"
                    onClick={() => onSelectElement(el.index)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{el.componentName}</span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      L{el.line}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Confined local modules in workspace/<project>/src/ */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">
              Módulos locales (src/)
            </span>
            {onCreateSourceFile && (
              <button
                type="button"
                onClick={() => {
                  setModuleError(null);
                  setShowNewModuleForm((v) => !v);
                }}
                aria-label="Crear módulo local en src"
                className="px-2 py-1 text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1 rounded hover:bg-slate-800/60"
              >
                <FilePlus2 className="w-3 h-3" />
                <span>+ Módulo</span>
              </button>
            )}
          </div>

          {showNewModuleForm && onCreateSourceFile && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = newModulePath.trim();
                if (!trimmed) return;
                setModuleError(null);
                const ext = trimmed.split('.').pop()?.toLowerCase() ?? '';
                const baseSymbol =
                  trimmed
                    .split('/')
                    .pop()
                    ?.replace(/\.[^.]+$/, '')
                    .replace(/[^A-Za-z0-9]/g, '') || 'ModuloLocal';
                const starter =
                  ext === 'json'
                    ? JSON.stringify(
                        {
                          titulo: 'Escena modular',
                          subtitulo: 'Importado desde JSON local',
                          acento: '#10B981',
                        },
                        null,
                        2
                      )
                    : ext === 'ts' || ext === 'js'
                      ? `export const ${baseSymbol.toUpperCase()}_ACCENT = '#10B981';\n\nexport function formatearEtiqueta(texto: string): string {\n  return texto.trim();\n}\n`
                      : `import React from 'react';\nimport { Sequence } from 'remotion';\nimport { AnimatedTitle } from '@framecode/elements';\n\nexport const ${baseSymbol}: React.FC<{ from?: number; durationInFrames?: number }> = ({\n  from = 0,\n  durationInFrames = 90,\n}) => {\n  return (\n    <Sequence from={from} durationInFrames={durationInFrames}>\n      <AnimatedTitle\n        title="${baseSymbol}"\n        subtitle="Escena importada desde módulo local"\n        accentColor="#10B981"\n      />\n    </Sequence>\n  );\n};\n`;
                try {
                  await onCreateSourceFile(trimmed, starter);
                  setShowNewModuleForm(false);
                } catch (err) {
                  setModuleError(
                    err instanceof Error ? err.message : 'Error creando módulo'
                  );
                }
              }}
              className="mb-2 p-2 bg-[#0B0F17] border border-slate-800 rounded-md space-y-2"
            >
              <input
                type="text"
                aria-label="Ruta del módulo dentro de src"
                value={newModulePath}
                onChange={(e) => setNewModulePath(e.target.value)}
                placeholder="Compositions/Escena2.tsx"
                className="w-full px-2 py-1 text-[11px] font-mono bg-[#121826] border border-slate-700 rounded text-slate-100"
              />
              {moduleError && (
                <p className="text-[11px] text-red-400">{moduleError}</p>
              )}
              <button
                type="submit"
                className="w-full px-2 py-1 text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white rounded"
              >
                Crear en src/
              </button>
            </form>
          )}

          {sourceFiles.length === 0 ? (
            <div className="text-xs text-slate-500 px-2 py-1.5">
              Sin módulos locales adicionales.
            </div>
          ) : (
            <div className="space-y-1">
              {sourceFiles.map((file) => {
                const isCompEntry = activeProject.compositions.some(
                  (c) => c.entryFile.replace(/^\/+/, '') === file.path
                );
                const isActive = activeCodeFilePath === file.path;
                const IconComp =
                  file.extension === '.json' ? FileJson : FileCode2;
                return (
                  <div
                    key={file.path}
                    className={`flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs ${
                      isActive
                        ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                        : 'text-slate-300 hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSourceFile?.(file.path)}
                      className="flex-1 min-w-0 text-left flex items-center gap-1.5 truncate"
                      title={file.path}
                    >
                      <IconComp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate font-mono text-[11px]">
                        {file.relativeToSrc}
                      </span>
                    </button>
                    {!isCompEntry && onDeleteSourceFile && (
                      <button
                        type="button"
                        onClick={() => void onDeleteSourceFile(file.path)}
                        aria-label={`Eliminar ${file.relativeToSrc}`}
                        className="p-1 text-slate-500 hover:text-red-400 rounded shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Asset Manager */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">
              Recursos multimedia
            </span>
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setShowAssetForm((s) => !s);
              }}
              aria-label="Subir o registrar recurso multimedia"
              className="px-2 py-1 text-[11px] text-slate-300 hover:text-white rounded hover:bg-slate-800/60"
            >
              + Añadir
            </button>
          </div>

          {showAssetForm && (
            <div className="mb-2.5 p-2.5 bg-[#0B0F17] border border-slate-800 rounded-md space-y-2.5">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="Seleccionar archivo multimedia para subir"
                  accept="image/*,video/*,audio/*,.glb,.gltf,.srt,.vtt,.ttf,.otf,.woff,.woff2"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAsset}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-2.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingAsset
                      ? 'Analizando recurso...'
                      : 'Subir (Audio/GLB/SRT/Img)'}
                  </span>
                </button>
                {uploadError && (
                  <p className="mt-1.5 text-[11px] text-red-400">{uploadError}</p>
                )}
              </div>

              <form
                onSubmit={handleAddAsset}
                className="pt-2 border-t border-slate-800/80 space-y-2"
              >
                <div className="text-[11px] text-slate-500">
                  O registrar ruta manual:
                </div>
                <input
                  type="text"
                  aria-label="Nombre de archivo del recurso"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="ej. presentador.glb o subtitulos.srt"
                  className="w-full px-2 py-1 text-xs bg-[#121826] border border-slate-700 rounded text-slate-100"
                />
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Tipo de recurso"
                    value={assetType}
                    onChange={(e) =>
                      setAssetType(e.target.value as ProjectAsset['type'])
                    }
                    className="flex-1 px-2 py-1 text-xs bg-[#121826] border border-slate-700 rounded text-slate-100"
                  >
                    <option value="image">Imagen</option>
                    <option value="audio">Audio</option>
                    <option value="model3d">Modelo 3D (.glb)</option>
                    <option value="subtitle">Subtítulo (.srt/.vtt)</option>
                    <option value="video">Video</option>
                    <option value="svg">SVG</option>
                    <option value="font">Fuente</option>
                  </select>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-xs font-medium bg-slate-700 hover:bg-slate-600 text-white rounded"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeProject.assets.length === 0 ? (
            <div className="text-xs text-slate-500 px-2 py-1.5">
              Sin recursos locales registrados.
            </div>
          ) : (
            <div className="space-y-1.5">
              {activeProject.assets.map((asset) => {
                const AssetIcon =
                  asset.type === 'model3d'
                    ? Box
                    : asset.type === 'audio'
                      ? Music
                      : asset.type === 'video'
                        ? Film
                        : asset.type === 'font' || asset.type === 'subtitle'
                          ? FileText
                          : ImageIcon;
                const isRenaming = renamingAssetId === asset.id;
                const isConfirmDelete = confirmDeleteAssetId === asset.id;

                return (
                  <div
                    key={asset.id}
                    className="px-2.5 py-2 rounded bg-[#0B0F17] border border-slate-800/70 text-xs space-y-1.5"
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (onRenameAsset && renameDraft.trim()) {
                            await onRenameAsset(asset, renameDraft.trim());
                          }
                          setRenamingAssetId(null);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          aria-label={`Nuevo nombre para ${asset.name}`}
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] font-mono bg-[#121826] border border-blue-500/60 rounded text-slate-100"
                        />
                        <button
                          type="submit"
                          aria-label="Confirmar renombrado"
                          className="p-1 text-emerald-400 hover:bg-slate-800 rounded"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Cancelar renombrado"
                          onClick={() => setRenamingAssetId(null)}
                          className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-1.5 truncate text-slate-200 min-w-0">
                          <AssetIcon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              asset.type === 'model3d'
                                ? 'text-cyan-400'
                                : asset.type === 'subtitle'
                                  ? 'text-amber-400'
                                  : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate" title={asset.url}>
                            {asset.name}
                          </span>
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onRenameAsset && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingAssetId(asset.id);
                                setRenameDraft(asset.name);
                                setConfirmDeleteAssetId(null);
                              }}
                              aria-label={`Renombrar ${asset.name}`}
                              title="Renombrar archivo"
                              className="p-1 text-slate-500 hover:text-slate-200 rounded"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          {onDeleteAsset && (
                            isConfirmDelete ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteAsset(asset);
                                  setConfirmDeleteAssetId(null);
                                }}
                                aria-label={`Confirmar eliminar ${asset.name}`}
                                className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-600 text-white rounded"
                              >
                                Borrar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAssetId(asset.id)}
                                aria-label={`Eliminar ${asset.name}`}
                                title="Eliminar archivo"
                                className="p-1 text-slate-500 hover:text-red-400 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {asset.note && (
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {asset.note}
                      </div>
                    )}

                    {asset.type === 'audio' && (
                      <div className="space-y-1.5 pt-0.5">
                        <audio
                          controls
                          preload="none"
                          src={asset.url}
                          className="h-6 w-full opacity-85"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onInsertAudioAsset(asset, { role: 'narration' })
                            }
                            aria-label={`Insertar pista de audio ${asset.name}`}
                            className="flex-1 px-2 py-1 text-[10px] font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 rounded hover:bg-emerald-600/30 whitespace-nowrap"
                          >
                            + &lt;Audio&gt;
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onInsertAudioAsset(asset, { role: 'music' })
                            }
                            aria-label={`Insertar música de fondo ${asset.name}`}
                            title="Insertar como música con auto-ducking"
                            className="px-2 py-1 text-[10px] font-semibold bg-amber-600/20 text-amber-300 border border-amber-500/40 rounded hover:bg-amber-600/30 whitespace-nowrap"
                          >
                            + Música
                          </button>
                        </div>
                      </div>
                    )}

                    {asset.type === 'model3d' && onInsertModel3dAsset && (
                      <div className="flex items-center justify-between gap-1.5 pt-0.5">
                        {onPreviewModel3d ? (
                          <button
                            type="button"
                            onClick={() => onPreviewModel3d(asset)}
                            aria-label={`Vista previa 3D de ${asset.name}`}
                            className="px-2 py-1 text-[10px] font-medium bg-slate-800 text-slate-200 border border-slate-700 rounded hover:bg-slate-700 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3 text-cyan-400" />
                            <span>Vista 3D</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-cyan-300/80 truncate">
                            Presentador 3D
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onInsertModel3dAsset(asset)}
                          aria-label={`Insertar avatar 3D ${asset.name}`}
                          className="px-2 py-1 text-[10px] font-semibold bg-cyan-600/20 text-cyan-300 border border-cyan-500/40 rounded hover:bg-cyan-600/30 whitespace-nowrap shrink-0"
                        >
                          + &lt;Avatar3D&gt;
                        </button>
                      </div>
                    )}

                    {asset.type === 'subtitle' && onInsertSubtitleAsset && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10px] text-amber-300/80 truncate">
                          Subtítulos SRT/VTT
                        </span>
                        <button
                          type="button"
                          onClick={() => void onInsertSubtitleAsset(asset)}
                          aria-label={`Importar subtítulos ${asset.name}`}
                          className="px-2 py-1 text-[10px] font-semibold bg-amber-600/20 text-amber-300 border border-amber-500/40 rounded hover:bg-amber-600/30 whitespace-nowrap shrink-0"
                        >
                          + &lt;KineticCaptions&gt;
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
