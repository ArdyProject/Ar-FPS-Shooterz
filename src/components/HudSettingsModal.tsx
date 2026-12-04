import { useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  Sun,
  X
} from 'lucide-react';
import {
  HUD_CONTROL_LABELS,
  resetHudLayout,
  saveHudLayout,
  type HudControlKey,
  type HudLayoutConfig
} from '../game/hudLayout';
import type { WakeLockStatus } from '../game/wakeLock';
import { soundEngine } from '../game/audio';

interface HudSettingsModalProps {
  layout: HudLayoutConfig;
  wakeLock: WakeLockStatus;
  onChangeLayout: (next: HudLayoutConfig) => void;
  onClose: () => void;
}

const CONTROL_KEYS: HudControlKey[] = [
  'joystick',
  'fire',
  'ads',
  'switchSlot',
  'reload',
  'jump',
  'crouch'
];

export function HudSettingsModal({
  layout,
  wakeLock,
  onChangeLayout,
  onClose
}: HudSettingsModalProps) {
  const [selected, setSelected] = useState<HudControlKey>('fire');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ key: HudControlKey; pointerId: number } | null>(null);

  const selectedPlacement = layout.controls[selected];

  const updateControl = (key: HudControlKey, patch: Partial<{ xPct: number; yPct: number; scale: number }>) => {
    const next: HudLayoutConfig = {
      ...layout,
      controls: {
        ...layout.controls,
        [key]: {
          ...layout.controls[key],
          ...patch
        }
      }
    };
    onChangeLayout(next);
    saveHudLayout(next);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || drag.pointerId !== e.pointerId) return;
    const rect = stage.getBoundingClientRect();
    const xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(12, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    updateControl(drag.key, {
      xPct: Math.round(xPct * 10) / 10,
      yPct: Math.round(yPct * 10) / 10
    });
  };

  const stopDrag = () => {
    draggingRef.current = null;
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handleStagePointerMove}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      className="pointer-events-auto fixed inset-0 z-50 bg-[#0b0d11]/92 backdrop-blur-sm select-none overflow-hidden"
    >
      {/* Subtle tactical grid background */}
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
          backgroundSize: '36px 36px'
        }}
      />

      {/* Top Compact Toolbar */}
      <div className="relative z-20 mx-auto mt-3 max-w-4xl px-3">
        <div className="bg-[#121620]/95 border border-slate-700 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-2.5">
            <Move className="w-4 h-4 text-amber-400" />
            <div>
              <div className="font-display font-bold text-xs md:text-sm text-white">
                Setelan Tata Letak & Ukuran HUD
              </div>
              <div className="text-[11px] text-slate-400">
                Geser tombol langsung di layar, lalu atur ukuran tombol terpilih: <strong className="text-amber-300">{HUD_CONTROL_LABELS[selected]}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Scale slider for selected button */}
            <div className="flex items-center gap-2 bg-[#0b0d11] border border-slate-800 rounded px-2.5 py-1">
              <button
                type="button"
                onClick={() =>
                  updateControl(selected, {
                    scale: Math.max(0.65, Number((selectedPlacement.scale - 0.1).toFixed(2)))
                  })
                }
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                title="Perkecil Tombol"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0.65}
                max={1.65}
                step={0.05}
                value={selectedPlacement.scale}
                onChange={(e) => updateControl(selected, { scale: Number(e.target.value) })}
                className="w-24 accent-amber-500 cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  updateControl(selected, {
                    scale: Math.min(1.65, Number((selectedPlacement.scale + 0.1).toFixed(2)))
                  })
                }
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                title="Perbesar Tombol"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-[11px] text-amber-300 w-10 text-right">
                {Math.round(selectedPlacement.scale * 100)}%
              </span>
            </div>

            {/* Opacity slider */}
            <div className="flex items-center gap-1.5 bg-[#0b0d11] border border-slate-800 rounded px-2.5 py-1 text-[11px]">
              <span className="text-slate-400">Opasitas</span>
              <input
                type="range"
                min={0.4}
                max={1.0}
                step={0.05}
                value={layout.opacity}
                onChange={(e) => {
                  const next = { ...layout, opacity: Number(e.target.value) };
                  onChangeLayout(next);
                  saveHudLayout(next);
                }}
                className="w-16 accent-emerald-500 cursor-pointer"
              />
              <span className="font-mono-num text-slate-200 w-8 text-right">
                {Math.round(layout.opacity * 100)}%
              </span>
            </div>

            {/* Keep Screen Awake toggle */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                wakeLock.setEnabled(!wakeLock.enabled);
              }}
              className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                wakeLock.enabled
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
              title="Cegah layar mati otomatis saat bermain"
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Layar Nyala: {wakeLock.enabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeLayout(resetHudLayout());
              }}
              className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                saveHudLayout(layout);
                onClose();
              }}
              className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Simpan</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Draggable & Scalable HUD Controls Preview */}
      {CONTROL_KEYS.map((key) => {
        const cfg = layout.controls[key];
        const isSel = selected === key;

        const baseStyle: React.CSSProperties = {
          left: `${cfg.xPct}%`,
          top: `${cfg.yPct}%`,
          opacity: layout.opacity,
          transform: `translate(-50%, -50%) scale(${cfg.scale})`,
          touchAction: 'none'
        };

        const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setSelected(key);
          draggingRef.current = { key, pointerId: e.pointerId };
        };

        return (
          <div
            key={key}
            style={baseStyle}
            onPointerDown={startDrag}
            className={`absolute cursor-grab active:cursor-grabbing flex items-center justify-center transition-shadow ${
              isSel ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0b0d11] z-20' : 'z-10'
            }`}
          >
            {key === 'joystick' ? (
              <div className="w-28 h-28 rounded-full border-2 border-white/40 bg-black/50 flex items-center justify-center">
                <div className="w-11 h-11 rounded-full bg-amber-500/80 border border-white/60 flex items-center justify-center text-[10px] font-bold text-slate-950">
                  GERAK
                </div>
              </div>
            ) : key === 'fire' ? (
              <div className="w-20 h-20 rounded-full bg-amber-500/85 border-2 border-white flex flex-col items-center justify-center text-slate-950 font-display font-bold text-xs">
                <Crosshair className="w-6 h-6" />
                <span>TEMBAK</span>
              </div>
            ) : (
              <div
                className={`w-13 h-13 rounded-full border text-[10px] font-bold flex items-center justify-center text-center leading-tight px-1 ${
                  key === 'switchSlot'
                    ? 'bg-emerald-700/80 border-emerald-400 text-white'
                    : key === 'reload'
                      ? 'bg-sky-700/80 border-sky-400 text-white'
                      : 'bg-black/65 border-white/40 text-white'
                }`}
              >
                {key === 'ads'
                  ? 'SCOPE'
                  : key === 'jump'
                    ? 'LOMPAT'
                    : key === 'crouch'
                      ? 'JONGKOK'
                      : key === 'switchSlot'
                        ? '1 / 2'
                        : 'RELOAD'}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
