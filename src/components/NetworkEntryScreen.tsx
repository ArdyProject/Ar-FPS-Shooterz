import { useEffect, useState } from 'react';
import {
  Globe,
  Wifi,
  Plus,
  LogIn,
  RefreshCw,
  Volume2,
  VolumeX,
  Music,
  Mic,
  Users,
  Server,
  Play,
  Radar,
  Sparkles,
  Info,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Activity
} from 'lucide-react';
import type { NetworkInfo, RoomSummary } from '../shared/types';
import { soundEngine } from '../game/audio';
import {
  scanWifiAndBluetoothHosts,
  type DiscoveredHost
} from '../game/lanBluetoothDiscovery';
import { getCustomAssetCounts } from '../game/customAssetsStore';
import {
  DEFAULT_ONLINE_SERVER_URL,
  checkServerHealth,
  deriveWsUrl,
  isCapacitorNative,
  type ConnectionStatus
} from '../game/serverConfig';

interface NetworkEntryScreenProps {
  connected: boolean;
  connectionStatus: ConnectionStatus;
  connectionDetail: string;
  latencyMs: number | null;
  serverUrl: string;
  onChangeServerUrl: (url: string) => void;
  onReconnectNow: () => void;
  networkInfo: NetworkInfo | null;
  rooms: RoomSummary[];
  errorMsg: string | null;
  onClearError: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (playerName: string, roomName: string) => void;
  onJoinRoom: (playerName: string, roomCode: string) => void;
  onStartOffline: (playerName: string) => void;
  onOpenCustomAssets: () => void;
  onOpenDevInfo: () => void;
}

export function NetworkEntryScreen({
  connected,
  connectionStatus,
  connectionDetail,
  latencyMs,
  serverUrl,
  onChangeServerUrl,
  onReconnectNow,
  networkInfo,
  rooms,
  errorMsg,
  onClearError,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onStartOffline,
  onOpenCustomAssets,
  onOpenDevInfo
}: NetworkEntryScreenProps) {
  const [playerName, setPlayerName] = useState(() => {
    return localStorage.getItem('mb_player_name') || `Operator-${Math.floor(100 + Math.random() * 899)}`;
  });
  const [roomName, setRoomName] = useState('Ar Arena Tactical');
  const [joinCode, setJoinCode] = useState('');
  const [customHostInput, setCustomHostInput] = useState(serverUrl);
  const [showHostConfig, setShowHostConfig] = useState(() => isCapacitorNative() && !serverUrl);
  const [showOptionalLan, setShowOptionalLan] = useState(false);
  const [healthTestMsg, setHealthTestMsg] = useState<string | null>(null);
  const [testingHealth, setTestingHealth] = useState(false);

  const [sfxOn, setSfxOn] = useState(soundEngine.sfxEnabled);
  const [musicOn, setMusicOn] = useState(soundEngine.musicEnabled);
  const [voiceOn, setVoiceOn] = useState(soundEngine.voiceEnabled);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [discoveredHosts, setDiscoveredHosts] = useState<DiscoveredHost[]>([]);
  const customCounts = getCustomAssetCounts();

  useEffect(() => {
    setCustomHostInput(serverUrl);
  }, [serverUrl]);

  const runNetworkDiscovery = async () => {
    if (scanning) return;
    setScanning(true);
    setScanProgress(5);
    try {
      const hosts = await scanWifiAndBluetoothHosts(networkInfo?.ips ?? [], (pct) => {
        setScanProgress(pct);
      });
      setDiscoveredHosts(hosts);
    } finally {
      setScanning(false);
      setScanProgress(100);
    }
  };

  const handleTestHealth = async () => {
    setTestingHealth(true);
    setHealthTestMsg('Memeriksa server...');
    const targetUrl = customHostInput.trim() || serverUrl;
    const res = await checkServerHealth(targetUrl, 8000);
    setTestingHealth(false);
    if (res.ok) {
      setHealthTestMsg(
        `Server sehat (${res.latencyMs}ms · ${res.rooms ?? 0} room · ${res.players ?? 0} pemain online)`
      );
    } else {
      setHealthTestMsg(res.error || 'Server tidak merespons');
    }
  };

  const persistName = (val: string) => {
    setPlayerName(val);
    localStorage.setItem('mb_player_name', val);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    soundEngine.playUiClick();
    soundEngine.startMusic('lobby');
    onCreateRoom(playerName, roomName);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    soundEngine.startMusic('lobby');
    onJoinRoom(playerName, joinCode.trim().toUpperCase());
  };

  const derivedWs = deriveWsUrl(serverUrl);
  const statusLabel =
    connectionStatus === 'connected'
      ? `Online Terhubung${latencyMs !== null ? ` (${latencyMs}ms)` : ''}`
      : connectionStatus === 'unconfigured'
        ? 'Server Online Belum Diatur'
        : connectionStatus === 'reconnecting'
          ? 'Menyambung Ulang...'
          : 'Menghubungkan...';

  return (
    <div className="w-full h-[100dvh] bg-[#0b0d11] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-slate-800/90 bg-[#10141c] shrink-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <img
            src="./icon.png"
            alt="Ar FPS Shooterz"
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md border border-amber-400/60 object-cover"
          />
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-wider uppercase text-white">
            Ar FPS <span className="text-amber-400">Shooterz</span>
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
          <Globe
            className={`w-4 h-4 ${
              connected
                ? 'text-emerald-400'
                : connectionStatus === 'unconfigured'
                  ? 'text-amber-400'
                  : 'text-rose-400'
            }`}
          />
          <span>{statusLabel}</span>
          {derivedWs && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-mono-num text-[11px] text-slate-400 max-w-[260px] truncate">
                {derivedWs}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenCustomAssets();
            }}
            className="px-2.5 py-1 sm:py-1.5 rounded border border-amber-500/70 bg-amber-500/15 hover:bg-amber-500/30 text-[11px] sm:text-xs font-display font-bold text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Custom Assets</span>
            {(customCounts.models > 0 || customCounts.audio > 0) && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-mono-num">
                {customCounts.models + customCounts.audio}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenDevInfo();
            }}
            className="px-2.5 py-1 sm:py-1.5 rounded border border-sky-600/60 bg-sky-600/15 hover:bg-sky-600/30 text-[11px] sm:text-xs font-semibold text-sky-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Info Dev</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              const next = !musicOn;
              setMusicOn(next);
              soundEngine.setMusicEnabled(next);
              if (next) soundEngine.startMusic('lobby');
            }}
            className={`px-2 py-1 sm:py-1.5 rounded border text-[11px] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              musicOn
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
            title="Musik Latar"
          >
            <Music className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              const next = !sfxOn;
              setSfxOn(next);
              soundEngine.setSfxEnabled(next);
            }}
            className={`px-2 py-1 sm:py-1.5 rounded border text-[11px] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sfxOn
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
            title="Efek Suara"
          >
            {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              const next = !voiceOn;
              setVoiceOn(next);
              soundEngine.setVoiceEnabled(next);
            }}
            className={`px-2 py-1 sm:py-1.5 rounded border text-[11px] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              voiceOn
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
            title="Suara Radio Komando"
          >
            <Mic className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowHostConfig((v) => !v)}
            className={`px-2.5 py-1 sm:py-1.5 rounded border text-[11px] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              showHostConfig || connectionStatus === 'unconfigured'
                ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-amber-400" />
            <span>Server Online</span>
          </button>
        </div>
      </header>

      {/* Online Server URL Configuration Bar */}
      {showHostConfig && (
        <div className="px-3 sm:px-5 py-2.5 bg-[#151a24] border-b border-slate-800 flex flex-col gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-slate-300">
              <Globe className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="font-semibold text-white">URL Server Multiplayer Online:</span>
              <span className="text-[11px] text-slate-400">
                Masukkan URL Render (otomatis dikonversi ke{' '}
                <code className="text-sky-300">wss://.../ws</code>)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {DEFAULT_ONLINE_SERVER_URL && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomHostInput(DEFAULT_ONLINE_SERVER_URL);
                    onChangeServerUrl(DEFAULT_ONLINE_SERVER_URL);
                  }}
                  className="px-2 py-1 rounded bg-sky-900/60 border border-sky-700 text-sky-200 text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Server Default</span>
                </button>
              )}
              {!isCapacitorNative() && serverUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomHostInput('');
                    onChangeServerUrl('');
                  }}
                  className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-300 text-[11px] cursor-pointer"
                >
                  Gunakan Server Web Ini
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={customHostInput}
              onChange={(e) => setCustomHostInput(e.target.value)}
              placeholder="https://your-game-server.onrender.com"
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded bg-[#0b0d11] border border-slate-700 text-slate-100 font-mono-num text-xs focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              disabled={testingHealth}
              onClick={() => void handleTestHealth()}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>{testingHealth ? 'Mengecek...' : 'Cek Health'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHealthTestMsg(null);
                onChangeServerUrl(customHostInput.trim());
              }}
              className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simpan &amp; Hubungkan
            </button>
          </div>

          {(healthTestMsg || derivedWs) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Endpoint WebSocket:{' '}
                <code className="text-emerald-300 font-mono-num">{derivedWs || 'Belum diatur'}</code>
              </span>
              {healthTestMsg && <span className="text-amber-300">{healthTestMsg}</span>}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-1.5 bg-rose-950/90 border-b border-rose-800 text-rose-200 text-xs flex items-center justify-between shrink-0">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={onClearError}
            className="px-2 py-0.5 rounded bg-rose-900 hover:bg-rose-800 text-white cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto flex flex-col sm:grid sm:grid-cols-12 gap-3 sm:gap-4 p-3 sm:p-4 min-h-0 overflow-y-auto sm:overflow-hidden touch-pan-y">
        {/* Left Column */}
        <section className="sm:col-span-6 lg:col-span-5 flex flex-col gap-2.5 sm:gap-3 sm:overflow-y-auto sm:min-h-0 touch-pan-y sm:pr-1">
          <div className="bg-[#121620] border border-slate-800 rounded-lg p-3 shrink-0">
            <label className="block text-[11px] sm:text-xs font-medium text-slate-400 mb-1">
              Nama Operator (Tampil di Lobby &amp; Scoreboard)
            </label>
            <input
              type="text"
              maxLength={18}
              value={playerName}
              onChange={(e) => persistName(e.target.value)}
              placeholder="Masukkan nama panggilan..."
              className="w-full px-3 py-1.5 sm:py-2 rounded-md bg-[#0b0d11] border border-slate-700 text-sm text-white font-medium focus:outline-none focus:border-amber-500"
            />
          </div>

          <form
            onSubmit={handleCreate}
            className="bg-[#121620] border border-slate-800 rounded-lg p-3 flex flex-col gap-2 shrink-0"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm sm:text-base font-bold text-white">Buat Room Online</h2>
              <span className="text-[11px] text-slate-400">Maks 8 vs 8</span>
            </div>
            <input
              type="text"
              maxLength={28}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Nama Room..."
              className="w-full px-3 py-1.5 rounded-md bg-[#0b0d11] border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={!connected}
              className="w-full py-2 px-4 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-bold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Room &amp; Masuk Lobby</span>
            </button>
          </form>

          <form
            onSubmit={handleJoinByCode}
            className="bg-[#121620] border border-slate-800 rounded-lg p-3 flex flex-col gap-2 shrink-0"
          >
            <h2 className="font-display text-sm sm:text-base font-bold text-white">Gabung via Kode Room</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Contoh: A7K2"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-md bg-[#0b0d11] border border-slate-700 text-sm font-mono-num uppercase tracking-widest text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={!connected || !joinCode.trim()}
                className="py-1.5 px-3.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Gabung</span>
              </button>
            </div>
          </form>

          {/* 100% Full Offline Mode */}
          <div className="bg-[#121620] border border-emerald-800/50 rounded-lg p-3 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-xs sm:text-sm font-bold text-emerald-400">
                Mode Full Offline (Solo / Bot)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Main tanpa internet untuk latihan melawan AI Bot &amp; uji custom model/audio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                soundEngine.startMusic('lobby');
                onStartOffline(playerName);
              }}
              className="py-2 px-3.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs tracking-wide flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Main Offline</span>
            </button>
          </div>
        </section>

        {/* Right Column: Online Multiplayer Server Status + Live Rooms + Optional LAN */}
        <section className="sm:col-span-6 lg:col-span-7 bg-[#121620] border border-slate-800 rounded-lg p-3 sm:p-4 flex flex-col min-h-[260px] sm:min-h-0">
          {/* Online Multiplayer Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Globe
                  className={`w-4 h-4 ${
                    connected
                      ? 'text-emerald-400'
                      : connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
                        ? 'text-amber-400 animate-pulse'
                        : 'text-rose-400'
                  }`}
                />
                <span>Multiplayer Internet Online</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Main bersama teman lintas jaringan melalui Data Seluler maupun Wi-Fi via server online.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!connected && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onReconnectNow();
                  }}
                  className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Hubungkan Ulang</span>
                </button>
              )}
              <button
                type="button"
                disabled={!connected}
                onClick={() => {
                  soundEngine.playUiClick();
                  onRefreshRooms();
                }}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Segarkan Room</span>
              </button>
            </div>
          </div>

          {/* Connection Status Banner */}
          <div
            className={`mt-2 p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
              connected
                ? 'bg-emerald-950/30 border-emerald-800/60'
                : connectionStatus === 'unconfigured'
                  ? 'bg-amber-950/30 border-amber-700/60'
                  : 'bg-[#0b0d11] border-slate-800'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                    connected
                      ? 'bg-emerald-400'
                      : connectionStatus === 'unconfigured'
                        ? 'bg-amber-400'
                        : 'bg-amber-400 animate-ping'
                  }`}
                />
                <span
                  className={`font-semibold truncate ${
                    connected
                      ? 'text-emerald-300'
                      : connectionStatus === 'unconfigured'
                        ? 'text-amber-300'
                        : 'text-slate-200'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 break-words">{connectionDetail}</div>
            </div>
            <button
              type="button"
              onClick={() => setShowHostConfig(true)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ubah URL Server
            </button>
          </div>

          <div className="flex-1 overflow-y-auto touch-pan-y mt-2.5 space-y-2.5 pr-1">
            {/* Active Rooms on Online Server */}
            <div className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-400">
              Room Pertandingan Aktif ({rooms.length})
            </div>
            {rooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center px-4 py-6 border border-dashed border-slate-800 rounded-lg">
                <Users className="w-7 h-7 text-slate-600 mb-1.5" />
                <div className="text-xs sm:text-sm font-medium text-slate-300">
                  {connected
                    ? 'Belum ada room aktif di server online ini'
                    : 'Menunggu koneksi ke server multiplayer online'}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 max-w-md">
                  {connected
                    ? 'Buat room baru di sebelah kiri lalu bagikan kode room ke teman Anda untuk bermain bersama.'
                    : 'Pastikan URL server online sudah benar (contoh: https://your-game-server.onrender.com) dan koneksi internet aktif.'}
                </p>
              </div>
            ) : (
              rooms.map((r) => (
                <div
                  key={r.code}
                  className="flex items-center justify-between gap-3 p-3 rounded-md bg-[#0b0d11] border border-slate-800 hover:border-slate-700 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-amber-400">
                        #{r.code}
                      </span>
                      <span className="font-display font-bold text-sm text-white truncate">
                        {r.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-1">
                      <span>Host: {r.hostName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{r.playerCount}/{r.maxPlayers} Pemain</span>
                      <span aria-hidden="true">·</span>
                      <span className={r.status === 'playing' ? 'text-amber-400' : 'text-emerald-400'}>
                        {r.status === 'playing' ? 'Berjalan' : 'Lobby'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!connected || r.playerCount >= r.maxPlayers || r.status === 'ended'}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playUiClick();
                      soundEngine.startMusic('lobby');
                      onJoinRoom(playerName, r.code);
                    }}
                    className="px-3.5 py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-xs tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Gabung
                  </button>
                </div>
              ))
            )}

            {/* Optional Local LAN / Hotspot Discovery (Collapsed by default) */}
            <div className="pt-2 border-t border-slate-800/70">
              <button
                type="button"
                onClick={() => setShowOptionalLan((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded bg-[#0b0d11] border border-slate-800 hover:border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Wifi className="w-3.5 h-3.5 text-slate-400" />
                  <span>Mode LAN / Hotspot Lokal (Opsional)</span>
                </span>
                {showOptionalLan ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {showOptionalLan && (
                <div className="mt-2 p-2.5 rounded-md bg-[#0b0d11] border border-slate-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Pindai server lokal di Wi-Fi atau Hotspot yang sama tanpa internet.
                    </span>
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => {
                        soundEngine.playUiClick();
                        void runNetworkDiscovery();
                      }}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Radar className={`w-3.5 h-3.5 text-amber-400 ${scanning ? 'animate-spin' : ''}`} />
                      <span>{scanning ? `Scan ${scanProgress}%` : 'Scan Host LAN'}</span>
                    </button>
                  </div>

                  {discoveredHosts.length > 0 && (
                    <div className="space-y-1.5">
                      {discoveredHosts.map((host) => (
                        <div
                          key={host.ip}
                          className="p-2 rounded bg-[#121620] border border-emerald-800/50 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-display font-bold text-xs text-white truncate">
                              {host.hostname} ({host.ip}:{host.port})
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {host.latencyMs}ms · {host.rooms.length} room aktif
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onChangeServerUrl(host.url);
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                          >
                            Hubungkan
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
