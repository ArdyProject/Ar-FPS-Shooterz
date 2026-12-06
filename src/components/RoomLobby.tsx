import { useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  Check,
  Clock,
  Crown,
  LogOut,
  Map as MapIcon,
  Play,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Info,
  Sun,
  Swords,
  User,
  Wifi,
  X
} from 'lucide-react';
import {
  PRIMARY_WEAPON_IDS,
  WEAPON_SPECS,
  type GameMode,
  type MapId,
  type NetworkInfo,
  type PrimaryWeaponId,
  type RoomState,
  type TeamId
} from '../shared/types';
import { MAP_LIST, getMapDef } from '../shared/mapData';
import { LobbyCharacterPreview } from '../game/LobbyCharacterPreview';
import type { WakeLockStatus } from '../game/wakeLock';
import { soundEngine } from '../game/audio';

interface RoomLobbyProps {
  room: RoomState;
  localId: string;
  offlineMode: boolean;
  connected?: boolean;
  latencyMs?: number | null;
  networkInfo: NetworkInfo | null;
  errorMsg: string | null;
  wakeLock: WakeLockStatus;
  onClearError: () => void;
  onSwitchTeam: (team: TeamId) => void;
  onToggleReady: () => void;
  onUpdateSettings: (settings: {
    gameMode: GameMode;
    mapId: MapId;
    killLimit: number;
    roundLimit: number;
    timeLimitSec: number;
    botCount?: number;
    botDifficulty?: 'normal' | 'jago';
  }) => void;
  onSelectPrimary: (weapon: PrimaryWeaponId) => void;
  onOpenHudSettings: () => void;
  onOpenCustomAssets: () => void;
  onOpenDevInfo: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

type LobbyCenterTab = 'character' | 'inventory';
type WeaponFilter = 'ALL' | 'SMG' | 'Assault Rifle' | 'Shotgun' | 'Sniper';

const WEAPON_FILTERS: WeaponFilter[] = ['ALL', 'SMG', 'Assault Rifle', 'Shotgun', 'Sniper'];

export function RoomLobby({
  room,
  localId,
  offlineMode,
  connected = true,
  latencyMs = null,
  networkInfo: _networkInfo,
  errorMsg,
  wakeLock,
  onClearError,
  onSwitchTeam,
  onToggleReady,
  onUpdateSettings,
  onSelectPrimary,
  onOpenHudSettings,
  onOpenCustomAssets,
  onOpenDevInfo,
  onStartMatch,
  onLeaveRoom
}: RoomLobbyProps) {
  const me = room.players.find((p) => p.id === localId);
  const isHost = room.hostId === localId;
  const leftPlayers = room.players.filter((p) => p.team === 'left');
  const rightPlayers = room.players.filter((p) => p.team === 'right');

  const [centerTab, setCenterTab] = useState<LobbyCenterTab>('character');
  const [weaponFilter, setWeaponFilter] = useState<WeaponFilter>('ALL');
  const [previewSlot, setPreviewSlot] = useState<1 | 2>(1);

  const [gameMode, setGameMode] = useState<GameMode>(room.settings.gameMode);
  const [mapId, setMapId] = useState<MapId>(room.settings.mapId);
  const [killInput, setKillInput] = useState(String(room.settings.killLimit));
  const [roundInput, setRoundInput] = useState(String(room.settings.roundLimit));
  const [timeMinInput, setTimeMinInput] = useState(
    String(Math.round(room.settings.timeLimitSec / 60))
  );
  const [botCountInput, setBotCountInput] = useState(String(room.settings.botCount ?? 2));
  const [botDifficulty, setBotDifficulty] = useState<'normal' | 'jago'>(
    room.settings.botDifficulty ?? 'normal'
  );
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const unreadyPlayers = room.players.filter((p) => !p.isBot && !p.ready);
  const humanCount = room.players.filter((p) => !p.isBot).length;
  const isSolo = humanCount <= 1;
  const canStart = isHost && (isSolo || unreadyPlayers.length === 0);

  const commitSettings = (
    nextMode: GameMode = gameMode,
    nextMap: MapId = mapId,
    nextBots: number = Number(botCountInput),
    nextDiff: 'normal' | 'jago' = botDifficulty
  ) => {
    const kl = Number(killInput);
    const rl = Number(roundInput);
    const tm = Number(timeMinInput);
    if (!Number.isInteger(kl) || kl < 5 || kl > 100) {
      setSettingsError('Batas Kill harus angka bulat antara 5 hingga 100.');
      return;
    }
    if (!Number.isInteger(rl) || rl < 1 || rl > 20) {
      setSettingsError('Jumlah Ronde harus angka bulat antara 1 hingga 20.');
      return;
    }
    if (!Number.isInteger(tm) || tm < 1 || tm > 30) {
      setSettingsError('Batas Waktu harus angka bulat antara 1 hingga 30 menit.');
      return;
    }
    setSettingsError(null);
    soundEngine.playUiClick();
    onUpdateSettings({
      gameMode: nextMode,
      mapId: nextMap,
      killLimit: kl,
      roundLimit: rl,
      timeLimitSec: tm * 60,
      botCount: nextBots,
      botDifficulty: nextDiff
    });
  };

  const primaryWeapon = me?.primaryWeapon ?? 'smg';
  const displayedWeapon = previewSlot === 2 ? 'kukri' : primaryWeapon;
  const currentMap = getMapDef(room.settings.mapId);

  const filteredWeapons = PRIMARY_WEAPON_IDS.filter((id) =>
    weaponFilter === 'ALL' ? true : WEAPON_SPECS[id].category === weaponFilter
  );

  const rangeBadgeLabel = (cat: string) => {
    if (cat === 'close') return 'Wajib Jarak Dekat';
    if (cat === 'long') return 'Jarak Jauh Sniper';
    if (cat === 'melee') return 'Melee Dekat';
    return 'Bebas Semua Jarak';
  };

  /** Compact team slot list — PB style */
  const renderTeamSlots = (team: TeamId, players: typeof room.players) => {
    const isLeft = team === 'left';
    const slots = Array.from({ length: 8 }, (_, idx) => players[idx] ?? null);
    const canJoinSide = me && me.team !== team && players.length < 8;

    return (
      <div className="flex flex-col h-full min-h-0">
        <div
          className={`flex items-center justify-between px-2 py-1 border-b shrink-0 ${
            isLeft
              ? 'bg-blue-950/60 border-blue-800/70'
              : 'bg-rose-950/60 border-rose-800/70'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Shield className={`w-3.5 h-3.5 ${isLeft ? 'text-blue-400' : 'text-rose-400'}`} />
            <span className="font-display font-bold text-[11px] sm:text-xs text-white tracking-wide">
              {isLeft ? 'TEAM ALPHA' : 'TEAM BRAVO'}
            </span>
          </div>
          <span className="font-mono-num text-[10px] text-slate-400">{players.length}/8</span>
        </div>

        <div className="flex-1 overflow-y-auto touch-pan-y bg-[#0a0c10]/80">
          {slots.map((p, i) =>
            p ? (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-1 px-2 py-[3px] border-b border-slate-800/50 text-[11px] ${
                  p.id === localId
                    ? 'bg-amber-500/15 border-l-2 border-l-amber-400'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <span className="font-mono-num text-[9px] text-slate-500 w-3 shrink-0">{i + 1}</span>
                  {p.isHost && <Crown className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
                  {p.isBot && <Bot className="w-2.5 h-2.5 text-cyan-400 shrink-0" />}
                  <span className="font-semibold text-slate-100 truncate">{p.name}</span>
                </div>
                <span
                  className={`text-[9px] font-bold shrink-0 ${
                    p.ready ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {p.ready ? 'READY' : '—'}
                </span>
              </div>
            ) : (
              <div
                key={`empty-${team}-${i}`}
                className="flex items-center justify-between px-2 py-[3px] border-b border-slate-800/30 text-[10px] text-slate-600"
              >
                <span className="flex items-center gap-1">
                  <span className="font-mono-num text-[9px] w-3">{i + 1}</span>
                  <span>Empty</span>
                </span>
                {canJoinSide && i === players.length && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSwitchTeam(team);
                    }}
                    className="text-[9px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    JOIN
                  </button>
                )}
              </div>
            )
          )}
        </div>

        <button
          type="button"
          disabled={!canJoinSide}
          onClick={() => {
            soundEngine.playUiClick();
            onSwitchTeam(team);
          }}
          className={`py-1 text-[10px] font-display font-bold flex items-center justify-center gap-1 shrink-0 transition-colors ${
            canJoinSide
              ? isLeft
                ? 'bg-blue-700 hover:bg-blue-600 text-white cursor-pointer'
                : 'bg-rose-700 hover:bg-rose-600 text-white cursor-pointer'
              : 'bg-slate-900 text-slate-600 cursor-not-allowed'
          }`}
        >
          <ArrowLeftRight className="w-3 h-3" />
          {me?.team === team ? 'YOUR TEAM' : `SWITCH ${isLeft ? 'ALPHA' : 'BRAVO'}`}
        </button>
      </div>
    );
  };

  return (
    <div className="w-full h-[100dvh] bg-[#080a0e] text-slate-100 flex flex-col overflow-hidden">
      {/* ═══ TOP BAR — PB style header ═══ */}
      <header className="flex items-center justify-between gap-2 px-2 sm:px-3 py-1 border-b border-slate-700/80 bg-gradient-to-r from-[#0d1219] via-[#121820] to-[#0d1219] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-1 h-5 bg-sky-500 rounded-sm shrink-0" />
          <div className="min-w-0">
            <div className="font-display font-bold text-xs sm:text-sm text-white truncate leading-tight">
              {room.name}
            </div>
            <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] text-slate-400 font-mono-num">
              <span className="text-amber-400 font-bold">#{room.code}</span>
              {offlineMode ? (
                <span className="text-cyan-400">OFFLINE / BOT</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Wifi className={`w-2.5 h-2.5 ${connected ? 'text-emerald-400' : 'text-amber-400 animate-pulse'}`} />
                  <span className={connected ? 'text-emerald-400' : 'text-amber-300'}>
                    {connected
                      ? `ONLINE${latencyMs !== null ? ` · ${latencyMs}ms` : ''}`
                      : 'MENYAMBUNG ULANG...'}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setCenterTab(centerTab === 'inventory' ? 'character' : 'inventory');
            }}
            className={`px-2 py-1 rounded text-[10px] font-display font-bold flex items-center gap-1 cursor-pointer border ${
              centerTab === 'inventory'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <Swords className="w-3 h-3" />
            <span className="hidden sm:inline">INVENTORY</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              wakeLock.setEnabled(!wakeLock.enabled);
            }}
            className={`p-1 rounded border text-[10px] cursor-pointer ${
              wakeLock.enabled
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-500'
            }`}
            title="Wake Lock"
          >
            <Sun className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenCustomAssets();
            }}
            className="p-1 rounded bg-amber-500/10 border border-amber-500/50 text-amber-300 cursor-pointer"
            title="Custom Assets"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenDevInfo();
            }}
            className="p-1 rounded bg-sky-500/10 border border-sky-500/40 text-sky-300 cursor-pointer"
            title="Dev Info"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenHudSettings();
            }}
            className="p-1 rounded bg-slate-800 border border-slate-700 text-amber-300 cursor-pointer"
            title="HUD Settings"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onLeaveRoom();
            }}
            className="p-1 rounded bg-slate-800 hover:bg-rose-900/50 border border-slate-700 text-slate-300 cursor-pointer"
            title="Keluar"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {(errorMsg || settingsError) && (
        <div className="px-3 py-1 bg-rose-950/95 border-b border-rose-800 text-rose-200 text-[11px] flex items-center justify-between shrink-0">
          <span>{settingsError || errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              setSettingsError(null);
              onClearError();
            }}
            className="px-2 py-0.5 rounded bg-rose-900 text-white text-[10px] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ═══ MAIN BODY — PB style: Left character | Right teams+settings ═══ */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {/* ── LEFT: Character + Detail Info (mirip referensi PB) ── */}
        <aside className="w-[38%] sm:w-[34%] max-w-[420px] flex flex-col border-r border-slate-700/70 bg-[#0c1016] min-h-0">
          {/* Character stage */}
          <div className="relative flex-1 min-h-[140px] bg-[#0a0e14] overflow-hidden">
            <LobbyCharacterPreview
              team={me?.team ?? 'left'}
              weapon={displayedWeapon}
              playerName={me?.name ?? 'Operator'}
            />
            {/* Overlay labels */}
            <div className="absolute top-1.5 left-1.5 right-1.5 flex items-start justify-between gap-1 pointer-events-none">
              <div className="bg-black/70 border border-slate-700/80 px-1.5 py-0.5 rounded text-[9px] text-slate-300 font-mono-num">
                {WEAPON_SPECS[displayedWeapon].shortName}
              </div>
              <div className="pointer-events-auto flex bg-black/70 border border-slate-700 rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playWeaponSwitch();
                    setPreviewSlot(1);
                  }}
                  className={`px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                    previewSlot === 1 ? 'bg-amber-500 text-black' : 'text-slate-400'
                  }`}
                >
                  1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playWeaponSwitch();
                    setPreviewSlot(2);
                  }}
                  className={`px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                    previewSlot === 2 ? 'bg-emerald-500 text-black' : 'text-slate-400'
                  }`}
                >
                  2
                </button>
              </div>
            </div>
          </div>

          {/* Detail Informasi — PB style panel */}
          <div className="shrink-0 border-t border-slate-700/80 bg-[#0e1420]">
            <div className="px-2 py-1 bg-sky-950/50 border-b border-sky-900/60 flex items-center gap-1.5">
              <User className="w-3 h-3 text-sky-400" />
              <span className="font-display font-bold text-[10px] sm:text-[11px] text-sky-200 tracking-wide">
                DETAIL INFORMASI
              </span>
            </div>
            <div className="px-2.5 py-1.5 space-y-0.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display font-bold text-sm sm:text-base text-white truncate">
                  {me?.name ?? 'Operator'}
                </span>
                {me?.isHost && (
                  <span className="text-[9px] font-bold text-amber-400 flex items-center gap-0.5 shrink-0">
                    <Crown className="w-2.5 h-2.5" /> HOST
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-mono-num">
                <div className="text-slate-500">
                  Tim:{' '}
                  <span className={me?.team === 'left' ? 'text-blue-400' : 'text-rose-400'}>
                    {me?.team === 'left' ? 'Alpha' : 'Bravo'}
                  </span>
                </div>
                <div className="text-slate-500">
                  Status:{' '}
                  <span className={me?.ready ? 'text-emerald-400' : 'text-amber-400'}>
                    {me?.ready ? 'READY' : 'NOT READY'}
                  </span>
                </div>
                <div className="text-slate-500 col-span-2">
                  Senjata:{' '}
                  <span className="text-slate-200">{WEAPON_SPECS[primaryWeapon].name}</span>
                </div>
                <div className="text-slate-500">
                  K/D:{' '}
                  <span className="text-slate-300">
                    {me?.kills ?? 0}/{me?.deaths ?? 0}
                  </span>
                </div>
                <div className="text-slate-500">
                  Mode:{' '}
                  <span className="text-amber-300/90">
                    {offlineMode ? 'Offline' : 'Online'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* ── RIGHT: Room settings + Teams ── */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0a0d12]">
          {/* Room Settings bar — PB style */}
          <div className="shrink-0 border-b border-slate-700/70 bg-[#10151e]">
            <div className="px-2 py-1 bg-slate-900/80 border-b border-slate-800 flex items-center gap-1.5">
              <div className="w-1 h-3.5 bg-amber-500 rounded-sm" />
              <span className="font-display font-bold text-[10px] sm:text-[11px] text-amber-200 tracking-wide">
                ROOM SETTINGS
              </span>
              {!isHost && (
                <span className="ml-auto text-[9px] text-slate-500">Hanya host yang bisa ubah</span>
              )}
            </div>

            {isHost ? (
              <div className="px-2 py-1.5 space-y-1.5">
                {/* Mode + Map */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setGameMode('deathmatch');
                      commitSettings('deathmatch', mapId, Number(botCountInput));
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                      gameMode === 'deathmatch'
                        ? 'bg-amber-500/25 border-amber-500 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    Deathmatch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGameMode('elimination');
                      commitSettings('elimination', mapId, Number(botCountInput));
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                      gameMode === 'elimination'
                        ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    Eliminasi
                  </button>
                </div>

                {/* Map Preview Cards */}
                <div className="grid grid-cols-3 gap-1.5">
                  {MAP_LIST.map((m) => {
                    const active = mapId === m.id;
                    const themeStyle =
                      m.theme === 'burning_hall'
                        ? 'from-orange-950/90 via-stone-900 to-stone-950'
                        : m.theme === 'crackdown'
                          ? 'from-slate-800 via-zinc-900 to-slate-950'
                          : 'from-amber-950/80 via-stone-900 to-[#1a1510]';
                    const accent =
                      m.theme === 'burning_hall'
                        ? 'border-orange-500/70'
                        : m.theme === 'crackdown'
                          ? 'border-sky-500/60'
                          : 'border-amber-600/60';
                    const tags =
                      m.id === 'mansion'
                        ? ['CQB', 'Labirin']
                        : m.id === 'burning_hall'
                          ? ['Duel', 'Simetris']
                          : ['Sniper', 'Urban'];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMapId(m.id);
                          commitSettings(gameMode, m.id, Number(botCountInput));
                        }}
                        className={`relative text-left rounded-md border overflow-hidden cursor-pointer transition-all ${
                          active
                            ? `${accent} ring-1 ring-amber-400/40`
                            : 'border-slate-700/80 hover:border-slate-500'
                        }`}
                      >
                        <div
                          className={`h-10 sm:h-12 bg-gradient-to-br ${themeStyle} relative`}
                        >
                          {/* Mini layout hint */}
                          <div className="absolute inset-0 opacity-30">
                            <div className="absolute left-1 top-1 bottom-1 w-0.5 bg-blue-400/80" />
                            <div className="absolute right-1 top-1 bottom-1 w-0.5 bg-rose-400/80" />
                            <div className="absolute left-1/2 top-1 bottom-1 w-px bg-white/25 -translate-x-1/2" />
                          </div>
                          {active && (
                            <span className="absolute top-0.5 right-0.5 text-[8px] font-bold bg-amber-500 text-black px-1 rounded">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="px-1.5 py-1 bg-[#0c1018]">
                          <div className="font-display font-bold text-[10px] text-white truncate leading-tight">
                            {m.name}
                          </div>
                          <div className="text-[8px] text-slate-500 truncate leading-tight mt-0.5">
                            {m.subtitle}
                          </div>
                          <div className="flex flex-wrap gap-0.5 mt-0.5">
                            {tags.map((t) => (
                              <span
                                key={t}
                                className="text-[7px] px-1 py-px rounded bg-slate-800 text-slate-400"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Limits + Bot */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
                  {gameMode === 'deathmatch' ? (
                    <label className="flex items-center gap-1 text-slate-400">
                      <Skull className="w-3 h-3 text-rose-400" />
                      Kill
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={killInput}
                        onChange={(e) => setKillInput(e.target.value)}
                        className="w-9 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                      />
                    </label>
                  ) : (
                    <label className="flex items-center gap-1 text-slate-400">
                      Ronde
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={roundInput}
                        onChange={(e) => setRoundInput(e.target.value)}
                        className="w-9 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                      />
                    </label>
                  )}
                  <label className="flex items-center gap-1 text-slate-400">
                    <Clock className="w-3 h-3 text-amber-400" />
                    Menit
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={timeMinInput}
                      onChange={(e) => setTimeMinInput(e.target.value)}
                      className="w-9 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                    />
                  </label>

                  {offlineMode && (
                    <>
                      <label className="flex items-center gap-1 text-cyan-300">
                        <Bot className="w-3 h-3" />
                        Bot
                        <select
                          value={botCountInput}
                          onChange={(e) => {
                            setBotCountInput(e.target.value);
                            commitSettings(gameMode, mapId, Number(e.target.value), botDifficulty);
                          }}
                          className="px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white"
                        >
                          <option value="0">0</option>
                          <option value="1">1</option>
                          <option value="2">2</option>
                          <option value="4">4</option>
                          <option value="6">6</option>
                          <option value="8">8</option>
                          <option value="14">14 (8v8)</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1 text-rose-300">
                        Skill
                        <select
                          value={botDifficulty}
                          onChange={(e) => {
                            const d = e.target.value as 'normal' | 'jago';
                            setBotDifficulty(d);
                            commitSettings(gameMode, mapId, Number(botCountInput), d);
                          }}
                          className="px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white"
                        >
                          <option value="normal">Normal</option>
                          <option value="jago">Bot Jago</option>
                        </select>
                      </label>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => commitSettings()}
                    className="ml-auto px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 text-[10px] font-bold cursor-pointer"
                  >
                    TERAPKAN
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-2 py-1.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-300 font-mono-num">
                  <span>
                    Mode:{' '}
                    <strong className="text-amber-300">
                      {room.settings.gameMode === 'elimination' ? 'Eliminasi' : 'Deathmatch'}
                    </strong>
                  </span>
                  <span>
                    {room.settings.gameMode === 'elimination'
                      ? `${room.settings.roundLimit} Ronde`
                      : `${room.settings.killLimit} Kill`}{' '}
                    · {Math.round(room.settings.timeLimitSec / 60)}m
                  </span>
                </div>
                {/* Map preview (read-only for non-host) */}
                <div
                  className={`rounded-md border border-slate-700 overflow-hidden bg-gradient-to-r ${
                    currentMap.theme === 'burning_hall'
                      ? 'from-orange-950/50 to-[#0c1018]'
                      : currentMap.theme === 'crackdown'
                        ? 'from-slate-800/60 to-[#0c1018]'
                        : 'from-amber-950/40 to-[#0c1018]'
                  }`}
                >
                  <div className="px-2 py-1.5 flex items-center gap-2">
                    <MapIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[11px] text-white truncate">
                        {currentMap.name}
                      </div>
                      <div className="text-[9px] text-slate-400 truncate">{currentMap.subtitle}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Team columns */}
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-px bg-slate-800/50">
            <div className="min-h-0 flex flex-col bg-[#0c1018]">{renderTeamSlots('left', leftPlayers)}</div>
            <div className="min-h-0 flex flex-col bg-[#0c1018]">{renderTeamSlots('right', rightPlayers)}</div>
          </div>

          {/* Map strip */}
          <div className="shrink-0 px-2 py-1 border-t border-slate-700/60 bg-[#0e1320] flex items-center gap-2 text-[10px]">
            <MapIcon className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="text-slate-400 truncate min-w-0">
              <span className="text-sky-300 font-semibold">{currentMap.name}</span>
              <span className="hidden sm:inline text-slate-500"> — {currentMap.subtitle}</span>
              {' · '}
              {room.settings.gameMode === 'elimination' ? 'Eliminasi' : 'Deathmatch'}
              {offlineMode && (
                <>
                  {' · '}
                  <span className="text-cyan-400">
                    {room.settings.botCount} Bot
                    {room.settings.botDifficulty === 'jago' ? ' (Jago)' : ''}
                  </span>
                </>
              )}
            </span>
          </div>
        </section>
      </main>

      {/* ═══ BOTTOM ACTION BAR ═══ */}
      <footer className="px-2 sm:px-3 py-1.5 border-t border-slate-700/80 bg-gradient-to-r from-[#0d1219] via-[#121820] to-[#0d1219] flex items-center justify-between gap-2 shrink-0">
        <div className="text-[10px] sm:text-[11px] text-slate-400 truncate min-w-0">
          {isSolo ? (
            <span className="text-amber-300">
              {offlineMode
                ? `Offline · ${room.settings.botCount} Bot · ${currentMap.name}`
                : 'Solo — klik Mulai untuk uji map & senjata'}
            </span>
          ) : unreadyPlayers.length === 0 ? (
            <span className="text-emerald-400 font-medium">
              Semua {humanCount} pemain Ready — Host bisa mulai
            </span>
          ) : (
            <span>
              Ready {humanCount - unreadyPlayers.length}/{humanCount} · Menunggu:{' '}
              <strong className="text-slate-200">{unreadyPlayers.map((u) => u.name).join(', ')}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onToggleReady();
            }}
            className={`px-3 py-1.5 rounded font-display font-bold text-[11px] sm:text-xs flex items-center gap-1 cursor-pointer transition-colors ${
              me?.ready
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {me?.ready ? 'READY' : 'SIAP'}
          </button>

          {isHost && (
            <button
              type="button"
              disabled={!canStart}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onStartMatch();
              }}
              className={`px-3.5 py-1.5 rounded font-display font-bold text-[11px] sm:text-xs flex items-center gap-1 transition-colors ${
                canStart
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              {isSolo ? 'MULAI' : 'START'}
            </button>
          )}
        </div>
      </footer>

      {/* ═══ Full-screen Inventory Modal ═══ */}
      {centerTab === 'inventory' && (
        <div className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-[#0b0e16] shrink-0">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                Inventory Senjata
              </h2>
              <p className="text-[10px] text-slate-400 truncate">
                Pilih 1 Senjata Utama (Slot 1) · Slot 2 = Amok Kukri
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setCenterTab('character');
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-3 py-2 flex flex-wrap gap-1.5 border-b border-slate-800 shrink-0">
            {WEAPON_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setWeaponFilter(f);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-display font-bold cursor-pointer ${
                  weaponFilter === f
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 content-start">
            {filteredWeapons.map((id) => {
              const spec = WEAPON_SPECS[id];
              const selected = primaryWeapon === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectPrimary(id);
                  }}
                  className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-500/20 border-amber-500'
                      : 'bg-[#121620] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="font-display font-bold text-xs text-white">{spec.shortName}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{spec.name}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      DMG {spec.damage}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {spec.fireRateMs}ms
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {rangeBadgeLabel(spec.rangeCategory)}
                    </span>
                  </div>
                  {selected && (
                    <div className="mt-1.5 text-[10px] font-bold text-amber-400 flex items-center gap-1">
                      <Check className="w-3 h-3" /> TERPASANG
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
