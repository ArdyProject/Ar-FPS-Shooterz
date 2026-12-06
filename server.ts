import 'dotenv/config';
import express from 'express';
import http from 'http';
import os from 'os';
import dgram from 'dgram';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  PRIMARY_WEAPON_IDS,
  WEAPON_SPECS,
  type ClientMessage,
  type GameMode,
  type KillFeedItem,
  type MapId,
  type PlayerState,
  type RoomState,
  type RoomSummary,
  type ServerMessage,
  type TeamId
} from './src/shared/types.ts';
import {
  MAP_BOUNDS,
  getMapDef,
  intersectRayBox,
  raycastMapDistance,
  resolvePlayerCollisions
} from './src/shared/mapData.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const MAX_PER_TEAM = 8;
/** Mati 1 → 3s, mati 2 → 6s, … mati 10+ → 30s */
function calcRespawnDelayMs(deaths: number): number {
  const n = Math.max(1, deaths | 0);
  return Math.min(30_000, n * 3_000);
}

const ELIMINATION_NEXT_ROUND_MS = 3000; // 3 detik lanjut ronde berikutnya

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  lastFireAt: number;
  isAlive: boolean;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, RoomState>();

function randomId(len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateRoomCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = randomId(4);
    if (!rooms.has(code)) return code;
  }
  return randomId(6);
}

function getLocalIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const ifaceList of Object.values(nets)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: RoomState, msg: ServerMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const p of room.players) {
    if (excludeId && p.id === excludeId) continue;
    const c = clients.get(p.id);
    if (c && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    const host = room.players.find((p) => p.id === room.hostId);
    list.push({
      code: room.code,
      name: room.name,
      hostName: host?.name ?? 'Host',
      playerCount: room.players.length,
      maxPlayers: MAX_PER_TEAM * 2,
      status: room.status,
      settings: room.settings
    });
  }
  return list;
}

function broadcastRoomList(): void {
  const summaryMsg: ServerMessage = { type: 'room_list', rooms: getRoomSummaries() };
  const payload = JSON.stringify(summaryMsg);
  for (const c of clients.values()) {
    if (!c.roomCode && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function pickSpawnForTeam(room: RoomState, team: TeamId, indexHint: number) {
  const mapDef = getMapDef(room.settings.mapId);
  const spawns = mapDef.spawns[team];
  const enemies = room.players.filter((p) => p.team !== team && p.alive);
  if (enemies.length === 0) {
    return spawns[indexHint % spawns.length];
  }
  let best = spawns[0];
  let bestDist = -1;
  for (const s of spawns) {
    let minEnemyDist = Infinity;
    for (const e of enemies) {
      const dx = s.x - e.x;
      const dz = s.z - e.z;
      const d = dx * dx + dz * dz;
      if (d < minEnemyDist) minEnemyDist = d;
    }
    if (minEnemyDist > bestDist) {
      bestDist = minEnemyDist;
      best = s;
    }
  }
  return best;
}

function spawnAllPlayersForRound(room: RoomState, resetKills = false): void {
  const mapDef = getMapDef(room.settings.mapId);
  let leftIdx = 0;
  let rightIdx = 0;
  for (const p of room.players) {
    const idx = p.team === 'left' ? leftIdx++ : rightIdx++;
    const sp = mapDef.spawns[p.team][idx % mapDef.spawns[p.team].length];
    if (resetKills) {
      p.kills = 0;
      p.deaths = 0;
    }
    p.health = 160;
    p.alive = true;
    p.respawnAt = null;
    p.primaryWeapon = p.nextPrimaryWeapon;
    p.activeSlot = 1;
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.isMoving = false;
    p.isSprinting = false;
    p.isCrouching = false;
  }
}

function endMatch(
  room: RoomState,
  winner: TeamId | 'draw',
  winReason: 'kill_limit' | 'round_limit' | 'time_up'
): void {
  if (room.status === 'ended') return;
  room.status = 'ended';
  room.winner = winner;
  room.winReason = winReason;
  broadcastRoom(room, {
    type: 'match_ended',
    winner,
    winReason,
    teamScores: room.teamScores,
    roundScores: room.roundScores,
    room
  });
  broadcastRoomList();
}

function triggerEliminationRoundEnd(room: RoomState, roundWinner: TeamId | 'draw'): void {
  if (room.roundPhase === 'round_intermission' || room.status !== 'playing') return;
  if (roundWinner === 'left' || roundWinner === 'right') {
    room.roundScores[roundWinner] += 1;
  }
  room.roundPhase = 'round_intermission';
  room.lastRoundWinner = roundWinner;
  room.nextRoundAt = Date.now() + ELIMINATION_NEXT_ROUND_MS;

  broadcastRoom(room, {
    type: 'round_ended',
    round: room.currentRound,
    winner: roundWinner,
    roundScores: room.roundScores,
    nextRoundAt: room.nextRoundAt
  });
  broadcastRoom(room, { type: 'room_state', room });
}

function removePlayerFromRoom(clientId: string): void {
  const client = clients.get(clientId);
  if (!client || !client.roomCode) return;

  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players = room.players.filter((p) => p.id !== clientId);
  if (room.players.length === 0) {
    rooms.delete(room.code);
    broadcastRoomList();
    return;
  }

  if (room.hostId === clientId) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
  }

  broadcastRoom(room, { type: 'room_state', room });
  broadcastRoomList();
}

function handleMessage(client: ConnectedClient, msg: ClientMessage): void {
  switch (msg.type) {
    case 'ping': {
      send(client.ws, { type: 'pong', t: msg.t });
      return;
    }

    case 'list_rooms': {
      send(client.ws, { type: 'room_list', rooms: getRoomSummaries() });
      return;
    }

    case 'create_room': {
      if (client.roomCode) removePlayerFromRoom(client.id);
      const playerName = (msg.playerName || 'Operator').trim().slice(0, 18) || 'Operator';
      const roomName = (msg.roomName || `Room ${playerName}`).trim().slice(0, 28) || 'Tactical Arena';
      const code = generateRoomCode();
      const mapId: MapId = 'mansion';
      const spawn = getMapDef(mapId).spawns.left[0];
      const hostPlayer: PlayerState = {
        id: client.id,
        name: playerName,
        team: 'left',
        ready: false,
        isHost: true,
        primaryWeapon: 'smg',
        nextPrimaryWeapon: 'smg',
        activeSlot: 1,
        kills: 0,
        deaths: 0,
        health: 160,
        alive: true,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        yaw: spawn.yaw,
        pitch: 0,
        isMoving: false,
        isSprinting: false,
        isCrouching: false,
        respawnAt: null
      };

      const room: RoomState = {
        code,
        name: roomName,
        hostId: client.id,
        status: 'lobby',
        settings: {
          gameMode: 'deathmatch',
          mapId,
          killLimit: 20,
          roundLimit: 5,
          timeLimitSec: 300,
          botCount: 0
        },
        players: [hostPlayer],
        teamScores: { left: 0, right: 0 },
        currentRound: 1,
        roundScores: { left: 0, right: 0 },
        roundPhase: 'fighting',
        nextRoundAt: null,
        lastRoundWinner: null,
        matchEndAt: null,
        winner: null,
        winReason: null
      };

      rooms.set(code, room);
      client.roomCode = code;
      send(client.ws, { type: 'room_state', room });
      broadcastRoomList();
      return;
    }

    case 'join_room': {
      if (client.roomCode) removePlayerFromRoom(client.id);
      const code = (msg.roomCode || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(client.ws, { type: 'error', message: `Room "${code}" tidak ditemukan.` });
        return;
      }
      if (room.status === 'ended') {
        send(client.ws, { type: 'error', message: 'Pertandingan di room ini sudah selesai.' });
        return;
      }
      const leftCount = room.players.filter((p) => p.team === 'left').length;
      const rightCount = room.players.filter((p) => p.team === 'right').length;
      if (leftCount >= MAX_PER_TEAM && rightCount >= MAX_PER_TEAM) {
        send(client.ws, { type: 'error', message: 'Room sudah penuh (8v8 maksimal).' });
        return;
      }

      const assignedTeam: TeamId = leftCount <= rightCount ? 'left' : 'right';
      const playerName = (msg.playerName || 'Operator').trim().slice(0, 18) || 'Operator';
      const spawn = pickSpawnForTeam(room, assignedTeam, room.players.length);

      const player: PlayerState = {
        id: client.id,
        name: playerName,
        team: assignedTeam,
        ready: false,
        isHost: false,
        primaryWeapon: 'smg',
        nextPrimaryWeapon: 'smg',
        activeSlot: 1,
        kills: 0,
        deaths: 0,
        health: 160,
        alive: room.settings.gameMode === 'elimination' ? room.status === 'lobby' : true,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        yaw: spawn.yaw,
        pitch: 0,
        isMoving: false,
        isSprinting: false,
        isCrouching: false,
        respawnAt: null
      };

      room.players.push(player);
      client.roomCode = code;
      broadcastRoom(room, { type: 'room_state', room });
      broadcastRoomList();
      return;
    }

    case 'leave_room': {
      removePlayerFromRoom(client.id);
      send(client.ws, { type: 'room_list', rooms: getRoomSummaries() });
      return;
    }

    case 'switch_team': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'lobby') return;
      const player = room.players.find((p) => p.id === client.id);
      if (!player || player.team === msg.team) return;

      const targetCount = room.players.filter((p) => p.team === msg.team).length;
      if (targetCount >= MAX_PER_TEAM) {
        send(client.ws, {
          type: 'error',
          message: `Tim ${msg.team === 'left' ? 'Kiri (Alpha)' : 'Kanan (Bravo)'} sudah penuh (maks 8 pemain).`
        });
        return;
      }

      player.team = msg.team;
      broadcastRoom(room, { type: 'room_state', room });
      return;
    }

    case 'toggle_ready': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'lobby') return;
      const player = room.players.find((p) => p.id === client.id);
      if (!player) return;

      player.ready = !player.ready;
      broadcastRoom(room, { type: 'room_state', room });
      return;
    }

    case 'update_settings': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'lobby') return;
      if (room.hostId !== client.id) {
        send(client.ws, { type: 'error', message: 'Hanya Host yang dapat mengubah aturan room.' });
        return;
      }

      const validModes: GameMode[] = ['deathmatch', 'elimination'];
      const validMaps: MapId[] = ['mansion', 'burning_hall', 'crackdown'];
      const gameMode: GameMode = validModes.includes(msg.gameMode) ? msg.gameMode : 'deathmatch';
      const mapId: MapId = validMaps.includes(msg.mapId) ? msg.mapId : 'mansion';
      const killLimit = Number(msg.killLimit);
      const roundLimit = Number(msg.roundLimit);
      const timeLimitSec = Number(msg.timeLimitSec);

      if (!Number.isInteger(killLimit) || killLimit < 5 || killLimit > 100) {
        send(client.ws, {
          type: 'error',
          message: 'Batas Kill tidak valid! Masukkan angka bulat antara 5 sampai 100.'
        });
        return;
      }
      if (!Number.isInteger(roundLimit) || roundLimit < 1 || roundLimit > 20) {
        send(client.ws, {
          type: 'error',
          message: 'Jumlah Ronde tidak valid! Pilih antara 1 sampai 20 ronde.'
        });
        return;
      }
      if (!Number.isInteger(timeLimitSec) || timeLimitSec < 60 || timeLimitSec > 1800) {
        send(client.ws, {
          type: 'error',
          message: 'Batas Waktu tidak valid! Pilih antara 1 menit (60s) sampai 30 menit (1800s).'
        });
        return;
      }

      room.settings = {
        ...room.settings,
        gameMode,
        mapId,
        killLimit,
        roundLimit,
        timeLimitSec
      };
      broadcastRoom(room, { type: 'room_state', room });
      broadcastRoomList();
      return;
    }

    case 'select_primary_weapon': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room) return;
      const player = room.players.find((p) => p.id === client.id);
      if (!player) return;
      if (!PRIMARY_WEAPON_IDS.includes(msg.weapon)) return;

      if (room.status === 'lobby') {
        player.primaryWeapon = msg.weapon;
        player.nextPrimaryWeapon = msg.weapon;
      } else {
        player.nextPrimaryWeapon = msg.weapon;
      }
      broadcastRoom(room, { type: 'room_state', room });
      return;
    }

    case 'switch_slot': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room) return;
      const player = room.players.find((p) => p.id === client.id);
      if (!player) return;
      if (msg.slot !== 1 && msg.slot !== 2 && msg.slot !== 3) return;

      player.activeSlot = msg.slot;
      broadcastRoom(room, { type: 'room_state', room });
      return;
    }

    case 'start_match': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'lobby') return;
      if (room.hostId !== client.id) {
        send(client.ws, { type: 'error', message: 'Hanya Host yang dapat memulai permainan.' });
        return;
      }

      if (room.players.length > 1) {
        const unready = room.players.filter((p) => !p.ready);
        if (unready.length > 0) {
          send(client.ws, {
            type: 'error',
            message: `Belum bisa mulai! ${unready.length} pemain belum Ready (${unready.map((u) => u.name).join(', ')}).`
          });
          return;
        }
      } else if (room.players.length === 1) {
        room.players[0].ready = true;
      }

      // Auto-balance: human dulu, lalu bot — gilir kiri/kanan
      if (room.players.length > 1) {
        const humans = room.players.filter((p) => !p.isBot);
        const bots = room.players.filter((p) => p.isBot);
        const ordered = [...humans, ...bots];
        ordered.forEach((p, i) => {
          p.team = i % 2 === 0 ? 'left' : 'right';
        });
        room.players = ordered;
      }

      room.status = 'playing';
      room.teamScores = { left: 0, right: 0 };
      room.currentRound = 1;
      room.roundScores = { left: 0, right: 0 };
      room.roundPhase = 'fighting';
      room.nextRoundAt = null;
      room.lastRoundWinner = null;
      room.winner = null;
      room.winReason = null;
      room.matchEndAt = Date.now() + room.settings.timeLimitSec * 1000;

      spawnAllPlayersForRound(room, true);

      broadcastRoom(room, { type: 'room_state', room });
      broadcastRoomList();
      return;
    }

    case 'return_to_lobby': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room) return;
      if (room.hostId !== client.id && room.status !== 'ended') return;

      room.status = 'lobby';
      room.matchEndAt = null;
      room.winner = null;
      room.winReason = null;
      room.teamScores = { left: 0, right: 0 };
      room.currentRound = 1;
      room.roundScores = { left: 0, right: 0 };
      room.roundPhase = 'fighting';
      room.nextRoundAt = null;
      room.lastRoundWinner = null;
      for (const p of room.players) {
        p.ready = false;
        p.health = 160;
        p.alive = true;
        p.respawnAt = null;
        p.kills = 0;
        p.deaths = 0;
        p.primaryWeapon = p.nextPrimaryWeapon;
      }
      broadcastRoom(room, { type: 'room_state', room });
      broadcastRoomList();
      return;
    }

    case 'player_move': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'playing') return;
      const player = room.players.find((p) => p.id === client.id);
      if (!player || !player.alive) return;

      const resolved = resolvePlayerCollisions(msg.x, msg.z, room.settings.mapId);
      player.x = resolved.x;
      player.y = Math.max(0, Math.min(2.0, msg.y));
      player.z = resolved.z;
      player.yaw = msg.yaw;
      player.pitch = Math.max(-1.55, Math.min(1.55, msg.pitch));
      player.isMoving = !!msg.isMoving;
      player.isSprinting = !!msg.isSprinting;
      player.isCrouching = !!msg.isCrouching;

      broadcastRoom(
        room,
        {
          type: 'player_moved',
          playerId: player.id,
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          pitch: player.pitch,
          isMoving: player.isMoving,
          isSprinting: player.isSprinting,
          isCrouching: player.isCrouching
        },
        player.id
      );
      return;
    }

    case 'player_fire': {
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room || room.status !== 'playing' || room.roundPhase !== 'fighting') return;
      const shooter = room.players.find((p) => p.id === client.id);
      if (!shooter || !shooter.alive) return;

      const slot = msg.slot === 2 ? 2 : msg.slot === 3 ? 3 : 1;
      shooter.activeSlot = slot;
      const weaponId = slot === 2 ? 'kukri' : slot === 3 ? 'bomb' : shooter.primaryWeapon;
      const spec = WEAPON_SPECS[weaponId];

      const now = Date.now();
      if (now - client.lastFireAt < spec.fireRateMs * 0.72) {
        return;
      }
      client.lastFireAt = now;

      const [ox, oy, oz] = msg.origin;
      const distFromPlayer = Math.hypot(ox - shooter.x, oz - shooter.z);
      const safeOx = distFromPlayer < 1.8 ? ox : shooter.x;
      const safeOy = distFromPlayer < 1.8 ? oy : shooter.y + MAP_BOUNDS.eyeHeight;
      const safeOz = distFromPlayer < 1.8 ? oz : shooter.z;

      const maxRays = spec.pellets;
      const rays = (msg.rays || []).slice(0, maxRays);
      const hitResults: Array<{
        endPoint: [number, number, number];
        hitPlayerId?: string;
        headshot?: boolean;
        damage?: number;
        outOfRange?: boolean;
      }> = [];

      const victimDamage = new Map<string, { total: number; headshot: boolean }>();

      if (weaponId === 'bomb') {
        const ray = rays[0] ?? [0, 0, -1];
        const len = Math.hypot(ray[0], ray[1], ray[2]) || 1;
        const dx = ray[0] / len;
        const dy = ray[1] / len;
        const dz = ray[2] / len;
        const throwDist = Math.min(
          14,
          raycastMapDistance(safeOx, safeOy, safeOz, dx, dy, dz, 16, room.settings.mapId)
        );
        const landX = safeOx + dx * throwDist;
        const landZ = safeOz + dz * throwDist;
        const landY = 0.2;
        hitResults.push({ endPoint: [landX, landY, landZ] });
        for (const target of room.players) {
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
      } else for (const ray of rays) {
        const len = Math.hypot(ray[0], ray[1], ray[2]) || 1;
        const dx = ray[0] / len;
        const dy = ray[1] / len;
        const dz = ray[2] / len;

        // Hard map geometry raycast up to 140m to detect if target was beyond weapon max range
        const wallDistFull = raycastMapDistance(
          safeOx,
          safeOy,
          safeOz,
          dx,
          dy,
          dz,
          140,
          room.settings.mapId
        );
        const clampedWallDist = Math.min(wallDistFull, spec.range);
        let bestT = wallDistFull;
        let hitVictim: PlayerState | null = null;
        let isHeadshot = false;

        for (const target of room.players) {
          if (target.id === shooter.id || target.team === shooter.team || !target.alive) continue;

          const bodyTop = target.y + (target.isCrouching ? 1.25 : 1.72);
          const headBottom = bodyTop - 0.36;
          const halfW = 0.36;

          const t = intersectRayBox(
            safeOx,
            safeOy,
            safeOz,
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
            const hitY = safeOy + dy * t;
            isHeadshot = hitY >= headBottom;
          }
        }

        // Strict Weapon Range Validation:
        // Shotgun (>14m / 12.5m) and Kukri (>2.7m) cannot damage targets beyond spec.range!
        if (hitVictim && bestT > spec.range) {
          hitResults.push({
            endPoint: [
              safeOx + dx * clampedWallDist,
              safeOy + dy * clampedWallDist,
              safeOz + dz * clampedWallDist
            ],
            outOfRange: true
          });
          continue;
        }

        const finalDist = Math.min(bestT, spec.range);
        const endPoint: [number, number, number] = [
          safeOx + dx * finalDist,
          safeOy + dy * finalDist,
          safeOz + dz * finalDist
        ];

        if (hitVictim) {
          let dmgMultiplier = isHeadshot ? spec.headshotMult : 1;
          // Distance attenuation between effectiveRange and hard max range
          if (finalDist > spec.effectiveRange && spec.range > spec.effectiveRange) {
            const ratio = (finalDist - spec.effectiveRange) / (spec.range - spec.effectiveRange);
            dmgMultiplier *= Math.max(0.35, 1 - ratio * 0.65);
          }

          const dmg = Math.max(1, Math.round(spec.damage * dmgMultiplier));
          const prev = victimDamage.get(hitVictim.id) || { total: 0, headshot: false };
          victimDamage.set(hitVictim.id, {
            total: prev.total + dmg,
            headshot: prev.headshot || isHeadshot
          });
          hitResults.push({
            endPoint,
            hitPlayerId: hitVictim.id,
            headshot: isHeadshot,
            damage: dmg
          });
        } else {
          hitResults.push({ endPoint });
        }
      }

      broadcastRoom(room, {
        type: 'shot_fired',
        shooterId: shooter.id,
        weapon: weaponId,
        origin: [safeOx, safeOy, safeOz],
        hits: hitResults
      });

      for (const [victimId, info] of victimDamage.entries()) {
        const victim = room.players.find((p) => p.id === victimId);
        if (!victim || !victim.alive) continue;

        victim.health = Math.max(0, victim.health - info.total);
        broadcastRoom(room, {
          type: 'player_damaged',
          victimId: victim.id,
          attackerId: shooter.id,
          damage: info.total,
          health: victim.health,
          weapon: weaponId,
          headshot: info.headshot
        });

        if (victim.health <= 0) {
          victim.alive = false;
          victim.deaths += 1;
          victim.respawnAt =
            room.settings.gameMode === 'deathmatch'
              ? Date.now() + calcRespawnDelayMs(victim.deaths)
              : null;

          shooter.kills += 1;
          room.teamScores[shooter.team] += 1;

          const kill: KillFeedItem = {
            id: randomId(8),
            killerId: shooter.id,
            killerName: shooter.name,
            killerTeam: shooter.team,
            victimId: victim.id,
            victimName: victim.name,
            victimTeam: victim.team,
            weapon: weaponId,
            headshot: info.headshot,
            timestamp: Date.now()
          };

          broadcastRoom(room, {
            type: 'player_killed',
            kill,
            teamScores: room.teamScores,
            respawnAt: victim.respawnAt
          });
          broadcastRoom(room, { type: 'room_state', room });

          if (room.settings.gameMode === 'deathmatch') {
            if (room.teamScores[shooter.team] >= room.settings.killLimit) {
              endMatch(room, shooter.team, 'kill_limit');
              break;
            }
          } else {
            // Elimination Mode: check if either team is completely eliminated
            const leftPlayers = room.players.filter((p) => p.team === 'left');
            const rightPlayers = room.players.filter((p) => p.team === 'right');
            const leftAlive = leftPlayers.filter((p) => p.alive).length;
            const rightAlive = rightPlayers.filter((p) => p.alive).length;

            if (leftPlayers.length > 0 && leftAlive === 0) {
              triggerEliminationRoundEnd(room, 'right');
              break;
            } else if (rightPlayers.length > 0 && rightAlive === 0) {
              triggerEliminationRoundEnd(room, 'left');
              break;
            }
          }
        }
      }
      return;
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      service: 'ar-fps-shooterz',
      mode: IS_PRODUCTION ? 'production' : 'development',
      uptimeSec: Math.round(process.uptime()),
      rooms: rooms.size,
      players: clients.size
    });
  });

  app.get('/api/discover', (_req, res) => {
    res.json({
      app: 'Ar FPS Shooterz',
      hostname: os.hostname(),
      ips: getLocalIps(),
      port: PORT,
      rooms: getRoomSummaries()
    });
  });

  app.get('/api/network-info', (_req, res) => {
    res.json({
      ips: getLocalIps(),
      port: PORT,
      hostname: os.hostname()
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  const handleDownloadZip = (_req: express.Request, res: express.Response) => {
    try {
      const zipPath = '/tmp/ar-fps-shooterz-project.zip';
      const pyScript = [
        'import os, zipfile',
        'root = os.getcwd()',
        'out = "/tmp/ar-fps-shooterz-project.zip"',
        'skip_dirs = {"node_modules", "dist", ".git", ".aistudio", "android"}',
        'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:',
        '  for dp, dirs, files in os.walk(root):',
        '    dirs[:] = [d for d in dirs if d not in skip_dirs]',
        '    for f in files:',
        '      if f.endswith(".zip") or (f.startswith(".env") and f != ".env.example"): continue',
        '      full = os.path.join(dp, f)',
        '      rel = os.path.relpath(full, root)',
        '      zf.write(full, rel)'
      ].join('\n');
      execFileSync('python3', ['-c', pyScript], { cwd: __dirname });
      const buf = fs.readFileSync(zipPath);
      res.status(200);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="ar-fps-shooterz-project.zip"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(buf.length));
      res.end(buf);
    } catch {
      res.status(500).json({ error: 'Gagal membuat arsip ZIP' });
    }
  };

  app.get('/api/download-zip', handleDownloadZip);
  app.get('/ar-fps-shooterz-project.zip', handleDownloadZip);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = randomId(10);
    const client: ConnectedClient = {
      id,
      ws,
      roomCode: null,
      lastFireAt: 0,
      isAlive: true
    };
    clients.set(id, client);

    send(ws, { type: 'welcome', playerId: id });
    send(ws, { type: 'room_list', rooms: getRoomSummaries() });

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      client.isAlive = true;
      try {
        const parsed = JSON.parse(raw.toString()) as ClientMessage;
        handleMessage(client, parsed);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('error', () => {
      // Handled on close
    });

    ws.on('close', () => {
      removePlayerFromRoom(id);
      clients.delete(id);
    });
  });

  // WebSocket keepalive heartbeat (prevents Render / mobile carrier proxies from dropping idle sockets)
  const heartbeatInterval = setInterval(() => {
    for (const client of clients.values()) {
      if (!client.isAlive) {
        client.ws.terminate();
        continue;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    }
  }, 25_000);
  server.on('close', () => clearInterval(heartbeatInterval));

  // Authoritative 250ms match timer, respawn tick & Elimination round intermission tick
  const matchTickInterval = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.status !== 'playing') continue;

      if (room.settings.gameMode === 'deathmatch') {
        let stateDirty = false;
        for (const p of room.players) {
          if (!p.alive && p.respawnAt && now >= p.respawnAt) {
            const sp = pickSpawnForTeam(room, p.team, Math.floor(Math.random() * 8));
            p.alive = true;
            p.health = 160;
            p.respawnAt = null;
            p.primaryWeapon = p.nextPrimaryWeapon;
            p.activeSlot = 1;
            p.x = sp.x;
            p.y = sp.y;
            p.z = sp.z;
            p.yaw = sp.yaw;
            p.pitch = 0;
            stateDirty = true;

            broadcastRoom(room, { type: 'player_respawned', player: p });
          }
        }
        if (stateDirty) {
          broadcastRoom(room, { type: 'room_state', room });
        }
      } else {
        // Elimination Mode 3-second intermission -> next round or end match
        if (room.roundPhase === 'round_intermission' && room.nextRoundAt && now >= room.nextRoundAt) {
          if (room.currentRound >= room.settings.roundLimit) {
            const { left, right } = room.roundScores;
            const winner: TeamId | 'draw' =
              left > right
                ? 'left'
                : right > left
                  ? 'right'
                  : room.teamScores.left > room.teamScores.right
                    ? 'left'
                    : room.teamScores.right > room.teamScores.left
                      ? 'right'
                      : 'draw';
            endMatch(room, winner, 'round_limit');
            continue;
          }

          room.currentRound += 1;
          room.roundPhase = 'fighting';
          room.nextRoundAt = null;
          room.lastRoundWinner = null;
          room.matchEndAt = now + room.settings.timeLimitSec * 1000;
          spawnAllPlayersForRound(room, false);

          broadcastRoom(room, { type: 'round_started', room });
          broadcastRoom(room, { type: 'room_state', room });
          continue;
        }
      }

      if (room.matchEndAt && now >= room.matchEndAt && room.roundPhase === 'fighting') {
        if (room.settings.gameMode === 'elimination') {
          const leftAlive = room.players.filter((p) => p.team === 'left' && p.alive).length;
          const rightAlive = room.players.filter((p) => p.team === 'right' && p.alive).length;
          const roundWinner: TeamId | 'draw' =
            leftAlive > rightAlive ? 'left' : rightAlive > leftAlive ? 'right' : 'draw';
          triggerEliminationRoundEnd(room, roundWinner);
        } else {
          const { left, right } = room.teamScores;
          const winner: TeamId | 'draw' = left > right ? 'left' : right > left ? 'right' : 'draw';
          endMatch(room, winner, 'time_up');
        }
      }
    }
  }, 250);

  // Serve public/assets (.glb & .wav) explicitly so Vite SPA fallback never intercepts them
  const publicAssetsDir = path.resolve(__dirname, 'public', 'assets');
  if (fs.existsSync(publicAssetsDir)) {
    app.use('/assets', express.static(publicAssetsDir));
  }

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distPath, 'index.html');
    if (fs.existsSync(distIndex)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(distIndex);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({
          ok: true,
          service: 'Ar FPS Shooterz Online Multiplayer Server',
          wsEndpoint: '/ws',
          healthEndpoint: '/api/health'
        });
      });
    }
  }

  // Optional LAN UDP discovery only in local dev (disabled on cloud Render hosts)
  if (!IS_PRODUCTION && !process.env.RENDER) {
    try {
      const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('error', () => {
        // ignore UDP bind errors in restricted environments
      });
      udp.on('message', (msg, rinfo) => {
        if (msg.toString().trim() === 'AR_FPS_DISCOVER') {
          const payload = Buffer.from(
            JSON.stringify({
              app: 'Ar FPS Shooterz',
              hostname: os.hostname(),
              ips: getLocalIps(),
              port: PORT,
              roomCount: rooms.size
            })
          );
          udp.send(payload, rinfo.port, rinfo.address);
        }
      });
      udp.bind(41234, '0.0.0.0', () => {
        try {
          udp.setBroadcast(true);
        } catch {
          // ignore broadcast flag error
        }
      });
    } catch {
      // ignore UDP bind error in restricted environments
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ar FPS Shooterz server running on http://0.0.0.0:${PORT} (WebSocket: /ws)`);
    if (!IS_PRODUCTION) {
      const ips = getLocalIps();
      if (ips.length > 0) {
        console.log(`Optional LAN URL: http://${ips[0]}:${PORT}`);
      }
    }
  });

  const shutdown = () => {
    clearInterval(heartbeatInterval);
    clearInterval(matchTickInterval);
    wss.close(() => {
      server.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
