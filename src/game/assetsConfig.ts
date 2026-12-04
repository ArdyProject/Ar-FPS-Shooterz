import type { TeamId, WeaponId } from '../shared/types';

/**
 * Konfigurasi Path Aset Eksternal (Mudah di-custom / oprek manual!)
 * Ganti file .glb atau .wav di folder public/assets/ atau ubah path di sini.
 */
export const CHARACTER_GLB_PATHS: Record<TeamId, string> = {
  left: './assets/models/character_alpha.glb',
  right: './assets/models/character_bravo.glb'
};

export const WEAPON_GLB_PATHS: Record<WeaponId, string> = {
  smg: './assets/models/weapon_smg.glb',
  p90: './assets/models/weapon_p90.glb',
  assault_aug: './assets/models/weapon_assault_aug.glb',
  assault_ak: './assets/models/weapon_assault_ak.glb',
  shotgun: './assets/models/weapon_shotgun.glb',
  shotgun_auto: './assets/models/weapon_shotgun_auto.glb',
  sniper: './assets/models/weapon_sniper.glb',
  sniper_semi: './assets/models/weapon_sniper_semi.glb',
  kukri: './assets/models/weapon_kukri.glb',
  bomb: './assets/models/weapon_bomb.glb'
};

export type AudioAssetKey =
  | `shot_${Exclude<WeaponId, 'kukri' | 'bomb'>}`
  | 'slash_kukri'
  | 'throw_bomb'
  | 'explode_bomb'
  | 'reload'
  | 'weapon_switch'
  | 'footstep'
  | 'hitmarker'
  | 'hitmarker_head'
  | 'kill_confirm'
  | 'damage_taken'
  | 'bgm_lobby'
  | 'bgm_combat';

export const AUDIO_WAV_PATHS: Record<AudioAssetKey, string> = {
  shot_smg: './assets/audio/shot_smg.wav',
  shot_p90: './assets/audio/shot_p90.wav',
  shot_assault_aug: './assets/audio/shot_assault_aug.wav',
  shot_assault_ak: './assets/audio/shot_assault_ak.wav',
  shot_shotgun: './assets/audio/shot_shotgun.wav',
  shot_shotgun_auto: './assets/audio/shot_shotgun_auto.wav',
  shot_sniper: './assets/audio/shot_sniper.wav',
  shot_sniper_semi: './assets/audio/shot_sniper_semi.wav',
  slash_kukri: './assets/audio/slash_kukri.wav',
  throw_bomb: './assets/audio/throw_bomb.wav',
  explode_bomb: './assets/audio/explode_bomb.wav',
  reload: './assets/audio/reload.wav',
  weapon_switch: './assets/audio/weapon_switch.wav',
  footstep: './assets/audio/footstep.wav',
  hitmarker: './assets/audio/hitmarker.wav',
  hitmarker_head: './assets/audio/hitmarker_head.wav',
  kill_confirm: './assets/audio/kill_confirm.wav',
  damage_taken: './assets/audio/damage_taken.wav',
  bgm_lobby: './assets/audio/bgm_lobby.wav',
  bgm_combat: './assets/audio/bgm_combat.wav'
};
