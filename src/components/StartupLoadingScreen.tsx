import { useEffect, useState } from 'react';
import { ShieldCheck, Wifi, Bluetooth, Sparkles } from 'lucide-react';

interface StartupLoadingScreenProps {
  onFinished: () => void;
}

const LOADING_STEPS = [
  'Memuat Engine 3D & Shader Taktis...',
  'Memeriksa Custom Model .GLB & Audio .WAV...',
  'Mengaktifkan Pemindai WiFi LAN & Bluetooth PAN...',
  'Menyiapkan Arena Ar FPS Shooterz...'
];

export function StartupLoadingScreen({ onFinished }: StartupLoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick((t) => t + 1);
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          window.setTimeout(onFinished, 200);
          return 100;
        }
        return Math.min(100, prev + 4);
      });
    }, 65);

    return () => clearInterval(timer);
  }, [onFinished]);

  const stepIndex = Math.min(
    LOADING_STEPS.length - 1,
    Math.floor((progress / 100) * LOADING_STEPS.length)
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#080a0f] text-slate-100 flex flex-col items-center justify-between p-4 sm:p-8 overflow-hidden">
      {/* Moving Tactical Grid Background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(245,158,11,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.16) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          transform: `translateY(${(tick * 2) % 36}px)`
        }}
      />

      {/* Top Bar */}
      <div className="relative z-10 w-full max-w-4xl flex items-center justify-between text-xs text-slate-400">
        <span className="font-mono-num text-amber-400 font-bold tracking-wider">
          AR FPS SHOOTERZ · v2.0.0
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-emerald-400">
            <Wifi className="w-3.5 h-3.5 animate-pulse" /> WiFi LAN
          </span>
          <span className="flex items-center gap-1 text-sky-400">
            <Bluetooth className="w-3.5 h-3.5 animate-pulse" /> Bluetooth
          </span>
          <button
            type="button"
            onClick={onFinished}
            className="px-2.5 py-1 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
          >
            Lewati
          </button>
        </div>
      </div>

      {/* Center Rotating Emblem & Moving Spectrum Bars */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto">
        <div className="relative w-28 h-28 sm:w-36 sm:h-36 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border-2 border-dashed border-amber-500/70"
            style={{ transform: `rotate(${tick * 6}deg)` }}
          />
          <div
            className="absolute inset-2 rounded-full border border-sky-400/50"
            style={{ transform: `rotate(${-tick * 9}deg)` }}
          />
          <img
            src="./icon.png"
            alt="Ar FPS Shooterz"
            className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl object-cover shadow-lg shadow-amber-500/20 border border-amber-400/60"
          />
        </div>

        <h1 className="mt-4 font-display text-2xl sm:text-4xl font-extrabold tracking-wider uppercase text-white">
          Ar FPS <span className="text-amber-400">Shooterz</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Tactical Multiplayer WiFi LAN · Bluetooth · Custom GLB &amp; Audio Studio</span>
        </p>

        {/* Moving Spectrum Visualizer */}
        <div className="mt-4 flex items-end justify-center gap-1 h-9">
          {Array.from({ length: 24 }).map((_, i) => {
            const wave = Math.abs(Math.sin(tick * 0.28 + i * 0.45));
            const heightPct = Math.max(18, Math.round(wave * 100));
            return (
              <span
                key={i}
                className="w-1.5 sm:w-2 rounded-full transition-all duration-75"
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: i % 3 === 0 ? '#38bdf8' : '#f59e0b'
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Progress Bar & Developer Credit */}
      <div className="relative z-10 w-full max-w-2xl space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-300 font-medium">{LOADING_STEPS[stepIndex]}</span>
          <span className="font-mono-num font-bold text-amber-400">{progress}%</span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-sky-400 transition-all duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Dev: <strong className="text-slate-100">ARDY LASRO GANDA SIHOMBING</strong>
          </span>
          <span>
            GitHub: <strong className="text-amber-400">ArdyProject</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
