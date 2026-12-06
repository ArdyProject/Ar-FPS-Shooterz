import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  Crosshair,
  Gamepad2,
  LogOut,
  RotateCcw,
  Skull,
  Sliders,
  Swords,
  Trophy,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  MAX_HEALTH,
  PRIMARY_WEAPON_IDS,
  WEAPON_SPECS,
  type KillFeedItem,
  type PrimaryWeaponId,
  type RoomState
} from '../shared/types';
import type { LocalHudSnapshot, TouchInputState } from '../game/FpsCanvas';
import type { HudLayoutConfig } from '../game/hudLayout';
import { soundEngine } from '../game/audio';

interface GameHudProps {
  room: RoomState;
  localId: string;
  hud: LocalHudSnapshot;
  killFeed: KillFeedItem[];
  scoreboardOpen: boolean;
  loadoutOpen: boolean;
  hudLayout: HudLayoutConfig;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onToggleScoreboard: (open: boolean) => void;
  onToggleLoadout: (open: boolean) => void;
  onOpenHudSettings: () => void;
  onSelectNextPrimary: (weapon: PrimaryWeaponId) => void;
  onQuickSwitchSlot: (slot: 1 | 2 | 3) => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

export function GameHud({
  room,
  localId,
  hud,
  killFeed,
  scoreboardOpen,
  loadoutOpen,
  hudLayout,
  touchInputRef,
  onToggleScoreboard,
  onToggleLoadout,
  onOpenHudSettings,
  onSelectNextPrimary,
  onQuickSwitchSlot,
  onReturnToLobby,
  onLeaveRoom
}: GameHudProps) {
  const me = room.players.find((p) => p.id === localId);
  const [timeLeftSec, setTimeLeftSec] = useState(room.settings.timeLimitSec);
  const [roundCountdownSec, setRoundCountdownSec] = useState(3);
  const [touchMode, setTouchMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });
  const [muted, setMuted] = useState(!soundEngine.sfxEnabled && !soundEngine.musicEnabled);
  const [killStreakNotif, setKillStreakNotif] = useState<{ count: number; id: string } | null>(null);
  const localKillStreakRef = useRef(0);
  const lastLocalKillAtRef = useRef(0);
  const seenKillIdsRef = useRef<Set<string>>(new Set());

  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const fireTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const updateTimer = () => {
      if (room.matchEndAt) {
        const rem = Math.max(0, Math.ceil((room.matchEndAt - Date.now()) / 1000));
        setTimeLeftSec(rem);
      }
      if (room.nextRoundAt) {
        const remRound = Math.max(1, Math.ceil((room.nextRoundAt - Date.now()) / 1000));
        setRoundCountdownSec(remRound);
      }
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 200);
    return () => window.clearInterval(id);
  }, [room.matchEndAt, room.nextRoundAt]);

  // Local multi-kill streak notifications (1x, 2x, 3x ...)
  useEffect(() => {
    const now = Date.now();
    const myNewKills = killFeed.filter(
      (kf) => kf.killerId === localId && !seenKillIdsRef.current.has(kf.id)
    );
    if (myNewKills.length === 0) return;

    for (const kf of myNewKills) {
      seenKillIdsRef.current.add(kf.id);
    }
    // Keep set from growing forever
    if (seenKillIdsRef.current.size > 40) {
      const keep = new Set(killFeed.map((k) => k.id));
      seenKillIdsRef.current = keep;
    }

    const gapMs = now - lastLocalKillAtRef.current;
    if (gapMs > 8000) {
      localKillStreakRef.current = 0;
    }
    localKillStreakRef.current += myNewKills.length;
    lastLocalKillAtRef.current = now;

    const count = localKillStreakRef.current;
    const notifId = `${now}_${count}`;
    setKillStreakNotif({ count, id: notifId });

    // Extra voice-style callouts for multi kills
    if (count === 1) {
      // single kill already plays kill_confirm in App
    } else if (count === 2) {
      soundEngine.announceVoice('Double kill');
    } else if (count === 3) {
      soundEngine.announceVoice('Triple kill');
    } else if (count >= 4) {
      soundEngine.announceVoice('Multi kill');
    }

    const t = window.setTimeout(() => {
      setKillStreakNotif((prev) => (prev?.id === notifId ? null : prev));
    }, 2200);
    return () => window.clearTimeout(t);
  }, [killFeed, localId]);

  // Reset streak when player dies
  useEffect(() => {
    if (!hud.alive) {
      localKillStreakRef.current = 0;
    }
  }, [hud.alive]);

  const mins = String(Math.floor(timeLeftSec / 60)).padStart(2, '0');
  const secs = String(timeLeftSec % 60).padStart(2, '0');

  const isElimination = room.settings.gameMode === 'elimination';
  const isSniperScoped =
    hud.isAds &&
    (hud.primaryWeapon === 'sniper' || hud.primaryWeapon === 'sniper_semi') &&
    hud.activeSlot === 1;
  const activeWeaponSpec =
    WEAPON_SPECS[
      hud.activeSlot === 2 ? 'kukri' : hud.activeSlot === 3 ? 'bomb' : hud.primaryWeapon
    ];

  const leftTeam = room.players.filter((p) => p.team === 'left').sort((a, b) => b.kills - a.kills);
  const rightTeam = room.players.filter((p) => p.team === 'right').sort((a, b) => b.kills - a.kills);

  const handleJoystickMove = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    touchInputRef.current.moveX = dx / maxR;
    touchInputRef.current.moveY = -dy / maxR;
    touchInputRef.current.sprint = dist > maxR * 0.85 && -dy / maxR > 0.5;
  };

  const resetJoystick = () => {
    setJoyKnob({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.sprint = false;
  };

  const ctrlStyle = (key: keyof HudLayoutConfig['controls']): React.CSSProperties => {
    const c = hudLayout.controls[key];
    return {
      left: `${c.xPct}%`,
      top: `${c.yPct}%`,
      opacity: hudLayout.opacity,
      transform: `translate(-50%, -50%) scale(${c.scale})`
    };
  };

  const leftDisplayScore = isElimination ? room.roundScores.left : room.teamScores.left;
  const rightDisplayScore = isElimination ? room.roundScores.right : room.teamScores.right;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none touch-none">
      {/* Damage Vignette — flash merah lebih kuat saat kena tembak */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse at center, transparent 35%, rgba(185, 28, 28, ${Math.min(0.55, hud.damageFlash * 0.7)}) 100%)`,
            boxShadow: `inset 0 0 140px rgba(220, 38, 38, ${Math.min(0.85, hud.damageFlash)})`
          }}
        />
      )}

      {/* Sniper 3x Optical Scope Overlay — brighter so view is not too dark */}
      {isSniperScoped && hud.alive && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
          <div className="relative w-[min(82vh,82vw)] h-[min(82vh,82vw)] rounded-full border-[5px] border-slate-800/90 bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.72)]">
            {/* Subtle vignette inside scope so edges darken gently without crushing the center */}
            <div
              className="absolute inset-0 rounded-full pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.18) 72%, rgba(0,0,0,0.45) 100%)'
              }}
            />
            <div className="absolute inset-x-0 top-1/2 h-px bg-black/55" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-black/55" />
            <div className="absolute left-1/2 top-1/2 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]" />
            {/* Mild brightness lift so the scoped view stays readable */}
            <div
              className="absolute inset-[8%] rounded-full pointer-events-none mix-blend-screen opacity-25"
              style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.35) 0%, transparent 70%)' }}
            />
          </div>
        </div>
      )}

      {/* Crosshair & Hitmarker & Range Warning */}
      {hud.alive && !isSniperScoped && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative">
            {hud.activeSlot === 2 ? (
              <div className="w-2.5 h-2.5 rounded-full border border-emerald-400/90" />
            ) : (
              <>
                <div className="w-1 h-1 rounded-full bg-white/95" />
                <div
                  className="absolute left-1/2 -translate-x-1/2 bg-white/85"
                  style={{
                    width: '2px',
                    height: '7px',
                    top: activeWeaponSpec.rangeCategory === 'close' ? '-18px' : '-12px'
                  }}
                />
                <div
                  className="absolute left-1/2 -translate-x-1/2 bg-white/85"
                  style={{
                    width: '2px',
                    height: '7px',
                    bottom: activeWeaponSpec.rangeCategory === 'close' ? '-18px' : '-12px'
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 bg-white/85"
                  style={{
                    height: '2px',
                    width: '7px',
                    left: activeWeaponSpec.rangeCategory === 'close' ? '-18px' : '-12px'
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 bg-white/85"
                  style={{
                    height: '2px',
                    width: '7px',
                    right: activeWeaponSpec.rangeCategory === 'close' ? '-18px' : '-12px'
                  }}
                />
              </>
            )}

            {hud.hitmarker !== 'none' && (
              <div
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rotate-45 ${
                  hud.hitmarker === 'head' ? 'text-rose-500' : 'text-white'
                }`}
              >
                <div className="absolute inset-x-0 top-1/2 h-0.5 bg-current" />
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-current" />
              </div>
            )}
          </div>
        </div>
      )}

      {hud.rangeWarning && hud.alive && (
        <div className="absolute top-1/2 mt-8 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-rose-950/90 border border-rose-500 text-[11px] font-display font-bold text-rose-200">
          {hud.rangeWarning}
        </div>
      )}

      {/* Top Center Match Score & Timer */}
      <div className="absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 flex items-center bg-[#0b0d11]/90 border border-slate-800 rounded-md overflow-hidden">
        <div className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-blue-950/60 border-r border-slate-800 flex items-center gap-1.5 sm:gap-2">
          <span className="text-[10px] sm:text-[11px] font-display font-bold text-blue-300">ALPHA</span>
          <span className="font-mono-num text-sm sm:text-lg font-bold text-white">{leftDisplayScore}</span>
        </div>
        <div className="px-2.5 sm:px-3.5 py-0.5 sm:py-1 flex flex-col items-center">
          <span className={`font-mono-num text-xs sm:text-base font-bold ${timeLeftSec <= 30 ? 'text-rose-400' : 'text-amber-400'}`}>
            {mins}:{secs}
          </span>
          <span className="text-[9px] sm:text-[10px] font-mono-num text-slate-400 whitespace-nowrap">
            {isElimination
              ? `RONDE ${room.currentRound}/${room.settings.roundLimit}`
              : `TARGET ${room.settings.killLimit} KILL`}
          </span>
        </div>
        <div className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-rose-950/60 border-l border-slate-800 flex items-center gap-1.5 sm:gap-2">
          <span className="font-mono-num text-sm sm:text-lg font-bold text-white">{rightDisplayScore}</span>
          <span className="text-[10px] sm:text-[11px] font-display font-bold text-rose-300">BRAVO</span>
        </div>
      </div>

      {/* Elimination 3-Second Round Transition Banner */}
      {isElimination && room.roundPhase === 'round_intermission' && room.status === 'playing' && (
        <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 bg-[#10141c]/95 border border-amber-500/70 rounded-lg px-4 sm:px-6 py-2.5 sm:py-3 text-center shadow-2xl">
          <div className="font-display text-xs sm:text-base font-bold text-amber-400">
            {room.lastRoundWinner === 'left'
              ? 'TIM ALPHA MEMENANGKAN RONDE INI!'
              : room.lastRoundWinner === 'right'
                ? 'TIM BRAVO MEMENANGKAN RONDE INI!'
                : 'RONDE SERI!'}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-200 mt-1">
            {room.currentRound >= room.settings.roundLimit
              ? `Menampilkan hasil akhir dalam ${roundCountdownSec} detik...`
              : `Ronde ${room.currentRound + 1} dimulai dalam ${roundCountdownSec} detik...`}
          </div>
        </div>
      )}

      {/* Center Kill Streak Notification (1x KILL, 2x KILL, ...) */}
      {killStreakNotif && (
        <div
          key={killStreakNotif.id}
          className="absolute top-[28%] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center animate-[fadeInScale_0.25s_ease-out]"
        >
          <div
            className={`font-display font-extrabold tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] ${
              killStreakNotif.count >= 3
                ? 'text-3xl sm:text-5xl text-amber-300'
                : killStreakNotif.count === 2
                  ? 'text-2xl sm:text-4xl text-orange-300'
                  : 'text-xl sm:text-3xl text-white'
            }`}
          >
            {killStreakNotif.count}x KILL
          </div>
          {killStreakNotif.count >= 2 && (
            <div className="text-[11px] sm:text-sm font-bold text-amber-200/90 mt-0.5 tracking-widest uppercase">
              {killStreakNotif.count === 2
                ? 'Double Kill'
                : killStreakNotif.count === 3
                  ? 'Triple Kill'
                  : 'Multi Kill'}
            </div>
          )}
        </div>
      )}

      {/* Top Left Kill Feed */}
      <div className="absolute top-2 sm:top-3 left-2 sm:left-3 flex flex-col gap-1 w-40 sm:w-56">
        {killFeed.slice(0, 4).map((kf) => (
          <div
            key={kf.id}
            className="px-2 py-0.5 sm:py-1 rounded bg-[#0b0d11]/85 border border-slate-800 text-[10px] sm:text-xs flex items-center gap-1 truncate"
          >
            <span className={kf.killerTeam === 'left' ? 'text-blue-400 font-semibold truncate' : 'text-rose-400 font-semibold truncate'}>
              {kf.killerName}
            </span>
            <span className="text-slate-500 text-[9px] sm:text-[10px] shrink-0">
              [{WEAPON_SPECS[kf.weapon].shortName}{kf.headshot ? ' HS' : ''}]
            </span>
            <span className={kf.victimTeam === 'left' ? 'text-blue-300 truncate' : 'text-rose-300 truncate'}>
              {kf.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Top Right Action Buttons */}
      <div className="pointer-events-auto absolute top-2 sm:top-3 right-2 sm:right-3 flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => onToggleScoreboard(!scoreboardOpen)}
          className="px-2 sm:px-2.5 py-1.5 rounded bg-[#0b0d11]/90 hover:bg-slate-800 border border-slate-700 text-xs font-display font-bold text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Scoreboard</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleLoadout(!loadoutOpen)}
          className="px-2 sm:px-2.5 py-1.5 rounded bg-[#0b0d11]/90 hover:bg-slate-800 border border-slate-700 text-xs font-display font-bold text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Swords className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Senjata</span>
        </button>

        <button
          type="button"
          onClick={onOpenHudSettings}
          className="px-2 sm:px-2.5 py-1.5 rounded bg-[#0b0d11]/90 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1 cursor-pointer"
          title="Geser & Perbesar/Perkecil Tombol HUD"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span className="hidden md:inline">HUD</span>
        </button>

        <button
          type="button"
          onClick={() => setTouchMode((v) => !v)}
          className={`px-2 py-1.5 rounded border text-xs flex items-center gap-1 cursor-pointer ${
            touchMode
              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
              : 'bg-[#0b0d11]/90 border-slate-700 text-slate-300'
          }`}
          title="Tombol Sentuh Layar (Mobile / APK)"
        >
          <Gamepad2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            soundEngine.setSfxEnabled(!nextMuted);
            soundEngine.setMusicEnabled(!nextMuted);
          }}
          className="px-2 py-1.5 rounded bg-[#0b0d11]/90 border border-slate-700 text-slate-300 cursor-pointer"
          title="Bisu / Suara"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onLeaveRoom}
          className="px-2 py-1.5 rounded bg-[#0b0d11]/90 hover:bg-rose-900/70 border border-slate-700 text-slate-300 cursor-pointer"
          title="Keluar Room"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* PC Hint */}
      {!touchMode && !hud.pointerLocked && !scoreboardOpen && !loadoutOpen && room.status === 'playing' && hud.alive && room.roundPhase === 'fighting' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-[#0b0d11]/90 border border-amber-500/40 text-[11px] text-amber-300">
          Klik layar untuk bidikan mouse · WASD Gerak · Q / 1 / 2 Quick-Switch · R Reload · TAB Scoreboard
        </div>
      )}

      {/* Bottom Left Health Bar */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-3 bg-[#0b0d11]/90 border border-slate-800 rounded-md px-2.5 sm:px-3 py-1.5 sm:py-2 w-36 sm:w-44">
        <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1">
          <span className="font-display font-bold text-slate-300">HP OPERATOR</span>
          <span className="font-mono-num font-bold text-xs sm:text-sm text-white">{hud.health}</span>
        </div>
        <div className="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              hud.health > MAX_HEALTH * 0.5
                ? 'bg-emerald-500'
                : hud.health > MAX_HEALTH * 0.25
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, (hud.health / MAX_HEALTH) * 100))}%` }}
          />
        </div>
      </div>

      {/* Bottom Right Quick-Switch Weapon Slots */}
      <div className="pointer-events-auto absolute bottom-2.5 sm:bottom-3 right-2.5 sm:right-3 flex flex-col items-end gap-1">
        {hud.nextPrimaryWeapon !== hud.primaryWeapon && (
          <div className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/60 text-[10px] text-amber-300">
            Senjata baru aktif saat respawn/ronde baru: {WEAPON_SPECS[hud.nextPrimaryWeapon].shortName}
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onQuickSwitchSlot(1)}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded border text-left transition-colors cursor-pointer ${
              hud.activeSlot === 1
                ? 'bg-[#0b0d11]/95 border-amber-500 text-white'
                : 'bg-[#0b0d11]/80 border-slate-800 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-mono-num">
              <span className="text-amber-400 font-bold">[1]</span>
              <span>{WEAPON_SPECS[hud.primaryWeapon].shortName}</span>
            </div>
            <div className="font-mono-num text-xs sm:text-sm font-bold">
              {hud.isReloading ? 'RELOAD...' : `${hud.ammo} / ∞`}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickSwitchSlot(2)}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded border text-left transition-colors cursor-pointer ${
              hud.activeSlot === 2
                ? 'bg-[#0b0d11]/95 border-emerald-500 text-white'
                : 'bg-[#0b0d11]/80 border-slate-800 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-mono-num">
              <span className="text-emerald-400 font-bold">[2]</span>
              <span>Amok Kukri</span>
            </div>
            <div className="font-mono-num text-[10px] sm:text-[11px] text-slate-300 mt-0.5">Melee 2.7m</div>
          </button>
        </div>
        <div className="text-[9px] sm:text-[10px] text-slate-400 font-mono-num">
          {activeWeaponSpec.name} · Jarak {activeWeaponSpec.range}m · {hud.fps} FPS
        </div>
      </div>

      {/* Customizable Mobile / APK Touch Controls Overlay */}
      {touchMode && hud.alive && !scoreboardOpen && !loadoutOpen && room.status === 'playing' && (
        <>
          {/* Right half drag area for camera aim */}
          <div
            className="pointer-events-auto absolute right-0 top-14 bottom-16 left-1/2"
            onTouchStart={(e) => {
              if (lookTouchRef.current) return;
              const t = e.changedTouches[0];
              lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!lookTouchRef.current) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === lookTouchRef.current.id) {
                  touchInputRef.current.lookDeltaX += t.clientX - lookTouchRef.current.x;
                  touchInputRef.current.lookDeltaY += t.clientY - lookTouchRef.current.y;
                  lookTouchRef.current.x = t.clientX;
                  lookTouchRef.current.y = t.clientY;
                }
              }
            }}
            onTouchEnd={(e) => {
              const active = lookTouchRef.current;
              if (!active) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === active.id) {
                  lookTouchRef.current = null;
                  break;
                }
              }
            }}
            onTouchCancel={() => {
              lookTouchRef.current = null;
            }}
          />

          {/* Customizable Analog Joystick */}
          <div
            ref={joyBaseRef}
            style={ctrlStyle('joystick')}
            onTouchStart={(e) => {
              if (joyTouchIdRef.current !== null) return;
              const t = e.changedTouches[0];
              joyTouchIdRef.current = t.identifier;
              handleJoystickMove(t.clientX, t.clientY);
            }}
            onTouchMove={(e) => {
              if (joyTouchIdRef.current === null) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === joyTouchIdRef.current) {
                  handleJoystickMove(t.clientX, t.clientY);
                }
              }
            }}
            onTouchEnd={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
                  joyTouchIdRef.current = null;
                  resetJoystick();
                  break;
                }
              }
            }}
            onTouchCancel={() => {
              joyTouchIdRef.current = null;
              resetJoystick();
            }}
            className="pointer-events-auto absolute w-28 h-28 rounded-full border-2 border-white/25 bg-black/35 flex items-center justify-center"
          >
            <div
              className="w-11 h-11 rounded-full bg-amber-500/80 border border-white/50"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          {/* Customizable Crouch Button */}
          <button
            type="button"
            style={ctrlStyle('crouch')}
            onTouchStart={() => {
              touchInputRef.current.crouch = !touchInputRef.current.crouch;
            }}
            className="pointer-events-auto absolute w-13 h-13 rounded-full bg-black/55 border border-white/25 text-[10px] font-bold text-white"
          >
            JONGKOK
          </button>

          {/* Customizable Jump Button */}
          <button
            type="button"
            style={ctrlStyle('jump')}
            onTouchStart={() => {
              touchInputRef.current.jump = true;
            }}
            onTouchEnd={() => {
              touchInputRef.current.jump = false;
            }}
            className="pointer-events-auto absolute w-13 h-13 rounded-full bg-black/55 border border-white/25 text-[10px] font-bold text-white"
          >
            LOMPAT
          </button>

          {/* Customizable Scope / ADS Button */}
          <button
            type="button"
            style={ctrlStyle('ads')}
            onTouchStart={() => {
              touchInputRef.current.ads = !touchInputRef.current.ads;
            }}
            className="pointer-events-auto absolute w-13 h-13 rounded-full bg-black/55 border border-white/25 text-[10px] font-bold text-white"
          >
            SCOPE
          </button>

          {/* Customizable Quick Switch 1/2 Button */}
          <button
            type="button"
            style={ctrlStyle('switchSlot')}
            onTouchStart={() => {
              onQuickSwitchSlot(hud.activeSlot === 1 ? 2 : 1);
            }}
            className="pointer-events-auto absolute w-13 h-13 rounded-full bg-emerald-700/75 border border-emerald-400/60 text-[11px] font-bold text-white"
          >
            1 / 2
          </button>

          {/* Customizable Reload Button */}
          <button
            type="button"
            style={ctrlStyle('reload')}
            onTouchStart={() => {
              touchInputRef.current.reload = true;
            }}
            className="pointer-events-auto absolute w-12 h-12 rounded-full bg-sky-700/75 border border-sky-400/60 text-[10px] font-bold text-white"
          >
            RELOAD
          </button>

          {/* Customizable Fire Button (supports drag-to-aim while firing) */}
          <button
            type="button"
            style={ctrlStyle('fire')}
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              fireTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
              touchInputRef.current.firing = true;
            }}
            onTouchMove={(e) => {
              if (!fireTouchRef.current) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === fireTouchRef.current.id) {
                  touchInputRef.current.lookDeltaX += t.clientX - fireTouchRef.current.x;
                  touchInputRef.current.lookDeltaY += t.clientY - fireTouchRef.current.y;
                  fireTouchRef.current.x = t.clientX;
                  fireTouchRef.current.y = t.clientY;
                }
              }
            }}
            onTouchEnd={(e) => {
              const active = fireTouchRef.current;
              if (active) {
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === active.id) {
                    fireTouchRef.current = null;
                    touchInputRef.current.firing = false;
                    break;
                  }
                }
              } else {
                touchInputRef.current.firing = false;
              }
            }}
            onTouchCancel={() => {
              fireTouchRef.current = null;
              touchInputRef.current.firing = false;
            }}
            className="pointer-events-auto absolute w-20 h-20 rounded-full bg-amber-500/85 border-2 border-white text-xs font-display font-bold text-slate-950 flex flex-col items-center justify-center"
          >
            <Crosshair className="w-6 h-6" />
            <span>
              {hud.activeSlot === 2 ? 'TEBAS' : 'TEMBAK'}
            </span>
          </button>
        </>
      )}

      {/* Death / Spectator overlay — kamera tetap jalan, countdown besar, weapon picker kecil */}
      {!hud.alive && room.status === 'playing' && room.roundPhase === 'fighting' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col">
          {/* Red death vignette */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at center, transparent 30%, rgba(80,10,10,0.55) 100%)',
              boxShadow: 'inset 0 0 120px rgba(127,29,29,0.5)'
            }}
          />

          {/* Killer info + killcam / spectator banner */}
          {(() => {
            const myDeath = killFeed.find((k) => k.victimId === localId);
            const inKillcam =
              myDeath != null && Date.now() - myDeath.timestamp < 2600;
            return (
              <div className="relative z-10 mt-3 mx-auto flex flex-col items-center gap-1.5 px-2">
                <div className="px-3 py-1 rounded bg-black/75 border border-slate-700 text-[11px] text-slate-200 font-display font-bold tracking-wide">
                  {inKillcam
                    ? 'KILLCAM · sudut pembunuh'
                    : 'SPECTATOR · geser untuk lihat sekitar'}
                </div>
                {myDeath && (
                  <div className="px-3 py-1.5 rounded-lg bg-rose-950/85 border border-rose-700/70 text-center shadow-lg">
                    <div className="text-[10px] text-rose-300/90 uppercase tracking-wider">
                      Dibunuh oleh
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-white">
                      {myDeath.killerName}
                      {myDeath.headshot && (
                        <span className="ml-1.5 text-[10px] font-bold text-amber-400">
                          HEADSHOT
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5">
                      {WEAPON_SPECS[myDeath.weapon]?.shortName ?? String(myDeath.weapon)}
                      {' · '}
                      <span
                        className={
                          myDeath.killerTeam === 'left' ? 'text-blue-400' : 'text-rose-400'
                        }
                      >
                        {myDeath.killerTeam === 'left' ? 'Alpha' : 'Bravo'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Big countdown center */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center pointer-events-none">
            <Skull className="w-8 h-8 text-rose-500 mb-1 opacity-90" />
            <div className="font-display text-sm sm:text-base font-bold text-white/90 tracking-widest">
              ANDA TERELIMINASI
            </div>
            {isElimination ? (
              <p className="text-[11px] text-slate-300 mt-1">Menunggu ronde selesai…</p>
            ) : (
              <>
                <div className="mt-2 font-mono-num text-5xl sm:text-6xl font-bold text-amber-400 drop-shadow-[0_0_20px_rgba(251,191,36,0.45)]">
                  {hud.respawnInSec}
                </div>
                <p className="text-[11px] text-slate-300 mt-1">
                  RESPAWN · mati ke-{me?.deaths ?? 1} · max 30s
                </p>
                <div className="mt-2 w-40 h-1 rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-200"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          ((me?.respawnAt ? me.respawnAt - Date.now() : 0) /
                            Math.max(1000, (me?.deaths ?? 1) * 3000)) *
                            100
                        )
                      )}%`
                    }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Bottom weapon picker — tidak block kamera penuh */}
          <div className="relative z-10 pointer-events-auto px-2 pb-2.5 pt-1">
            <div className="mx-auto max-w-lg bg-[#0b0d11]/90 border border-slate-700 rounded-lg p-2">
              <div className="text-[10px] text-slate-400 mb-1.5 text-center">
                Senjata saat respawn / ronde berikutnya
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                {PRIMARY_WEAPON_IDS.map((wid) => {
                  const selected = (me?.nextPrimaryWeapon ?? hud.nextPrimaryWeapon) === wid;
                  const spec = WEAPON_SPECS[wid];
                  return (
                    <button
                      key={wid}
                      type="button"
                      onClick={() => {
                        soundEngine.playWeaponSwitch();
                        onSelectNextPrimary(wid);
                      }}
                      className={`py-1.5 px-0.5 rounded border text-[9px] sm:text-[10px] font-display font-bold cursor-pointer ${
                        selected
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {spec.shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-Game Primary Weapon Queue Modal — full overlay with exit */}
      {loadoutOpen && room.status === 'playing' && (
        <div className="pointer-events-auto absolute inset-0 bg-black/85 flex flex-col">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-800 bg-[#0b0e16] shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                Ganti Model Senjata Utama
              </h2>
              <p className="text-[10px] sm:text-[11px] text-amber-300/90 truncate">
                Aktif setelah mati / ronde berikutnya · [1]/[2]/[Q] ganti ke Kukri
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleLoadout(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
            >
              Tutup [B]
            </button>
          </div>
          <div className="flex-1 overflow-y-auto touch-pan-y p-3 sm:p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-w-4xl mx-auto">
              {PRIMARY_WEAPON_IDS.map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const isNext = (me?.nextPrimaryWeapon ?? hud.nextPrimaryWeapon) === wid;
                const isCurrent = hud.primaryWeapon === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => {
                      soundEngine.playWeaponSwitch();
                      onSelectNextPrimary(wid);
                    }}
                    className={`text-left p-2.5 rounded-lg border cursor-pointer transition-colors flex gap-2 ${
                      isNext
                        ? 'bg-amber-500/20 border-amber-500 text-white'
                        : 'bg-[#121620] border-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    {/* Small preview tile */}
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-md bg-[#0b0d11] border border-slate-800 flex items-center justify-center shrink-0 relative overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-slate-600/30 to-transparent" />
                      <span className="font-display font-extrabold text-[10px] sm:text-[11px] text-amber-300 relative z-10 text-center leading-tight px-0.5">
                        {spec.shortName}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-xs truncate">{spec.name}</span>
                        {isNext && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {spec.category} · {spec.range}m
                      </div>
                      <div className="text-[10px] font-mono-num text-amber-400 mt-1">
                        {isCurrent ? 'Dipakai' : isNext ? 'Aktif Respawn' : 'Pilih'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Scoreboard Overlay */}
      {scoreboardOpen && (
        <div className="pointer-events-auto absolute inset-0 bg-black/75 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-[#121620] border border-slate-700 rounded-lg p-3 sm:p-5 max-w-3xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-2 sm:pb-3 border-b border-slate-800 shrink-0">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
                <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                <h2 className="font-display text-sm sm:text-lg font-bold text-white">
                  Scoreboard Pertandingan
                </h2>
                <span className="text-[11px] sm:text-xs font-mono-num text-slate-400">
                  {isElimination
                    ? `Ronde ${room.currentRound}/${room.settings.roundLimit}`
                    : `Target ${room.settings.killLimit} Kill`}{' '}
                  · Sisa {mins}:{secs}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleScoreboard(false)}
                className="px-2.5 sm:px-3 py-1 rounded bg-slate-800 text-xs text-slate-200 shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4 mt-2.5 sm:mt-4 overflow-y-auto min-h-0 flex-1 touch-pan-y pr-0.5">
              <div className="bg-[#0b0d11] border border-slate-800 rounded p-2.5 sm:p-3">
                <div className="flex items-center justify-between pb-1.5 sm:pb-2 border-b border-slate-800">
                  <span className="font-display font-bold text-xs sm:text-sm text-blue-400">TIM KIRI · ALPHA</span>
                  <span className="font-mono-num font-bold text-sm sm:text-base text-white">
                    {isElimination ? `${room.roundScores.left} Ronde (${room.teamScores.left} K)` : `${room.teamScores.left} Kill`}
                  </span>
                </div>
                <table className="w-full text-[11px] sm:text-xs mt-1.5 sm:mt-2">
                  <thead>
                    <tr className="text-slate-500 text-left">
                      <th className="py-1">Operator</th>
                      <th className="py-1">Senjata</th>
                      <th className="py-1 text-right">K</th>
                      <th className="py-1 text-right">D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leftTeam.map((p) => (
                      <tr key={p.id} className={p.id === localId ? 'text-amber-300 font-semibold' : 'text-slate-200'}>
                        <td className="py-1">{p.name}</td>
                        <td className="py-1 text-slate-400">{WEAPON_SPECS[p.primaryWeapon].shortName}</td>
                        <td className="py-1 text-right font-mono-num">{p.kills}</td>
                        <td className="py-1 text-right font-mono-num">{p.deaths}</td>
                      </tr>
                    ))}
                    {leftTeam.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-2.5 text-center text-slate-600">Kosong</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-[#0b0d11] border border-slate-800 rounded p-2.5 sm:p-3">
                <div className="flex items-center justify-between pb-1.5 sm:pb-2 border-b border-slate-800">
                  <span className="font-display font-bold text-xs sm:text-sm text-rose-400">TIM KANAN · BRAVO</span>
                  <span className="font-mono-num font-bold text-sm sm:text-base text-white">
                    {isElimination ? `${room.roundScores.right} Ronde (${room.teamScores.right} K)` : `${room.teamScores.right} Kill`}
                  </span>
                </div>
                <table className="w-full text-[11px] sm:text-xs mt-1.5 sm:mt-2">
                  <thead>
                    <tr className="text-slate-500 text-left">
                      <th className="py-1">Operator</th>
                      <th className="py-1">Senjata</th>
                      <th className="py-1 text-right">K</th>
                      <th className="py-1 text-right">D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rightTeam.map((p) => (
                      <tr key={p.id} className={p.id === localId ? 'text-amber-300 font-semibold' : 'text-slate-200'}>
                        <td className="py-1">{p.name}</td>
                        <td className="py-1 text-slate-400">{WEAPON_SPECS[p.primaryWeapon].shortName}</td>
                        <td className="py-1 text-right font-mono-num">{p.kills}</td>
                        <td className="py-1 text-right font-mono-num">{p.deaths}</td>
                      </tr>
                    ))}
                    {rightTeam.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-2.5 text-center text-slate-600">Kosong</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Match Result Screen */}
      {room.status === 'ended' && (() => {
        const ranked = [...room.players].sort((a, b) => {
          if (b.kills !== a.kills) return b.kills - a.kills;
          return a.deaths - b.deaths;
        });
        const mvp = ranked[0] ?? null;
        const myRank = ranked.findIndex((p) => p.id === localId) + 1;
        const reasonLabel =
          room.winReason === 'round_limit'
            ? `Eliminasi · ${room.settings.roundLimit} ronde selesai`
            : room.winReason === 'kill_limit'
              ? `Deathmatch · batas ${room.settings.killLimit} kill`
              : 'Waktu habis · skor tertinggi menang';

        return (
          <div className="pointer-events-auto absolute inset-0 bg-black/88 flex items-center justify-center p-2 sm:p-4 z-30">
            <div className="bg-gradient-to-b from-[#151b28] to-[#0b0e16] border border-slate-700/90 rounded-xl p-3 sm:p-5 max-w-2xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="shrink-0 text-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-[10px] font-bold text-amber-300 mb-1.5">
                  <Trophy className="w-3 h-3" /> MATCH RESULT
                </div>
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
                  {room.winner === 'left'
                    ? 'ALPHA MENANG'
                    : room.winner === 'right'
                      ? 'BRAVO MENANG'
                      : 'HASIL SERI'}
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">{reasonLabel}</p>

                {/* Team scores */}
                <div className="flex items-center justify-center gap-5 sm:gap-8 my-2.5 py-2 bg-[#0a0d14] rounded-lg border border-slate-800">
                  <div className={room.winner === 'left' ? 'opacity-100' : 'opacity-70'}>
                    <div className="text-[10px] text-blue-400 font-display font-bold tracking-wide">
                      ALPHA
                    </div>
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {leftDisplayScore}
                    </div>
                    {isElimination && (
                      <div className="text-[10px] text-slate-500">{room.teamScores.left} kills</div>
                    )}
                  </div>
                  <div className="text-slate-600 font-display text-sm">VS</div>
                  <div className={room.winner === 'right' ? 'opacity-100' : 'opacity-70'}>
                    <div className="text-[10px] text-rose-400 font-display font-bold tracking-wide">
                      BRAVO
                    </div>
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {rightDisplayScore}
                    </div>
                    {isElimination && (
                      <div className="text-[10px] text-slate-500">{room.teamScores.right} kills</div>
                    )}
                  </div>
                </div>

                {/* MVP card */}
                {mvp && (
                  <div className="flex items-center justify-center gap-2 mb-2 px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/35">
                    <Award className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="text-left min-w-0">
                      <div className="text-[9px] text-amber-400/90 font-bold tracking-wider">
                        MVP
                      </div>
                      <div className="text-xs sm:text-sm font-display font-bold text-white truncate">
                        {mvp.name}
                        <span className="ml-1.5 font-mono-num font-normal text-slate-400">
                          {mvp.kills}/{mvp.deaths}
                          {mvp.deaths > 0
                            ? ` · ${(mvp.kills / mvp.deaths).toFixed(1)} K/D`
                            : mvp.kills > 0
                              ? ' · Perfect'
                              : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Scoreboard */}
              <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y text-left bg-[#0a0d14] border border-slate-800 rounded-lg p-2 mb-2.5">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800">
                      <th className="py-1 pl-1 text-left w-6">#</th>
                      <th className="py-1 text-left">Pemain</th>
                      <th className="py-1 text-left">Tim</th>
                      <th className="py-1 text-right">K</th>
                      <th className="py-1 text-right">D</th>
                      <th className="py-1 text-right pr-1">K/D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((p, i) => {
                      const kd =
                        p.deaths > 0
                          ? (p.kills / p.deaths).toFixed(2)
                          : p.kills > 0
                            ? '∞'
                            : '0';
                      const isMe = p.id === localId;
                      const isMvp = mvp?.id === p.id;
                      return (
                        <tr
                          key={p.id}
                          className={`border-t border-slate-900/80 ${
                            isMe ? 'bg-amber-500/10' : ''
                          }`}
                        >
                          <td className="py-1.5 pl-1 font-mono-num text-slate-500">
                            {isMvp ? (
                              <span className="text-amber-400">★</span>
                            ) : (
                              i + 1
                            )}
                          </td>
                          <td className="py-1.5 font-medium text-slate-100">
                            {p.name}
                            {p.isBot && (
                              <span className="ml-1 text-[9px] text-cyan-500">BOT</span>
                            )}
                            {isMe && (
                              <span className="ml-1 text-[9px] text-amber-400">YOU</span>
                            )}
                          </td>
                          <td
                            className={
                              p.team === 'left' ? 'text-blue-400' : 'text-rose-400'
                            }
                          >
                            {p.team === 'left' ? 'Alpha' : 'Bravo'}
                          </td>
                          <td className="py-1.5 text-right font-mono-num text-white">
                            {p.kills}
                          </td>
                          <td className="py-1.5 text-right font-mono-num text-slate-400">
                            {p.deaths}
                          </td>
                          <td className="py-1.5 text-right pr-1 font-mono-num text-slate-300">
                            {kd}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {myRank > 0 && (
                  <p className="text-[10px] text-slate-500 mt-1.5 text-center">
                    Peringkat kamu: #{myRank} dari {ranked.length}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="px-4 sm:px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Kembali ke Lobby
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm cursor-pointer"
                >
                  Keluar Room
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
