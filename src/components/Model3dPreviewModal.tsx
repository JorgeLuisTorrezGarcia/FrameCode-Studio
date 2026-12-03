import React, { useState } from 'react';
import { Box, Play, Pause, X } from 'lucide-react';
import { RemotionProvider } from '../engine/remotionContext';
import { Avatar3D } from '../library/Avatar3D';
import type { ProjectAsset } from '../types/studio';

interface Model3dPreviewModalProps {
  asset: ProjectAsset | null;
  onClose: () => void;
  onInsert: (asset: ProjectAsset) => void;
}

export const Model3dPreviewModal: React.FC<Model3dPreviewModalProps> = ({
  asset,
  onClose,
  onInsert,
}) => {
  const [rotationY, setRotationY] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<'closeup' | 'bust' | 'full'>(
    'bust'
  );
  const [speaking, setSpeaking] = useState(true);
  const [previewFrame, setPreviewFrame] = useState(24);
  const [playing, setPlaying] = useState(false);

  React.useEffect(() => {
    if (!asset || !playing) return;
    const id = window.setInterval(() => {
      setPreviewFrame((f) => (f + 1) % 180);
    }, 33);
    return () => window.clearInterval(id);
  }, [asset, playing]);

  if (!asset) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glb-preview-title"
    >
      <div className="w-full max-w-xl bg-[#121826] border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Box className="w-4 h-4 text-cyan-400 shrink-0" />
            <h2
              id="glb-preview-title"
              className="text-sm font-semibold text-slate-100 truncate"
            >
              Vista previa 3D · {asset.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista previa 3D"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative h-72 rounded-xl overflow-hidden border border-slate-800 bg-[#080B12] flex items-center justify-center">
            <RemotionProvider
              frame={previewFrame}
              isPlaying={playing}
              config={{
                width: 640,
                height: 640,
                fps: 30,
                durationInFrames: 180,
                id: 'glb-preview',
              }}
            >
              <Avatar3D
                src={asset.url}
                positionPreset="center"
                cameraPreset={cameraPreset}
                rotationY={rotationY}
                speaking={speaking}
                scale={1}
                showBackdropCard={false}
                showSpeechRing={true}
              />
            </RemotionProvider>
          </div>

          {asset.note && (
            <div className="text-xs font-mono text-cyan-300/90 bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2">
              {asset.note}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Rotación Y</span>
                <span className="font-mono text-slate-200">{rotationY}°</span>
              </div>
              <input
                type="range"
                aria-label="Rotación horizontal del modelo 3D"
                min={-180}
                max={180}
                step={5}
                value={rotationY}
                onChange={(e) => setRotationY(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>

            <div>
              <label
                htmlFor="glb-camera-preset"
                className="block text-slate-400 mb-1"
              >
                Encuadre de cámara
              </label>
              <select
                id="glb-camera-preset"
                value={cameraPreset}
                onChange={(e) =>
                  setCameraPreset(e.target.value as 'closeup' | 'bust' | 'full')
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100"
              >
                <option value="closeup">Primer plano (closeup)</option>
                <option value="bust">Busto (bust)</option>
                <option value="full">Cuerpo completo (full)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center gap-1.5"
              >
                {playing ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Animar</span>
                  </>
                )}
              </button>
              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={speaking}
                  onChange={(e) => setSpeaking(e.target.checked)}
                  className="rounded border-slate-600 accent-cyan-500"
                />
                <span>Simular habla</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                onInsert(asset);
                onClose();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg"
            >
              Insertar &lt;Avatar3D&gt;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
