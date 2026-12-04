import * as THREE from 'three';
import type { MaterialTag } from '../shared/mapData';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(2, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface MansionMaterials {
  floorWood: THREE.MeshStandardMaterial;
  floorConcreteHall: THREE.MeshStandardMaterial;
  floorUrbanAsphalt: THREE.MeshStandardMaterial;
  ceilingPlaster: THREE.MeshStandardMaterial;
  ceilingIndustrial: THREE.MeshStandardMaterial;
  rugCarpet: THREE.MeshStandardMaterial;
  byTag: Record<MaterialTag, THREE.MeshStandardMaterial>;
  dispose: () => void;
}

export function createMansionMaterials(maxAnisotropy = 4): MansionMaterials {
  const textures: THREE.Texture[] = [];

  // 1. Hardwood Oak Floorboards (Mansion)
  const [floorCanvas, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#4e3524';
  fctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 64;
    for (let col = -1; col < 3; col++) {
      const x = col * 128 + offset;
      const shade = 0.86 + ((row * 7 + col * 13) & 7) * 0.035;
      const r = Math.round(92 * shade);
      const g = Math.round(62 * shade);
      const b = Math.round(41 * shade);
      fctx.fillStyle = `rgb(${r},${g},${b})`;
      fctx.fillRect(x + 1, y + 1, 126, plankH - 2);
    }
  }
  const floorTex = finalizeTexture(floorCanvas, 12, 10, maxAnisotropy, true);
  textures.push(floorTex);

  // 2. Scorched Concrete Hall Floor (Burning Hall)
  const [bhFloorCanvas, bhfCtx] = makeCanvas(256, 256);
  bhfCtx.fillStyle = '#332d2a';
  bhfCtx.fillRect(0, 0, 256, 256);
  bhfCtx.strokeStyle = '#201c1a';
  bhfCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    bhfCtx.beginPath();
    bhfCtx.moveTo(i, 0);
    bhfCtx.lineTo(i, 256);
    bhfCtx.stroke();
    bhfCtx.beginPath();
    bhfCtx.moveTo(0, i);
    bhfCtx.lineTo(256, i);
    bhfCtx.stroke();
  }
  bhfCtx.fillStyle = 'rgba(255, 95, 30, 0.08)';
  bhfCtx.fillRect(20, 20, 90, 90);
  const bhFloorTex = finalizeTexture(bhFloorCanvas, 10, 8, maxAnisotropy, true);
  textures.push(bhFloorTex);

  // 3. Urban Asphalt / Concrete Slab Floor (Crackdown)
  const [cdFloorCanvas, cdfCtx] = makeCanvas(256, 256);
  cdfCtx.fillStyle = '#3d4249';
  cdfCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    cdfCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    cdfCtx.fillRect(x, y, 2, 2);
  }
  cdfCtx.strokeStyle = '#2a2e33';
  cdfCtx.lineWidth = 2;
  cdfCtx.strokeRect(1, 1, 254, 254);
  const cdFloorTex = finalizeTexture(cdFloorCanvas, 10, 9, maxAnisotropy, true);
  textures.push(cdFloorTex);

  // 4. Mansion Plaster + Wainscot Walls
  const [plasterCanvas, pctx] = makeCanvas(256, 256);
  pctx.fillStyle = '#c8c0b4';
  pctx.fillRect(0, 0, 256, 256);
  pctx.fillStyle = '#3b2b22';
  pctx.fillRect(0, 178, 256, 78);
  pctx.fillStyle = '#533d31';
  pctx.fillRect(0, 175, 256, 5);
  const plasterTex = finalizeTexture(plasterCanvas, 2, 1, maxAnisotropy, true);
  textures.push(plasterTex);

  // 5. Mahogany Wall Wood Paneling
  const [woodWallCanvas, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#472c1e';
  wctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    wctx.fillStyle = x % 64 === 0 ? '#503223' : '#442a1d';
    wctx.fillRect(x + 1, 0, 30, 256);
  }
  const woodWallTex = finalizeTexture(woodWallCanvas, 2, 1, maxAnisotropy, true);
  textures.push(woodWallTex);

  // 6. Exterior Brick Wall
  const [brickCanvas, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#332f2e';
  bctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * 16;
    for (let c = -1; c < 9; c++) {
      const shade = 0.8 + ((r * 5 + c * 11) % 5) * 0.08;
      bctx.fillStyle = `rgb(${Math.round(108 * shade)}, ${Math.round(58 * shade)}, ${Math.round(48 * shade)})`;
      bctx.fillRect(c * 32 + off + 2, r * 16 + 2, 28, 12);
    }
  }
  const brickTex = finalizeTexture(brickCanvas, 4, 2, maxAnisotropy, true);
  textures.push(brickTex);

  // 7. Charred Industrial Brick (Burning Hall)
  const [charredCanvas, chCtx] = makeCanvas(256, 256);
  chCtx.fillStyle = '#241b19';
  chCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * 16;
    for (let c = -1; c < 9; c++) {
      const glow = r > 11 ? 1.15 : 0.78;
      chCtx.fillStyle = `rgb(${Math.round(78 * glow)}, ${Math.round(38 * glow)}, ${Math.round(30 * glow)})`;
      chCtx.fillRect(c * 32 + off + 2, r * 16 + 2, 28, 12);
    }
  }
  const charredTex = finalizeTexture(charredCanvas, 4, 2, maxAnisotropy, true);
  textures.push(charredTex);

  // 8. Veined Marble
  const [marbleCanvas, mctx] = makeCanvas(256, 256);
  mctx.fillStyle = '#dbd7d0';
  mctx.fillRect(0, 0, 256, 256);
  mctx.strokeStyle = 'rgba(110, 108, 104, 0.25)';
  mctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    mctx.beginPath();
    mctx.moveTo((i * 43) % 256, 0);
    mctx.lineTo(((i * 71) % 256), 256);
    mctx.stroke();
  }
  const marbleTex = finalizeTexture(marbleCanvas, 1, 1, maxAnisotropy, true);
  textures.push(marbleTex);

  // 9. Tactical Wooden Crate
  const [crateCanvas, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#755638';
  cctx.fillRect(0, 0, 128, 128);
  cctx.strokeStyle = '#47311d';
  cctx.lineWidth = 8;
  cctx.strokeRect(4, 4, 120, 120);
  cctx.beginPath();
  cctx.moveTo(8, 8);
  cctx.lineTo(120, 120);
  cctx.stroke();
  const crateTex = finalizeTexture(crateCanvas, 1, 1, maxAnisotropy, true);
  textures.push(crateTex);

  // 10. Military Olive Crate (Crackdown)
  const [milCanvas, milCtx] = makeCanvas(128, 128);
  milCtx.fillStyle = '#46543d';
  milCtx.fillRect(0, 0, 128, 128);
  milCtx.strokeStyle = '#283222';
  milCtx.lineWidth = 8;
  milCtx.strokeRect(4, 4, 120, 120);
  milCtx.fillStyle = '#d9b44a';
  milCtx.fillRect(24, 58, 80, 12);
  const milTex = finalizeTexture(milCanvas, 1, 1, maxAnisotropy, true);
  textures.push(milTex);

  // 11. Steel Shipping Container
  const [contCanvas, contCtx] = makeCanvas(128, 128);
  contCtx.fillStyle = '#3b4f66';
  contCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) {
    contCtx.fillStyle = x % 32 === 0 ? '#465d78' : '#2e3e52';
    contCtx.fillRect(x, 0, 10, 128);
  }
  const contTex = finalizeTexture(contCanvas, 2, 1, maxAnisotropy, true);
  textures.push(contTex);

  // 12. Hazard Yellow/Black Industrial Pillar
  const [hazCanvas, hazCtx] = makeCanvas(128, 128);
  hazCtx.fillStyle = '#33363d';
  hazCtx.fillRect(0, 0, 128, 128);
  hazCtx.fillStyle = '#eab308';
  hazCtx.fillRect(0, 96, 128, 18);
  hazCtx.fillStyle = '#18181b';
  for (let x = 0; x < 128; x += 24) {
    hazCtx.fillRect(x, 96, 12, 18);
  }
  const hazTex = finalizeTexture(hazCanvas, 1, 1, maxAnisotropy, true);
  textures.push(hazTex);

  // 13. Cinder Block / Concrete Wall
  const [concCanvas, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#7b8087';
  concCtx.fillRect(0, 0, 256, 256);
  concCtx.strokeStyle = '#5c6168';
  concCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    concCtx.beginPath();
    concCtx.moveTo(0, y);
    concCtx.lineTo(256, y);
    concCtx.stroke();
  }
  const concTex = finalizeTexture(concCanvas, 2, 1, maxAnisotropy, true);
  textures.push(concTex);

  // 14. Woven Persian Hallway Rug
  const [rugCanvas, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#6b2226';
  rctx.fillRect(0, 0, 256, 256);
  rctx.strokeStyle = '#b48a4e';
  rctx.lineWidth = 10;
  rctx.strokeRect(12, 12, 232, 232);
  rctx.fillStyle = '#4b171b';
  rctx.fillRect(70, 70, 116, 116);
  const rugTex = finalizeTexture(rugCanvas, 1, 1, maxAnisotropy, true);
  textures.push(rugTex);

  const floorWood = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.58, metalness: 0.05 });
  const floorConcreteHall = new THREE.MeshStandardMaterial({ map: bhFloorTex, roughness: 0.78, metalness: 0.08 });
  const floorUrbanAsphalt = new THREE.MeshStandardMaterial({ map: cdFloorTex, roughness: 0.85, metalness: 0.04 });
  const ceilingPlaster = new THREE.MeshStandardMaterial({ color: 0xd8d3ca, roughness: 0.9, metalness: 0.0 });
  const ceilingIndustrial = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.82, metalness: 0.25 });
  const rugCarpet = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94, metalness: 0.0 });

  const byTag: Record<MaterialTag, THREE.MeshStandardMaterial> = {
    wall_plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.85, metalness: 0.02 }),
    wall_wood: new THREE.MeshStandardMaterial({ map: woodWallTex, roughness: 0.65, metalness: 0.06 }),
    wall_brick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9, metalness: 0.02 }),
    pillar_marble: new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.28, metalness: 0.08 }),
    wood_furniture: new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.45, metalness: 0.06 }),
    crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.78, metalness: 0.04 }),
    sofa_fabric: new THREE.MeshStandardMaterial({ color: 0x2e3b46, roughness: 0.92, metalness: 0.0 }),
    kitchen_marble: new THREE.MeshStandardMaterial({ map: marbleTex, color: 0xe6e4df, roughness: 0.2, metalness: 0.1 }),
    metal_dark: new THREE.MeshStandardMaterial({ color: 0x333942, roughness: 0.35, metalness: 0.82 }),
    concrete_wall: new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.88, metalness: 0.04 }),
    steel_container: new THREE.MeshStandardMaterial({ map: contTex, roughness: 0.45, metalness: 0.62 }),
    hazard_metal: new THREE.MeshStandardMaterial({ map: hazTex, roughness: 0.42, metalness: 0.68 }),
    charred_brick: new THREE.MeshStandardMaterial({ map: charredTex, roughness: 0.9, metalness: 0.05 }),
    military_crate: new THREE.MeshStandardMaterial({ map: milTex, roughness: 0.72, metalness: 0.12 }),
    cinder_block: new THREE.MeshStandardMaterial({ map: concTex, color: 0x9aa0a8, roughness: 0.92, metalness: 0.02 })
  };

  return {
    floorWood,
    floorConcreteHall,
    floorUrbanAsphalt,
    ceilingPlaster,
    ceilingIndustrial,
    rugCarpet,
    byTag,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      floorWood.dispose();
      floorConcreteHall.dispose();
      floorUrbanAsphalt.dispose();
      ceilingPlaster.dispose();
      ceilingIndustrial.dispose();
      rugCarpet.dispose();
      Object.values(byTag).forEach((m) => m.dispose());
    }
  };
}
