import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { TeamId, WeaponId } from '../shared/types';
import { CHARACTER_GLB_PATHS, WEAPON_GLB_PATHS } from './assetsConfig';
import { resolveCharacterModelUrl, resolveWeaponModelUrl } from './customAssetsStore';

interface CachedGlb {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const gltfLoader = new GLTFLoader();
const glbCache = new Map<string, Promise<CachedGlb | null>>();

function loadGlbCached(url: string): Promise<CachedGlb | null> {
  const existing = glbCache.get(url);
  if (existing) return existing;

  const promise = gltfLoader
    .loadAsync(url)
    .then((gltf) => ({
      scene: gltf.scene,
      animations: gltf.animations ?? []
    }))
    .catch(() => null);

  glbCache.set(url, promise);
  return promise;
}


export function invalidateModelCache(key?: string): void {
  if (!key) {
    glbCache.clear();
    return;
  }
  glbCache.delete(key);
}

// Preload all character & weapon GLBs quietly at startup on browser
if (typeof window !== 'undefined') {
  Object.values(CHARACTER_GLB_PATHS).forEach((p) => {
    void loadGlbCached(p);
  });
  Object.values(WEAPON_GLB_PATHS).forEach((p) => {
    void loadGlbCached(p);
  });
}

// Shared PBR Materials for Fallback Weapons & Characters
const MAT_GUNMETAL = new THREE.MeshStandardMaterial({
  color: 0x24282f,
  roughness: 0.32,
  metalness: 0.88
});
const MAT_DARK_POLYMER = new THREE.MeshStandardMaterial({
  color: 0x16191e,
  roughness: 0.76,
  metalness: 0.12
});
const MAT_TAN_POLYMER = new THREE.MeshStandardMaterial({
  color: 0x8b7355,
  roughness: 0.68,
  metalness: 0.1
});
const MAT_OLIVE_POLYMER = new THREE.MeshStandardMaterial({
  color: 0x3b4a36,
  roughness: 0.7,
  metalness: 0.08
});
const MAT_CHROME_STEEL = new THREE.MeshStandardMaterial({
  color: 0xcbd5e1,
  roughness: 0.16,
  metalness: 0.95
});
const MAT_BRASS = new THREE.MeshStandardMaterial({
  color: 0xc89d47,
  roughness: 0.25,
  metalness: 0.9
});
const MAT_WALNUT_WOOD = new THREE.MeshStandardMaterial({
  color: 0x5c341d,
  roughness: 0.52,
  metalness: 0.05
});
const MAT_OPTIC_LENS = new THREE.MeshPhysicalMaterial({
  color: 0x1d4ed8,
  roughness: 0.06,
  metalness: 0.15,
  clearcoat: 1.0
});
const MAT_RED_DOT = new THREE.MeshBasicMaterial({
  color: 0xef4444
});

function createFallbackWeaponModel(weaponId: WeaponId): THREE.Group {
  const group = new THREE.Group();
  group.name = `fallback_weapon_${weaponId}`;

  if (weaponId === 'shotgun') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.26), MAT_GUNMETAL);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.022, -0.38);
    const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.48, 10), MAT_DARK_POLYMER);
    magTube.rotation.x = Math.PI / 2;
    magTube.position.set(0, -0.008, -0.34);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.055, 0.22), MAT_DARK_POLYMER);
    pump.position.set(0, -0.012, -0.28);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.085, 0.26), MAT_DARK_POLYMER);
    stock.position.set(0, -0.02, 0.24);
    stock.rotation.x = 0.08;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.055), MAT_DARK_POLYMER);
    grip.position.set(0, -0.075, 0.09);
    grip.rotation.x = 0.25;
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.018), MAT_RED_DOT);
    frontSight.position.set(0, 0.042, -0.63);
    group.add(receiver, barrel, magTube, pump, stock, grip, frontSight);
  } else if (weaponId === 'shotgun_auto') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.09, 0.3), MAT_GUNMETAL);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.34);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.06, 0.24), MAT_TAN_POLYMER);
    shroud.position.set(0, 0.012, -0.24);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 14), MAT_DARK_POLYMER);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -0.09, -0.08);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.08, 0.22), MAT_TAN_POLYMER);
    stock.position.set(0, -0.01, 0.24);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.052), MAT_DARK_POLYMER);
    grip.position.set(0, -0.078, 0.09);
    grip.rotation.x = 0.24;
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.06), MAT_GUNMETAL);
    optic.position.set(0, 0.062, -0.02);
    group.add(receiver, barrel, shroud, drum, stock, grip, optic);
  } else if (weaponId === 'smg') {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.34), MAT_GUNMETAL);
    upper.position.set(0, 0.01, -0.05);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.24), MAT_DARK_POLYMER);
    lower.position.set(0, -0.035, 0.0);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.16), MAT_DARK_POLYMER);
    shroud.position.set(0, 0.005, -0.24);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.17, 10), MAT_GUNMETAL);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.01, -0.38);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.045), MAT_DARK_POLYMER);
    mag.position.set(0, -0.11, -0.06);
    mag.rotation.x = -0.14;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.048), MAT_DARK_POLYMER);
    grip.position.set(0, -0.085, 0.06);
    grip.rotation.x = 0.22;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.07, 0.18), MAT_DARK_POLYMER);
    stock.position.set(0, -0.005, 0.2);
    const opticHousing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.06), MAT_GUNMETAL);
    opticHousing.position.set(0, 0.062, -0.02);
    const opticLens = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 10), MAT_OPTIC_LENS);
    opticLens.rotation.x = Math.PI / 2;
    opticLens.position.set(0, 0.062, -0.045);
    group.add(upper, lower, shroud, suppressor, mag, grip, stock, opticHousing, opticLens);
  } else if (weaponId === 'p90') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.11, 0.44), MAT_DARK_POLYMER);
    body.position.set(0, -0.01, 0.0);
    const topMag = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.034, 0.28), MAT_TAN_POLYMER);
    topMag.position.set(0, 0.056, -0.05);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.18, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.28);
    const opticBridge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.048, 0.08), MAT_GUNMETAL);
    opticBridge.position.set(0, 0.09, -0.14);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), MAT_RED_DOT);
    dot.position.set(0, 0.095, -0.14);
    group.add(body, topMag, barrel, opticBridge, dot);
  } else if (weaponId === 'assault_aug') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.48), MAT_OLIVE_POLYMER);
    chassis.position.set(0, -0.01, 0.04);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.28), MAT_GUNMETAL);
    receiver.position.set(0, 0.038, -0.04);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.034, -0.36);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8), MAT_GUNMETAL);
    flashHider.rotation.x = Math.PI / 2;
    flashHider.position.set(0, 0.034, -0.58);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.055), MAT_DARK_POLYMER);
    mag.position.set(0, -0.1, 0.15);
    mag.rotation.x = 0.12;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.048), MAT_OLIVE_POLYMER);
    grip.position.set(0, -0.085, -0.04);
    grip.rotation.x = 0.22;
    const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), MAT_DARK_POLYMER);
    foregrip.position.set(0, -0.065, -0.25);
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 10), MAT_GUNMETAL);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(0, 0.085, -0.03);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 10), MAT_OPTIC_LENS);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.085, -0.096);
    group.add(chassis, receiver, barrel, flashHider, mag, grip, foregrip, optic, lens);
  } else if (weaponId === 'assault_ak') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.075, 0.34), MAT_GUNMETAL);
    receiver.position.set(0, 0.005, -0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.48, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.4);
    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), MAT_WALNUT_WOOD);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, 0.038, -0.27);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.055, 0.22), MAT_WALNUT_WOOD);
    handguard.position.set(0, -0.005, -0.27);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.09, 0.26), MAT_WALNUT_WOOD);
    stock.position.set(0, -0.02, 0.25);
    stock.rotation.x = 0.08;
    const curvedMag1 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.058), MAT_DARK_POLYMER);
    curvedMag1.position.set(0, -0.085, -0.08);
    curvedMag1.rotation.x = -0.18;
    const curvedMag2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.054), MAT_DARK_POLYMER);
    curvedMag2.position.set(0, -0.17, -0.11);
    curvedMag2.rotation.x = -0.4;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.048), MAT_WALNUT_WOOD);
    grip.position.set(0, -0.08, 0.08);
    grip.rotation.x = 0.26;
    const railSight = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.065), MAT_GUNMETAL);
    railSight.position.set(0, 0.058, 0.0);
    group.add(receiver, barrel, gasTube, handguard, stock, curvedMag1, curvedMag2, grip, railSight);
  } else if (weaponId === 'sniper') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.075, 0.56), MAT_DARK_POLYMER);
    chassis.position.set(0, -0.01, 0.02);
    const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 10), MAT_GUNMETAL);
    receiver.rotation.x = Math.PI / 2;
    receiver.position.set(0, 0.028, -0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.68, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.48);
    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.07), MAT_GUNMETAL);
    muzzleBrake.position.set(0, 0.028, -0.83);
    const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 0.28, 12), MAT_GUNMETAL);
    scopeBody.rotation.x = Math.PI / 2;
    scopeBody.position.set(0, 0.082, -0.06);
    const scopeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.022, 0.07, 12), MAT_GUNMETAL);
    scopeFront.rotation.x = Math.PI / 2;
    scopeFront.position.set(0, 0.082, -0.21);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), MAT_OPTIC_LENS);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.082, -0.242);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, 0.08), MAT_GUNMETAL);
    mag.position.set(0, -0.07, -0.06);
    const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 8), MAT_CHROME_STEEL);
    boltHandle.rotation.z = Math.PI / 2.6;
    boltHandle.position.set(0.03, 0.025, 0.05);
    group.add(chassis, receiver, barrel, muzzleBrake, scopeBody, scopeFront, scopeLens, mag, boltHandle);
  } else if (weaponId === 'sniper_semi') {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.08, 0.52), MAT_TAN_POLYMER);
    upper.position.set(0, 0.01, -0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.54, 10), MAT_GUNMETAL);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.52);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 10), MAT_GUNMETAL);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.018, -0.82);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.24), MAT_TAN_POLYMER);
    stock.position.set(0, -0.01, 0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.07), MAT_DARK_POLYMER);
    mag.position.set(0, -0.08, -0.06);
    const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.26, 12), MAT_GUNMETAL);
    scopeBody.rotation.x = Math.PI / 2;
    scopeBody.position.set(0, 0.08, -0.06);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.01, 10), MAT_OPTIC_LENS);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.08, -0.195);
    group.add(upper, barrel, suppressor, stock, mag, scopeBody, scopeLens);
  } else if (weaponId === 'bomb') {
    // Compact frag / C4 style grenade
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), MAT_DARK_POLYMER);
    body.scale.set(1, 1.15, 1);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 8, 20), MAT_GUNMETAL);
    band.rotation.x = Math.PI / 2;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.006), MAT_GUNMETAL);
    lever.position.set(0.035, 0.03, 0);
    lever.rotation.z = -0.35;
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), MAT_BRASS);
    pin.position.set(0.02, 0.055, 0.01);
    pin.rotation.y = 0.4;
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), MAT_RED_DOT);
    light.position.set(0, 0.06, 0.02);
    group.add(body, band, lever, pin, light);
  } else {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.018, -0.14);
    bladeShape.quadraticCurveTo(0.045, -0.28, 0.006, -0.41);
    bladeShape.quadraticCurveTo(-0.025, -0.31, -0.022, -0.16);
    bladeShape.lineTo(-0.018, 0);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, MAT_CHROME_STEEL);
    blade.rotation.x = Math.PI / 2;
    blade.rotation.z = Math.PI / 2;
    blade.position.set(0, 0.06, -0.21);

    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.024, 10), MAT_BRASS);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(0, 0.01, -0.01);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.14, 10), MAT_WALNUT_WOOD);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0, 0.07);

    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.015, 0.02, 10), MAT_BRASS);
    pommel.rotation.x = Math.PI / 2;
    pommel.position.set(0, 0, 0.145);

    group.add(blade, bolster, grip, pommel);
  }

  return group;
}

/**
 * Loads the external .glb weapon model from public/assets/models/weapon_*.glb
 * with instant procedural fallback while loading and smart scaling for custom user models.
 */
export function createWeaponModel(weaponId: WeaponId): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = `weapon_${weaponId}`;
  wrapper.userData.disposed = false;

  const fallback = createFallbackWeaponModel(weaponId);
  wrapper.add(fallback);

  const glbUrl = resolveWeaponModelUrl(weaponId);
  void loadGlbCached(glbUrl).then((cached) => {
    if (!cached || wrapper.userData.disposed) return;

    const cloned = SkeletonUtils.clone(cached.scene) as THREE.Group;
    // Normalize only if user replaced with an oversized/tiny third-party .glb
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 2.2 || (maxDim > 0 && maxDim < 0.08)) {
      const targetLen = weaponId === 'kukri' ? 0.42 : weaponId === 'bomb' ? 0.28 : 0.72;
      const s = targetLen / maxDim;
      cloned.scale.multiplyScalar(s);
      const center = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
      cloned.position.sub(center);
    }

    wrapper.remove(fallback);
    wrapper.add(cloned);
  });

  return wrapper;
}

export interface OperatorRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  muzzleFlash: THREE.Mesh;
  currentWeapon: WeaponId;
  setWeapon: (w: WeaponId) => void;
  setTeam: (t: TeamId) => void;
  triggerFireAnim: () => void;
  updateAnimation: (
    dt: number,
    time: number,
    isMoving: boolean,
    isSprinting: boolean,
    isCrouching: boolean,
    pitch: number,
    alive: boolean
  ) => void;
}

/**
 * Builds an articulated 3D Tactical Operator grounded at y = 0.
 * Automatically loads public/assets/models/character_alpha.glb or character_bravo.glb
 * (supports both standard named-limb GLBs and arbitrary user-imported Blender/Mixamo GLBs).
 */
export function createOperatorModel(initialTeam: TeamId, initialWeapon: WeaponId): OperatorRig {
  const root = new THREE.Group();

  const matUniform = new THREE.MeshStandardMaterial({
    color: initialTeam === 'left' ? 0x2a3b4e : 0x52312d,
    roughness: 0.85,
    metalness: 0.05
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: initialTeam === 'left' ? 0x18222d : 0x2d1a19,
    roughness: 0.72,
    metalness: 0.12
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: initialTeam === 'left' ? 0x3b82f6 : 0xef4444,
    roughness: 0.45,
    metalness: 0.25
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xb98a6b,
    roughness: 0.78,
    metalness: 0.02
  });
  const matHelmet = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    roughness: 0.55,
    metalness: 0.22
  });
  const matVisor = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.3,
    clearcoat: 1.0
  });
  const matBoots = new THREE.MeshStandardMaterial({
    color: 0x141416,
    roughness: 0.82,
    metalness: 0.08
  });

  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 4, 8), matUniform);
    thigh.position.y = -0.2;
    const kneepad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.08), matBoots);
    kneepad.position.set(0, -0.4, -0.05);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 8), matUniform);
    shin.position.y = -0.58;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.23), matBoots);
    boot.position.set(0, -0.79, -0.04);
    leg.add(thigh, kneepad, shin, boot);
    return leg;
  };

  const fallbackHolder = new THREE.Group();
  root.add(fallbackHolder);

  const fallbackLeftLeg = makeLeg(-1);
  const fallbackRightLeg = makeLeg(1);
  fallbackHolder.add(fallbackLeftLeg, fallbackRightLeg);

  const fallbackTorso = new THREE.Group();
  fallbackTorso.position.set(0, 0.86, 0);
  fallbackHolder.add(fallbackTorso);

  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.22), matUniform);
  torsoMesh.position.y = 0.27;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.4, 0.25), matVest);
  vest.position.y = 0.29;
  const chestPouch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), matVest);
  chestPouch.position.set(0, 0.23, -0.14);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.24), matBoots);
  belt.position.y = 0.04;
  const teamPatchL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.07), matAccent);
  teamPatchL.position.set(-0.22, 0.42, 0);
  const teamPatchR = teamPatchL.clone();
  teamPatchR.position.x = 0.22;
  fallbackTorso.add(torsoMesh, vest, chestPouch, belt, teamPatchL, teamPatchR);

  const fallbackHead = new THREE.Group();
  fallbackHead.position.set(0, 0.55, 0);
  fallbackTorso.add(fallbackHead);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 8), matSkin);
  neck.position.y = 0.04;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), matSkin);
  head.position.y = 0.16;
  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.127, 0.12, 0.11, 10), matVest);
  mask.position.y = 0.12;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHelmet
  );
  helmet.position.y = 0.18;
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.065, 0.1), matVisor);
  goggles.position.set(0, 0.19, -0.095);
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), matAccent);
  nvgMount.position.set(0, 0.27, -0.135);
  fallbackHead.add(neck, head, mask, helmet, goggles, nvgMount);

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.25, 0.46, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), matUniform);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.25, 8), matUniform);
    upper.position.set(0, -0.13, 0);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.24, 8), matUniform);
    forearm.position.set(0, -0.25, -0.11);
    forearm.rotation.x = Math.PI / 2.5;
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.09), matBoots);
    glove.position.set(0, -0.29, -0.23);
    arm.add(shoulder, upper, forearm, glove);
    return arm;
  };

  const fallbackLeftArm = makeArm(-1);
  const fallbackRightArm = makeArm(1);
  fallbackTorso.add(fallbackLeftArm, fallbackRightArm);

  const fallbackWeaponMount = new THREE.Group();
  fallbackWeaponMount.position.set(0.13, 0.22, -0.28);
  fallbackTorso.add(fallbackWeaponMount);

  let activeTorso: THREE.Object3D = fallbackTorso;
  let activeHead: THREE.Object3D = fallbackHead;
  let activeLeftArm: THREE.Object3D = fallbackLeftArm;
  let activeRightArm: THREE.Object3D = fallbackRightArm;
  let activeLeftLeg: THREE.Object3D = fallbackLeftLeg;
  let activeRightLeg: THREE.Object3D = fallbackRightLeg;
  let activeWeaponMount: THREE.Group = fallbackWeaponMount;
  let hasNamedLimbs = true;

  let customGlbHolder: THREE.Group | null = null;
  let customMixer: THREE.AnimationMixer | null = null;
  let currentTeam: TeamId = initialTeam;
  let teamLoadSeq = 0;

  let currentWeaponMesh = createWeaponModel(initialWeapon);
  activeWeaponMount.add(currentWeaponMesh);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0
  });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), flashMat);
  muzzleFlash.position.set(0, 0.02, -0.65);
  activeWeaponMount.add(muzzleFlash);

  let fireAnim = 0;

  const applyTeamGlb = (teamToLoad: TeamId) => {
    const seq = ++teamLoadSeq;
    const glbUrl = resolveCharacterModelUrl(teamToLoad);

    void loadGlbCached(glbUrl).then((cached) => {
      if (!cached || seq !== teamLoadSeq) return;

      if (customGlbHolder) {
        root.remove(customGlbHolder);
        customGlbHolder = null;
      }
      if (customMixer) {
        customMixer.stopAllAction();
        customMixer = null;
      }

      const cloned = SkeletonUtils.clone(cached.scene) as THREE.Group;
      const gTorso = cloned.getObjectByName('torsoGroup');
      const gHead = cloned.getObjectByName('headGroup');
      const gLArm = cloned.getObjectByName('leftArm');
      const gRArm = cloned.getObjectByName('rightArm');
      const gLLeg = cloned.getObjectByName('leftLeg');
      const gRLeg = cloned.getObjectByName('rightLeg');
      const gWep = cloned.getObjectByName('weaponMount');

      fallbackHolder.visible = false;
      customGlbHolder = new THREE.Group();
      customGlbHolder.add(cloned);
      root.add(customGlbHolder);

      if (gTorso && gHead && gLArm && gRArm && gLLeg && gRLeg && gWep instanceof THREE.Group) {
        // Standard articulated GLB matching Manor Breach rig
        hasNamedLimbs = true;
        activeTorso = gTorso;
        activeHead = gHead;
        activeLeftArm = gLArm;
        activeRightArm = gRArm;
        activeLeftLeg = gLLeg;
        activeRightLeg = gRLeg;
        activeWeaponMount = gWep;
      } else {
        // Arbitrary custom character .glb dropped in by user
        hasNamedLimbs = false;
        const box = new THREE.Box3().setFromObject(cloned);
        const size = box.getSize(new THREE.Vector3());
        if (size.y > 0.05) {
          const scale = 1.72 / size.y;
          cloned.scale.multiplyScalar(scale);
          const scaledBox = new THREE.Box3().setFromObject(cloned);
          const center = scaledBox.getCenter(new THREE.Vector3());
          cloned.position.x -= center.x;
          cloned.position.z -= center.z;
          cloned.position.y -= scaledBox.min.y;
        }

        if (cached.animations.length > 0) {
          customMixer = new THREE.AnimationMixer(cloned);
          const action = customMixer.clipAction(cached.animations[0]);
          action.play();
        }

        const syntheticMount = new THREE.Group();
        syntheticMount.position.set(0.16, 1.15, -0.32);
        customGlbHolder.add(syntheticMount);
        activeWeaponMount = syntheticMount;
      }

      // Move active weapon & muzzle flash onto new mount
      activeWeaponMount.add(currentWeaponMesh);
      activeWeaponMount.add(muzzleFlash);
    });
  };

  applyTeamGlb(initialTeam);

  const rig: OperatorRig = {
    root,
    torsoGroup: fallbackTorso,
    headGroup: fallbackHead,
    leftArm: fallbackLeftArm,
    rightArm: fallbackRightArm,
    leftLeg: fallbackLeftLeg,
    rightLeg: fallbackRightLeg,
    weaponMount: fallbackWeaponMount,
    muzzleFlash,
    currentWeapon: initialWeapon,
    setWeapon: (w: WeaponId) => {
      if (rig.currentWeapon === w) return;
      rig.currentWeapon = w;
      currentWeaponMesh.userData.disposed = true;
      activeWeaponMount.remove(currentWeaponMesh);
      currentWeaponMesh = createWeaponModel(w);
      activeWeaponMount.add(currentWeaponMesh);
    },
    setTeam: (t: TeamId) => {
      matUniform.color.setHex(t === 'left' ? 0x2a3b4e : 0x52312d);
      matVest.color.setHex(t === 'left' ? 0x18222d : 0x2d1a19);
      matAccent.color.setHex(t === 'left' ? 0x3b82f6 : 0xef4444);
      if (t !== currentTeam) {
        currentTeam = t;
        applyTeamGlb(t);
      }
    },
    triggerFireAnim: () => {
      fireAnim = 1.0;
    },
    updateAnimation: (dt, time, isMoving, isSprinting, isCrouching, pitch, alive) => {
      if (customMixer) {
        customMixer.update(isMoving ? (isSprinting ? dt * 1.4 : dt) : dt * 0.45);
      }

      if (!alive) {
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -Math.PI / 2, 10, dt);
        root.position.y = THREE.MathUtils.damp(root.position.y, 0.16, 10, dt);
        return;
      }
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);

      fireAnim = THREE.MathUtils.damp(fireAnim, 0, 14, dt);

      if (hasNamedLimbs) {
        const targetTorsoY = isCrouching ? 0.56 : 0.86;
        activeTorso.position.y = THREE.MathUtils.damp(activeTorso.position.y, targetTorsoY, 12, dt);

        activeHead.rotation.x = THREE.MathUtils.clamp(pitch * 0.65, -0.7, 0.7);
        activeHead.rotation.y = isMoving ? 0 : Math.sin(time * 0.9) * 0.08;

        if (isMoving) {
          const speed = isSprinting ? 13 : 9;
          const swing = Math.sin(time * speed) * (isSprinting ? 0.72 : 0.48);
          activeLeftLeg.rotation.x = swing;
          activeRightLeg.rotation.x = -swing;
          activeTorso.position.y += Math.abs(Math.cos(time * speed)) * 0.038;
          activeTorso.rotation.x = THREE.MathUtils.damp(
            activeTorso.rotation.x,
            isSprinting ? -0.14 : -0.04,
            10,
            dt
          );
          activeTorso.rotation.y = Math.sin(time * speed) * 0.06;
        } else {
          activeLeftLeg.rotation.x = THREE.MathUtils.damp(activeLeftLeg.rotation.x, 0, 10, dt);
          activeRightLeg.rotation.x = THREE.MathUtils.damp(activeRightLeg.rotation.x, 0, 10, dt);
          activeTorso.rotation.x = THREE.MathUtils.damp(activeTorso.rotation.x, 0, 10, dt);
          activeTorso.rotation.y = Math.sin(time * 0.8) * 0.04;
          activeTorso.position.y += Math.sin(time * 2.1) * 0.01;
        }

        if (rig.currentWeapon === 'kukri') {
          const slashOffset = fireAnim * 1.1;
          activeRightArm.rotation.set(0.35 + slashOffset, -0.2 - fireAnim * 0.6, 0);
          activeLeftArm.rotation.set(-0.2, 0.25, 0);
          activeWeaponMount.position.set(0.24, 0.24 + fireAnim * 0.08, -0.25 - fireAnim * 0.14);
          activeWeaponMount.rotation.set(
            THREE.MathUtils.clamp(pitch * 0.8, -0.8, 0.8) - slashOffset,
            0,
            fireAnim * 0.85
          );
        } else {
          const recoil = fireAnim * 0.14;
          activeRightArm.rotation.set(0.42 + pitch * 0.4 + recoil, 0.18, 0);
          activeLeftArm.rotation.set(0.5 + pitch * 0.4 + recoil * 0.8, -0.45, 0);
          activeWeaponMount.position.set(0.11, 0.25 + recoil * 0.1, -0.28 + fireAnim * 0.06);
          activeWeaponMount.rotation.set(THREE.MathUtils.clamp(pitch * 0.8, -0.8, 0.8) + recoil, 0, 0);
        }
      } else if (customGlbHolder) {
        // Gentle motion for arbitrary custom GLBs without standard bone names
        const targetScaleY = isCrouching ? 0.72 : 1.0;
        customGlbHolder.scale.y = THREE.MathUtils.damp(customGlbHolder.scale.y, targetScaleY, 10, dt);
        customGlbHolder.position.y = isMoving ? Math.abs(Math.sin(time * (isSprinting ? 12 : 8))) * 0.05 : 0;
        activeWeaponMount.position.y = isCrouching ? 0.82 : 1.15;
        activeWeaponMount.rotation.x = THREE.MathUtils.clamp(pitch * 0.75, -0.7, 0.7) + fireAnim * 0.15;
      }

      const fm = muzzleFlash.material as THREE.MeshBasicMaterial;
      if (fm.opacity > 0) {
        fm.opacity = Math.max(0, fm.opacity - dt * 16);
      }
    }
  };

  return rig;
}

/**
 * Creates an animated First-Person Viewmodel Rig (gloved arms + .glb weapon + muzzle flash).
 */
export function createFirstPersonRig(initialWeapon: WeaponId) {
  const root = new THREE.Group();

  const matSleeve = new THREE.MeshStandardMaterial({
    color: 0x26313d,
    roughness: 0.85,
    metalness: 0.05
  });
  const matGlove = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.72,
    metalness: 0.15
  });

  const rightArm = new THREE.Group();
  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.34, 8), matSleeve);
  rForearm.rotation.x = Math.PI / 2;
  rForearm.position.set(0.17, -0.18, -0.14);
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.09), matGlove);
  rHand.position.set(0.15, -0.15, -0.3);
  rightArm.add(rForearm, rHand);

  const leftArm = new THREE.Group();
  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.36, 8), matSleeve);
  lForearm.rotation.x = Math.PI / 2;
  lForearm.rotation.z = -0.35;
  lForearm.position.set(-0.08, -0.19, -0.26);
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.085), matGlove);
  lHand.position.set(0.06, -0.14, -0.44);
  leftArm.add(lForearm, lHand);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.17, -0.13, -0.42);
  let weaponMesh = createWeaponModel(initialWeapon);
  weaponPivot.add(weaponMesh);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffbe0b,
    transparent: true,
    opacity: 0
  });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), flashMat);
  muzzleFlash.position.set(0, 0.025, -0.78);
  weaponPivot.add(muzzleFlash);

  root.add(rightArm, leftArm, weaponPivot);

  return {
    root,
    leftArm,
    rightArm,
    weaponPivot,
    muzzleFlash,
    setWeapon: (w: WeaponId) => {
      weaponMesh.userData.disposed = true;
      weaponPivot.remove(weaponMesh);
      weaponMesh = createWeaponModel(w);
      weaponPivot.add(weaponMesh);
      if (w === 'kukri') {
        leftArm.visible = false;
        weaponPivot.position.set(0.24, -0.28, -0.38);
      } else if (w === 'bomb') {
        leftArm.visible = true;
        weaponPivot.position.set(0.2, -0.22, -0.35);
      } else {
        leftArm.visible = true;
        weaponPivot.position.set(0.17, -0.24, -0.42);
      }
    }
  };
}
