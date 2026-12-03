import React, { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import type { BrandIdentity } from '../types/studio';

interface BrandsViewProps {
  brands: BrandIdentity[];
  activeProjectBrandId: string;
  activeProjectName: string;
  onApplyBrandToProject: (brand: BrandIdentity) => void;
  onSaveBrands: (brands: BrandIdentity[]) => Promise<void>;
}

export const BrandsView: React.FC<BrandsViewProps> = ({
  brands,
  activeProjectBrandId,
  activeProjectName,
  onApplyBrandToProject,
  onSaveBrands,
}) => {
  const [selectedId, setSelectedId] = useState(
    activeProjectBrandId || brands[0]?.id || ''
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const selectedBrand =
    brands.find((b) => b.id === selectedId) ?? brands[0] ?? null;

  const updateBrand = (patch: Partial<BrandIdentity>) => {
    if (!selectedBrand) return;
    const next = brands.map((b) =>
      b.id === selectedBrand.id ? { ...b, ...patch } : b
    );
    void onSaveBrands(next);
  };

  const handleExplicitSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveBrands(brands);
      setSavedMsg('Tokens guardados en library/brands.json');
    } finally {
      setSaving(false);
    }
  };

  if (!selectedBrand) return null;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0F17] p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">
              Identidades visuales y Motion Design System
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Administra paletas, tipografías y curvas de resorte compartidas. Proyecto activo:{' '}
              <span className="text-slate-200 font-medium">{activeProjectName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleExplicitSave}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
          >
            {saving ? 'Guardando...' : 'Guardar tokens globales'}
          </button>
        </div>

        {savedMsg && (
          <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-200">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Brand list */}
          <div className="space-y-3">
            {brands.map((brand) => {
              const isSelected = brand.id === selectedBrand.id;
              const isProjectBrand = brand.id === activeProjectBrandId;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => setSelectedId(brand.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#131B2C] border-blue-500/60'
                      : 'bg-[#121826] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {brand.name}
                    </span>
                    {isProjectBrand && (
                      <span className="text-xs text-emerald-400 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Activa</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {brand.description}
                  </p>
                  <div className="flex items-center gap-1.5 mt-3">
                    {[
                      brand.palette.background,
                      brand.palette.primary,
                      brand.palette.secondary,
                      brand.palette.accent,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: hex }}
                        className="w-5 h-5 rounded border border-white/10"
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Token editor */}
          <div className="lg:col-span-2 bg-[#121826] border border-slate-800 rounded-xl p-6 space-y-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Palette className="w-5 h-5 text-blue-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  {selectedBrand.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onApplyBrandToProject(selectedBrand)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg whitespace-nowrap shrink-0"
              >
                Aplicar identidad al proyecto
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {(
                [
                  ['background', 'Fondo'],
                  ['surface', 'Superficie'],
                  ['primary', 'Primario'],
                  ['accent', 'Acento'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <label
                    htmlFor={`color-${key}`}
                    className="block text-xs text-slate-400"
                  >
                    {label}
                  </label>
                  <div className="flex items-center gap-2 bg-[#0B0F17] p-1.5 rounded-lg border border-slate-800">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={selectedBrand.palette[key]}
                      onChange={(e) =>
                        updateBrand({
                          palette: {
                            ...selectedBrand.palette,
                            [key]: e.target.value,
                          },
                        })
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                    <span className="text-xs font-mono text-slate-300">
                      {selectedBrand.palette[key]}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label htmlFor="motion-easing" className="block text-xs text-slate-400 mb-1">
                  Curva predeterminada
                </label>
                <select
                  id="motion-easing"
                  value={selectedBrand.motion.defaultEasing}
                  onChange={(e) =>
                    updateBrand({
                      motion: {
                        ...selectedBrand.motion,
                        defaultEasing: e.target.value as BrandIdentity['motion']['defaultEasing'],
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                >
                  <option value="spring">Spring (Resorte)</option>
                  <option value="easeOut">Ease Out</option>
                  <option value="easeInOut">Ease In-Out</option>
                  <option value="linear">Linear</option>
                </select>
              </div>
              <div>
                <label htmlFor="motion-damping" className="block text-xs text-slate-400 mb-1">
                  Amortiguamiento (Damping)
                </label>
                <input
                  id="motion-damping"
                  type="number"
                  min={4}
                  max={40}
                  value={selectedBrand.motion.springDamping}
                  onChange={(e) =>
                    updateBrand({
                      motion: {
                        ...selectedBrand.motion,
                        springDamping: Number(e.target.value) || 14,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="motion-stiff" className="block text-xs text-slate-400 mb-1">
                  Rigidez (Stiffness)
                </label>
                <input
                  id="motion-stiff"
                  type="number"
                  min={40}
                  max={300}
                  value={selectedBrand.motion.springStiffness}
                  onChange={(e) =>
                    updateBrand({
                      motion: {
                        ...selectedBrand.motion,
                        springStiffness: Number(e.target.value) || 120,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
