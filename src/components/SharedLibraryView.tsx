import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RemotionProvider } from '../engine/remotionContext';
import { SHARED_ELEMENT_COMPONENTS } from '../library/renderElements';
import type { LibraryElement, SceneTemplate } from '../types/studio';

interface SharedLibraryViewProps {
  elements: LibraryElement[];
  usageMap: Record<string, string[]>;
  templates?: SceneTemplate[];
  activeProjectName: string;
  onInsertIntoActiveComposition: (el: LibraryElement) => void;
  onUpdateLibraryElement: (el: LibraryElement) => Promise<void>;
  onInsertTemplate?: (template: SceneTemplate) => void;
  onDeleteTemplate?: (templateId: string) => Promise<void>;
}

const FAMILIES = [
  'Todas',
  'Typography',
  'Backgrounds',
  'UI & Mockups',
  'Data & Education',
  'Animations',
  'Audio & Captions',
  'Scenes & Templates',
];

const STARTER_TEMPLATE_IDS = new Set([
  'tpl-avatar-captions',
  'tpl-product-demo-pip',
  'tpl-title-metrics',
]);

export const SharedLibraryView: React.FC<SharedLibraryViewProps> = ({
  elements,
  usageMap,
  templates = [],
  activeProjectName,
  onInsertIntoActiveComposition,
  onUpdateLibraryElement,
  onInsertTemplate,
  onDeleteTemplate,
}) => {
  const [librarySection, setLibrarySection] = useState<'elements' | 'templates'>(
    'elements'
  );
  const [familyFilter, setFamilyFilter] = useState('Todas');
  const [search, setSearch] = useState('');
  const [inspecting, setInspecting] = useState<LibraryElement | null>(null);
  const [draftVersion, setDraftVersion] = useState('');
  const [draftReadme, setDraftReadme] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(
    null
  );

  const filtered = useMemo(() => {
    return elements.filter((el) => {
      const matchesFam =
        familyFilter === 'Todas' || el.family === familyFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        el.name.toLowerCase().includes(q) ||
        el.importName.toLowerCase().includes(q) ||
        el.description.toLowerCase().includes(q);
      return matchesFam && matchesQuery;
    });
  }, [elements, familyFilter, search]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.elements.some((el) => el.componentName.toLowerCase().includes(q))
    );
  }, [templates, search]);

  const openInspector = (el: LibraryElement) => {
    setInspecting(el);
    setDraftVersion(el.version);
    setDraftReadme(el.readme);
    setSavedNotice(null);
  };

  const handleSaveCentralUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspecting) return;
    await onUpdateLibraryElement({
      ...inspecting,
      version: draftVersion.trim() || inspecting.version,
      readme: draftReadme,
    });
    setSavedNotice(
      `Actualizado en biblioteca central (@framecode/elements v${draftVersion}). Los proyectos vinculados heredan la referencia sin duplicar código.`
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0F17] p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">
              Biblioteca audiovisual centralizada
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Catálogo compartido bajo <span className="font-mono text-slate-300">@framecode/elements</span> y plantillas de escenas listas para insertar en <span className="text-slate-200 font-medium">{activeProjectName}</span>.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Buscar en biblioteca compartida"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                librarySection === 'elements'
                  ? 'Buscar componente o familia...'
                  : 'Buscar plantilla o bloque...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#121826] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Section switcher: Components vs Scene Templates */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#121826] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setLibrarySection('elements')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                librarySection === 'elements'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Componentes ({elements.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLibrarySection('templates')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                librarySection === 'templates'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Plantillas de escena ({templates.length})</span>
            </button>
          </div>
        </div>

        {librarySection === 'templates' ? (
          filteredTemplates.length === 0 ? (
            <div className="p-12 text-center border border-slate-800 rounded-xl text-sm text-slate-400">
              No hay plantillas de escena que coincidan con tu búsqueda. Puedes guardar cualquier escena desde el botón «Plantilla» del Explorador en Studio.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTemplates.map((tpl) => {
                const isStarter = STARTER_TEMPLATE_IDS.has(tpl.id);
                const confirming = confirmDeleteTplId === tpl.id;
                return (
                  <article
                    key={tpl.id}
                    className="bg-[#121826] border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-blue-300 font-medium">
                          {tpl.category}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {tpl.durationInFrames}f · {tpl.createdAt}
                        </span>
                      </div>

                      <div>
                        <h2 className="text-sm font-semibold text-slate-100">
                          {tpl.name}
                        </h2>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-400">
                          Bloques incluidos ({tpl.elements.length}):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {tpl.elements.map((el, idx) => (
                            <span
                              key={`${tpl.id}-${el.componentName}-${idx}`}
                              className="px-2 py-0.5 text-[11px] font-mono rounded bg-[#0B0F17] border border-slate-800 text-slate-300"
                            >
                              {el.componentName} (+{el.fromOffset}f)
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-800/80">
                      {onInsertTemplate && (
                        <button
                          type="button"
                          onClick={() => onInsertTemplate(tpl)}
                          className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Insertar plantilla</span>
                        </button>
                      )}
                      {onDeleteTemplate && !isStarter && (
                        confirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteTemplate(tpl.id);
                                setConfirmDeleteTplId(null);
                              }}
                              className="px-2.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTplId(null)}
                              className="px-2 py-2 text-xs text-slate-300 hover:text-white bg-[#1A2234] rounded-lg"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTplId(tpl.id)}
                            aria-label={`Eliminar plantilla ${tpl.name}`}
                            className="p-2 text-slate-400 hover:text-red-400 bg-[#1A2234] border border-slate-700 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <>
            {/* Family filter tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {FAMILIES.map((fam) => {
                const active = familyFilter === fam;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setFamilyFilter(fam)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#121826] text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {fam}
                  </button>
                );
              })}
            </div>

            {/* Grid */}
            {filtered.length === 0 ? (
              <div className="p-12 text-center border border-slate-800 rounded-xl text-sm text-slate-400">
                No se encontraron elementos compartidos para los filtros actuales.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filtered.map((el) => {
                  const Comp = SHARED_ELEMENT_COMPONENTS[el.importName];
                  const consumers = usageMap[el.importName] ?? [];
                  return (
                    <article
                      key={el.id}
                      className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden flex flex-col"
                    >
                      {/* Live animated deterministic preview at mid-frame */}
                      <div className="aspect-video w-full bg-[#080B12] border-b border-slate-800 relative overflow-hidden">
                        <div
                          style={{
                            width: 1920,
                            height: 1080,
                            transform: 'scale(0.215)',
                            transformOrigin: 'top left',
                          }}
                          className="pointer-events-none"
                        >
                          <RemotionProvider
                            frame={36}
                            config={{
                              width: 1920,
                              height: 1080,
                              fps: 30,
                              durationInFrames: 120,
                              id: el.id,
                            }}
                          >
                            {Comp ? <Comp {...el.defaults} /> : null}
                          </RemotionProvider>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-slate-100">
                              {el.name}
                            </h2>
                            <span className="text-xs font-mono text-slate-400">
                              v{el.version}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 flex items-center gap-2">
                            <span>{el.family}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-300">
                              {el.importName}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            {el.description}
                          </p>
                          <div className="text-[11px] text-slate-500 pt-1">
                            {consumers.length > 0
                              ? `Referenciado en: ${consumers.join(', ')}`
                              : 'Disponible para referenciar sin duplicación'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => onInsertIntoActiveComposition(el)}
                            className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Insertar en escena</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openInspector(el)}
                            aria-label={`Inspeccionar contrato técnico de ${el.name}`}
                            className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#1A2234] border border-slate-700 rounded-lg flex items-center gap-1"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            <span>Contrato</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Technical contract inspector modal */}
        {inspecting && (
          <div
            className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="contract-modal-title"
          >
            <div className="w-full max-w-2xl bg-[#121826] border border-slate-800 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h2 id="contract-modal-title" className="text-base font-semibold text-slate-100">
                    {inspecting.importName} — Contrato centralizado
                  </h2>
                  <p className="text-xs text-slate-400">
                    Ubicación central: library/elements/{inspecting.id}/index.tsx
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspecting(null)}
                  className="px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-slate-700 rounded-lg"
                >
                  Cerrar
                </button>
              </div>

              <form
                onSubmit={handleSaveCentralUpdate}
                className="p-6 overflow-y-auto space-y-4"
              >
                {savedNotice && (
                  <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lib-version" className="block text-xs text-slate-400 mb-1">
                      Versión semántica
                    </label>
                    <input
                      id="lib-version"
                      type="text"
                      value={draftVersion}
                      onChange={(e) => setDraftVersion(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">
                      Impacto entre proyectos (QA-12)
                    </div>
                    <div className="px-3 py-1.5 text-xs bg-[#0B0F17] border border-slate-800 rounded-md text-slate-300 flex items-center gap-1.5">
                      <ArrowUpRight className="w-3.5 h-3.5 text-blue-400" />
                      <span>
                        {(usageMap[inspecting.importName] ?? []).length} proyecto(s) vinculado(s)
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="lib-readme" className="block text-xs text-slate-400 mb-1">
                    Documentación del recurso (README.md)
                  </label>
                  <input
                    id="lib-readme"
                    type="text"
                    value={draftReadme}
                    onChange={(e) => setDraftReadme(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
                  />
                </div>

                <div>
                  <div className="text-xs text-slate-400 mb-1">
                    Implementación TSX compartida (index.tsx)
                  </div>
                  <pre className="p-3 text-xs font-mono bg-[#080B12] border border-slate-800 rounded-lg text-slate-300 overflow-x-auto max-h-52">
                    {inspecting.code}
                  </pre>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    Guardar versión en biblioteca central
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
