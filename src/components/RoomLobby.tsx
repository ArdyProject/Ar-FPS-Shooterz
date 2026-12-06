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
  networkInfo,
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

  const renderTeamColumn = (team: TeamId, players: typeof room.players) => {
    const isLeft = team === 'left';
    const slots = Array.from({ length: 8 }, (_, idx) => players[idx] ?? null);
    const canJoinSide = me && me.team !== team && players.length < 8;

    return (
      <div className="flex flex-col bg-[#121620] border border-slate-800 rounded-lg p-2.5 min-h-0">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Shield className={`w-4 h-4 shrink-0 ${isLeft ? 'text-blue-400' : 'text-rose-400'}`} />
            <h2 className="font-display font-bold text-xs md:text-sm text-white truncate">
              {isLeft ? 'Tim Kiri · Alpha' : 'Tim Kanan · Bravo'}
            </h2>
          </div>
          <span className="font-mono-num text-xs text-slate-400 shrink-0">
            {players.length}/8
          </span>
        </div>

        <div className="flex-1 overflow-y-auto touch-pan-y mt-1.5 sm:mt-2 space-y-1 pr-0.5">
          {slots.map((p, i) =>
            p ? (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-1.5 px-2 py-1 sm:py-1.5 rounded border text-xs ${
                  p.id === localId
                    ? 'bg-slate-800/90 border-amber-500/60'
                    : 'bg-[#0b0d11] border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    {p.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                    {p.isBot && <Bot className="w-3 h-3 text-cyan-400 shrink-0" />}
                    <span className="font-semibold text-slate-100 truncate text-[11px] sm:text-xs">
                      {p.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {WEAPON_SPECS[p.primaryWeapon].shortName} + Kukri
                  </div>
                </div>
                <span
                  className={`text-[10px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-0.5 ${
                    p.ready ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {p.ready && <Check className="w-3 h-3" />}
                  {p.ready ? 'Siap' : 'Belum'}
                </span>
              </div>
            ) : (
              <div
                key={`empty-${team}-${i}`}
                className="flex items-center justify-between px-2 py-1 sm:py-1.5 rounded border border-dashed border-slate-800/80 text-[10px] sm:text-[11px] text-slate-600"
              >
                <span>Slot {i + 1}</span>
                {canJoinSide && i === players.length && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSwitchTeam(team);
                    }}
                    className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    Masuk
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
          className={`mt-1.5 sm:mt-2 py-1 sm:py-1.5 px-2 rounded text-[11px] sm:text-xs font-display font-bold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
            canJoinSide
              ? isLeft
                ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                : 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
              : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          <ArrowLeftRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          <span>{me?.team === team ? 'Tim Anda' : `Pindah ${isLeft ? 'Kiri' : 'Kanan'}`}</span>
        </button>
      </div>
    );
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

  return (
    <div className="w-full h-[100dvh] bg-[#0b0d11] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 border-b border-slate-800 bg-[#10141c] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-xs sm:text-base text-white truncate max-w-[110px] sm:max-w-none">
            {room.name}
          </span>
          <span className="font-mono-num text-[11px] sm:text-xs font-bold text-amber-400 shrink-0">
            #{room.code}
          </span>
          {networkInfo?.ips?.[0] && !offlineMode && (
            <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono-num shrink-0">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              {networkInfo.ips[0]}:{networkInfo.port}
            </span>
          )}
        </div>

        {/* Center Navigation: open Inventory as full-screen modal */}
        <div className="flex items-center gap-1 bg-[#0b0d11] p-0.5 sm:p-1 rounded border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setCenterTab('character');
            }}
            className={`px-2 sm:px-3 py-1 rounded text-[11px] sm:text-xs font-display font-bold flex items-center gap-1 cursor-pointer ${
              centerTab === 'character'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Karakter & Arena</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setCenterTab('inventory');
            }}
            className={`px-2 sm:px-3 py-1 rounded text-[11px] sm:text-xs font-display font-bold flex items-center gap-1 cursor-pointer ${
              centerTab === 'inventory'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Inventory</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              wakeLock.setEnabled(!wakeLock.enabled);
            }}
            className={`flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
              wakeLock.enabled
                ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Validasi agar layar tetap menyala selama lobby & pertandingan"
          >
            <Sun className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{wakeLock.enabled ? 'Layar Tetap Nyala' : 'Wake Lock Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenCustomAssets();
            }}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/60 text-[11px] sm:text-xs font-display font-bold text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Custom Assets</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenDevInfo();
            }}
            className="px-2 py-1 sm:py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/50 text-[11px] sm:text-xs font-medium text-sky-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            title="Info Developer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenHudSettings();
            }}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] sm:text-xs font-medium text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">HUD</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onLeaveRoom();
            }}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-rose-900/60 border border-slate-700 text-[11px] sm:text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      {(errorMsg || settingsError) && (
        <div className="px-4 py-1 bg-rose-950/90 border-b border-rose-800 text-rose-200 text-xs flex items-center justify-between shrink-0">
          <span>{settingsError || errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              setSettingsError(null);
              onClearError();
            }}
            className="px-2 py-0.5 rounded bg-rose-900 text-white cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main 3-Column Landscape Lobby: Left Team (8) | Center Stage (Character OR Dedicated Inventory) | Right Team (8) */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto grid grid-cols-12 gap-2 sm:gap-3 p-2 sm:p-3 min-h-0 overflow-hidden">
        <div className="col-span-3 min-h-0 flex flex-col">
          {renderTeamColumn('left', leftPlayers)}
        </div>

        {/* CENTER STAGE — always character/arena; inventory opens as full-screen modal */}
        <section className="col-span-6 flex flex-col gap-2 min-h-0 overflow-y-auto lg:overflow-hidden touch-pan-y">
          <>
              {/* Prominent Center 3D Character Showcase */}
              <div className="flex-1 min-h-[155px] relative bg-[#121620] border border-slate-800 rounded-lg overflow-hidden">
                <LobbyCharacterPreview
                  team={me?.team ?? 'left'}
                  weapon={displayedWeapon}
                  playerName={me?.name ?? 'Operator'}
                />
                <div className="hidden sm:block absolute top-2 left-2.5 text-[11px] text-slate-300 bg-[#0b0d11]/75 px-2.5 py-1 rounded border border-slate-800">
                  Karakter Tengah · {WEAPON_SPECS[displayedWeapon].name}
                </div>
                <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#0b0d11]/90 p-0.5 sm:p-1 rounded border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playWeaponSwitch();
                      setPreviewSlot(1);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-medium cursor-pointer ${
                      previewSlot === 1 ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400'
                    }`}
                  >
                    1: {WEAPON_SPECS[primaryWeapon].shortName}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playWeaponSwitch();
                      setPreviewSlot(2);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-medium cursor-pointer ${
                      previewSlot === 2 ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400'
                    }`}
                  >
                    2: Kukri
                  </button>
                </div>
              </div>

              {/* Match Mode, Map Selection & Rules Bar */}
              <div className="bg-[#121620] border border-slate-800 rounded-lg p-2 sm:p-2.5 shrink-0 space-y-1.5 sm:space-y-2">
                {/* Select Map Cards */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-display font-bold text-slate-300 shrink-0">
                    <MapIcon className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Map:</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 sm:gap-1.5 flex-1">
                    {MAP_LIST.map((m) => {
                      const active = (isHost ? mapId : room.settings.mapId) === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => {
                            setMapId(m.id);
                            commitSettings(gameMode, m.id, Number(botCountInput));
                          }}
                          className={`px-1.5 sm:px-2 py-1 sm:py-1.5 rounded border text-left transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-500 text-white'
                              : 'bg-[#0b0d11] border-slate-800 text-slate-400 hover:border-slate-700'
                          } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          <div className="font-display font-bold text-[10px] sm:text-[11px] truncate">{m.name}</div>
                          <div className="hidden sm:block text-[9px] text-slate-400 truncate">{m.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mode & Limits */}
                {isHost ? (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80 text-xs">
                    <div className="flex items-center gap-1 bg-[#0b0d11] p-0.5 rounded border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setGameMode('deathmatch');
                          commitSettings('deathmatch', mapId, Number(botCountInput));
                        }}
                        className={`px-2 py-0.5 sm:py-1 rounded text-[10px] sm:text-[11px] font-display font-bold cursor-pointer ${
                          gameMode === 'deathmatch'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white'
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
                        className={`px-2 py-0.5 sm:py-1 rounded text-[10px] sm:text-[11px] font-display font-bold cursor-pointer ${
                          gameMode === 'elimination'
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Eliminasi
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {gameMode === 'deathmatch' ? (
                        <label className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-300">
                          <Skull className="w-3 h-3 text-amber-400" />
                          <span>Kill:</span>
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={killInput}
                            onChange={(e) => setKillInput(e.target.value)}
                            className="w-10 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                          />
                        </label>
                      ) : (
                        <label className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-300">
                          <Swords className="w-3 h-3 text-rose-400" />
                          <span>Ronde:</span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={roundInput}
                            onChange={(e) => setRoundInput(e.target.value)}
                            className="w-10 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                          />
                        </label>
                      )}

                      <label className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-300">
                        <Clock className="w-3 h-3 text-amber-400" />
                        <span>Menit:</span>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={timeMinInput}
                          onChange={(e) => setTimeMinInput(e.target.value)}
                          className="w-10 px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white text-center"
                        />
                      </label>

                      {offlineMode && (
                        <>
                          <label className="flex items-center gap-1 text-[10px] sm:text-[11px] text-cyan-300">
                            <Bot className="w-3 h-3" />
                            <span>Bot:</span>
                            <select
                              value={botCountInput}
                              onChange={(e) => {
                                setBotCountInput(e.target.value);
                                commitSettings(gameMode, mapId, Number(e.target.value), botDifficulty);
                              }}
                              className="px-1 py-0.5 rounded bg-[#0b0d11] border border-slate-700 font-mono-num text-white"
                            >
                              <option value="0">0 (Solo)</option>
                              <option value="1">1 Musuh</option>
                              <option value="2">2 (1v1+)</option>
                              <option value="4">4 Bot</option>
                              <option value="6">6 Bot</option>
                              <option value="8">8 Bot</option>
                              <option value="14">14 Bot (8v8)</option>
                            </select>
                          </label>
                          <label className="flex items-center gap-1 text-[10px] sm:text-[11px] text-rose-300">
                            <span>Skill:</span>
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
                        className="px-2 py-0.5 sm:py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 text-[10px] sm:text-[11px] font-semibold cursor-pointer"
                      >
                        Terapkan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[11px] sm:text-xs text-slate-300 font-mono-num">
                    <span>
                      Mode: <strong className="text-amber-300">{room.settings.gameMode === 'elimination' ? 'Eliminasi' : 'Deathmatch'}</strong>
                    </span>
                    <span>Map: {currentMap.name}</span>
                    <span>
                      {room.settings.gameMode === 'elimination'
                        ? `${room.settings.roundLimit} Ronde`
                        : `${room.settings.killLimit} Kill`}{' '}
                      · {Math.round(room.settings.timeLimitSec / 60)}m
                    </span>
                  </div>
                )}
              </div>
            </>
        </section>

        <div className="col-span-3 min-h-0 flex flex-col">
          {renderTeamColumn('right', rightPlayers)}
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="px-3 sm:px-4 py-1.5 sm:py-2 border-t border-slate-800 bg-[#10141c] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="text-[11px] sm:text-xs text-slate-400 truncate">
          {isSolo ? (
            <span className="text-amber-300">
              {offlineMode
                ? `Mode Offline (${room.settings.botCount} Bot) · Map ${currentMap.name} · Mode ${room.settings.gameMode === 'elimination' ? 'Eliminasi' : 'Deathmatch'}`
                : 'Mode Uji Solo tersedia: klik Mulai untuk tes map & senjata.'}
            </span>
          ) : unreadyPlayers.length === 0 ? (
            <span className="text-emerald-400 font-medium">
              Semua {humanCount} pemain sudah Ready! Host dapat memulai.
            </span>
          ) : (
            <span>
              Ready: {humanCount - unreadyPlayers.length}/{humanCount} · Menunggu:{' '}
              <strong className="text-slate-200">{unreadyPlayers.map((u) => u.name).join(', ')}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onToggleReady();
            }}
            className={`px-3 sm:px-4 py-1.5 rounded font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              me?.ready
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100'
            }`}
          >
            <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{me?.ready ? 'Sudah Ready' : 'Siap (Ready)'}</span>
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
              className={`px-3.5 sm:px-5 py-1.5 rounded font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                canStart
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>{isSolo ? 'Mulai Sekarang' : 'Mulai'}</span>
            </button>
          )}
        </div>
      </footer>

      {/* Full-screen Inventory Modal */}
      {centerTab === 'inventory' && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-800 bg-[#0b0e16] shrink-0">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Inventory Senjata</span>
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Pilih 1 Senjata Utama (Slot 1) · Slot 2 otomatis Amok Kukri ([1/2/Q])
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setCenterTab('character');
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer shrink-0"
              title="Tutup Inventory"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 px-3 sm:px-4 py-2 border-b border-slate-800/80 bg-[#10141c] shrink-0">
            {WEAPON_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setWeaponFilter(cat);
                }}
                className={`px-2 sm:px-2.5 py-1 rounded text-[11px] sm:text-xs font-medium cursor-pointer ${
                  weaponFilter === cat
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-[#0b0d11] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {cat === 'ALL' ? 'Semua' : cat === 'Assault Rifle' ? 'Assault' : cat}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto touch-pan-y p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 max-w-5xl mx-auto">
              {filteredWeapons.map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const selected = primaryWeapon === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => {
                      soundEngine.playWeaponSwitch();
                      setPreviewSlot(1);
                      onSelectPrimary(wid);
                    }}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex gap-2.5 ${
                      selected
                        ? 'bg-amber-500/15 border-amber-500 text-white'
                        : 'bg-[#121620] border-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    {/* Small 3D-ish weapon preview badge */}
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-md bg-[#0b0d11] border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden relative">
                      <div className="absolute inset-0 opacity-40 bg-gradient-to-br from-slate-700/40 to-transparent" />
                      <span className="font-display font-extrabold text-[11px] sm:text-xs text-amber-300/90 relative z-10 text-center leading-tight px-1">
                        {spec.shortName}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                            {spec.name}
                          </span>
                          {selected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                            {spec.category}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              spec.rangeCategory === 'close'
                                ? 'bg-rose-950/70 text-rose-300 border border-rose-800/50'
                                : spec.rangeCategory === 'long'
                                  ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-800/50'
                                  : 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                            }`}
                          >
                            {rangeBadgeLabel(spec.rangeCategory)} ({spec.range}m)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">
                          {spec.description}
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-1 mt-2 pt-1.5 border-t border-slate-800/80 text-[10px] font-mono-num text-slate-300">
                        <span>DMG: {spec.damage * spec.pellets}</span>
                        <span>MAG: {spec.magSize}</span>
                        <span>RPM: {Math.round(60000 / spec.fireRateMs)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="max-w-5xl mx-auto mt-3 flex items-center justify-between gap-2 bg-[#0b0d11] border border-slate-800 rounded-lg px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-display font-bold text-emerald-400 truncate">
                  Slot 2 Tetap: Amok Kukri (Melee 2.7m)
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Tekan [1] / [2] atau [Q] kapan saja tanpa perlu respawn.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playWeaponSwitch();
                  setPreviewSlot(2);
                  setCenterTab('character');
                }}
                className="px-2.5 py-1.5 rounded bg-emerald-600/20 border border-emerald-600/60 text-[11px] font-semibold text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lihat 3D
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
