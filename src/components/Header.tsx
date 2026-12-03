import React from 'react';
import { Clapperboard, HelpCircle } from 'lucide-react';

export type StudioTab =
  | 'studio'
  | 'library'
  | 'brands'
  | 'laboratory'
  | 'agent';

interface HeaderProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onOpenExport: () => void;
  onStartTour: () => void;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: 'studio', label: 'Estudio' },
  { id: 'library', label: 'Biblioteca' },
  { id: 'brands', label: 'Marca y Tokens' },
  { id: 'laboratory', label: 'Laboratorio' },
  { id: 'agent', label: 'Asistente IA' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenExport,
  onStartTour,
}) => {
  return (
    <header className="h-14 shrink-0 border-b border-slate-800/90 bg-[#0D131F] px-6 flex items-center justify-between gap-8">
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <Clapperboard className="w-5 h-5 text-blue-500 shrink-0" aria-hidden="true" />
        <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          FrameCode Studio
        </span>
      </div>

      <nav
        aria-label="Navegación principal"
        className="flex items-center gap-6 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t ${
                isActive
                  ? 'text-slate-100 border-blue-500'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div
        data-tour="studio-header-actions"
        className="flex items-center gap-2.5 shrink-0"
      >
        <button
          type="button"
          onClick={onStartTour}
          className="px-3 py-2 text-xs font-medium text-slate-300 bg-[#161E2E] hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <HelpCircle className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
          <span>Guía rápida</span>
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          Exportar y Renderizar
        </button>
      </div>
    </header>
  );
};
