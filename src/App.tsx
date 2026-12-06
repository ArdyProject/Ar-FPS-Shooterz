import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import {
  MAX_HEALTH,
  PRIMARY_WEAPON_IDS,
  WEAPON_SPECS,
  calcRespawnDelayMs,
  type BotDifficulty,
  type ClientMessage,
  type KillFeedItem,
  type MapId,
  type NetworkInfo,
  type PlayerState,
  type PrimaryWeaponId,
  type RoomState,
  type RoomSummary,
  type ServerMessage,
  type TeamId,
  type WeaponId
} from './shared/types';
import {
  MAP_BOUNDS,
  getMapDef,
  intersectRayBox,
  raycastMapDistance,
  resolvePlayerCollisions
} from './shared/mapData';
import { NetworkEntryScreen } from './components/NetworkEntryScreen';
import { RoomLobby } from './components/RoomLobby';
import { GameHud } from './components/GameHud';
import { HudSettingsModal } from './components/HudSettingsModal';
import { StartupLoadingScreen } from './components/StartupLoadingScreen';
import { DevInfoModal, SKIP_DEV_POPUP_KEY } from './components/DevInfoModal';
import { CustomAssetsModal } from './components/CustomAssetsModal';
import { initCustomAssetsStore } from './game/customAssetsStore';
import { FpsCanvas, type LocalHudSnapshot, type TouchInputState } from './game/FpsCanvas';
import { loadHudLayout, type HudLayoutConfig } from './game/hudLayout';
import { useWakeLock } from './game/wakeLock';
import { soundEngine } from './game/audio';
import {
  SERVER_URL_STORAGE_KEY,
  checkServerHealth,
  deriveHttpUrl,
  deriveWsUrl,
  getInitialServerUrl,
  normalizeServerUrl,
  type ConnectionStatus
} from './game/serverConfig';

function buildOfflineBots(
  count: number,
  mapId: MapId,
  humanTeam: TeamId
): PlayerState[] {
  const mapDef = getMapDef(mapId);
  const bots: PlayerState[] = [];
  const enemyTeam: TeamId = humanTeam === 'left' ? 'right' : 'left';
  let leftIdx = humanTeam === 'left' ? 1 : 0;
  let rightIdx = humanTeam === 'right' ? 1 : 0;

  for (let i = 0; i < count; i++) {
    // First bot always goes to enemy team so solo players have an opponent immediately
    const team: TeamId = i === 0 ? enemyTeam : i % 2 === 1 ? humanTeam : enemyTeam;
    const idx = team === 'left' ? leftIdx++ : rightIdx++;
    const sp = mapDef.spawns[team][idx % mapDef.spawns[team].length];
    const wep = PRIMARY_WEAPON_IDS[i % PRIMARY_WEAPON_IDS.length];
    bots.push({
      id: `BOT_${i + 1}`,
      name: `Bot ${team === 'left' ? 'Alpha' : 'Bravo'} ${i + 1}`,
      team,
      ready: true,
      isHost: false,
      isBot: true,
      primaryWeapon: wep,
      nextPrimaryWeapon: wep,
      activeSlot: 1,
      kills: 0,
      deaths: 0,
      health: MAX_HEALTH,
      alive: true,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      isMoving: false,
      isSprinting: false,
      isCrouching: false,
      respawnAt: null
    });
  }
  return bots;
}

/** Ratakan jumlah pemain kiri/kanan (human prioritized tetap, bot diisi sisa). */
function autoBalanceTeams(players: PlayerState[]): PlayerState[] {
  if (players.length <= 1) return players;
  const humans = players.filter((p) => !p.isBot);
  const bots = players.filter((p) => p.isBot);
  const ordered = [...humans, ...bots];
  return ordered.map((p, i) => ({
    ...p,
    team: (i % 2 === 0 ? 'left' : 'right') as TeamId
  }));
}

export default function App() {
  const [serverUrl, setServerUrl] = useState<string>(() => getInitialServerUrl());
  const [connected, setConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [connectionDetail, setConnectionDetail] = useState<string>('Menghubungkan ke server multiplayer...');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const [localId, setLocalId] = useState('OFFLINE_LOCAL');
  const [offlineMode, setOfflineMode] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [hudSettingsOpen, setHudSettingsOpen] = useState(false);
  const [startupLoading, setStartupLoading] = useState(true);
  /** Loading map overlay saat match mulai */
  const [mapLoading, setMapLoading] = useState<{ mapName: string; until: number } | null>(null);
  const [devInfoOpen, setDevInfoOpen] = useState(false);
  const [customAssetsOpen, setCustomAssetsOpen] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);
  const [hudLayout, setHudLayout] = useState<HudLayoutConfig>(() => loadHudLayout());
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth && window.innerWidth < 768 : false
  );
  const [dismissPortrait, setDismissPortrait] = useState(false);

  // Keep screen awake whenever player is in a lobby or match
  const wakeLock = useWakeLock(room !== null);

  const [hud, setHud] = useState<LocalHudSnapshot>({
    ammo: 32,
    magSize: 32,
    isReloading: false,
    isAds: false,
    activeSlot: 1,
    primaryWeapon: 'smg',
    nextPrimaryWeapon: 'smg',
    health: MAX_HEALTH,
    alive: true,
    respawnInSec: 0,
    pointerLocked: false,
    hitmarker: 'none',
    rangeWarning: null,
    damageFlash: 0,
    fps: 60
  });

  const wsRef = useRef<WebSocket | null>(null);
  const localIdRef = useRef<string>('OFFLINE_LOCAL');
  const roomRef = useRef<RoomState | null>(null);
  const offlineModeRef = useRef<boolean>(false);
  const pendingRejoinRef = useRef<{ roomCode: string; playerName: string } | null>(null);
  const prevRoomStatusRef = useRef<string>('none');
  const firstBloodAnnouncedRef = useRef<boolean>(false);
  const botLastFireRef = useRef<Record<string, number>>({});

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    offlineModeRef.current = offlineMode;
  }, [offlineMode]);

  const remoteShotRef = useRef<
    Array<{
      shooterId: string;
      weapon: WeaponId;
      origin: [number, number, number];
      hits: Array<{ endPoint: [number, number, number]; hitPlayerId?: string; headshot?: boolean; outOfRange?: boolean }>;
    }>
  >([]);
  const localHitConfirmRef = useRef<'none' | 'body' | 'head'>('none');
  const localRangeWarningRef = useRef<string | null>(null);
  /** Info kematian terakhir local player — untuk HUD + killcam */
  const lastDeathRef = useRef<{
    killerId: string;
    killerName: string;
    killerTeam: TeamId;
    weapon: WeaponId;
    headshot: boolean;
    at: number;
  } | null>(null);
  const localDamageFlashRef = useRef<number>(0);

  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    firing: false,
    ads: false,
    jump: false,
    crouch: false,
    sprint: false,
    reload: false
  });

  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const fetchNetworkInfo = useCallback((base: string) => {
    const apiBase = deriveHttpUrl(base);
    if (!apiBase) {
      setNetworkInfo(null);
      return;
    }
    fetch(`${apiBase}/api/network-info`)
      .then((r) => r.json())
      .then((data: NetworkInfo) => setNetworkInfo(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void initCustomAssetsStore().then(() => setAssetVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    if (!mapLoading) return;
    const remain = Math.max(0, mapLoading.until - Date.now());
    const t = window.setTimeout(() => setMapLoading(null), remain);
    return () => window.clearTimeout(t);
  }, [mapLoading]);

  useEffect(() => {
    fetchNetworkInfo(serverUrl);
  }, [serverUrl, fetchNetworkInfo]);

  // Helper to apply damage & handle kills/rounds in Offline Mode
  const applyOfflineShot = useCallback(
    (
      prev: RoomState,
      shooterId: string,
      slot: 1 | 2 | 3,
      origin: [number, number, number],
      rays: Array<[number, number, number]>
    ): { nextRoom: RoomState; newKills: KillFeedItem[] } => {
      if (prev.status !== 'playing' || prev.roundPhase !== 'fighting') {
        return { nextRoom: prev, newKills: [] };
      }
      const shooter = prev.players.find((p) => p.id === shooterId);
      if (!shooter || !shooter.alive) return { nextRoom: prev, newKills: [] };

      // Bomb fitur dihapus — abaikan request slot 3
      if (slot === 3) return { nextRoom: prev, newKills: [] };

      const weaponId = (slot === 2 ? 'kukri' : shooter.primaryWeapon) as WeaponId;
      const spec = WEAPON_SPECS[weaponId];
      const mapId = prev.settings.mapId;
      const victimDamage = new Map<string, { total: number; headshot: boolean }>();
      const hits: Array<{
        endPoint: [number, number, number];
        hitPlayerId?: string;
        headshot?: boolean;
        outOfRange?: boolean;
      }> = [];

      let sawOutOfRange = false;

      // —— EXPLOSIVE BOMB AOE (DISABLED) ——
      if (weaponId === 'bomb') {
        const dir = rays[0] ?? [0, 0, -1];
        const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
        const dx = dir[0] / len;
        const dy = dir[1] / len;
        const dz = dir[2] / len;
        // Approximate landing ~0.85s flight / ~14m forward
        const throwDist = Math.min(
          14,
          raycastMapDistance(origin[0], origin[1], origin[2], dx, dy, dz, 16, mapId)
        );
        const landX = origin[0] + dx * throwDist;
        const landZ = origin[2] + dz * throwDist;
        const landY = 0.2;
        hits.push({ endPoint: [landX, landY, landZ] });

        for (const target of prev.players) {
          if (target.id === shooter.id || target.team === shooter.team || !target.alive) continue;
          const dist = Math.hypot(target.x - landX, target.z - landZ);
          if (dist > spec.range) continue;
          const falloff =
            dist <= spec.effectiveRange
              ? 1
              : Math.max(0.25, 1 - (dist - spec.effectiveRange) / (spec.range - spec.effectiveRange));
          const dmg = Math.round(spec.damage * falloff);
          const prevD = victimDamage.get(target.id);
          if (!prevD || dmg > prevD.total) {
            victimDamage.set(target.id, { total: dmg, headshot: false });
          }
        }
      } else for (const ray of rays.slice(0, spec.pellets)) {
        const len = Math.hypot(ray[0], ray[1], ray[2]) || 1;
        const dx = ray[0] / len;
        const dy = ray[1] / len;
        const dz = ray[2] / len;

        const wallFull = raycastMapDistance(origin[0], origin[1], origin[2], dx, dy, dz, 140, mapId);
        let bestT = wallFull;
        let hitVictim: PlayerState | null = null;
        let isHeadshot = false;

        for (const target of prev.players) {
          if (target.id === shooter.id || target.team === shooter.team || !target.alive) continue;
          const bodyTop = target.y + (target.isCrouching ? 1.25 : 1.72);
          const headBottom = bodyTop - 0.36;
          const halfW = 0.38;
          const t = intersectRayBox(
            origin[0],
            origin[1],
            origin[2],
            dx,
            dy,
            dz,
            target.x - halfW,
            target.y,
            target.z - halfW,
            target.x + halfW,
            bodyTop,
            target.z + halfW
          );
          if (t < bestT) {
            bestT = t;
            hitVictim = target;
            isHeadshot = origin[1] + dy * t >= headBottom;
          }
        }

        if (hitVictim && bestT > spec.range) {
          sawOutOfRange = true;
          const clamped = Math.min(wallFull, spec.range);
          hits.push({
            endPoint: [origin[0] + dx * clamped, origin[1] + dy * clamped, origin[2] + dz * clamped],
            outOfRange: true
          });
          continue;
        }

        const finalDist = Math.min(bestT, spec.range);
        const endPoint: [number, number, number] = [
          origin[0] + dx * finalDist,
          origin[1] + dy * finalDist,
          origin[2] + dz * finalDist
        ];

        if (hitVictim) {
          let mult = isHeadshot ? spec.headshotMult : 1;
          if (finalDist > spec.effectiveRange && spec.range > spec.effectiveRange) {
            const ratio = (finalDist - spec.effectiveRange) / (spec.range - spec.effectiveRange);
            mult *= Math.max(0.35, 1 - ratio * 0.65);
          }
          const dmg = Math.max(1, Math.round(spec.damage * mult));
          const cur = victimDamage.get(hitVictim.id) || { total: 0, headshot: false };
          victimDamage.set(hitVictim.id, { total: cur.total + dmg, headshot: cur.headshot || isHeadshot });
          hits.push({ endPoint, hitPlayerId: hitVictim.id, headshot: isHeadshot });
        } else {
          hits.push({ endPoint });
        }
      }

      if (shooterId === localIdRef.current) {
        if (victimDamage.size > 0) {
          const hs = Array.from(victimDamage.values()).some((v) => v.headshot);
          localHitConfirmRef.current = hs ? 'head' : 'body';
          soundEngine.playHitmarker(hs);
        } else if (sawOutOfRange) {
          localRangeWarningRef.current = `${spec.shortName} di luar jarak efektif (${spec.range}m)`;
        }
      } else {
        remoteShotRef.current.push({ shooterId, weapon: weaponId, origin, hits });
      }

      if (victimDamage.size === 0) return { nextRoom: prev, newKills: [] };

      const now = Date.now();
      let players = prev.players.map((p) => ({ ...p }));
      const teamScores = { ...prev.teamScores };
      const roundScores = { ...prev.roundScores };
      const newKills: KillFeedItem[] = [];

      const shooterRef = players.find((p) => p.id === shooterId)!;

      for (const [vid, info] of victimDamage.entries()) {
        const victim = players.find((p) => p.id === vid);
        if (!victim || !victim.alive) continue;
        victim.health = Math.max(0, victim.health - info.total);

        if (vid === localIdRef.current) {
          localDamageFlashRef.current = 1.0;
          soundEngine.playDamageTaken();
        }

        if (victim.health <= 0) {
          victim.alive = false;
          victim.deaths += 1;
          victim.respawnAt =
            prev.settings.gameMode === 'deathmatch'
              ? now + calcRespawnDelayMs(victim.deaths)
              : null;
          shooterRef.kills += 1;
          teamScores[shooterRef.team] += 1;

          if (shooterId === localIdRef.current) {
            soundEngine.playKillConfirm();
            if (info.headshot) soundEngine.announceVoice('Headshot');
          }

          newKills.push({
            id: `${now}_${vid}`,
            killerId: shooterRef.id,
            killerName: shooterRef.name,
            killerTeam: shooterRef.team,
            victimId: victim.id,
            victimName: victim.name,
            victimTeam: victim.team,
            weapon: weaponId,
            headshot: info.headshot,
            timestamp: now
          });
          if (vid === localIdRef.current) {
            lastDeathRef.current = {
              killerId: shooterRef.id,
              killerName: shooterRef.name,
              killerTeam: shooterRef.team,
              weapon: weaponId,
              headshot: info.headshot,
              at: now
            };
          }
        }
      }

      let status: RoomState['status'] = prev.status;
      let winner: RoomState['winner'] = prev.winner;
      let winReason: RoomState['winReason'] = prev.winReason;
      let roundPhase: RoomState['roundPhase'] = prev.roundPhase;
      let nextRoundAt: RoomState['nextRoundAt'] = prev.nextRoundAt;
      let lastRoundWinner: RoomState['lastRoundWinner'] = prev.lastRoundWinner;

      if (prev.settings.gameMode === 'deathmatch') {
        if (teamScores[shooterRef.team] >= prev.settings.killLimit) {
          status = 'ended';
          winner = shooterRef.team;
          winReason = 'kill_limit';
          soundEngine.announceVoice(winner === 'left' ? 'Alpha team victory' : 'Bravo team victory');
        }
      } else if (newKills.length > 0) {
        const leftTeam = players.filter((p) => p.team === 'left');
        const rightTeam = players.filter((p) => p.team === 'right');
        const leftAlive = leftTeam.filter((p) => p.alive).length;
        const rightAlive = rightTeam.filter((p) => p.alive).length;

        if (leftTeam.length > 0 && leftAlive === 0) {
          roundScores.right += 1;
          roundPhase = 'round_intermission';
          lastRoundWinner = 'right';
          nextRoundAt = now + 3000;
          soundEngine.announceVoice('Round over. Bravo wins');
        } else if (rightTeam.length > 0 && rightAlive === 0) {
          roundScores.left += 1;
          roundPhase = 'round_intermission';
          lastRoundWinner = 'left';
          nextRoundAt = now + 3000;
          soundEngine.announceVoice('Round over. Alpha wins');
        }
      }

      return {
        nextRoom: {
          ...prev,
          players,
          teamScores,
          roundScores,
          roundPhase,
          nextRoundAt,
          lastRoundWinner,
          status,
          winner,
          winReason
        },
        newKills
      };
    },
    []
  );

  // Offline AI Bot movement, shooting, respawn & 3-second Elimination round timer
  useEffect(() => {
    if (!offlineMode || !room || room.status !== 'playing') return;

    const id = window.setInterval(() => {
      const now = Date.now();
      const pendingShots: Array<{
        botId: string;
        origin: [number, number, number];
        ray: [number, number, number];
      }> = [];

      setRoom((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const mapId = prev.settings.mapId;
        const mapDef = getMapDef(mapId);

        // Elimination 3-second intermission transition
        if (prev.settings.gameMode === 'elimination' && prev.roundPhase === 'round_intermission') {
          if (prev.nextRoundAt && now >= prev.nextRoundAt) {
            if (prev.currentRound >= prev.settings.roundLimit) {
              const { left, right } = prev.roundScores;
              const winner: TeamId | 'draw' =
                left > right ? 'left' : right > left ? 'right' : 'draw';
              return { ...prev, status: 'ended', winner, winReason: 'round_limit' };
            }
            let lIdx = 0;
            let rIdx = 0;
            const respawnedPlayers = prev.players.map((p) => {
              const idx = p.team === 'left' ? lIdx++ : rIdx++;
              const sp = mapDef.spawns[p.team][idx % mapDef.spawns[p.team].length];
              return {
                ...p,
                alive: true,
                health: MAX_HEALTH,
                respawnAt: null,
                primaryWeapon: p.nextPrimaryWeapon,
                activeSlot: 1 as 1 | 2 | 3,
                x: sp.x,
                y: sp.y,
                z: sp.z,
                yaw: sp.yaw,
                pitch: 0,
                isMoving: false
              };
            });
            soundEngine.announceVoice(`Round ${prev.currentRound + 1}`);
            return {
              ...prev,
              currentRound: prev.currentRound + 1,
              roundPhase: 'fighting',
              nextRoundAt: null,
              lastRoundWinner: null,
              matchEndAt: now + prev.settings.timeLimitSec * 1000,
              players: respawnedPlayers
            };
          }
          return prev;
        }

        // Deathmatch time limit check
        if (prev.matchEndAt && now >= prev.matchEndAt) {
          if (prev.settings.gameMode === 'elimination') {
            const leftAlive = prev.players.filter((p) => p.team === 'left' && p.alive).length;
            const rightAlive = prev.players.filter((p) => p.team === 'right' && p.alive).length;
            const rWin: TeamId | 'draw' =
              leftAlive > rightAlive ? 'left' : rightAlive > leftAlive ? 'right' : 'draw';
            const nextRS = { ...prev.roundScores };
            if (rWin === 'left' || rWin === 'right') nextRS[rWin] += 1;
            return {
              ...prev,
              roundScores: nextRS,
              roundPhase: 'round_intermission',
              lastRoundWinner: rWin,
              nextRoundAt: now + 3000
            };
          }
          const winner =
            prev.teamScores.left > prev.teamScores.right
              ? 'left'
              : prev.teamScores.right > prev.teamScores.left
                ? 'right'
                : 'draw';
          return { ...prev, status: 'ended', winner, winReason: 'time_up' };
        }

        // Deathmatch Respawns + Bot AI Tick
        let nextPlayers = prev.players.map((p) => {
          if (!p.alive && prev.settings.gameMode === 'deathmatch' && p.respawnAt && now >= p.respawnAt) {
            const sp = mapDef.spawns[p.team][Math.floor(Math.random() * mapDef.spawns[p.team].length)];
            return {
              ...p,
              alive: true,
              health: MAX_HEALTH,
              respawnAt: null,
              primaryWeapon: p.nextPrimaryWeapon,
              activeSlot: 1 as 1 | 2 | 3,
              x: sp.x,
              y: sp.y,
              z: sp.z,
              yaw: sp.yaw,
              pitch: 0
            };
          }
          return { ...p };
        });

        const isJago = (prev.settings.botDifficulty ?? 'normal') === 'jago';

        for (const bot of nextPlayers) {
          if (!bot.isBot || !bot.alive) continue;
          const enemies = nextPlayers.filter((e) => e.team !== bot.team && e.alive);
          if (enemies.length === 0) {
            bot.isMoving = false;
            continue;
          }

          let nearest = enemies[0];
          let minDist = Infinity;
          for (const e of enemies) {
            const d = Math.hypot(e.x - bot.x, e.z - bot.z);
            if (d < minDist) {
              minDist = d;
              nearest = e;
            }
          }

          const toEnemyX = nearest.x - bot.x;
          const toEnemyZ = nearest.z - bot.z;
          const dist = Math.hypot(toEnemyX, toEnemyZ) || 1;
          const nx = toEnemyX / dist;
          const nz = toEnemyZ / dist;

          // Move toward enemy or strafe if close
          const desiredYaw = Math.atan2(-nx, -nz);
          bot.yaw = desiredYaw;

          // Bot Jago bergerak sedikit lebih cepat & agresif
          const moveSpeed = isJago ? 0.42 : 0.36;
          const strafeSign = (Number(bot.id.replace('BOT_', '')) % 2 === 0 ? 1 : -1) * Math.sin(now * 0.002);
          const stepX =
            dist > 5.5 ? nx * moveSpeed + -nz * strafeSign * 0.14 : -nz * strafeSign * moveSpeed;
          const stepZ =
            dist > 5.5 ? nz * moveSpeed + nx * strafeSign * 0.14 : nx * strafeSign * moveSpeed;

          const resolved = resolvePlayerCollisions(bot.x + stepX, bot.z + stepZ, mapId);
          // If blocked by wall, slide orthogonally toward center
          if (Math.hypot(resolved.x - bot.x, resolved.z - bot.z) < 0.05) {
            const alt = resolvePlayerCollisions(
              bot.x + (-nz * 0.45),
              bot.z + (nx * 0.45),
              mapId
            );
            bot.x = alt.x;
            bot.z = alt.z;
          } else {
            bot.x = resolved.x;
            bot.z = resolved.z;
          }
          bot.isMoving = true;

          // Line of sight check & Bot firing
          const eyeOrigin: [number, number, number] = [bot.x, bot.y + MAP_BOUNDS.eyeHeight, bot.z];
          const wallDist = raycastMapDistance(eyeOrigin[0], eyeOrigin[1], eyeOrigin[2], nx, 0, nz, dist, mapId);
          const spec = WEAPON_SPECS[bot.primaryWeapon];
          const lastFire = botLastFireRef.current[bot.id] || 0;
          // Bot Jago: fire lebih cepat + akurasi jauh lebih baik
          const fireCooldown = isJago
            ? Math.max(280, spec.fireRateMs * 1.35)
            : Math.max(700, spec.fireRateMs * 3.2);
          if (wallDist >= dist - 0.8 && dist <= spec.range && now - lastFire >= fireCooldown) {
            botLastFireRef.current[bot.id] = now;
            const inaccuracy = isJago ? 0.028 : 0.095;
            const aimY = isJago && Math.random() < 0.35 ? -0.08 : (Math.random() - 0.5) * 0.06; // kadang aim kepala
            const rdx = nx + (Math.random() - 0.5) * inaccuracy;
            const rdy = aimY;
            const rdz = nz + (Math.random() - 0.5) * inaccuracy;
            pendingShots.push({ botId: bot.id, origin: eyeOrigin, ray: [rdx, rdy, rdz] });
          }
        }

        let currentRoom: RoomState = { ...prev, players: nextPlayers };
        const collectedKills: KillFeedItem[] = [];
        for (const shot of pendingShots) {
          const res = applyOfflineShot(currentRoom, shot.botId, 1, shot.origin, [shot.ray]);
          currentRoom = res.nextRoom;
          collectedKills.push(...res.newKills);
        }
        if (collectedKills.length > 0) {
          setKillFeed((kf) => [...collectedKills, ...kf].slice(0, 6));
        }

        return currentRoom;
      });
    }, 120);

    return () => window.clearInterval(id);
  }, [offlineMode, room?.status, applyOfflineShot]);

  const sendMsg = useCallback(
    (msg: ClientMessage) => {
      if (offlineMode) {
        if (msg.type === 'player_fire') {
          setRoom((prev) => {
            if (!prev) return prev;
            const res = applyOfflineShot(prev, localIdRef.current, msg.slot, msg.origin, msg.rays);
            if (res.newKills.length > 0) {
              setKillFeed((kf) => [...res.newKills, ...kf].slice(0, 6));
            }
            return res.nextRoom;
          });
          return;
        }

        setRoom((prev) => {
          if (!prev) return prev;
          const me = prev.players.find((p) => p.id === localIdRef.current);
          if (!me) return prev;
          switch (msg.type) {
            case 'switch_team': {
              const nextPlayers = prev.players.map((p) =>
                p.id === me.id ? { ...p, team: msg.team } : p
              );
              return {
                ...prev,
                players: nextPlayers
              };
            }
            case 'toggle_ready':
              return {
                ...prev,
                players: prev.players.map((p) => (p.id === me.id ? { ...p, ready: !p.ready } : p))
              };
            case 'update_settings': {
              const botCount = prev.settings.botCount;
              const botDifficulty = prev.settings.botDifficulty ?? 'normal';
              const bots = buildOfflineBots(botCount, msg.mapId, me.team);
              return {
                ...prev,
                settings: {
                  gameMode: msg.gameMode,
                  mapId: msg.mapId,
                  killLimit: msg.killLimit,
                  roundLimit: msg.roundLimit,
                  timeLimitSec: msg.timeLimitSec,
                  botCount,
                  botDifficulty
                },
                players: [me, ...bots]
              };
            }
            case 'select_primary_weapon':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === me.id
                    ? prev.status === 'lobby'
                      ? { ...p, primaryWeapon: msg.weapon, nextPrimaryWeapon: msg.weapon }
                      : { ...p, nextPrimaryWeapon: msg.weapon }
                    : p
                )
              };
            case 'switch_slot':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === me.id ? { ...p, activeSlot: (msg.slot === 3 ? 1 : msg.slot) as 1 | 2 | 3 } : p
                )
              };
            case 'player_move':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === me.id
                    ? {
                        ...p,
                        x: msg.x,
                        y: msg.y,
                        z: msg.z,
                        yaw: msg.yaw,
                        pitch: msg.pitch,
                        isMoving: msg.isMoving,
                        isSprinting: msg.isSprinting,
                        isCrouching: msg.isCrouching
                      }
                    : p
                )
              };
            case 'start_match': {
              const mapDef = getMapDef(prev.settings.mapId);
              soundEngine.startMusic('combat');
              soundEngine.announceVoice(
                prev.settings.gameMode === 'elimination'
                  ? 'Elimination round 1 started.'
                  : 'Offline combat started.'
              );
              setKillFeed([]);
              setLoadoutOpen(false);
              setScoreboardOpen(false);
              // Loading map screen ~2.6s
              setMapLoading({ mapName: mapDef.name, until: Date.now() + 2600 });
              // Auto-balance tim sebelum spawn
              const balanced = autoBalanceTeams(prev.players);
              let lIdx = 0;
              let rIdx = 0;
              return {
                ...prev,
                status: 'playing',
                matchEndAt: Date.now() + prev.settings.timeLimitSec * 1000,
                teamScores: { left: 0, right: 0 },
                currentRound: 1,
                roundScores: { left: 0, right: 0 },
                roundPhase: 'fighting',
                nextRoundAt: null,
                lastRoundWinner: null,
                winner: null,
                winReason: null,
                players: balanced.map((p) => {
                  const idx = p.team === 'left' ? lIdx++ : rIdx++;
                  const sp = mapDef.spawns[p.team][idx % mapDef.spawns[p.team].length];
                  return {
                    ...p,
                    ready: true,
                    alive: true,
                    health: MAX_HEALTH,
                    kills: 0,
                    deaths: 0,
                    respawnAt: null,
                    primaryWeapon: p.nextPrimaryWeapon,
                    activeSlot: 1,
                    x: sp.x,
                    y: sp.y,
                    z: sp.z,
                    yaw: sp.yaw,
                    pitch: 0
                  };
                })
              };
            }
            case 'return_to_lobby':
              soundEngine.startMusic('lobby');
              return {
                ...prev,
                status: 'lobby',
                matchEndAt: null,
                currentRound: 1,
                roundScores: { left: 0, right: 0 },
                roundPhase: 'fighting',
                nextRoundAt: null,
                lastRoundWinner: null,
                winner: null,
                winReason: null
              };
            default:
              return prev;
          }
        });
        return;
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    },
    [offlineMode, applyOfflineShot]
  );

  useEffect(() => {
    let alive = true;
    let reconnectTimer = 0;
    let pingTimer = 0;
    let attempt = 0;
    let hadSocketError = false;

    const wsUrl = deriveWsUrl(serverUrl);
    if (!wsUrl) {
      setConnected(false);
      setLatencyMs(null);
      setConnectionStatus('unconfigured');
      setConnectionDetail(
        serverUrl.trim()
          ? 'Format URL server tidak valid. Gunakan https://your-game-server.onrender.com'
          : 'Masukkan URL server online (mis. https://your-game-server.onrender.com) untuk bermain via internet.'
      );
      return;
    }

    const connect = () => {
      if (!alive) return;
      hadSocketError = false;
      setConnectionStatus(attempt > 0 ? 'reconnecting' : 'connecting');
      setConnectionDetail(
        attempt > 0
          ? `Menghubungkan ulang ke server (#${attempt})...`
          : `Menghubungkan ke ${wsUrl}...`
      );

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnected(false);
        setConnectionStatus('disconnected');
        setConnectionDetail('URL WebSocket tidak valid. Periksa alamat server Anda.');
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        if (!alive) return;
        attempt = 0;
        setConnected(true);
        setConnectionStatus('connected');
        setConnectionDetail('Terhubung ke server multiplayer');
        setErrorMsg(null);
        ws.send(JSON.stringify({ type: 'list_rooms' }));
        ws.send(JSON.stringify({ type: 'ping', t: Date.now() }));

        window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', t: Date.now() }));
          }
        }, 5000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as ServerMessage;
          switch (msg.type) {
            case 'welcome':
              localIdRef.current = msg.playerId;
              setLocalId(msg.playerId);
              if (pendingRejoinRef.current && !offlineModeRef.current) {
                const { roomCode, playerName } = pendingRejoinRef.current;
                pendingRejoinRef.current = null;
                ws.send(JSON.stringify({ type: 'join_room', playerName, roomCode }));
              } else if (roomRef.current && !offlineModeRef.current) {
                setRoom(null);
                prevRoomStatusRef.current = 'none';
              }
              break;
            case 'pong':
              setLatencyMs(Math.max(1, Date.now() - msg.t));
              break;
            case 'room_list':
              setRooms(msg.rooms);
              break;
            case 'room_state':
              setOfflineMode(false);
              setRoom(msg.room);
              if (prevRoomStatusRef.current !== msg.room.status) {
                if (msg.room.status === 'playing') {
                  firstBloodAnnouncedRef.current = false;
                  setKillFeed([]);
                  setScoreboardOpen(false);
                  setLoadoutOpen(false);
                  const mapDef = getMapDef(msg.room.settings.mapId);
                  setMapLoading({ mapName: mapDef.name, until: Date.now() + 2600 });
                  soundEngine.startMusic('combat');
                  soundEngine.announceVoice(
                    msg.room.settings.gameMode === 'elimination'
                      ? 'Elimination mode. Round 1 fight.'
                      : 'Match start. Eliminate the opposing squad.'
                  );
                } else if (msg.room.status === 'lobby') {
                  soundEngine.startMusic('lobby');
                }
                prevRoomStatusRef.current = msg.room.status;
              }
              break;
            case 'error':
              setErrorMsg(msg.message);
              if (roomRef.current && !offlineModeRef.current && msg.message.includes('tidak ditemukan')) {
                setRoom(null);
                prevRoomStatusRef.current = 'none';
              }
              break;
            case 'player_moved':
              setRoom((prev) => {
                if (!prev) return prev;
                const players = prev.players.map((p) =>
                  p.id === msg.playerId
                    ? {
                        ...p,
                        x: msg.x,
                        y: msg.y,
                        z: msg.z,
                        yaw: msg.yaw,
                        pitch: msg.pitch,
                        isMoving: msg.isMoving,
                        isSprinting: msg.isSprinting,
                        isCrouching: msg.isCrouching
                      }
                    : p
                );
                return { ...prev, players };
              });
              break;
            case 'shot_fired':
              if (msg.shooterId !== localIdRef.current) {
                remoteShotRef.current.push({
                  shooterId: msg.shooterId,
                  weapon: msg.weapon,
                  origin: msg.origin,
                  hits: msg.hits
                });
              } else {
                const hit = msg.hits.find((h) => h.hitPlayerId);
                if (hit) {
                  const hs = msg.hits.some((h) => h.headshot);
                  localHitConfirmRef.current = hs ? 'head' : 'body';
                  soundEngine.playHitmarker(hs);
                } else if (msg.hits.some((h) => h.outOfRange)) {
                  const spec = WEAPON_SPECS[msg.weapon];
                  localRangeWarningRef.current = `${spec.shortName} di luar jarak efektif (${spec.range}m)`;
                }
              }
              break;
            case 'player_damaged':
              if (msg.victimId === localIdRef.current) {
                localDamageFlashRef.current = 1.05;
                soundEngine.playDamageTaken();
              }
              setRoom((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  players: prev.players.map((p) =>
                    p.id === msg.victimId ? { ...p, health: msg.health } : p
                  )
                };
              });
              break;
            case 'player_killed':
              setKillFeed((prev) => [msg.kill, ...prev].slice(0, 6));
              if (msg.kill.victimId === localIdRef.current) {
                lastDeathRef.current = {
                  killerId: msg.kill.killerId,
                  killerName: msg.kill.killerName,
                  killerTeam: msg.kill.killerTeam,
                  weapon: msg.kill.weapon,
                  headshot: msg.kill.headshot,
                  at: msg.kill.timestamp || Date.now()
                };
              }
              if (msg.kill.killerId === localIdRef.current) {
                soundEngine.playKillConfirm();
                if (msg.kill.headshot) {
                  soundEngine.announceVoice('Headshot');
                } else if (!firstBloodAnnouncedRef.current) {
                  soundEngine.announceVoice('First blood');
                }
              }
              firstBloodAnnouncedRef.current = true;
              setRoom((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  teamScores: msg.teamScores,
                  players: prev.players.map((p) =>
                    p.id === msg.kill.victimId
                      ? { ...p, alive: false, health: 0, respawnAt: msg.respawnAt }
                      : p
                  )
                };
              });
              break;
            case 'player_respawned':
              setRoom((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  players: prev.players.map((p) =>
                    p.id === msg.player.id ? msg.player : p
                  )
                };
              });
              break;
            case 'round_ended':
              soundEngine.announceVoice(
                msg.winner === 'left'
                  ? 'Round over. Alpha team wins'
                  : msg.winner === 'right'
                    ? 'Round over. Bravo team wins'
                    : 'Round draw'
              );
              break;
            case 'round_started':
              setRoom(msg.room);
              soundEngine.announceVoice(`Round ${msg.room.currentRound}`);
              break;
            case 'match_ended':
              setRoom(msg.room);
              setScoreboardOpen(false);
              setLoadoutOpen(false);
              if (document.pointerLockElement) document.exitPointerLock();
              if (msg.winner === 'left') {
                soundEngine.announceVoice('Alpha team victory');
              } else if (msg.winner === 'right') {
                soundEngine.announceVoice('Bravo team victory');
              } else {
                soundEngine.announceVoice('Match draw');
              }
              break;
          }
        } catch {
          // ignore parse error
        }
      };

      ws.onerror = () => {
        hadSocketError = true;
      };

      ws.onclose = () => {
        window.clearInterval(pingTimer);
        if (!alive) return;
        setConnected(false);
        setLatencyMs(null);

        const activeRoom = roomRef.current;
        if (activeRoom && !offlineModeRef.current && activeRoom.status !== 'ended') {
          const me = activeRoom.players.find((p) => p.id === localIdRef.current);
          if (me) {
            pendingRejoinRef.current = { roomCode: activeRoom.code, playerName: me.name };
          }
        }

        attempt += 1;
        const delayMs = Math.min(10_000, Math.round(1500 * Math.pow(1.4, Math.min(attempt - 1, 5))));
        const delaySec = Math.max(1, Math.round(delayMs / 1000));
        setConnectionStatus('reconnecting');

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionDetail('Internet terputus. Menunggu Wi-Fi atau data seluler aktif kembali...');
        } else if (serverUrl.includes('onrender.com') && attempt <= 3) {
          setConnectionDetail(
            `Server Render mungkin sedang bangun (cold start). Mencoba ulang dalam ${delaySec}s (#${attempt})...`
          );
        } else if (hadSocketError) {
          setConnectionDetail(
            `Gagal terhubung ke server. Periksa URL atau jaringan, mencoba ulang dalam ${delaySec}s (#${attempt})...`
          );
        } else {
          setConnectionDetail(`Koneksi terputus. Menyambung kembali dalam ${delaySec}s (#${attempt})...`);
        }

        if (attempt === 1 && serverUrl) {
          void checkServerHealth(serverUrl, 6000).then((health) => {
            if (!alive || health.ok) return;
            if (health.error) {
              setConnectionDetail(health.error);
            }
          });
        }

        reconnectTimer = window.setTimeout(connect, delayMs);
      };
    };

    const handleOnline = () => {
      if (!alive) return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        window.clearTimeout(reconnectTimer);
        attempt = 0;
        connect();
      }
    };

    window.addEventListener('online', handleOnline);
    connect();
    return () => {
      alive = false;
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pingTimer);
      wsRef.current?.close();
    };
  }, [serverUrl, reconnectNonce]);

  const handleChangeServerUrl = (url: string) => {
    let normalized = '';
    try {
      normalized = url.trim() ? normalizeServerUrl(url) : '';
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Format URL server tidak valid.');
      return;
    }

    pendingRejoinRef.current = null;
    if (normalized) {
      localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
    setErrorMsg(null);
    setRoom(null);
    setOfflineMode(false);
    setServerUrl(normalized);
    setReconnectNonce((n) => n + 1);
  };

  const handleReconnectNow = () => {
    setErrorMsg(null);
    setReconnectNonce((n) => n + 1);
  };

  const handleStartOffline = (playerName: string) => {
    const id = 'OFFLINE_LOCAL';
    localIdRef.current = id;
    setLocalId(id);
    setOfflineMode(true);
    const defaultMap: MapId = 'mansion';
    const sp = getMapDef(defaultMap).spawns.left[0];
    const bots = buildOfflineBots(2, defaultMap, 'left');
    setRoom({
      code: 'OFFLINE',
      name: 'Latihan Offline',
      hostId: id,
      status: 'lobby',
      settings: {
        gameMode: 'deathmatch',
        mapId: defaultMap,
        killLimit: 20,
        roundLimit: 5,
        timeLimitSec: 300,
        botCount: 2,
        botDifficulty: 'normal'
      },
      teamScores: { left: 0, right: 0 },
      currentRound: 1,
      roundScores: { left: 0, right: 0 },
      roundPhase: 'fighting',
      nextRoundAt: null,
      lastRoundWinner: null,
      matchEndAt: null,
      winner: null,
      winReason: null,
      players: [
        {
          id,
          name: (playerName || 'Operator').trim().slice(0, 18) || 'Operator',
          team: 'left',
          ready: true,
          isHost: true,
          primaryWeapon: 'smg',
          nextPrimaryWeapon: 'smg',
          activeSlot: 1,
          kills: 0,
          deaths: 0,
          health: MAX_HEALTH,
          alive: true,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          pitch: 0,
          isMoving: false,
          isSprinting: false,
          isCrouching: false,
          respawnAt: null
        },
        ...bots
      ]
    });
  };

  const handleOfflineSettingsUpdate = (settings: {
    gameMode: 'deathmatch' | 'elimination';
    mapId: MapId;
    killLimit: number;
    roundLimit: number;
    timeLimitSec: number;
    botCount?: number;
    botDifficulty?: BotDifficulty;
  }) => {
    if (offlineMode) {
      setRoom((prev) => {
        if (!prev) return prev;
        const me = prev.players.find((p) => p.id === localIdRef.current);
        if (!me) return prev;
        const nextBots = settings.botCount ?? prev.settings.botCount;
        const nextDiff = settings.botDifficulty ?? prev.settings.botDifficulty ?? 'normal';
        const bots = buildOfflineBots(nextBots, settings.mapId, me.team);
        return {
          ...prev,
          settings: {
            gameMode: settings.gameMode,
            mapId: settings.mapId,
            killLimit: settings.killLimit,
            roundLimit: settings.roundLimit,
            timeLimitSec: settings.timeLimitSec,
            botCount: nextBots,
            botDifficulty: nextDiff
          },
          players: [me, ...bots]
        };
      });
      return;
    }

    sendMsg({
      type: 'update_settings',
      gameMode: settings.gameMode,
      mapId: settings.mapId,
      killLimit: settings.killLimit,
      roundLimit: settings.roundLimit,
      timeLimitSec: settings.timeLimitSec
    });
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0d11]">
      {isPortrait && !dismissPortrait && room && room.status === 'playing' && (
        <div className="fixed inset-0 z-50 bg-[#0b0d11]/95 flex flex-col items-center justify-center p-6 text-center">
          <RotateCw className="w-10 h-10 text-amber-400 mb-3" />
          <h2 className="font-display text-lg font-bold text-white">
            Putar Layar ke Mode Landscape
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xs">
            Ar FPS Shooterz dirancang khusus dalam tampilan layar mendatar (landscape) untuk kontrol FPS dan bidikan terbaik.
          </p>
          <button
            type="button"
            onClick={() => setDismissPortrait(true)}
            className="mt-4 px-4 py-2 rounded bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer"
          >
            Lanjutkan di Layar Ini
          </button>
        </div>
      )}

      {startupLoading && (
        <StartupLoadingScreen
          onFinished={() => {
            setStartupLoading(false);
            if (localStorage.getItem(SKIP_DEV_POPUP_KEY) !== 'true') {
              setDevInfoOpen(true);
            }
          }}
        />
      )}

      {devInfoOpen && <DevInfoModal onClose={() => setDevInfoOpen(false)} />}

      {customAssetsOpen && (
        <CustomAssetsModal
          onClose={() => {
            setCustomAssetsOpen(false);
            setAssetVersion((v) => v + 1);
          }}
        />
      )}

      {hudSettingsOpen && (
        <HudSettingsModal
          layout={hudLayout}
          wakeLock={wakeLock}
          onChangeLayout={setHudLayout}
          onClose={() => setHudSettingsOpen(false)}
        />
      )}

      {!room ? (
        <NetworkEntryScreen
          connected={connected}
          connectionStatus={connectionStatus}
          connectionDetail={connectionDetail}
          latencyMs={latencyMs}
          serverUrl={serverUrl}
          onChangeServerUrl={handleChangeServerUrl}
          onReconnectNow={handleReconnectNow}
          networkInfo={networkInfo}
          rooms={rooms}
          errorMsg={errorMsg}
          onClearError={() => setErrorMsg(null)}
          onRefreshRooms={() => sendMsg({ type: 'list_rooms' })}
          onCreateRoom={(playerName, roomName) => {
            setOfflineMode(false);
            sendMsg({ type: 'create_room', playerName, roomName });
          }}
          onJoinRoom={(playerName, roomCode) => {
            setOfflineMode(false);
            sendMsg({ type: 'join_room', playerName, roomCode });
          }}
          onStartOffline={handleStartOffline}
          onOpenCustomAssets={() => setCustomAssetsOpen(true)}
          onOpenDevInfo={() => setDevInfoOpen(true)}
        />
      ) : room.status === 'lobby' ? (
        <RoomLobby
          room={room}
          localId={localId}
          offlineMode={offlineMode}
          connected={connected}
          latencyMs={latencyMs}
          networkInfo={networkInfo}
          errorMsg={errorMsg}
          wakeLock={wakeLock}
          onClearError={() => setErrorMsg(null)}
          onSwitchTeam={(team: TeamId) => sendMsg({ type: 'switch_team', team })}
          onToggleReady={() => sendMsg({ type: 'toggle_ready' })}
          onUpdateSettings={handleOfflineSettingsUpdate}
          onSelectPrimary={(weapon: PrimaryWeaponId) =>
            sendMsg({ type: 'select_primary_weapon', weapon })
          }
          onOpenHudSettings={() => setHudSettingsOpen(true)}
          onOpenCustomAssets={() => setCustomAssetsOpen(true)}
          onOpenDevInfo={() => setDevInfoOpen(true)}
          onStartMatch={() => sendMsg({ type: 'start_match' })}
          onLeaveRoom={() => {
            pendingRejoinRef.current = null;
            if (!offlineMode) sendMsg({ type: 'leave_room' });
            setOfflineMode(false);
            setRoom(null);
            prevRoomStatusRef.current = 'none';
            soundEngine.stopMusic();
          }}
        />
      ) : (
        <>
          {/* Loading Map Screen */}
          {mapLoading && (
            <div className="fixed inset-0 z-[60] bg-[#06080c] flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
              <div className="font-display font-bold text-lg sm:text-xl text-white tracking-wide">
                LOADING MAP
              </div>
              <div className="text-amber-300 font-mono-num text-sm">{mapLoading.mapName}</div>
              <div className="text-[11px] text-slate-500 mt-1">Menyiapkan arena & spawn…</div>
            </div>
          )}
          <FpsCanvas
            key={`fps-${room.code}-${assetVersion}`}
            room={room}
            localId={localId}
            touchInputRef={touchInputRef}
            isOverlayOpen={
              scoreboardOpen ||
              loadoutOpen ||
              hudSettingsOpen ||
              room.status === 'ended' ||
              !!mapLoading
            }
            onHudUpdate={setHud}
            onSendMove={(payload) => sendMsg({ type: 'player_move', ...payload })}
            onSendFire={(slot, origin, rays) =>
              sendMsg({ type: 'player_fire', slot, origin, rays })
            }
            onSwitchSlot={(slot) => sendMsg({ type: 'switch_slot', slot })}
            onOpenScoreboard={setScoreboardOpen}
            onOpenLoadout={() => setLoadoutOpen((v) => !v)}
            remoteShotRef={remoteShotRef}
            localHitConfirmRef={localHitConfirmRef}
            localRangeWarningRef={localRangeWarningRef}
            localDamageFlashRef={localDamageFlashRef}
            lastDeathRef={lastDeathRef}
          />
          <GameHud
            room={room}
            localId={localId}
            hud={hud}
            killFeed={killFeed}
            scoreboardOpen={scoreboardOpen}
            loadoutOpen={loadoutOpen}
            hudLayout={hudLayout}
            touchInputRef={touchInputRef}
            onToggleScoreboard={(open) => {
              if (open && document.pointerLockElement) document.exitPointerLock();
              setScoreboardOpen(open);
            }}
            onToggleLoadout={(open) => {
              if (open && document.pointerLockElement) document.exitPointerLock();
              setLoadoutOpen(open);
            }}
            onOpenHudSettings={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setHudSettingsOpen(true);
            }}
            onSelectNextPrimary={(weapon) =>
              sendMsg({ type: 'select_primary_weapon', weapon })
            }
            onQuickSwitchSlot={(slot) => sendMsg({ type: 'switch_slot', slot })}
            onReturnToLobby={() => sendMsg({ type: 'return_to_lobby' })}
            onLeaveRoom={() => {
              pendingRejoinRef.current = null;
              if (document.pointerLockElement) document.exitPointerLock();
              if (!offlineMode) sendMsg({ type: 'leave_room' });
              setOfflineMode(false);
              setRoom(null);
              prevRoomStatusRef.current = 'none';
              soundEngine.stopMusic();
            }}
          />
        </>
      )}
    </div>
  );
}
