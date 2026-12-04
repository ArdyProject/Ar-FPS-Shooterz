import { useState } from 'react';
import {
  Box,
  CheckCircle2,
  FolderUp,
  Layers,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  ALL_AUDIO_ASSETS,
  ALL_MODEL_ASSETS,
  clearAllCustomAssets,
  getCustomAssetEntry,
  removeCustomAsset,
  saveCustomAsset,
  type ModelAssetKey
} from '../game/customAssetsStore';
import { invalidateModelCache } from '../game/models';
import { soundEngine } from '../game/audio';
import { LobbyCharacterPreview } from '../game/LobbyCharacterPreview';
import type { AudioAssetKey } from '../game/assetsConfig';
import type { TeamId, WeaponId } from '../shared/types';

interface CustomAssetsModalProps {
  onClose: () => void;
}

export function CustomAssetsModal({ onClose }: CustomAssetsModalProps) {
  const [tab, setTab] = useState<'models' | 'audio'>('models');
  const [revision, setRevision] = useState(0);
  const [previewTeam, setPreviewTeam] = useState<TeamId>('left');
  const [previewWeapon, setPreviewWeapon] = useState<WeaponId>('assault_ak');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleUploadModel = async (key: ModelAssetKey, file?: File) => {
    if (!file) return;
    await saveCustomAsset(key, 'model', file);
    invalidateModelCache();
    setRevision((r) => r + 1);
    setStatusNote(`Model "${file.name}" berhasil dipasang ke ${key}!`);

    if (key === 'character_alpha') setPreviewTeam('left');
    else if (key === 'character_bravo') setPreviewTeam('right');
    else if (key.startsWith('weapon_')) {
      setPreviewWeapon(key.replace('weapon_', '') as WeaponId);
    }
  };

  const handleResetModel = async (key: ModelAssetKey) => {
    await removeCustomAsset(key);
    invalidateModelCache();
    setRevision((r) => r + 1);
    setStatusNote(`Model ${key} dikembalikan ke bawaan (.glb default).`);
  };

  const handleUploadAudio = async (key: AudioAssetKey, file?: File) => {
    if (!file) return;
    await saveCustomAsset(key, 'audio', file);
    await soundEngine.reloadCustomAsset(key);
    setRevision((r) => r + 1);
    setStatusNote(`Audio "${file.name}" berhasil dipasang ke ${key}!`);
  };

  const handleResetAudio = async (key: AudioAssetKey) => {
    await removeCustomAsset(key);
    await soundEngine.reloadCustomAsset(key);
    setRevision((r) => r + 1);
    setStatusNote(`Audio ${key} dikembalikan ke bawaan (.wav default).`);
  };

  // Batch upload: pilih banyak file .glb & .wav sekaligus dan cocokkan otomatis berdasarkan nama file
  const handleBulkImport = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    let matchedModels = 0;
    let matchedAudio = 0;

    for (const file of Array.from(fileList)) {
      const base = file.name.replace(/\.[^.]+$/, '').toLowerCase();
      const modelMatch = ALL_MODEL_ASSETS.find((m) => m.key.toLowerCase() === base);
      if (modelMatch) {
        await saveCustomAsset(modelMatch.key, 'model', file);
        matchedModels++;
        continue;
      }
      const audioMatch = ALL_AUDIO_ASSETS.find((a) => a.key.toLowerCase() === base);
      if (audioMatch) {
        await saveCustomAsset(audioMatch.key, 'audio', file);
        await soundEngine.reloadCustomAsset(audioMatch.key);
        matchedAudio++;
      }
    }

    if (matchedModels > 0) invalidateModelCache();
    setRevision((r) => r + 1);
    setStatusNote(
      `Batch Import selesai: ${matchedModels} model .GLB & ${matchedAudio} audio .WAV cocok otomatis!`
    );
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  void revision;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[92dvh] bg-[#101520] border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-slate-800 bg-[#0b0e16] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                Custom Assets Studio (.GLB 3D &amp; .WAV Audio)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Ganti semua 11 model 3D (.glb) &amp; 18 suara/musik (.wav/.mp3/.ogg) — tersimpan permanen!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <label
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-600/60 text-emerald-300 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              title="Pilih banyak file sekaligus (contoh: weapon_smg.glb, shot_smg.wav, bgm_combat.wav)"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Import Massal</span>
              <input
                type="file"
                multiple
                accept=".glb,.gltf,.wav,.mp3,.ogg,model/gltf-binary,audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleBulkImport(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            <div className="flex items-center gap-1 bg-[#131926] p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTab('models')}
                className={`px-2.5 sm:px-3 py-1 rounded text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer ${
                  tab === 'models' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Model 3D (11)</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('audio')}
                className={`px-2.5 sm:px-3 py-1 rounded text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer ${
                  tab === 'audio' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>Audio (18)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusNote && (
          <div className="px-4 py-1.5 bg-emerald-950/90 border-b border-emerald-800 text-emerald-200 text-xs flex items-center justify-between shrink-0">
            <span>{statusNote}</span>
            <button
              type="button"
              onClick={() => setStatusNote(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Body */}
        {tab === 'models' ? (
          <div className="flex-1 relative flex flex-col p-3 min-h-0 overflow-hidden">
            {/* Full-width model list — 3D preview is PiP bottom-right */}
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex items-center justify-between pb-2 shrink-0">
                <span className="text-xs font-semibold text-slate-300">
                  Seluruh Model 3D (Karakter Alpha/Bravo &amp; 9 Senjata)
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllCustomAssets('model');
                    invalidateModelCache();
                    setRevision((r) => r + 1);
                    setStatusNote('Semua model 3D dikembalikan ke default.');
                  }}
                  className="px-2.5 py-1 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-[11px] text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Reset Semua Model</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto touch-pan-y space-y-2 pr-1">
                {ALL_MODEL_ASSETS.map((item) => {
                  const custom = getCustomAssetEntry(item.key);
                  return (
                    <div
                      key={item.key}
                      className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                        custom
                          ? 'bg-amber-500/10 border-amber-500/50'
                          : 'bg-[#0b0e16] border-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                            {item.group}
                          </span>
                          <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                            {item.label}
                          </span>
                          {custom && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Custom Aktif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-num mt-0.5 truncate">
                          {custom
                            ? `${custom.fileName} (${formatBytes(custom.sizeBytes)})`
                            : `Default: ${item.defaultPath}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.key === 'character_alpha') setPreviewTeam('left');
                            else if (item.key === 'character_bravo') setPreviewTeam('right');
                            else setPreviewWeapon(item.key.replace('weapon_', '') as WeaponId);
                          }}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 cursor-pointer"
                        >
                          Preview 3D
                        </button>

                        <label className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer">
                          <FolderUp className="w-3.5 h-3.5" />
                          <span>Pilih .GLB</span>
                          <input
                            type="file"
                            accept=".glb,.gltf,model/gltf-binary"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadModel(item.key, f);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        {custom && (
                          <button
                            type="button"
                            onClick={() => void handleResetModel(item.key)}
                            className="p-1.5 rounded bg-slate-800 hover:bg-rose-900 text-slate-300 cursor-pointer"
                            title="Kembalikan ke Default"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Picture-in-Picture style small 3D Preview (bottom-right) */}
            <div className="absolute bottom-3 right-3 z-20 w-[130px] h-[150px] sm:w-[150px] sm:h-[170px] bg-[#0b0e16] border-2 border-amber-500/70 rounded-lg shadow-2xl shadow-black/70 flex flex-col overflow-hidden pointer-events-auto">
              <div className="px-2 py-1 border-b border-slate-800 flex items-center justify-between text-[10px] shrink-0 bg-[#101520]">
                <span className="font-display font-bold text-amber-400 truncate">3D Preview</span>
                <span className="font-mono-num text-slate-400 truncate ml-1 max-w-[70px]">
                  {previewTeam === 'left' ? 'A' : 'B'}·{previewWeapon}
                </span>
              </div>
              <div className="flex-1 min-h-0 relative">
                <LobbyCharacterPreview
                  key={`${previewTeam}-${previewWeapon}-${revision}`}
                  team={previewTeam}
                  weapon={previewWeapon}
                  playerName="Preview"
                />
              </div>
            </div>
          </div>
        ) : (
          /* Audio Tab: 18 WAV/MP3/OGG Slots */
          <div className="flex-1 flex flex-col p-3 min-h-0">
            <div className="flex items-center justify-between pb-2 shrink-0">
              <span className="text-xs font-semibold text-slate-300">
                Seluruh Audio SFX &amp; Musik BGM (Mendukung .WAV, .MP3, .OGG)
              </span>
              <button
                type="button"
                onClick={async () => {
                  await clearAllCustomAssets('audio');
                  await soundEngine.reloadAllAssets();
                  setRevision((r) => r + 1);
                  setStatusNote('Semua efek suara & musik dikembalikan ke default.');
                }}
                className="px-2.5 py-1 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-[11px] text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Reset Semua Audio</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto touch-pan-y grid grid-cols-1 md:grid-cols-2 gap-2 pr-1">
              {ALL_AUDIO_ASSETS.map((item) => {
                const custom = getCustomAssetEntry(item.key);
                return (
                  <div
                    key={item.key}
                    className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                      custom
                        ? 'bg-sky-500/10 border-sky-500/50'
                        : 'bg-[#0b0e16] border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                          {item.group}
                        </span>
                        <span className="font-display font-bold text-xs text-white truncate">
                          {item.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num mt-0.5 truncate">
                        {custom
                          ? `${custom.fileName} (${formatBytes(custom.sizeBytes)})`
                          : item.defaultPath}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          soundEngine.previewAsset(item.key);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-600/60 text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Test</span>
                      </button>

                      <label className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer">
                        <FolderUp className="w-3.5 h-3.5" />
                        <span>Ganti</span>
                        <input
                          type="file"
                          accept=".wav,.mp3,.ogg,audio/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            void handleUploadAudio(item.key, f);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {custom && (
                        <button
                          type="button"
                          onClick={() => void handleResetAudio(item.key)}
                          className="p-1.5 rounded bg-slate-800 hover:bg-rose-900 text-slate-300 cursor-pointer"
                          title="Reset Default"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
