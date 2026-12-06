export type TeamId = 'left' | 'right';
export type MapId = 'mansion' | 'burning_hall' | 'crackdown';
export type GameMode = 'deathmatch' | 'elimination';
export type BotDifficulty = 'normal' | 'jago';

/** Base player health — higher = lebih tahan tembakan */
export const MAX_HEALTH = 160;

/**
 * Respawn delay (ms) setelah mati ke-N.
 * Mati 1 → 3s, mati 2 → 6s, ... mati 10+ → 30s (cap).
 * `deaths` = jumlah kematian setelah increment.
 */
export function calcRespawnDelayMs(deaths: number): number {
  const n = Math.max(1, deaths | 0);
  return Math.min(30_000, n * 3_000);
}

export type PrimaryWeaponId =
  | 'shotgun'
  | 'shotgun_auto'
  | 'smg'
  | 'p90'
  | 'assault_aug'
  | 'assault_ak'
  | 'sniper'
  | 'sniper_semi';
export type SecondaryWeaponId = 'kukri';
export type UtilityWeaponId = 'bomb';
export type WeaponId = PrimaryWeaponId | SecondaryWeaponId | UtilityWeaponId;
export type RoomStatus = 'lobby' | 'playing' | 'ended';
export type RoundPhase = 'fighting' | 'round_intermission';
export type WeaponRangeCategory = 'close' | 'medium' | 'long' | 'melee';

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3;
  name: string;
  shortName: string;
  category: string;
  rangeCategory: WeaponRangeCategory;
  damage: number;
  headshotMult: number;
  pellets: number;
  fireRateMs: number;
  reloadMs: number;
  magSize: number;
  range: number; // Hard max raycast range in meters
  effectiveRange: number; // Full damage distance in meters
  spread: number; // radians
  adsSpread: number;
  moveSpeedMult: number;
  recoilKick: number;
  isAutomatic: boolean;
  description: string;
}

export const PRIMARY_WEAPON_IDS: PrimaryWeaponId[] = [
  'smg',
  'p90',
  'assault_aug',
  'assault_ak',
  'shotgun',
  'shotgun_auto',
  'sniper',
  'sniper_semi'
];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  smg: {
    id: 'smg',
    slot: 1,
    name: 'K9 Tactical SMG',
    shortName: 'K9 SMG',
    category: 'SMG',
    rangeCategory: 'medium',
    damage: 21,
    headshotMult: 1.65,
    pellets: 1,
    fireRateMs: 90,
    reloadMs: 1400,
    magSize: 32,
    range: 75,
    effectiveRange: 38,
    spread: 0.026,
    adsSpread: 0.011,
    moveSpeedMult: 1.05,
    recoilKick: 0.02,
    isAutomatic: true,
    description: 'SMG berperedam cepat dengan mobilitas tinggi untuk duel fleksibel jarak dekat hingga menengah.'
  },
  p90: {
    id: 'p90',
    slot: 1,
    name: 'P90 Tactical PDW',
    shortName: 'P90 Ext',
    category: 'SMG',
    rangeCategory: 'medium',
    damage: 19,
    headshotMult: 1.6,
    pellets: 1,
    fireRateMs: 78,
    reloadMs: 1650,
    magSize: 50,
    range: 75,
    effectiveRange: 36,
    spread: 0.028,
    adsSpread: 0.012,
    moveSpeedMult: 1.06,
    recoilKick: 0.018,
    isAutomatic: true,
    description: 'Magazen 50 peluru super lega & fire rate tinggi untuk rush tanpa henti.'
  },
  assault_aug: {
    id: 'assault_aug',
    slot: 1,
    name: 'AUG A3 Tactical',
    shortName: 'AUG A3',
    category: 'Assault Rifle',
    rangeCategory: 'medium',
    damage: 27,
    headshotMult: 1.75,
    pellets: 1,
    fireRateMs: 112,
    reloadMs: 1700,
    magSize: 30,
    range: 90,
    effectiveRange: 58,
    spread: 0.02,
    adsSpread: 0.006,
    moveSpeedMult: 0.98,
    recoilKick: 0.025,
    isAutomatic: true,
    description: 'Senapan serbu bullpup akurat dengan optik reflex, bebas di semua jarak.'
  },
  assault_ak: {
    id: 'assault_ak',
    slot: 1,
    name: 'AK-47 Sopmod',
    shortName: 'AK-47',
    category: 'Assault Rifle',
    rangeCategory: 'medium',
    damage: 33,
    headshotMult: 1.85,
    pellets: 1,
    fireRateMs: 128,
    reloadMs: 1850,
    magSize: 30,
    range: 90,
    effectiveRange: 60,
    spread: 0.024,
    adsSpread: 0.008,
    moveSpeedMult: 0.96,
    recoilKick: 0.032,
    isAutomatic: true,
    description: 'Assault rifle kaliber berat dengan daya hancur tinggi di jarak dekat hingga jauh.'
  },
  shotgun: {
    id: 'shotgun',
    slot: 1,
    name: 'SPAS-12 Breacher',
    shortName: 'SPAS-12',
    category: 'Shotgun',
    rangeCategory: 'close',
    damage: 19, // 8 pellets = 152 max close range
    headshotMult: 1.45,
    pellets: 8,
    fireRateMs: 780,
    reloadMs: 1850,
    magSize: 8,
    range: 14, // Strict close-range validation!
    effectiveRange: 8.5,
    spread: 0.072,
    adsSpread: 0.052,
    moveSpeedMult: 0.95,
    recoilKick: 0.088,
    isAutomatic: false,
    description: 'KHUSUS JARAK DEKAT (<14m): 8 pellet mematikan untuk penyergapan ruangan.'
  },
  shotgun_auto: {
    id: 'shotgun_auto',
    slot: 1,
    name: 'M870 Striker Combat',
    shortName: 'Striker SG',
    category: 'Shotgun',
    rangeCategory: 'close',
    damage: 16, // 6 pellets = 96 close range, faster follow-up
    headshotMult: 1.4,
    pellets: 6,
    fireRateMs: 390,
    reloadMs: 1950,
    magSize: 10,
    range: 12.5, // Strict close-range validation!
    effectiveRange: 7.5,
    spread: 0.078,
    adsSpread: 0.058,
    moveSpeedMult: 0.96,
    recoilKick: 0.065,
    isAutomatic: false,
    description: 'KHUSUS JARAK DEKAT (<12.5m): Shotgun semi-auto cepat dengan 10 peluru.'
  },
  sniper: {
    id: 'sniper',
    slot: 1,
    name: 'L96 Spectre Sniper',
    shortName: 'L96 Sniper',
    category: 'Sniper',
    rangeCategory: 'long',
    damage: 90,
    headshotMult: 2.2,
    pellets: 1,
    fireRateMs: 1250,
    reloadMs: 2100,
    magSize: 5,
    range: 120,
    effectiveRange: 120,
    spread: 0.042,
    adsSpread: 0.0008,
    moveSpeedMult: 0.88,
    recoilKick: 0.11,
    isAutomatic: false,
    description: 'JARAK JAUH EKSTREM (120m): Scope 3x presisi tinggi, 1 tembakan kepala langsung tumbang.'
  },
  sniper_semi: {
    id: 'sniper_semi',
    slot: 1,
    name: 'SCAR-SSR Marksman',
    shortName: 'SCAR Sniper',
    category: 'Sniper',
    rangeCategory: 'long',
    damage: 62,
    headshotMult: 1.9,
    pellets: 1,
    fireRateMs: 420,
    reloadMs: 1900,
    magSize: 10,
    range: 110,
    effectiveRange: 110,
    spread: 0.032,
    adsSpread: 0.0015,
    moveSpeedMult: 0.92,
    recoilKick: 0.068,
    isAutomatic: false,
    description: 'JARAK JAUH SEMI-AUTO (110m): Sniper taktis cepat dengan scope 3x untuk dua tembakan beruntun.'
  },
  kukri: {
    id: 'kukri',
    slot: 2,
    name: 'Amok Kukri',
    shortName: 'Amok Kukri',
    category: 'Melee',
    rangeCategory: 'melee',
    damage: 70,
    headshotMult: 1.6,
    pellets: 1,
    fireRateMs: 440,
    reloadMs: 0,
    magSize: 0,
    range: 2.7, // Strict melee range
    effectiveRange: 2.7,
    spread: 0,
    adsSpread: 0,
    moveSpeedMult: 1.15,
    recoilKick: 0.03,
    isAutomatic: false,
    description: 'KHUSUS JARAK DEKAT (2.7m): Bilah melengkung tajam dengan kecepatan lari ekstra.'
  },
  bomb: {
    id: 'bomb',
    slot: 3,
    name: 'C4 Frag Bomb',
    shortName: 'BOMB',
    category: 'Explosive',
    rangeCategory: 'close',
    damage: 95,
    headshotMult: 1,
    pellets: 1,
    fireRateMs: 2800,
    reloadMs: 0,
    magSize: 0,
    range: 9.5, // explosion radius
    effectiveRange: 5.5,
    spread: 0,
    adsSpread: 0,
    moveSpeedMult: 1.0,
    recoilKick: 0.01,
    isAutomatic: false,
    description: 'DISABLED — fitur bomb dihapus karena mengganggu gameplay.'
  }
};

export interface RoomSettings {
  gameMode: GameMode;
  mapId: MapId;
  killLimit: number;
  roundLimit: number;
  timeLimitSec: number;
  botCount: number; // Used in Offline / Solo Practice
  botDifficulty?: BotDifficulty; // normal | jago (lebih akurat & agresif)
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  ready: boolean;
  isHost: boolean;
  isBot?: boolean;
  primaryWeapon: PrimaryWeaponId;
  nextPrimaryWeapon: PrimaryWeaponId;
  activeSlot: 1 | 2 | 3;
  kills: number;
  deaths: number;
  health: number;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  isMoving: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  respawnAt: number | null;
}

export interface KillFeedItem {
  id: string;
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  victimId: string;
  victimName: string;
  victimTeam: TeamId;
  weapon: WeaponId;
  headshot: boolean;
  timestamp: number;
}

export interface RoomState {
  code: string;
  name: string;
  hostId: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: PlayerState[];
  teamScores: {
    left: number;
    right: number;
  };
  currentRound: number;
  roundScores: {
    left: number;
    right: number;
  };
  roundPhase: RoundPhase;
  nextRoundAt: number | null;
  lastRoundWinner: TeamId | 'draw' | null;
  matchEndAt: number | null;
  winner: TeamId | 'draw' | null;
  winReason: 'kill_limit' | 'round_limit' | 'time_up' | null;
}

export interface RoomSummary {
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
  settings: RoomSettings;
}

export interface NetworkInfo {
  ips: string[];
  port: number;
  hostname: string;
}

// Client -> Server WebSocket Messages
export type ClientMessage =
  | { type: 'list_rooms' }
  | { type: 'create_room'; playerName: string; roomName: string }
  | { type: 'join_room'; playerName: string; roomCode: string }
  | { type: 'leave_room' }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'toggle_ready' }
  | {
      type: 'update_settings';
      gameMode: GameMode;
      mapId: MapId;
      killLimit: number;
      roundLimit: number;
      timeLimitSec: number;
    }
  | { type: 'select_primary_weapon'; weapon: PrimaryWeaponId }
  | { type: 'switch_slot'; slot: 1 | 2 | 3 }
  | { type: 'start_match' }
  | { type: 'return_to_lobby' }
  | {
      type: 'player_move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      isMoving: boolean;
      isSprinting: boolean;
      isCrouching: boolean;
    }
  | {
      type: 'player_fire';
      slot: 1 | 2 | 3;
      origin: [number, number, number];
      rays: Array<[number, number, number]>;
    }
  | { type: 'ping'; t: number };

// Server -> Client WebSocket Messages
export type ServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room_list'; rooms: RoomSummary[] }
  | { type: 'room_state'; room: RoomState }
  | { type: 'error'; message: string }
  | {
      type: 'player_moved';
      playerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      isMoving: boolean;
      isSprinting: boolean;
      isCrouching: boolean;
    }
  | {
      type: 'shot_fired';
      shooterId: string;
      weapon: WeaponId;
      origin: [number, number, number];
      hits: Array<{
        endPoint: [number, number, number];
        hitPlayerId?: string;
        headshot?: boolean;
        damage?: number;
        outOfRange?: boolean;
      }>;
    }
  | {
      type: 'player_damaged';
      victimId: string;
      attackerId: string;
      damage: number;
      health: number;
      weapon: WeaponId;
      headshot: boolean;
    }
  | {
      type: 'player_killed';
      kill: KillFeedItem;
      teamScores: { left: number; right: number };
      respawnAt: number | null;
    }
  | {
      type: 'player_respawned';
      player: PlayerState;
    }
  | {
      type: 'round_ended';
      round: number;
      winner: TeamId | 'draw';
      roundScores: { left: number; right: number };
      nextRoundAt: number;
    }
  | {
      type: 'round_started';
      room: RoomState;
    }
  | {
      type: 'match_ended';
      winner: TeamId | 'draw';
      winReason: 'kill_limit' | 'round_limit' | 'time_up';
      teamScores: { left: number; right: number };
      roundScores: { left: number; right: number };
      room: RoomState;
    }
  | { type: 'pong'; t: number };
