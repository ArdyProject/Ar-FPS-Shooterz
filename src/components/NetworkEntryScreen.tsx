import { useEffect, useState } from 'react';
import {
  Wifi,
  Bluetooth,
  Plus,
  LogIn,
  RefreshCw,
  Volume2,
  VolumeX,
  Music,
  Mic,
  Users,
  Server,
  Download,
  Play,
  Radar,
  Sparkles,
  Info
} from 'lucide-react';
import type { NetworkInfo, RoomSummary } from '../shared/types';
import { soundEngine } from '../game/audio';
import {
  getNativeNetworkSnapshot,
  scanWifiAndBluetoothHosts,
  type DiscoveredHost
} from '../game/lanBluetoothDiscovery';
import { getCustomAssetCounts } from '../game/customAssetsStore';

interface NetworkEntryScreenProps {
  connected: boolean;
  serverUrl: string;
  onChangeServerUrl: (url: string) => void;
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
  serverUrl,
  onChangeServerUrl,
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
  const [showHostConfig, setShowHostConfig] = useState(false);

  const [sfxOn, setSfxOn] = useState(soundEngine.sfxEnabled);
  const [musicOn, setMusicOn] = useState(soundEngine.musicEnabled);
  const [voiceOn, setVoiceOn] = useState(soundEngine.voiceEnabled);
  const [zipBusy, setZipBusy] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [discoveredHosts, setDiscoveredHosts] = useState<DiscoveredHost[]>([]);
  const nativeBt = getNativeNetworkSnapshot();
  const customCounts = getCustomAssetCounts();

  const runNetworkDiscovery = async () => {
    if (scanning) return;
    setScanning(true);
    setScanProgress(5);
    try {
      const hosts = await scanWifiAndBluetoothHosts(networkInfo?.ips ?? [], (pct) => {
        setScanProgress(pct);
      });
      setDiscoveredHosts(hosts);
      // Auto-connect to the first discovered host if not connected yet
      if (!connected && hosts.length > 0 && !serverUrl) {
        onChangeServerUrl(hosts[0].url);
      }
    } finally {
      setScanning(false);
      setScanProgress(100);
    }
  };

  useEffect(() => {
    void runNetworkDiscovery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownloadZip = async () => {
    soundEngine.playUiClick();
    setZipBusy(true);
    try {
      const base = serverUrl ? serverUrl.replace(/\/+$/, '') : '';
      const res = await fetch(`${base}/api/download-zip`);
      const ctype = res.headers.get('content-type') || '';
      if (!res.ok || !ctype.includes('application/zip')) {
        throw new Error('Endpoint ZIP hanya aktif saat terhubung ke server.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ar-fps-shooterz-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore when offline
    } finally {
      setZipBusy(false);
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

  const primaryLanIp = networkInfo?.ips?.[0];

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

        <div className="hidden xl:flex items-center gap-2.5 text-xs text-slate-400 whitespace-nowrap">
          <Wifi className={`w-4 h-4 ${connected ? 'text-emerald-400' : 'text-rose-400'}`} />
          <span>{connected ? 'WiFi LAN / Bluetooth Terhubung' : 'Mode Offline / Memindai Perangkat'}</span>
          {primaryLanIp && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-200">
                IP: {primaryLanIp}:{networkInfo?.port ?? 3000}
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
            className="px-2.5 py-1 sm:py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] sm:text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Server className="w-3.5 h-3.5 text-amber-400" />
            <span>IP Host</span>
          </button>

          <button
            type="button"
            disabled={zipBusy}
            onClick={handleDownloadZip}
            className="hidden md:flex px-2.5 py-1 sm:py-1.5 rounded border border-emerald-600 bg-emerald-600/20 hover:bg-emerald-600/35 text-[11px] sm:text-xs font-semibold text-emerald-300 items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{zipBusy ? 'ZIP...' : '.ZIP'}</span>
          </button>
        </div>
      </header>

      {/* Optional LAN / Bluetooth PAN Host IP Override Bar */}
      {showHostConfig && (
        <div className="px-3 sm:px-5 py-2 bg-[#161b26] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span>IP Host WiFi / Hotspot / Bluetooth PAN:</span>
            <button
              type="button"
              onClick={() => {
                setCustomHostInput('http://192.168.44.1:3000');
                onChangeServerUrl('http://192.168.44.1:3000');
                setShowHostConfig(false);
              }}
              className="px-2 py-0.5 rounded bg-sky-900/60 border border-sky-700 text-sky-300 font-mono-num text-[11px] cursor-pointer"
            >
              Bluetooth Host (192.168.44.1)
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomHostInput('http://192.168.43.1:3000');
                onChangeServerUrl('http://192.168.43.1:3000');
                setShowHostConfig(false);
              }}
              className="px-2 py-0.5 rounded bg-emerald-900/60 border border-emerald-700 text-emerald-300 font-mono-num text-[11px] cursor-pointer"
            >
              Hotspot Host (192.168.43.1)
            </button>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={customHostInput}
              onChange={(e) => setCustomHostInput(e.target.value)}
              placeholder="http://192.168.1.10:3000"
              className="px-3 py-1 rounded bg-[#0b0d11] border border-slate-700 text-slate-100 font-mono-num text-xs w-48 sm:w-56 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => {
                onChangeServerUrl(customHostInput.trim());
                setShowHostConfig(false);
              }}
              className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hubungkan
            </button>
          </div>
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
              <h2 className="font-display text-sm sm:text-base font-bold text-white">Buat Room Baru</h2>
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
                Main tanpa internet/WiFi untuk latihan &amp; uji custom model/audio.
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

        {/* Right Column: Auto-Discovery WiFi LAN + Bluetooth PAN + Live Rooms */}
        <section className="sm:col-span-6 lg:col-span-7 bg-[#121620] border border-slate-800 rounded-lg p-3 sm:p-4 flex flex-col min-h-[260px] sm:min-h-0">
          {/* Radar Scan Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Radar className={`w-4 h-4 text-amber-400 ${scanning ? 'animate-spin' : ''}`} />
                <span>Perangkat WiFi LAN &amp; Bluetooth Terdeteksi</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Otomatis memindai perangkat di WiFi router, Hotspot, dan Bluetooth Tethering (PAN).
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={scanning}
                onClick={() => {
                  soundEngine.playUiClick();
                  void runNetworkDiscovery();
                }}
                className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                <span>{scanning ? `Scan ${scanProgress}%` : 'Scan WiFi & BT'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRefreshRooms();
                }}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Segarkan</span>
              </button>
            </div>
          </div>

          {/* Bluetooth Status & Quick PAN Connect */}
          <div className="mt-2 p-2.5 rounded-lg bg-[#0b0d11] border border-sky-900/60 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bluetooth className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-sky-300 truncate">
                  {nativeBt
                    ? nativeBt.bluetoothEnabled
                      ? `Bluetooth Aktif (${nativeBt.pairedDevices.length} perangkat terhubung)`
                      : 'Bluetooth Nonaktif — Aktifkan Bluetooth & Penambatan Bluetooth'
                    : 'Mode Bluetooth PAN / WiFi Hotspot Siap'}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Nyalakan Penambatan Bluetooth (Bluetooth Tethering) di HP Host lalu klik tombol di kanan.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeServerUrl('http://192.168.44.1:3000');
              }}
              className="px-2.5 py-1 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/60 text-sky-200 font-semibold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hubungkan Bluetooth PAN
            </button>
          </div>

          <div className="flex-1 overflow-y-auto touch-pan-y mt-2.5 space-y-2.5 pr-1">
            {/* Discovered WiFi/Bluetooth Devices */}
            {discoveredHosts.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-display font-bold uppercase tracking-wider text-emerald-400">
                  Perangkat Host Aktif Ditemukan ({discoveredHosts.length})
                </div>
                {discoveredHosts.map((host) => (
                  <div
                    key={host.ip}
                    className="p-2.5 rounded-md bg-[#0b0d11] border border-emerald-700/50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            host.transport === 'bluetooth'
                              ? 'bg-sky-950 text-sky-300 border border-sky-700'
                              : host.transport === 'hotspot'
                                ? 'bg-amber-950 text-amber-300 border border-amber-700'
                                : 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                          }`}
                        >
                          {host.transport === 'bluetooth'
                            ? 'Bluetooth PAN'
                            : host.transport === 'hotspot'
                              ? 'Hotspot'
                              : 'WiFi LAN'}
                        </span>
                        <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                          {host.hostname}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {host.ip}:{host.port} ({host.latencyMs}ms)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {host.rooms.length > 0
                          ? `${host.rooms.length} room aktif (${host.rooms.map((r) => r.name).join(', ')})`
                          : 'Server aktif · siap membuat atau bergabung ke room'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeServerUrl(host.url);
                      }}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {serverUrl === host.url && connected ? 'Terhubung' : 'Hubungkan'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Active Rooms on Connected Host */}
            <div className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-400">
              Room Pertandingan Aktif ({rooms.length})
            </div>
            {rooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center px-4 py-6 border border-dashed border-slate-800 rounded-lg">
                <Users className="w-7 h-7 text-slate-600 mb-1.5" />
                <div className="text-xs sm:text-sm font-medium text-slate-300">
                  Belum ada room aktif di host ini
                </div>
                <p className="text-[11px] text-slate-500 mt-1 max-w-md">
                  Klik "Scan WiFi &amp; BT" untuk mencari perangkat teman di WiFi/Bluetooth yang sama, atau buat room baru di sebelah kiri.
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
          </div>
        </section>
      </main>
    </div>
  );
}
