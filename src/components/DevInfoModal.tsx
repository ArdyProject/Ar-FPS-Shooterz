import { useState } from 'react';
import { Code2, ExternalLink, Shield, X } from 'lucide-react';

interface DevInfoModalProps {
  onClose: () => void;
  showPermanentSkipOption?: boolean;
}

export const SKIP_DEV_POPUP_KEY = 'ar_fps_skip_dev_info';

export function DevInfoModal({ onClose, showPermanentSkipOption = true }: DevInfoModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(
    () => localStorage.getItem(SKIP_DEV_POPUP_KEY) === 'true'
  );

  const handleConfirm = () => {
    if (dontShowAgain) {
      localStorage.setItem(SKIP_DEV_POPUP_KEY, 'true');
    } else {
      localStorage.removeItem(SKIP_DEV_POPUP_KEY);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111622] border border-amber-500/40 rounded-xl p-5 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="./icon.png"
              alt="Ar FPS Shooterz"
              className="w-14 h-14 rounded-xl border border-amber-400/60 object-cover shrink-0"
            />
            <div>
              <span className="text-[10px] font-mono-num uppercase tracking-widest text-amber-400 font-bold">
                Developer Information
              </span>
              <h2 className="font-display text-lg font-extrabold text-white leading-tight">
                Ar FPS Shooterz
              </h2>
              <p className="text-xs text-slate-400">Tactical WiFi LAN &amp; Bluetooth 3D FPS</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConfirm}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 p-3.5 rounded-lg bg-[#0b0e16] border border-slate-800 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              Developer
            </span>
            <span className="font-display font-bold text-white text-right">
              ARDY LASRO GANDA SIHOMBING
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-sky-400" />
              GitHub
            </span>
            <a
              href="https://github.com/ArdyProject"
              target="_blank"
              rel="noreferrer"
              className="font-mono-num font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
            >
              <span>ArdyProject</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {showPermanentSkipOption && (
          <label className="mt-3.5 flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
            />
            <span>Jangan tampilkan info developer otomatis saat membuka game</span>
          </label>
        )}

        <button
          type="button"
          onClick={handleConfirm}
          className="mt-4 w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer"
        >
          Lanjutkan ke Ar FPS Shooterz
        </button>
      </div>
    </div>
  );
}
