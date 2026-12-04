import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { TeamId, WeaponId } from '../shared/types';
import { createOperatorModel, type OperatorRig } from './models';

interface LobbyCharacterPreviewProps {
  team: TeamId;
  weapon: WeaponId;
  playerName: string;
}

export function LobbyCharacterPreview({ team, weapon, playerName }: LobbyCharacterPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<OperatorRig | null>(null);

  useEffect(() => {
    if (rigRef.current) {
      rigRef.current.setTeam(team);
      rigRef.current.setWeapon(weapon);
    }
  }, [team, weapon]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 340;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    camera.position.set(0.3, 1.32, 3.05);
    camera.lookAt(0, 1.0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.25));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
    keyLight.position.set(2.5, 4.2, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(team === 'left' ? 0x60a5fa : 0xf87171, 1.3);
    rimLight.position.set(-2.5, 2.8, -2.5);
    scene.add(rimLight);

    // Tactical Pedestal Stage + Contact Shadow Disc
    const pedestalGeo = new THREE.CylinderGeometry(0.75, 0.84, 0.12, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x181c24,
      roughness: 0.4,
      metalness: 0.75
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.06;
    pedestal.receiveShadow = !isSoftwareGl;
    scene.add(pedestal);

    const ringGeo = new THREE.RingGeometry(0.7, 0.75, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: team === 'left' ? 0x3b82f6 : 0xef4444,
      side: THREE.DoubleSide
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.005;
    scene.add(ringMesh);

    const rig = createOperatorModel(team, weapon);
    rig.root.rotation.y = Math.PI - 0.35; // Facing camera slightly angled
    scene.add(rig.root);
    rigRef.current = rig;

    // Drag to rotate character in lobby
    let isDragging = false;
    let prevX = 0;
    let targetYaw = Math.PI - 0.35;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      prevX = e.clientX;
      targetYaw += dx * 0.012;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 340;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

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

      if (!isDragging) {
        targetYaw += dt * 0.18;
      }
      rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, targetYaw, 10, dt);
      rig.updateAnimation(dt, elapsed, false, false, false, 0, true);

      // Sync rim & ring color with current team
      const isLeft = rigRef.current && (container.dataset.team === 'left');
      rimLight.color.setHex(isLeft ? 0x60a5fa : 0xf87171);
      ringMat.color.setHex(isLeft ? 0x3b82f6 : 0xef4444);

      renderer.render(scene, camera);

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
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (dom.parentNode === container) container.removeChild(dom);
      envTex.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      rigRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
      <div
        ref={containerRef}
        data-team={team}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        title="Geser untuk memutar karakter 3D"
      />
      <div className="pointer-events-none absolute bottom-2 left-0 right-0 flex flex-col items-center">
        <span className="text-xs font-display tracking-wider uppercase text-slate-300 bg-[#0b0d11]/80 px-3 py-1 rounded border border-white/10">
          {playerName} · {team === 'left' ? 'TIM ALPHA' : 'TIM BRAVO'}
        </span>
      </div>
    </div>
  );
}
