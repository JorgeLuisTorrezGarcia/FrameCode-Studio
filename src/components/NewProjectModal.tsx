import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { BrandIdentity } from '../types/studio';

interface NewProjectModalProps {
  isOpen: boolean;
  brands: BrandIdentity[];
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    description: string;
    category: string;
    brandId: string;
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  }) => Promise<void>;
}

const PRESETS = [
  { label: 'Horizontal 16:9 (1920×1080)', width: 1920, height: 1080 },
  { label: 'Vertical 9:16 (1080×1920)', width: 1080, height: 1920 },
  { label: 'Cuadrado 1:1 (1080×1080)', width: 1080, height: 1080 },
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  brands,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Demostración de Software');
  const [brandId, setBrandId] = useState(brands[0]?.id ?? 'simu-brand');
  const [presetIdx, setPresetIdx] = useState(0);
  const [fps, setFps] = useState(30);
  const [durationSec, setDurationSec] = useState(6);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('El nombre del proyecto debe tener al menos 2 caracteres.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const preset = PRESETS[presetIdx] ?? PRESETS[0];
      await onCreate({
        name: name.trim(),
        description: description.trim(),
        category,
        brandId,
        width: preset.width,
        height: preset.height,
        fps,
        durationInFrames: Math.max(30, Math.round(fps * durationSec)),
      });
      setName('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear el proyecto.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-title"
    >
      <div className="w-full max-w-lg bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 id="new-project-title" className="text-base font-semibold text-slate-100">
            Nuevo proyecto local
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de nuevo proyecto"
            className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="proj-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Nombre del proyecto
            </label>
            <input
              id="proj-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Tutorial Redes Neuronales"
              className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label htmlFor="proj-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
              Descripción
            </label>
            <input
              id="proj-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Video explicativo con composición vacía inicial"
              className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Caso de uso
              </label>
              <select
                id="proj-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Demostración de Software">Demostración de Software</option>
                <option value="Educación Técnica">Educación Técnica</option>
                <option value="Redes Sociales">Redes Sociales</option>
                <option value="Publicidad">Publicidad</option>
              </select>
            </div>

            <div>
              <label htmlFor="proj-brand" className="block text-xs font-medium text-slate-300 mb-1.5">
                Identidad visual
              </label>
              <select
                id="proj-brand"
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 sm:col-span-1">
              <label htmlFor="proj-format" className="block text-xs font-medium text-slate-300 mb-1.5">
                Formato inicial
              </label>
              <select
                id="proj-format"
                value={presetIdx}
                onChange={(e) => setPresetIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="proj-fps" className="block text-xs font-medium text-slate-300 mb-1.5">
                FPS
              </label>
              <select
                id="proj-fps"
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 tabular-nums focus:outline-none focus:border-blue-500"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
            <div>
              <label htmlFor="proj-dur" className="block text-xs font-medium text-slate-300 mb-1.5">
                Duración (seg)
              </label>
              <input
                id="proj-dur"
                type="number"
                min={2}
                max={120}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-slate-100 tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 rounded-lg border border-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {submitting ? 'Creando...' : 'Crear con composición vacía'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
