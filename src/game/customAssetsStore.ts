import type { TeamId, WeaponId } from '../shared/types';
import {
  AUDIO_WAV_PATHS,
  CHARACTER_GLB_PATHS,
  WEAPON_GLB_PATHS,
  type AudioAssetKey
} from './assetsConfig';

export type ModelAssetKey =
  | 'character_alpha'
  | 'character_bravo'
  | `weapon_${WeaponId}`;

export interface CustomAssetEntry {
  key: string;
  category: 'model' | 'audio';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
  buffer: ArrayBuffer;
}

export interface ModelAssetMeta {
  key: ModelAssetKey;
  label: string;
  group: 'Karakter' | 'Senjata';
  defaultPath: string;
}

export interface AudioAssetMeta {
  key: AudioAssetKey;
  label: string;
  group: 'Senjata & Melee' | 'Efek Aksi' | 'Musik BGM';
  defaultPath: string;
}

export const ALL_MODEL_ASSETS: ModelAssetMeta[] = [
  { key: 'character_alpha', label: 'Karakter Tim Alpha (Kiri)', group: 'Karakter', defaultPath: CHARACTER_GLB_PATHS.left },
  { key: 'character_bravo', label: 'Karakter Tim Bravo (Kanan)', group: 'Karakter', defaultPath: CHARACTER_GLB_PATHS.right },
  { key: 'weapon_smg', label: 'K9 Tactical SMG', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.smg },
  { key: 'weapon_p90', label: 'P90 Tactical PDW', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.p90 },
  { key: 'weapon_assault_aug', label: 'AUG A3 Tactical', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.assault_aug },
  { key: 'weapon_assault_ak', label: 'AK-47 Sopmod', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.assault_ak },
  { key: 'weapon_shotgun', label: 'SPAS-12 Breacher', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.shotgun },
  { key: 'weapon_shotgun_auto', label: 'M870 Striker Combat', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.shotgun_auto },
  { key: 'weapon_sniper', label: 'L96 Spectre Sniper', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.sniper },
  { key: 'weapon_sniper_semi', label: 'SCAR-SSR Marksman', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.sniper_semi },
  { key: 'weapon_kukri', label: 'Amok Kukri (Melee)', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.kukri },
  { key: 'weapon_bomb', label: 'C4 Frag Bomb (Slot 3)', group: 'Senjata', defaultPath: WEAPON_GLB_PATHS.bomb }
];

export const ALL_AUDIO_ASSETS: AudioAssetMeta[] = [
  { key: 'shot_smg', label: 'Tembakan K9 SMG', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_smg },
  { key: 'shot_p90', label: 'Tembakan P90 PDW', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_p90 },
  { key: 'shot_assault_aug', label: 'Tembakan AUG A3', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_assault_aug },
  { key: 'shot_assault_ak', label: 'Tembakan AK-47', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_assault_ak },
  { key: 'shot_shotgun', label: 'Tembakan SPAS-12', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_shotgun },
  { key: 'shot_shotgun_auto', label: 'Tembakan Striker SG', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_shotgun_auto },
  { key: 'shot_sniper', label: 'Tembakan L96 Sniper', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_sniper },
  { key: 'shot_sniper_semi', label: 'Tembakan SCAR Sniper', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.shot_sniper_semi },
  { key: 'slash_kukri', label: 'Tebasan Amok Kukri', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.slash_kukri },
  { key: 'throw_bomb', label: 'Lempar Bomb', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.throw_bomb },
  { key: 'explode_bomb', label: 'Ledakan Bomb', group: 'Senjata & Melee', defaultPath: AUDIO_WAV_PATHS.explode_bomb },
  { key: 'reload', label: 'Reload Senjata', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.reload },
  { key: 'weapon_switch', label: 'Ganti Senjata', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.weapon_switch },
  { key: 'footstep', label: 'Langkah Kaki', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.footstep },
  { key: 'hitmarker', label: 'Hitmarker Body', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.hitmarker },
  { key: 'hitmarker_head', label: 'Hitmarker Headshot', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.hitmarker_head },
  { key: 'kill_confirm', label: 'Konfirmasi Kill', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.kill_confirm },
  { key: 'damage_taken', label: 'Terkena Damage', group: 'Efek Aksi', defaultPath: AUDIO_WAV_PATHS.damage_taken },
  { key: 'bgm_lobby', label: 'Musik Latar Lobby', group: 'Musik BGM', defaultPath: AUDIO_WAV_PATHS.bgm_lobby },
  { key: 'bgm_combat', label: 'Musik Latar Pertempuran', group: 'Musik BGM', defaultPath: AUDIO_WAV_PATHS.bgm_combat }
];

const DB_NAME = 'ArFpsCustomAssetsDB';
const STORE_NAME = 'assets';
const memoryCache = new Map<string, CustomAssetEntry>();
const blobUrlCache = new Map<string, string>();
const listeners = new Set<(key: string) => void>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function initCustomAssetsStore(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as CustomAssetEntry[];
        for (const item of items) {
          memoryCache.set(item.key, item);
        }
        resolve();
      };
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  }
}

export function onCustomAssetChanged(cb: (key: string) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyChange(key: string): void {
  for (const cb of listeners) cb(key);
}

export async function saveCustomAsset(
  key: string,
  category: 'model' | 'audio',
  file: File
): Promise<CustomAssetEntry> {
  const buffer = await file.arrayBuffer();
  const entry: CustomAssetEntry = {
    key,
    category,
    fileName: file.name,
    mimeType: file.type || (category === 'model' ? 'model/gltf-binary' : 'audio/wav'),
    sizeBytes: buffer.byteLength,
    updatedAt: Date.now(),
    buffer
  };

  memoryCache.set(key, entry);
  const oldUrl = blobUrlCache.get(key);
  if (oldUrl) {
    URL.revokeObjectURL(oldUrl);
    blobUrlCache.delete(key);
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep in memory
  }

  notifyChange(key);
  return entry;
}

export async function removeCustomAsset(key: string): Promise<void> {
  memoryCache.delete(key);
  const oldUrl = blobUrlCache.get(key);
  if (oldUrl) {
    URL.revokeObjectURL(oldUrl);
    blobUrlCache.delete(key);
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }

  notifyChange(key);
}

export async function clearAllCustomAssets(category?: 'model' | 'audio'): Promise<void> {
  const keys = Array.from(memoryCache.entries())
    .filter(([, v]) => !category || v.category === category)
    .map(([k]) => k);
  for (const k of keys) {
    await removeCustomAsset(k);
  }
}

export function getCustomAssetEntry(key: string): CustomAssetEntry | undefined {
  return memoryCache.get(key);
}

export function getCustomAssetCounts(): { models: number; audio: number } {
  let models = 0;
  let audio = 0;
  for (const item of memoryCache.values()) {
    if (item.category === 'model') models++;
    else if (item.category === 'audio') audio++;
  }
  return { models, audio };
}

export function resolveEffectiveModelUrl(key: ModelAssetKey, fallbackPath: string): string {
  const entry = memoryCache.get(key);
  if (!entry) return fallbackPath;
  let url = blobUrlCache.get(key);
  if (!url) {
    url = URL.createObjectURL(new Blob([entry.buffer], { type: entry.mimeType }));
    blobUrlCache.set(key, url);
  }
  return url;
}

export function resolveCharacterModelUrl(team: TeamId): string {
  const key: ModelAssetKey = team === 'left' ? 'character_alpha' : 'character_bravo';
  return resolveEffectiveModelUrl(key, CHARACTER_GLB_PATHS[team]);
}

export function resolveWeaponModelUrl(weapon: WeaponId): string {
  const key: ModelAssetKey = `weapon_${weapon}`;
  return resolveEffectiveModelUrl(key, WEAPON_GLB_PATHS[weapon]);
}
