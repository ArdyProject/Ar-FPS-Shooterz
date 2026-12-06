import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  WEAPON_SPECS,
  type PlayerState,
  type RoomState,
  type WeaponId
} from '../shared/types';
import {
  getMapDef,
  intersectRayBox,
  raycastMapDistance,
  resolvePlayerCollisions
} from '../shared/mapData';
import { buildMansionMap } from './mapBuilder';
import { createFirstPersonRig, createOperatorModel, createWeaponModel, type OperatorRig } from './models';
import { soundEngine } from './audio';

export interface LocalHudSnapshot {
  ammo: number;
  magSize: number;
  isReloading: boolean;
  isAds: boolean;
  activeSlot: 1 | 2 | 3;
  primaryWeapon: WeaponId;
  nextPrimaryWeapon: WeaponId;
  health: number;
  alive: boolean;
  respawnInSec: number;
  pointerLocked: boolean;
  hitmarker: 'none' | 'body' | 'head';
  rangeWarning: string | null;
  damageFlash: number;
  fps: number;
}

export interface TouchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  lookDeltaX: number;
  lookDeltaY: number;
  firing: boolean;
  ads: boolean;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  reload: boolean;
}

interface FpsCanvasProps {
  room: RoomState;
  localId: string;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  isOverlayOpen: boolean;
  onHudUpdate: (hud: LocalHudSnapshot) => void;
  onSendMove: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    isMoving: boolean;
    isSprinting: boolean;
    isCrouching: boolean;
  }) => void;
  onSendFire: (slot: 1 | 2 | 3, origin: [number, number, number], rays: Array<[number, number, number]>) => void;
  onSwitchSlot: (slot: 1 | 2 | 3) => void;
  onOpenScoreboard: (open: boolean) => void;
  onOpenLoadout: () => void;
  remoteShotRef: React.MutableRefObject<
    Array<{
      shooterId: string;
      weapon: WeaponId;
      origin: [number, number, number];
      hits: Array<{ endPoint: [number, number, number]; hitPlayerId?: string; headshot?: boolean; outOfRange?: boolean }>;
    }>
  >;
  localHitConfirmRef: React.MutableRefObject<'none' | 'body' | 'head'>;
  localRangeWarningRef: React.MutableRefObject<string | null>;
  localDamageFlashRef: React.MutableRefObject<number>;
  lastDeathRef?: React.MutableRefObject<{
    killerId: string;
    killerName: string;
    killerTeam: 'left' | 'right';
    weapon: string;
    headshot: boolean;
    at: number;
  } | null>;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface RemoteActor {
  player: PlayerState;
  rig: OperatorRig;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

export function FpsCanvas({
  room,
  localId,
  touchInputRef,
  isOverlayOpen,
  onHudUpdate,
  onSendMove,
  onSendFire,
  onSwitchSlot,
  onOpenScoreboard,
  onOpenLoadout,
  remoteShotRef,
  localHitConfirmRef,
  localRangeWarningRef,
  localDamageFlashRef,
  lastDeathRef
}: FpsCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roomRef = useRef<RoomState>(room);
  const overlayOpenRef = useRef<boolean>(isOverlayOpen);

  const callbacksRef = useRef({
    onHudUpdate,
    onSendMove,
    onSendFire,
    onSwitchSlot,
    onOpenScoreboard,
    onOpenLoadout
  });
  callbacksRef.current = {
    onHudUpdate,
    onSendMove,
    onSendFire,
    onSwitchSlot,
    onOpenScoreboard,
    onOpenLoadout
  };

  roomRef.current = room;
  overlayOpenRef.current = isOverlayOpen;
  const activeMapId = room.settings.mapId;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const mapDef = getMapDef(activeMapId);

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mapDef.fogColor);
    scene.fog = new THREE.FogExp2(mapDef.fogColor, 0.015);

    const camera = new THREE.PerspectiveCamera(
      76,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.06,
      125
    );
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.25));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(mapDef.ambientSky, mapDef.ambientGround, 1.08);
    scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xffe8c8, 0.95);
    keyDir.position.set(14, 24, 10);
    scene.add(keyDir);

    const fillDir = new THREE.DirectionalLight(0xcbd5e1, 0.45);
    fillDir.position.set(-14, 16, -10);
    scene.add(fillDir);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const mapScene = buildMansionMap(maxAnisotropy, false, activeMapId);
    scene.add(mapScene.root);

    const meInit = roomRef.current.players.find((p) => p.id === localId);
    const localState = {
      x: meInit?.x ?? mapDef.spawns.left[0].x,
      y: meInit?.y ?? 0,
      z: meInit?.z ?? mapDef.spawns.left[0].z,
      vy: 0,
      yaw: meInit?.yaw ?? mapDef.spawns.left[0].yaw,
      pitch: 0,
      onGround: true,
      alive: meInit?.alive ?? true,
      currentRound: roomRef.current.currentRound,
      primaryWeapon: meInit?.primaryWeapon ?? 'smg',
      activeSlot: (meInit?.activeSlot ?? 1) as 1 | 2 | 3,
      ammo: WEAPON_SPECS[meInit?.primaryWeapon ?? 'smg'].magSize,
      isReloading: false,
      reloadStartAt: 0,
      reloadEndAt: 0,
      lastFireAt: 0,
      recoilPitch: 0,
      recoilKickZ: 0,
      kukriSwing: 0,
      drawAnim: 1.0,
      footstepTimer: 0,
      lastNetSendAt: 0,
      rangeWarnTimer: 0
    };

    const weaponForSlot = (slot: 1 | 2 | 3): WeaponId =>
      slot === 2 ? 'kukri' : slot === 3 ? 'bomb' : localState.primaryWeapon;

    const fpRig = createFirstPersonRig(weaponForSlot(localState.activeSlot));
    camera.add(fpRig.root);

    const remoteActors = new Map<string, RemoteActor>();
    const tracers: TracerLine[] = [];
    const tracerMat = new THREE.LineBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.85
    });

    // Flying bomb projectiles + explosion FX
    const activeBombs: Array<{
      mesh: THREE.Object3D;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      exploded: boolean;
    }> = [];
    const explosionRings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];

    const spawnExplosionFx = (x: number, y: number, z: number) => {
      soundEngine.playExplodeBomb(1);
      const ringGeo = new THREE.RingGeometry(0.2, 0.55, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y + 0.15, z);
      scene.add(ring);
      explosionRings.push({ mesh: ring, life: 0.55, maxLife: 0.55 });

      const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9 })
      );
      flash.position.set(x, y + 0.4, z);
      scene.add(flash);
      explosionRings.push({ mesh: flash, life: 0.22, maxLife: 0.22 });
    };

    const spawnTracer = (start: [number, number, number], end: [number, number, number]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(start[0], start[1], start[2]),
        new THREE.Vector3(end[0], end[1], end[2])
      ]);
      const line = new THREE.Line(geo, tracerMat);
      scene.add(line);
      tracers.push({ line, life: 0.08 });
    };

    const keys: Record<string, boolean> = {};
    let mouseDownLeft = false;
    let mouseDownRight = false;
    let pointerLocked = false;

    const triggerReload = () => {
      if (localState.activeSlot !== 1 || localState.isReloading) return;
      const spec = WEAPON_SPECS[localState.primaryWeapon];
      if (localState.ammo >= spec.magSize) return;
      localState.isReloading = true;
      localState.reloadStartAt = performance.now();
      localState.reloadEndAt = localState.reloadStartAt + spec.reloadMs;
      soundEngine.playReload();
    };

    const switchSlotLocal = (nextSlot: 1 | 2 | 3) => {
      // Bomb (slot 3) sudah dihapus — paksa ke primary jika ada yang coba pakai
      if (nextSlot === 3) nextSlot = 1;
      if (localState.activeSlot === nextSlot) return;
      localState.activeSlot = nextSlot;
      localState.isReloading = false;
      localState.drawAnim = 1.0;
      fpRig.setWeapon(weaponForSlot(nextSlot));
      soundEngine.playWeaponSwitch();
      callbacksRef.current.onSwitchSlot(nextSlot);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        callbacksRef.current.onOpenScoreboard(true);
        return;
      }
      if (e.code === 'KeyB') {
        if (document.pointerLockElement) document.exitPointerLock();
        callbacksRef.current.onOpenLoadout();
        return;
      }
      keys[e.code] = true;

      if (overlayOpenRef.current || !localState.alive) return;

      if (e.code === 'Digit1') {
        switchSlotLocal(1);
      } else if (e.code === 'Digit2') {
        switchSlotLocal(2);
      } else if (e.code === 'Digit3') {
        // Fitur bomb dihapus — abaikan
      } else if (e.code === 'KeyQ') {
        // Cycle hanya 1 ↔ 2
        const next = (localState.activeSlot === 1 ? 2 : 1) as 1 | 2;
        switchSlotLocal(next);
      } else if (e.code === 'KeyR') {
        triggerReload();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        callbacksRef.current.onOpenScoreboard(false);
        return;
      }
      keys[e.code] = false;
    };

    let lastMouseX = 0;
    let lastMouseY = 0;

    const onMouseMove = (e: MouseEvent) => {
      if (overlayOpenRef.current) return;
      // Mati tetap boleh look (spectator free-look)
      const isSniperWeapon =
        localState.primaryWeapon === 'sniper' || localState.primaryWeapon === 'sniper_semi';
      const sens =
        localState.alive && mouseDownRight && isSniperWeapon ? 0.0009 : 0.0022;
      if (pointerLocked) {
        localState.yaw -= e.movementX * sens;
        localState.pitch = THREE.MathUtils.clamp(
          localState.pitch - e.movementY * sens,
          -1.48,
          1.48
        );
      } else if (mouseDownLeft || mouseDownRight) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        localState.yaw -= dx * sens * 1.4;
        localState.pitch = THREE.MathUtils.clamp(
          localState.pitch - dy * sens * 1.4,
          -1.48,
          1.48
        );
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (overlayOpenRef.current) return;
      soundEngine.unlock();
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (e.target === renderer.domElement && !pointerLocked) {
        try {
          renderer.domElement.requestPointerLock?.();
        } catch {
          // Ignore pointer lock failure in mobile WebViews
        }
      }
      if (e.button === 0) mouseDownLeft = true;
      if (e.button === 2) mouseDownRight = true;
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseDownLeft = false;
      if (e.button === 2) mouseDownRight = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
    };

    const attemptFire = (nowMs: number, isAds: boolean) => {
      const curRoom = roomRef.current;
      if (curRoom.roundPhase !== 'fighting' || !localState.alive || localState.isReloading) return;

      const activeWeapon: WeaponId = weaponForSlot(localState.activeSlot);
      const spec = WEAPON_SPECS[activeWeapon];

      if (nowMs - localState.lastFireAt < spec.fireRateMs) return;

      if (localState.activeSlot === 1) {
        if (localState.ammo <= 0) {
          triggerReload();
          return;
        }
        localState.ammo -= 1;
      }

      localState.lastFireAt = nowMs;
      localState.recoilPitch += spec.recoilKick;
      localState.recoilKickZ = activeWeapon === 'kukri' || activeWeapon === 'bomb' ? 0 : 0.095;
      if (activeWeapon === 'kukri') {
        localState.kukriSwing = 1.0;
      } else if (activeWeapon !== 'bomb') {
        (fpRig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 1;
      }

      soundEngine.playWeaponFire(activeWeapon, 1.0);

      _euler.set(localState.pitch + localState.recoilPitch * 0.4, localState.yaw, 0, 'YXZ');
      const spread = isAds ? spec.adsSpread : spec.spread;
      const eyeH = keys['KeyC'] || touchInputRef.current.crouch
        ? mapDef.bounds.crouchEyeHeight
        : mapDef.bounds.eyeHeight;
      const origin: [number, number, number] = [localState.x, localState.y + eyeH, localState.z];
      const rays: Array<[number, number, number]> = [];

      // —— BOMB THROW ——
      if (activeWeapon === 'bomb') {
        _rayDir.set(0, 0, -1).applyEuler(_euler);
        rays.push([_rayDir.x, _rayDir.y, _rayDir.z]);
        const throwSpeed = 16;
        const bombMesh = createWeaponModel('bomb');
        bombMesh.position.set(origin[0], origin[1] - 0.15, origin[2]);
        bombMesh.scale.setScalar(1.4);
        scene.add(bombMesh);
        activeBombs.push({
          mesh: bombMesh,
          vx: _rayDir.x * throwSpeed,
          vy: _rayDir.y * throwSpeed + 3.2,
          vz: _rayDir.z * throwSpeed,
          life: 0.85,
          exploded: false
        });
        callbacksRef.current.onSendFire(3, origin, rays);
        return;
      }

      for (let i = 0; i < spec.pellets; i++) {
        _rayDir.set(0, 0, -1).applyEuler(_euler);
        if (spread > 0) {
          _rayDir.x += (Math.random() - 0.5) * spread * 2;
          _rayDir.y += (Math.random() - 0.5) * spread * 2;
          _rayDir.z += (Math.random() - 0.5) * spread * 2;
          _rayDir.normalize();
        }
        rays.push([_rayDir.x, _rayDir.y, _rayDir.z]);

        const wallDistFull = raycastMapDistance(
          origin[0],
          origin[1],
          origin[2],
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          140,
          activeMapId
        );

        let hitTargetDist = wallDistFull;
        let hitTarget: (typeof mapScene.practiceTargets)[number] | null = null;
        for (const pt of mapScene.practiceTargets) {
          const t = intersectRayBox(
            origin[0],
            origin[1],
            origin[2],
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            pt.x - 0.34,
            pt.y + 0.8,
            pt.z - 0.34,
            pt.x + 0.34,
            pt.y + 1.65,
            pt.z + 0.34
          );
          if (t < hitTargetDist) {
            hitTargetDist = t;
            hitTarget = pt;
          }
        }

        if (hitTarget) {
          if (hitTargetDist <= spec.range) {
            hitTarget.hitTimer = 0.65;
            localHitConfirmRef.current = 'body';
            soundEngine.playHitmarker(false);
          } else {
            localRangeWarningRef.current = `${spec.shortName} terlalu jauh (${Math.round(hitTargetDist)}m > maks ${spec.range}m)`;
            localState.rangeWarnTimer = 1.25;
          }
        }

        if (activeWeapon !== 'kukri') {
          const finalVisualDist = Math.min(hitTargetDist, spec.range);
          const muzzleOffsetX = 0.14;
          const startPos: [number, number, number] = [
            origin[0] + Math.cos(localState.yaw) * muzzleOffsetX,
            origin[1] - 0.1,
            origin[2] - Math.sin(localState.yaw) * muzzleOffsetX
          ];
          const endPos: [number, number, number] = [
            origin[0] + _rayDir.x * finalVisualDist,
            origin[1] + _rayDir.y * finalVisualDist,
            origin[2] + _rayDir.z * finalVisualDist
          ];
          spawnTracer(startPos, endPos);
        }
      }

      callbacksRef.current.onSendFire(localState.activeSlot, origin, rays);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let hudTimer = 0;
    let fpsCounter = 0;
    let fpsTimer = 0;
    let currentFps = 60;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();

      fpsCounter++;
      fpsTimer += dt;
      if (fpsTimer >= 0.5) {
        currentFps = Math.round(fpsCounter / fpsTimer);
        fpsCounter = 0;
        fpsTimer = 0;
      }

      const curRoom = roomRef.current;
      const me = curRoom.players.find((p) => p.id === localId);

      // Sync respawn / new round / weapon changes
      if (me) {
        const roundChanged = curRoom.currentRound !== localState.currentRound;
        if ((!localState.alive && me.alive) || roundChanged) {
          localState.currentRound = curRoom.currentRound;
          localState.alive = me.alive;
          localState.x = me.x;
          localState.y = me.y;
          localState.z = me.z;
          localState.yaw = me.yaw;
          localState.pitch = 0;
          localState.primaryWeapon = me.primaryWeapon;
          localState.activeSlot = me.activeSlot;
          localState.ammo = WEAPON_SPECS[me.primaryWeapon].magSize;
          localState.isReloading = false;
          localState.drawAnim = 1.0;
          fpRig.setWeapon(weaponForSlot(me.activeSlot as 1 | 2 | 3));
        } else {
          localState.alive = me.alive;
        }
        if (me.activeSlot !== localState.activeSlot && me.alive) {
          localState.activeSlot = me.activeSlot as 1 | 2 | 3;
          localState.drawAnim = 1.0;
          fpRig.setWeapon(weaponForSlot(localState.activeSlot));
        }
      }

      // Reload completion & Touch Reload trigger
      const ti = touchInputRef.current;
      if (ti.reload) {
        ti.reload = false;
        triggerReload();
      }
      if (localState.isReloading && nowMs >= localState.reloadEndAt) {
        localState.isReloading = false;
        localState.ammo = WEAPON_SPECS[localState.primaryWeapon].magSize;
      }

      // Look: hidup = normal; mati = spectator free-look (tetap boleh geser)
      if (!overlayOpenRef.current) {
        if (ti.lookDeltaX !== 0 || ti.lookDeltaY !== 0) {
          const isSniperWeapon =
            localState.primaryWeapon === 'sniper' || localState.primaryWeapon === 'sniper_semi';
          const touchSens =
            localState.alive && ti.ads && isSniperWeapon ? 0.0022 : 0.0042;
          localState.yaw -= ti.lookDeltaX * touchSens;
          localState.pitch = THREE.MathUtils.clamp(
            localState.pitch - ti.lookDeltaY * touchSens * 0.88,
            -1.48,
            1.48
          );
          ti.lookDeltaX = 0;
          ti.lookDeltaY = 0;
        }
      }

      const isCrouching = !!(keys['KeyC'] || keys['ControlLeft'] || ti.crouch);
      const isSprinting = !!(keys['ShiftLeft'] || ti.sprint) && !isCrouching;
      const isAds =
        !overlayOpenRef.current &&
        localState.alive &&
        localState.activeSlot === 1 &&
        (mouseDownRight || ti.ads);

      let moveFwd = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0) + ti.moveY;
      let moveRight = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0) + ti.moveX;
      const mag = Math.hypot(moveFwd, moveRight);
      if (mag > 1) {
        moveFwd /= mag;
        moveRight /= mag;
      }
      const canMove = curRoom.roundPhase === 'fighting' && localState.alive && !overlayOpenRef.current;
      const isMoving = mag > 0.08 && canMove;

      if (isMoving) {
        const activeWep = weaponForSlot(localState.activeSlot);
        const baseSpeed = isCrouching ? 3.2 : isSprinting && !isAds ? 7.1 : 5.2;
        const speed = baseSpeed * WEAPON_SPECS[activeWep].moveSpeedMult;

        _forward.set(-Math.sin(localState.yaw), 0, -Math.cos(localState.yaw));
        _right.set(Math.cos(localState.yaw), 0, -Math.sin(localState.yaw));

        const nextX =
          localState.x + (_forward.x * moveFwd + _right.x * moveRight) * speed * dt;
        const nextZ =
          localState.z + (_forward.z * moveFwd + _right.z * moveRight) * speed * dt;

        const resolved = resolvePlayerCollisions(nextX, nextZ, activeMapId);
        localState.x = resolved.x;
        localState.z = resolved.z;

        localState.footstepTimer -= dt * (isSprinting ? 1.45 : 1.0);
        if (localState.footstepTimer <= 0 && localState.onGround) {
          soundEngine.playFootstep(isSprinting);
          localState.footstepTimer = 0.42;
        }
      }

      if (
        (keys['Space'] || ti.jump) &&
        localState.onGround &&
        canMove
      ) {
        localState.vy = 5.4;
        localState.onGround = false;
      }
      localState.vy -= 15.5 * dt;
      localState.y += localState.vy * dt;
      if (localState.y <= 0) {
        localState.y = 0;
        localState.vy = 0;
        localState.onGround = true;
      }

      if (!overlayOpenRef.current && (mouseDownLeft || ti.firing)) {
        attemptFire(nowMs, isAds);
        const curWepSpec =
          WEAPON_SPECS[weaponForSlot(localState.activeSlot)];
        if (!curWepSpec.isAutomatic) {
          mouseDownLeft = false;
          ti.firing = false;
        }
      }

      // Recoil, draw, & viewmodel animations
      localState.recoilPitch = THREE.MathUtils.damp(localState.recoilPitch, 0, 12, dt);
      localState.recoilKickZ = THREE.MathUtils.damp(localState.recoilKickZ, 0, 14, dt);
      localState.kukriSwing = THREE.MathUtils.damp(localState.kukriSwing, 0, 11, dt);
      localState.drawAnim = THREE.MathUtils.damp(localState.drawAnim, 0, 11, dt);

      const targetEyeY = isCrouching ? mapDef.bounds.crouchEyeHeight : mapDef.bounds.eyeHeight;
      const bob = isMoving
        ? Math.sin(elapsed * (isSprinting ? 13 : 9)) * 0.032
        : Math.sin(elapsed * 1.8) * 0.004;

      if (localState.alive) {
        camera.position.set(localState.x, localState.y + targetEyeY + bob, localState.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = localState.yaw;
        camera.rotation.x = THREE.MathUtils.clamp(
          localState.pitch + localState.recoilPitch,
          -1.52,
          1.52
        );
        camera.rotation.z = 0;
      } else {
        // —— Death cam: 2.6s pertama = killcam (lihat dari sisi killer), lalu spectator teammate ——
        camera.rotation.order = 'YXZ';
        camera.rotation.z = THREE.MathUtils.damp(camera.rotation.z, 0, 8, dt);
        const deathInfo = lastDeathRef?.current ?? null;
        const killcamActive =
          deathInfo != null && Date.now() - deathInfo.at < 2600;

        if (killcamActive) {
          const killer = curRoom.players.find((p) => p.id === deathInfo.killerId);
          if (killer) {
            const eyeY = killer.isCrouching ? 1.2 : 1.55;
            // Kamera sedikit di belakang bahu killer, menghadap ke posisi kematian
            const kx = killer.x;
            const kz = killer.z;
            const dx = localState.x - kx;
            const dz = localState.z - kz;
            const dist = Math.hypot(dx, dz) || 1;
            const back = 1.35;
            const camX = kx - (dx / dist) * back;
            const camZ = kz - (dz / dist) * back;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, camX, 10, dt);
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              killer.y + eyeY + 0.15,
              10,
              dt
            );
            camera.position.z = THREE.MathUtils.damp(camera.position.z, camZ, 10, dt);
            // Look at corpse
            const lookY = localState.y + 1.0;
            const lookDx = localState.x - camera.position.x;
            const lookDy = lookY - camera.position.y;
            const lookDz = localState.z - camera.position.z;
            const lookYaw = Math.atan2(-lookDx, -lookDz);
            const lookPitch = Math.atan2(
              lookDy,
              Math.hypot(lookDx, lookDz) || 1
            );
            camera.rotation.y = lookYaw;
            camera.rotation.x = THREE.MathUtils.clamp(lookPitch, -0.9, 0.6);
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, localState.x, 6, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, localState.y + 1.6, 6, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, localState.z, 6, dt);
            camera.rotation.y = localState.yaw;
            camera.rotation.x = THREE.MathUtils.clamp(localState.pitch, -1.2, 0.5);
          }
        } else {
          // Spectator: ikuti teammate hidup terdekat
          const meTeam = me?.team;
          const mates = curRoom.players.filter(
            (p) => p.id !== localId && p.team === meTeam && p.alive
          );
          let target = mates[0] ?? null;
          if (mates.length > 1) {
            let best = Infinity;
            for (const m of mates) {
              const d = Math.hypot(m.x - localState.x, m.z - localState.z);
              if (d < best) {
                best = d;
                target = m;
              }
            }
          }
          if (target) {
            const eyeY = target.isCrouching ? 1.15 : 1.55;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, target.x, 8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, target.y + eyeY, 8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, target.z, 8, dt);
            camera.rotation.y = localState.yaw;
            camera.rotation.x = THREE.MathUtils.clamp(localState.pitch, -1.4, 1.4);
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, localState.x, 6, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, localState.y + 1.8, 6, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, localState.z, 6, dt);
            camera.rotation.y = localState.yaw;
            camera.rotation.x = THREE.MathUtils.clamp(localState.pitch, -1.2, 0.6);
          }
        }
      }

      const isSniperScoped =
        isAds && (localState.primaryWeapon === 'sniper' || localState.primaryWeapon === 'sniper_semi');
      const targetFov = isSniperScoped
        ? 25
        : isAds
          ? 58
          : isSprinting && isMoving
            ? 82
            : 76;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
        camera.updateProjectionMatrix();
      }

      // First-Person Viewmodel — sway lebih mulus (gun & melee)
      fpRig.root.visible = localState.alive && !isSniperScoped;
      const isMelee = localState.activeSlot === 2;
      const swaySpeed = isSprinting ? 8.5 : isMoving ? 6.2 : 1.35;
      const swayAmp = isSprinting ? 0.014 : isMoving ? 0.009 : 0.0022;
      const swayX = Math.cos(elapsed * swaySpeed) * swayAmp;
      const swayY = Math.abs(Math.sin(elapsed * swaySpeed * 0.92)) * swayAmp * 0.85;
      const reloadPhase = localState.isReloading
        ? Math.sin(
            ((nowMs - localState.reloadStartAt) /
              Math.max(1, localState.reloadEndAt - localState.reloadStartAt)) *
              Math.PI
          )
        : 0;

      const targetPivotX =
        (isAds ? 0.0 : isMelee ? 0.22 : 0.16) +
        (isSprinting && isMoving && !isAds ? -0.05 : 0) +
        swayX;
      const targetPivotY =
        (isAds ? -0.09 : isMelee ? -0.17 : -0.125) -
        reloadPhase * 0.14 -
        localState.drawAnim * 0.14 -
        swayY;
      const targetPivotZ = (isMelee ? -0.36 : -0.41) + localState.recoilKickZ * 0.85;

      // Damping lebih lembut biar transisi senjata/melee tidak kaku
      const dampPos = isMelee ? 11 : 13;
      fpRig.weaponPivot.position.x = THREE.MathUtils.damp(
        fpRig.weaponPivot.position.x,
        targetPivotX,
        dampPos,
        dt
      );
      fpRig.weaponPivot.position.y = THREE.MathUtils.damp(
        fpRig.weaponPivot.position.y,
        targetPivotY,
        dampPos,
        dt
      );
      fpRig.weaponPivot.position.z = THREE.MathUtils.damp(
        fpRig.weaponPivot.position.z,
        targetPivotZ,
        15,
        dt
      );

      if (isMelee) {
        const swing = localState.kukriSwing;
        fpRig.weaponPivot.rotation.z = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.z,
          swing * 1.05,
          14,
          dt
        );
        fpRig.weaponPivot.rotation.x = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.x,
          -swing * 0.85 - localState.drawAnim * 0.35,
          14,
          dt
        );
        fpRig.weaponPivot.rotation.y = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.y,
          swing * 0.38,
          14,
          dt
        );
      } else if (localState.isReloading) {
        fpRig.weaponPivot.rotation.z = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.z,
          reloadPhase * 0.55,
          12,
          dt
        );
        fpRig.weaponPivot.rotation.x = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.x,
          -reloadPhase * 0.3,
          12,
          dt
        );
        fpRig.weaponPivot.rotation.y = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.y,
          reloadPhase * 0.24,
          12,
          dt
        );
      } else if (isSprinting && isMoving && !isAds) {
        fpRig.weaponPivot.rotation.z = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.z,
          0.18,
          10,
          dt
        );
        fpRig.weaponPivot.rotation.y = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.y,
          0.36,
          10,
          dt
        );
        fpRig.weaponPivot.rotation.x = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.x,
          -0.1,
          10,
          dt
        );
      } else {
        fpRig.weaponPivot.rotation.z = THREE.MathUtils.damp(fpRig.weaponPivot.rotation.z, 0, 12, dt);
        fpRig.weaponPivot.rotation.y = THREE.MathUtils.damp(fpRig.weaponPivot.rotation.y, 0, 12, dt);
        fpRig.weaponPivot.rotation.x = THREE.MathUtils.damp(
          fpRig.weaponPivot.rotation.x,
          localState.recoilKickZ * 1.5 - localState.drawAnim * 0.4,
          14,
          dt
        );
      }

      const mfMat = fpRig.muzzleFlash.material as THREE.MeshBasicMaterial;
      if (mfMat.opacity > 0) mfMat.opacity = Math.max(0, mfMat.opacity - dt * 18);

      // Network Position Sync (~25Hz)
      if (localState.alive && nowMs - localState.lastNetSendAt >= 40) {
        localState.lastNetSendAt = nowMs;
        callbacksRef.current.onSendMove({
          x: localState.x,
          y: localState.y,
          z: localState.z,
          yaw: localState.yaw,
          pitch: localState.pitch,
          isMoving,
          isSprinting,
          isCrouching
        });
      }

      // Sync Remote Players & Bots
      const activeRemoteIds = new Set<string>();
      for (const p of curRoom.players) {
        if (p.id === localId) continue;
        activeRemoteIds.add(p.id);
        let actor = remoteActors.get(p.id);
        if (!actor) {
          const rig = createOperatorModel(
            p.team,
            p.activeSlot === 2 ? 'kukri' : p.activeSlot === 3 ? 'bomb' : p.primaryWeapon
          );
          rig.root.position.set(p.x, p.y, p.z);
          scene.add(rig.root);
          actor = {
            player: p,
            rig,
            targetPos: new THREE.Vector3(p.x, p.y, p.z),
            targetYaw: p.yaw,
            targetPitch: p.pitch
          };
          remoteActors.set(p.id, actor);
        } else {
          actor.player = p;
          actor.targetPos.set(p.x, p.y, p.z);
          actor.targetYaw = p.yaw;
          actor.targetPitch = p.pitch;
          actor.rig.setTeam(p.team);
          actor.rig.setWeapon(
            p.activeSlot === 2 ? 'kukri' : p.activeSlot === 3 ? 'bomb' : p.primaryWeapon
          );
        }

        actor.rig.root.position.x = THREE.MathUtils.damp(actor.rig.root.position.x, actor.targetPos.x, 16, dt);
        actor.rig.root.position.z = THREE.MathUtils.damp(actor.rig.root.position.z, actor.targetPos.z, 16, dt);
        actor.rig.root.position.y = THREE.MathUtils.damp(actor.rig.root.position.y, actor.targetPos.y, 16, dt);
        actor.rig.root.rotation.y = actor.targetYaw;
        actor.rig.updateAnimation(
          dt,
          elapsed,
          p.isMoving,
          p.isSprinting,
          p.isCrouching,
          p.pitch,
          p.alive
        );

        // Glow biru = tim sendiri, merah = musuh
        const localTeam = me?.team;
        const isAlly = localTeam != null && p.team === localTeam;
        let glow = actor.rig.root.userData.teamGlow as THREE.PointLight | undefined;
        if (!glow) {
          glow = new THREE.PointLight(isAlly ? 0x3b82f6 : 0xef4444, 0.85, 4.5, 2);
          glow.position.set(0, 1.35, 0);
          actor.rig.root.add(glow);
          // Soft sprite ring
          const ringGeo = new THREE.RingGeometry(0.28, 0.38, 24);
          const ringMat = new THREE.MeshBasicMaterial({
            color: isAlly ? 0x60a5fa : 0xf87171,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            depthWrite: false
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.05;
          actor.rig.root.add(ring);
          actor.rig.root.userData.teamGlow = glow;
          actor.rig.root.userData.teamRing = ring;
        } else {
          glow.color.setHex(isAlly ? 0x3b82f6 : 0xef4444);
          glow.intensity = p.alive ? 0.9 : 0.15;
          const ring = actor.rig.root.userData.teamRing as THREE.Mesh | undefined;
          if (ring) {
            const mat = ring.material as THREE.MeshBasicMaterial;
            mat.color.setHex(isAlly ? 0x60a5fa : 0xf87171);
            mat.opacity = p.alive ? 0.55 : 0.12;
            ring.visible = p.alive;
          }
        }
      }
      for (const [rid, actor] of remoteActors.entries()) {
        if (!activeRemoteIds.has(rid)) {
          scene.remove(actor.rig.root);
          remoteActors.delete(rid);
        }
      }

      // Process incoming remote shots (including Bot shots)
      if (remoteShotRef.current.length > 0) {
        const queued = remoteShotRef.current.splice(0, remoteShotRef.current.length);
        for (const shot of queued) {
          const dist = Math.hypot(shot.origin[0] - localState.x, shot.origin[2] - localState.z);
          const atten = Math.max(0.08, 1 - dist / 40);
          soundEngine.playWeaponFire(shot.weapon, atten);
          const actor = remoteActors.get(shot.shooterId);
          if (actor) {
            actor.rig.triggerFireAnim();
            if (shot.weapon !== 'kukri') {
              (actor.rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 1;
            }
          }
          if (shot.weapon !== 'kukri') {
            for (const h of shot.hits) {
              spawnTracer(shot.origin, h.endPoint);
            }
          }
        }
      }

      // Bomb projectile flight + explode FX
      for (let i = activeBombs.length - 1; i >= 0; i--) {
        const b = activeBombs[i];
        b.life -= dt;
        b.vy -= 18 * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += 6 * dt;
        b.mesh.rotation.z += 4 * dt;
        if (b.mesh.position.y < 0.12) {
          b.mesh.position.y = 0.12;
          b.vy = 0;
          b.vx *= 0.4;
          b.vz *= 0.4;
        }
        if (b.life <= 0 && !b.exploded) {
          b.exploded = true;
          spawnExplosionFx(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z);
          scene.remove(b.mesh);
          activeBombs.splice(i, 1);
        }
      }
      for (let i = explosionRings.length - 1; i >= 0; i--) {
        const er = explosionRings[i];
        er.life -= dt;
        const t = 1 - er.life / er.maxLife;
        er.mesh.scale.setScalar(1 + t * 8);
        const mat = er.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, 1 - t);
        if (er.life <= 0) {
          scene.remove(er.mesh);
          er.mesh.geometry.dispose();
          mat.dispose();
          explosionRings.splice(i, 1);
        }
      }

      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) {
          scene.remove(tracers[i].line);
          tracers[i].line.geometry.dispose();
          tracers.splice(i, 1);
        }
      }
      for (const pt of mapScene.practiceTargets) {
        if (pt.hitTimer > 0) {
          pt.hitTimer = Math.max(0, pt.hitTimer - dt);
          pt.group.rotation.x = THREE.MathUtils.damp(pt.group.rotation.x, -Math.PI / 2.2, 18, dt);
        } else {
          pt.group.rotation.x = THREE.MathUtils.damp(pt.group.rotation.x, 0, 8, dt);
        }
      }

      localDamageFlashRef.current = Math.max(0, localDamageFlashRef.current - dt * 1.9);
      if (localState.rangeWarnTimer > 0) {
        localState.rangeWarnTimer = Math.max(0, localState.rangeWarnTimer - dt);
        if (localState.rangeWarnTimer === 0) {
          localRangeWarningRef.current = null;
        }
      }

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.05) {
        hudTimer = 0;
        const respawnInSec =
          me && !me.alive && me.respawnAt
            ? Math.max(0, Math.ceil((me.respawnAt - Date.now()) / 1000))
            : 0;
        callbacksRef.current.onHudUpdate({
          ammo: localState.ammo,
          magSize: WEAPON_SPECS[localState.primaryWeapon].magSize,
          isReloading: localState.isReloading,
          isAds,
          activeSlot: localState.activeSlot,
          primaryWeapon: localState.primaryWeapon,
          nextPrimaryWeapon: me?.nextPrimaryWeapon ?? localState.primaryWeapon,
          health: me?.health ?? 160,
          alive: localState.alive,
          respawnInSec,
          pointerLocked,
          hitmarker: localHitConfirmRef.current,
          rangeWarning: localRangeWarningRef.current,
          damageFlash: localDamageFlashRef.current,
          fps: currentFps
        });
        if (localHitConfirmRef.current !== 'none') {
          localHitConfirmRef.current = 'none';
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      tracers.forEach((t) => t.line.geometry.dispose());
      tracerMat.dispose();
      mapScene.dispose();
      renderer.dispose();
    };
  }, [localId, activeMapId]);

  return <div ref={mountRef} className="fixed inset-0 w-full h-full overflow-hidden bg-[#0b0d11]" />;
}
