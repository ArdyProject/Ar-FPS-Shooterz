import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import type { ClientMessage, RoomState, ServerMessage } from '../src/shared/types.ts';
import { deriveWsUrl, normalizeServerUrl } from '../src/game/serverConfig.ts';

const TEST_PORT = Number(process.env.TEST_PORT) || 3456;
const BASE_HTTP = `http://127.0.0.1:${TEST_PORT}`;
const BASE_WS = `ws://127.0.0.1:${TEST_PORT}/ws`;

class TestClient {
  ws: WebSocket;
  playerId: string | null = null;
  messages: ServerMessage[] = [];
  private waiters: Array<{
    predicate: (msg: ServerMessage) => boolean;
    resolve: (msg: ServerMessage) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      if (msg.type === 'welcome') {
        this.playerId = msg.playerId;
      }
      this.messages.push(msg);

      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const w = this.waiters[i];
        if (w.predicate(msg)) {
          clearTimeout(w.timer);
          this.waiters.splice(i, 1);
          w.resolve(msg);
        }
      }
    });
  }

  waitForOpen(timeoutMs = 5000): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS open timeout')), timeoutMs);
      this.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  waitForMessage<T extends ServerMessage['type']>(
    type: T,
    extraPredicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 5000
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const check = (m: ServerMessage): m is Extract<ServerMessage, { type: T }> =>
      m.type === type && (!extraPredicate || extraPredicate(m as Extract<ServerMessage, { type: T }>));

    const existing = this.messages.find(check);
    if (existing) {
      this.messages.splice(this.messages.indexOf(existing), 1);
      return Promise.resolve(existing);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout waiting for message type "${type}"`));
      }, timeoutMs);
      this.waiters.push({
        predicate: check,
        resolve: (m) => resolve(m as Extract<ServerMessage, { type: T }>),
        reject,
        timer
      });
    });
  }

  send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) return Promise.resolve();
    return new Promise((resolve) => {
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

async function waitForServerHealth(timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_HTTP}/api/health`);
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean };
        if (json.ok) return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not become healthy in time');
}

async function runTests() {
  // 0. Verify Online Server URL normalization & wss:// conversion
  assert.equal(
    normalizeServerUrl('https://your-game-server.onrender.com/'),
    'https://your-game-server.onrender.com'
  );
  assert.equal(
    deriveWsUrl('https://your-game-server.onrender.com'),
    'wss://your-game-server.onrender.com/ws'
  );
  assert.equal(
    deriveWsUrl('https://your-game-server.onrender.com/ws'),
    'wss://your-game-server.onrender.com/ws'
  );
  assert.equal(
    deriveWsUrl('your-game-server.onrender.com'),
    'wss://your-game-server.onrender.com/ws'
  );
  assert.equal(
    deriveWsUrl('http://192.168.1.10:3000'),
    'ws://192.168.1.10:3000/ws'
  );
  console.log('PASS [0/8] Online URL normalization & https -> wss://.../ws conversion');

  console.log(`Starting server on PORT=${TEST_PORT} (NODE_ENV=production)...`);
  const serverProc = spawn('./node_modules/.bin/tsx', ['server.ts'], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NODE_ENV: 'production'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStdout = '';
  let serverStderr = '';
  serverProc.stdout?.on('data', (d) => {
    serverStdout += d.toString();
  });
  serverProc.stderr?.on('data', (d) => {
    serverStderr += d.toString();
  });

  let clientA: TestClient | null = null;
  let clientB: TestClient | null = null;
  let clientBReconnect: TestClient | null = null;

  try {
    await waitForServerHealth();

    // 1. Server health endpoint
    const healthRes = await fetch(`${BASE_HTTP}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; status: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.status, 'healthy');
    console.log('PASS [1/8] Server health endpoint (/api/health)');

    // 2. WebSocket connection
    clientA = new TestClient(BASE_WS);
    await clientA.waitForOpen();
    const welcomeA = await clientA.waitForMessage('welcome');
    assert.ok(welcomeA.playerId.length > 0);
    console.log(`PASS [2/8] WebSocket connection (/ws) -> playerId=${welcomeA.playerId}`);

    // 3. Room creation
    clientA.send({ type: 'create_room', playerName: 'AlphaHost', roomName: 'Online Test Arena' });
    const createdState = await clientA.waitForMessage('room_state');
    const roomCode = createdState.room.code;
    assert.ok(roomCode.length >= 4);
    assert.equal(createdState.room.players.length, 1);
    console.log(`PASS [3/8] Room creation -> code=#${roomCode}`);

    // 4. Joining with room code (Two clients in same room)
    clientB = new TestClient(BASE_WS);
    await clientB.waitForOpen();
    const welcomeB = await clientB.waitForMessage('welcome');
    clientB.send({ type: 'join_room', playerName: 'BravoGuest', roomCode });
    const joinedStateA = await clientA.waitForMessage(
      'room_state',
      (m) => m.room.players.length === 2
    );
    const joinedStateB = await clientB.waitForMessage(
      'room_state',
      (m) => m.room.players.length === 2
    );
    assert.equal(joinedStateA.room.code, roomCode);
    assert.equal(joinedStateB.room.code, roomCode);
    console.log('PASS [4/8] Join with room code & 2 clients in same room');

    // 5. Ready + Start match
    clientA.send({ type: 'toggle_ready' });
    clientB.send({ type: 'toggle_ready' });
    await clientA.waitForMessage(
      'room_state',
      (m) => m.room.players.every((p) => p.ready)
    );
    clientA.send({ type: 'start_match' });
    const playingStateA = await clientA.waitForMessage(
      'room_state',
      (m) => m.room.status === 'playing'
    );
    const playingStateB = await clientB.waitForMessage(
      'room_state',
      (m) => m.room.status === 'playing'
    );
    assert.equal(playingStateA.room.status, 'playing');
    assert.equal(playingStateB.room.status, 'playing');
    console.log('PASS [5/8] Match started & synchronized across both clients');

    // 6. Player movement synchronization
    const meA = playingStateA.room.players.find((p) => p.id === welcomeA.playerId)!;
    const meB = playingStateB.room.players.find((p) => p.id === welcomeB.playerId)!;
    assert.notEqual(meA.team, meB.team);

    const targetPosB = { x: 2.0, y: 0, z: -2.0 };
    clientB.send({
      type: 'player_move',
      x: targetPosB.x,
      y: targetPosB.y,
      z: targetPosB.z,
      yaw: 0,
      pitch: 0,
      isMoving: true,
      isSprinting: false,
      isCrouching: false
    });
    const movedOnA = await clientA.waitForMessage(
      'player_moved',
      (m) => m.playerId === welcomeB.playerId
    );
    assert.ok(Math.abs(movedOnA.x - targetPosB.x) < 1.0);
    assert.ok(Math.abs(movedOnA.z - targetPosB.z) < 1.0);

    // Move Client A within close unobstructed line-of-sight of Client B
    const posA = { x: movedOnA.x, y: 0, z: movedOnA.z + 3.0 };
    clientA.send({
      type: 'player_move',
      x: posA.x,
      y: posA.y,
      z: posA.z,
      yaw: 0,
      pitch: 0,
      isMoving: false,
      isSprinting: false,
      isCrouching: false
    });
    const movedOnB = await clientB.waitForMessage(
      'player_moved',
      (m) => m.playerId === welcomeA.playerId
    );
    console.log('PASS [6/8] Player movement synchronization');

    // 7. Shooting and damage synchronization
    const eyeY = 1.62;
    const dirX = movedOnA.x - movedOnB.x;
    const dirY = (movedOnA.y + 1.0) - (movedOnB.y + eyeY);
    const dirZ = movedOnA.z - movedOnB.z;
    clientA.send({
      type: 'player_fire',
      slot: 1,
      origin: [movedOnB.x, movedOnB.y + eyeY, movedOnB.z],
      rays: [[dirX, dirY, dirZ]]
    });

    const shotEvt = await clientB.waitForMessage(
      'shot_fired',
      (m) => m.shooterId === welcomeA.playerId
    );
    assert.ok(shotEvt.hits.some((h) => h.hitPlayerId === welcomeB.playerId));

    const dmgEvt = await clientB.waitForMessage(
      'player_damaged',
      (m) => m.victimId === welcomeB.playerId
    );
    assert.ok(dmgEvt.damage > 0);
    assert.ok(dmgEvt.health < 160);
    console.log(
      `PASS [7/8] Shooting & damage synchronization (damage=${dmgEvt.damage}, health=${dmgEvt.health})`
    );

    // 8. Disconnect and reconnect behavior
    await clientB.close();
    const afterLeaveState: { room: RoomState } = await clientA.waitForMessage(
      'room_state',
      (m) => m.room.players.length === 1
    );
    assert.equal(afterLeaveState.room.players[0].id, welcomeA.playerId);

    clientBReconnect = new TestClient(BASE_WS);
    await clientBReconnect.waitForOpen();
    const welcomeB2 = await clientBReconnect.waitForMessage('welcome');
    assert.notEqual(welcomeB2.playerId, welcomeB.playerId);

    clientBReconnect.send({ type: 'join_room', playerName: 'BravoGuest', roomCode });
    const rejoinedState = await clientBReconnect.waitForMessage(
      'room_state',
      (m) => m.room.code === roomCode && m.room.players.length === 2
    );
    assert.equal(rejoinedState.room.players.length, 2);
    console.log('PASS [8/8] Disconnect and reconnect behavior');

    console.log('\nALL MULTIPLAYER TESTS PASSED!');
  } catch (err) {
    console.error('TEST FAILED:', err);
    if (serverStdout) console.error('Server stdout:\n', serverStdout);
    if (serverStderr) console.error('Server stderr:\n', serverStderr);
    process.exitCode = 1;
  } finally {
    await clientA?.close().catch(() => {});
    await clientB?.close().catch(() => {});
    await clientBReconnect?.close().catch(() => {});
    if (!serverProc.killed && serverProc.exitCode === null) {
      serverProc.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const forceTimer = setTimeout(() => {
          serverProc.kill('SIGKILL');
          resolve();
        }, 3000);
        serverProc.once('exit', () => {
          clearTimeout(forceTimer);
          resolve();
        });
      });
    }
  }
}

void runTests();
