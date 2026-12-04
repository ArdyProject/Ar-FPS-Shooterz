import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMapDef, type MaterialTag } from '../shared/mapData';
import type { MapId } from '../shared/types';
import { createMansionMaterials } from './textures';

export interface PracticeTargetHandle {
  id: string;
  group: THREE.Group;
  hitTimer: number;
  x: number;
  y: number;
  z: number;
}

export interface BuiltMansionMap {
  root: THREE.Group;
  practiceTargets: PracticeTargetHandle[];
  dispose: () => void;
}

/**
 * Builds any selected map (Manor Labirin, Burning Hall, or Crackdown)
 * using merged BufferGeometries grouped by material for guaranteed 60fps.
 */
export function buildMansionMap(
  maxAnisotropy: number,
  enableShadows: boolean,
  mapId: MapId = 'mansion'
): BuiltMansionMap {
  const def = getMapDef(mapId);
  const root = new THREE.Group();
  const mats = createMansionMaterials(maxAnisotropy);
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];

  const mapWidth = def.bounds.maxX - def.bounds.minX + 1.0;
  const mapDepth = def.bounds.maxZ - def.bounds.minZ + 1.0;

  // 1. Floor
  const floorGeo = new THREE.PlaneGeometry(mapWidth, mapDepth);
  floorGeo.rotateX(-Math.PI / 2);
  geometriesToDispose.push(floorGeo);
  const floorMat =
    def.theme === 'burning_hall'
      ? mats.floorConcreteHall
      : def.theme === 'crackdown'
        ? mats.floorUrbanAsphalt
        : mats.floorWood;
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = enableShadows;
  root.add(floorMesh);

  // 2. Ceiling
  const ceilGeo = new THREE.PlaneGeometry(mapWidth, mapDepth);
  ceilGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(ceilGeo);
  const ceilMat = def.theme === 'wood' ? mats.ceilingPlaster : mats.ceilingIndustrial;
  const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
  ceilMesh.position.y = def.bounds.ceilingY;
  root.add(ceilMesh);

  // 3. Rugs (for Mansion)
  if (def.rugs.length > 0) {
    const rugGeos: THREE.BufferGeometry[] = [];
    for (const r of def.rugs) {
      const g = new THREE.PlaneGeometry(r.w, r.d);
      g.rotateX(-Math.PI / 2);
      g.translate(r.x, 0.02, r.z);
      rugGeos.push(g);
    }
    const mergedRugs = mergeGeometries(rugGeos);
    rugGeos.forEach((g) => g.dispose());
    if (mergedRugs) {
      geometriesToDispose.push(mergedRugs);
      const rugMesh = new THREE.Mesh(mergedRugs, mats.rugCarpet);
      rugMesh.receiveShadow = enableShadows;
      root.add(rugMesh);
    }
  }

  // 4. Burning Hall Ember Glow Strips on center floor (visual signature without heavy particle systems)
  if (def.theme === 'burning_hall') {
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
    extraMaterials.push(emberMat);
    const emberGeos: THREE.BufferGeometry[] = [];
    const spots = [
      [-11, -7.5],
      [11, 7.5],
      [-6.5, 8.2],
      [6.5, -8.2],
      [0, -10.5],
      [0, 10.5]
    ];
    for (const [ex, ez] of spots) {
      const ring = new THREE.RingGeometry(0.35, 0.75, 14);
      ring.rotateX(-Math.PI / 2);
      ring.translate(ex, 0.03, ez);
      emberGeos.push(ring);
    }
    const mergedEmbers = mergeGeometries(emberGeos);
    emberGeos.forEach((g) => g.dispose());
    if (mergedEmbers) {
      geometriesToDispose.push(mergedEmbers);
      root.add(new THREE.Mesh(mergedEmbers, emberMat));
    }
  }

  // 5. Group & Merge all MAP_BOXES by MaterialTag
  const buckets = new Map<MaterialTag, THREE.BufferGeometry[]>();
  for (const box of def.boxes) {
    const g = new THREE.BoxGeometry(box.w, box.h, box.d);
    g.translate(box.x, box.y, box.z);
    const arr = buckets.get(box.material);
    if (arr) arr.push(g);
    else buckets.set(box.material, [g]);
  }

  for (const [tag, geos] of buckets.entries()) {
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    geometriesToDispose.push(merged);
    const mesh = new THREE.Mesh(merged, mats.byTag[tag]);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
  }

  // 6. Ceiling Light Fixtures + 3 Lightweight PointLights
  const fixtureMat = new THREE.MeshStandardMaterial({
    color: 0x2a241f,
    roughness: 0.45,
    metalness: 0.5
  });
  const bulbMat = new THREE.MeshBasicMaterial({
    color: def.theme === 'burning_hall' ? 0xffb36b : 0xfff3d6
  });
  extraMaterials.push(fixtureMat, bulbMat);

  const fixtureGeos: THREE.BufferGeometry[] = [];
  const bulbGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < def.lights.length; i++) {
    const cl = def.lights[i];
    const stem = new THREE.CylinderGeometry(0.06, 0.28, 0.25, 8);
    stem.translate(cl.x, def.bounds.ceilingY - 0.125, cl.z);
    fixtureGeos.push(stem);

    const bulb = new THREE.SphereGeometry(0.14, 8, 6);
    bulb.translate(cl.x, def.bounds.ceilingY - 0.26, cl.z);
    bulbGeos.push(bulb);

    if (i === 0 || i === 3 || i === 4) {
      const light = new THREE.PointLight(cl.color, cl.intensity * 1.15, cl.distance * 1.35, 1.3);
      light.position.set(cl.x, cl.y, cl.z);
      root.add(light);
    }
  }

  const mergedFixtures = mergeGeometries(fixtureGeos);
  const mergedBulbs = mergeGeometries(bulbGeos);
  fixtureGeos.forEach((g) => g.dispose());
  bulbGeos.forEach((g) => g.dispose());
  if (mergedFixtures) {
    geometriesToDispose.push(mergedFixtures);
    root.add(new THREE.Mesh(mergedFixtures, fixtureMat));
  }
  if (mergedBulbs) {
    geometriesToDispose.push(mergedBulbs);
    root.add(new THREE.Mesh(mergedBulbs, bulbMat));
  }

  // 7. Practice Target Boards
  const targetStandMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.5,
    metalness: 0.7
  });
  const targetFaceMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.75,
    metalness: 0.05
  });
  const targetBullMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.65,
    metalness: 0.05
  });
  extraMaterials.push(targetStandMat, targetFaceMat, targetBullMat);

  const practiceTargets: PracticeTargetHandle[] = [];
  for (const pt of def.practiceTargets) {
    const tGroup = new THREE.Group();
    tGroup.position.set(pt.x, pt.y, pt.z);
    tGroup.rotation.y = pt.rotY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.45), targetStandMat);
    base.position.y = 0.04;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.15, 8), targetStandMat);
    pole.position.y = 0.6;

    const boardPivot = new THREE.Group();
    boardPivot.position.y = 1.25;

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.76, 0.06), targetFaceMat);
    const ringOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16), targetBullMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.02;
    const ringInner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.075, 16), targetFaceMat);
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = 0.02;
    const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), targetBullMat);
    bull.rotation.x = Math.PI / 2;
    bull.position.y = 0.02;

    boardPivot.add(board, ringOuter, ringInner, bull);
    tGroup.add(base, pole, boardPivot);
    root.add(tGroup);

    practiceTargets.push({
      id: pt.id,
      group: boardPivot,
      hitTimer: 0,
      x: pt.x,
      y: pt.y,
      z: pt.z
    });
  }

  return {
    root,
    practiceTargets,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      mats.dispose();
    }
  };
}
