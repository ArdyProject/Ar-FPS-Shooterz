import type { MapId, TeamId } from './types';

export type MaterialTag =
  | 'wall_plaster'
  | 'wall_wood'
  | 'wall_brick'
  | 'pillar_marble'
  | 'wood_furniture'
  | 'crate'
  | 'sofa_fabric'
  | 'kitchen_marble'
  | 'metal_dark'
  | 'concrete_wall'
  | 'steel_container'
  | 'hazard_metal'
  | 'charred_brick'
  | 'military_crate'
  | 'cinder_block';

export interface MapBox {
  id: string;
  x: number; // center X
  y: number; // center Y
  z: number; // center Z
  w: number; // width X
  h: number; // height Y
  d: number; // depth Z
  material: MaterialTag;
  blocksSight?: boolean;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface CeilingLightDef {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

export interface PracticeTargetDef {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  label: string;
}

export interface MapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceilingY: number;
  playerHeight: number;
  eyeHeight: number;
  crouchEyeHeight: number;
  playerRadius: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  theme: 'wood' | 'burning_hall' | 'crackdown';
  bounds: MapBounds;
  boxes: MapBox[];
  spawns: Record<TeamId, SpawnPoint[]>;
  lights: CeilingLightDef[];
  practiceTargets: PracticeTargetDef[];
  rugs: Array<{ x: number; z: number; w: number; d: number }>;
  fogColor: number;
  ambientSky: number;
  ambientGround: number;
}

export const MAP_BOUNDS: MapBounds = {
  minX: -24,
  maxX: 24,
  minZ: -20,
  maxZ: 20,
  ceilingY: 4.2,
  playerHeight: 1.72,
  eyeHeight: 1.56,
  crouchEyeHeight: 1.05,
  playerRadius: 0.38
};

function wall(
  id: string,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  material: MaterialTag = 'wall_plaster',
  height = 4.2
): MapBox {
  return {
    id,
    x: (x1 + x2) / 2,
    y: height / 2,
    z: (z1 + z2) / 2,
    w: Math.abs(x2 - x1),
    h: height,
    d: Math.abs(z2 - z1),
    material,
    blocksSight: true
  };
}

function prop(
  id: string,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material: MaterialTag
): MapBox {
  return {
    id,
    x,
    y: h / 2,
    z,
    w,
    h,
    d,
    material,
    blocksSight: h >= 1.4
  };
}

// =========================================================================
// MAP 1: MANOR LABIRIN (48m x 40m)
// =========================================================================
const H_MANSION = 4.2;
const MANSION_BOXES: MapBox[] = [
  wall('ext_north', -24, -20.4, 24, -19.8, 'wall_brick', H_MANSION),
  wall('ext_south', -24, 19.8, 24, 20.4, 'wall_brick', H_MANSION),
  wall('ext_west', -24.4, -20, -23.8, 20, 'wall_brick', H_MANSION),
  wall('ext_east', 23.8, -20, 24.4, 20, 'wall_brick', H_MANSION),

  // Left Wing Dividers (x = -12)
  wall('lw_1', -12.2, -20, -11.7, -15.2, 'wall_wood', H_MANSION),
  wall('lw_2', -12.2, -12.0, -11.7, -2.2, 'wall_wood', H_MANSION),
  wall('lw_3', -12.2, 2.0, -11.7, 11.2, 'wall_wood', H_MANSION),
  wall('lw_4', -12.2, 14.4, -11.7, 20, 'wall_wood', H_MANSION),

  wall('lw_nw_1', -24, -7.7, -20.5, -7.2, 'wall_plaster', H_MANSION),
  wall('lw_nw_2', -17.5, -7.7, -15.0, -7.2, 'wall_plaster', H_MANSION),
  wall('lw_sw_1', -24, 7.2, -21.0, 7.7, 'wall_plaster', H_MANSION),
  wall('lw_sw_2', -18.0, 7.2, -15.5, 7.7, 'wall_plaster', H_MANSION),

  wall('nw_maze_1', -19.5, -16.5, -19.0, -11.0, 'wall_wood', 3.0),
  wall('nw_maze_2', -16.2, -19.8, -15.7, -14.2, 'wall_wood', 3.0),
  wall('nw_maze_3', -19.2, -11.5, -14.8, -11.0, 'wall_wood', 3.0),

  wall('sw_maze_1', -19.8, 11.0, -19.3, 16.8, 'wall_wood', 2.8),
  wall('sw_maze_2', -16.2, 13.5, -15.7, 19.8, 'wall_wood', 2.8),
  wall('sw_maze_3', -19.5, 13.5, -16.0, 14.0, 'wall_wood', 2.8),

  // Right Wing Dividers (x = +12)
  wall('rw_1', 11.7, -20, 12.2, -14.4, 'wall_wood', H_MANSION),
  wall('rw_2', 11.7, -11.2, 12.2, -2.0, 'wall_wood', H_MANSION),
  wall('rw_3', 11.7, 2.2, 12.2, 12.0, 'wall_wood', H_MANSION),
  wall('rw_4', 11.7, 15.2, 12.2, 20, 'wall_wood', H_MANSION),

  wall('rw_ne_1', 15.5, -7.7, 18.0, -7.2, 'wall_plaster', H_MANSION),
  wall('rw_ne_2', 21.0, -7.7, 24.0, -7.2, 'wall_plaster', H_MANSION),
  wall('rw_se_1', 15.0, 7.2, 17.5, 7.7, 'wall_plaster', H_MANSION),
  wall('rw_se_2', 20.5, 7.2, 24.0, 7.7, 'wall_plaster', H_MANSION),

  wall('ne_maze_1', 19.3, -16.8, 19.8, -11.0, 'wall_plaster', 3.2),
  wall('ne_maze_2', 15.7, -19.8, 16.2, -13.5, 'wall_plaster', 3.2),
  wall('ne_maze_3', 16.0, -14.0, 19.5, -13.5, 'wall_plaster', 3.2),

  wall('se_maze_1', 19.0, 11.0, 19.5, 16.5, 'wall_wood', 2.9),
  wall('se_maze_2', 15.7, 14.2, 16.2, 19.8, 'wall_wood', 2.9),
  wall('se_maze_3', 14.8, 11.0, 19.2, 11.5, 'wall_wood', 2.9),

  // Central Labyrinth
  wall('c_n_1', -11.7, -8.8, -7.2, -8.3, 'wall_plaster', H_MANSION),
  wall('c_n_2', -4.2, -8.8, 4.2, -8.3, 'wall_plaster', H_MANSION),
  wall('c_n_3', 7.2, -8.8, 11.7, -8.3, 'wall_plaster', H_MANSION),

  wall('c_s_1', -11.7, 8.3, -7.2, 8.8, 'wall_plaster', H_MANSION),
  wall('c_s_2', -4.2, 8.3, 4.2, 8.8, 'wall_plaster', H_MANSION),
  wall('c_s_3', 7.2, 8.3, 11.7, 8.8, 'wall_plaster', H_MANSION),

  wall('maze_w1', -8.2, -4.8, -7.7, 1.5, 'wall_wood', H_MANSION),
  wall('maze_w2', -8.2, 3.8, -7.7, 6.2, 'wall_wood', H_MANSION),
  wall('maze_w3', -8.2, -4.8, -4.8, -4.3, 'wall_plaster', H_MANSION),
  wall('maze_w4', -5.2, 1.5, -4.7, 5.5, 'wall_plaster', H_MANSION),

  wall('maze_e1', 7.7, -1.5, 8.2, 4.8, 'wall_wood', H_MANSION),
  wall('maze_e2', 7.7, -6.2, 8.2, -3.8, 'wall_wood', H_MANSION),
  wall('maze_e3', 4.8, 4.3, 8.2, 4.8, 'wall_plaster', H_MANSION),
  wall('maze_e4', 4.7, -5.5, 5.2, -1.5, 'wall_plaster', H_MANSION),

  prop('pil_nw', -2.8, -3.2, 0.85, H_MANSION, 0.85, 'pillar_marble'),
  prop('pil_ne', 2.8, -3.2, 0.85, H_MANSION, 0.85, 'pillar_marble'),
  prop('pil_sw', -2.8, 3.2, 0.85, H_MANSION, 0.85, 'pillar_marble'),
  prop('pil_se', 2.8, 3.2, 0.85, H_MANSION, 0.85, 'pillar_marble'),
  prop('atrium_center_table', 0, 0, 2.2, 1.15, 2.2, 'pillar_marble'),
  prop('atrium_cover_n', 0, -5.4, 3.2, 1.35, 0.45, 'wall_wood'),
  prop('atrium_cover_s', 0, 5.4, 3.2, 1.35, 0.45, 'wall_wood'),

  prop('banquet_table', 0, -14.2, 6.4, 0.92, 1.8, 'wood_furniture'),
  prop('banquet_side_w', -8.8, -14.5, 1.1, 1.1, 3.2, 'wood_furniture'),
  prop('banquet_side_e', 8.8, -14.5, 1.1, 1.1, 3.2, 'wood_furniture'),
  prop('banquet_pillar_1', -5.2, -14.2, 0.7, H_MANSION, 0.7, 'pillar_marble'),
  prop('banquet_pillar_2', 5.2, -14.2, 0.7, H_MANSION, 0.7, 'pillar_marble'),

  prop('kitchen_island_1', -3.2, 14.2, 3.2, 1.05, 1.5, 'kitchen_marble'),
  prop('kitchen_island_2', 3.4, 14.2, 3.2, 1.05, 1.5, 'kitchen_marble'),
  prop('kitchen_fridge_1', -9.2, 17.5, 1.6, 2.3, 1.2, 'metal_dark'),
  prop('kitchen_fridge_2', 9.2, 17.5, 1.6, 2.3, 1.2, 'metal_dark'),
  prop('kitchen_counter_s', 0, 18.8, 7.6, 1.0, 1.1, 'kitchen_marble'),

  prop('alpha_sofa_1', -16.5, -2.5, 1.3, 0.95, 2.6, 'sofa_fabric'),
  prop('alpha_crate_1', -18.5, 2.8, 1.2, 1.25, 1.2, 'crate'),
  prop('alpha_crate_2', -14.8, 4.2, 1.1, 1.1, 1.4, 'crate'),
  prop('alpha_table', -21.0, 0, 1.4, 0.9, 2.4, 'wood_furniture'),

  prop('bravo_sofa_1', 16.5, 2.5, 1.3, 0.95, 2.6, 'sofa_fabric'),
  prop('bravo_crate_1', 18.5, -2.8, 1.2, 1.25, 1.2, 'crate'),
  prop('bravo_crate_2', 14.8, -4.2, 1.1, 1.1, 1.4, 'crate'),
  prop('bravo_table', 21.0, 0, 1.4, 0.9, 2.4, 'wood_furniture'),

  prop('billiards_table', 15.2, 15.2, 2.8, 0.95, 1.6, 'wood_furniture'),
  prop('study_desk', -15.2, -15.2, 2.4, 0.9, 1.4, 'wood_furniture')
];

// =========================================================================
// MAP 2: BURNING HALL (Point Blank Style Symmetrical Fire Warehouse, 44m x 34m)
// =========================================================================
const H_BURNING = 5.4;
const BURNING_HALL_BOXES: MapBox[] = [
  // Perimeter Charred Industrial Walls
  wall('bh_north', -22, -17.4, 22, -16.8, 'charred_brick', H_BURNING),
  wall('bh_south', -22, 16.8, 22, 17.4, 'charred_brick', H_BURNING),
  wall('bh_west', -22.4, -17, -21.8, 17, 'charred_brick', H_BURNING),
  wall('bh_east', 21.8, -17, 22.4, 17, 'charred_brick', H_BURNING),

  // Left Spawn Base Partition (x = -14.5) with 3 wide exits: Top (-14..-10), Mid (-2.5..2.5), Bot (10..14)
  wall('bh_ls_1', -14.8, -17, -14.2, -14.2, 'concrete_wall', H_BURNING),
  wall('bh_ls_2', -14.8, -9.8, -14.2, -2.6, 'concrete_wall', H_BURNING),
  wall('bh_ls_3', -14.8, 2.6, -14.2, 9.8, 'concrete_wall', H_BURNING),
  wall('bh_ls_4', -14.8, 14.2, -14.2, 17, 'concrete_wall', H_BURNING),

  // Right Spawn Base Partition (x = +14.5) with 3 wide exits
  wall('bh_rs_1', 14.2, -17, 14.8, -14.2, 'concrete_wall', H_BURNING),
  wall('bh_rs_2', 14.2, -9.8, 14.8, -2.6, 'concrete_wall', H_BURNING),
  wall('bh_rs_3', 14.2, 2.6, 14.8, 9.8, 'concrete_wall', H_BURNING),
  wall('bh_rs_4', 14.2, 14.2, 14.8, 17, 'concrete_wall', H_BURNING),

  // Side Flanking Catwalk / Corridor Dividers (North z = -9.5, South z = +9.5)
  wall('bh_flank_nw', -11.5, -9.6, -4.5, -9.0, 'steel_container', 3.4),
  wall('bh_flank_ne', 4.5, -9.6, 11.5, -9.0, 'steel_container', 3.4),
  wall('bh_flank_sw', -11.5, 9.0, -4.5, 9.6, 'steel_container', 3.4),
  wall('bh_flank_se', 4.5, 9.0, 11.5, 9.6, 'steel_container', 3.4),

  // Iconic Burning Hall Center Containers & Crossfire Cover
  prop('bh_center_cont_n', 0, -4.8, 3.8, 2.6, 1.8, 'steel_container'),
  prop('bh_center_cont_s', 0, 4.8, 3.8, 2.6, 1.8, 'steel_container'),
  prop('bh_center_crate', 0, 0, 1.8, 1.35, 1.8, 'crate'),

  // Hall Support Steel Pillars
  prop('bh_pil_1', -7.2, -5.2, 0.9, H_BURNING, 0.9, 'hazard_metal'),
  prop('bh_pil_2', -7.2, 5.2, 0.9, H_BURNING, 0.9, 'hazard_metal'),
  prop('bh_pil_3', 7.2, -5.2, 0.9, H_BURNING, 0.9, 'hazard_metal'),
  prop('bh_pil_4', 7.2, 5.2, 0.9, H_BURNING, 0.9, 'hazard_metal'),

  // Mid-hall Wooden Crates & Low Cover (classic Burning Hall peeking spots)
  prop('bh_box_lw1', -9.8, -1.6, 1.5, 1.25, 1.5, 'crate'),
  prop('bh_box_lw2', -9.8, 2.2, 1.4, 2.2, 1.4, 'crate'),
  prop('bh_box_rw1', 9.8, 1.6, 1.5, 1.25, 1.5, 'crate'),
  prop('bh_box_rw2', 9.8, -2.2, 1.4, 2.2, 1.4, 'crate'),

  prop('bh_box_mid_w', -4.2, 0, 1.3, 1.2, 2.4, 'hazard_metal'),
  prop('bh_box_mid_e', 4.2, 0, 1.3, 1.2, 2.4, 'hazard_metal'),

  // Side Flank Cover Boxes (North & South alleys)
  prop('bh_north_cover_1', -8.0, -13.2, 1.6, 1.25, 1.4, 'crate'),
  prop('bh_north_cover_2', 0, -13.0, 2.6, 1.4, 1.4, 'steel_container'),
  prop('bh_north_cover_3', 8.0, -13.2, 1.6, 1.25, 1.4, 'crate'),

  prop('bh_south_cover_1', -8.0, 13.2, 1.6, 1.25, 1.4, 'crate'),
  prop('bh_south_cover_2', 0, 13.0, 2.6, 1.4, 1.4, 'steel_container'),
  prop('bh_south_cover_3', 8.0, 13.2, 1.6, 1.25, 1.4, 'crate'),

  // Spawn Courtyard Cover
  prop('bh_sp_l1', -18.0, -5.0, 1.6, 1.4, 1.6, 'crate'),
  prop('bh_sp_l2', -18.0, 5.0, 1.6, 1.4, 1.6, 'crate'),
  prop('bh_sp_r1', 18.0, -5.0, 1.6, 1.4, 1.6, 'crate'),
  prop('bh_sp_r2', 18.0, 5.0, 1.6, 1.4, 1.6, 'crate')
];

// =========================================================================
// MAP 3: CRACKDOWN (Point Blank Style Tight Urban CQB, 36m x 32m)
// =========================================================================
const H_CRACK = 4.6;
const CRACKDOWN_BOXES: MapBox[] = [
  // Outer Urban Courtyard Walls
  wall('cd_north', -18, -16.4, 18, -15.8, 'cinder_block', H_CRACK),
  wall('cd_south', -18, 15.8, 18, 16.4, 'cinder_block', H_CRACK),
  wall('cd_west', -18.4, -16, -17.8, 16, 'cinder_block', H_CRACK),
  wall('cd_east', 17.8, -16, 18.4, 16, 'cinder_block', H_CRACK),

  // Left & Right Concrete Flank Buildings (North Wing z: -16..-5.5, South Wing z: 5.5..16)
  // Creating a wide Central Sniper/Rifle Alley (z: -5.5..+5.5) and 2 indoor CQB flank rooms!
  wall('cd_nw_s', -11.5, -5.8, -3.5, -5.2, 'concrete_wall', H_CRACK),
  wall('cd_ne_s', 3.5, -5.8, 11.5, -5.2, 'concrete_wall', H_CRACK),
  wall('cd_sw_n', -11.5, 5.2, -3.5, 5.8, 'concrete_wall', H_CRACK),
  wall('cd_se_n', 3.5, 5.2, 11.5, 5.8, 'concrete_wall', H_CRACK),

  // Inner Building Entrance Walls with Doorways to Spawn & Mid
  wall('cd_nw_w', -11.6, -15.8, -11.0, -10.0, 'concrete_wall', H_CRACK),
  wall('cd_nw_e', -3.8, -12.8, -3.2, -5.8, 'concrete_wall', H_CRACK),
  wall('cd_ne_e', 11.0, -15.8, 11.6, -10.0, 'concrete_wall', H_CRACK),
  wall('cd_ne_w', 3.2, -12.8, 3.8, -5.8, 'concrete_wall', H_CRACK),

  wall('cd_sw_w', -11.6, 10.0, -11.0, 15.8, 'concrete_wall', H_CRACK),
  wall('cd_sw_e', -3.8, 5.8, -3.2, 12.8, 'concrete_wall', H_CRACK),
  wall('cd_se_e', 11.0, 10.0, 11.6, 15.8, 'concrete_wall', H_CRACK),
  wall('cd_se_w', 3.2, 5.8, 3.8, 12.8, 'concrete_wall', H_CRACK),

  // Central Crackdown Bridge / Chokepoint Barriers & Crates (for sniper peeks & rushes)
  prop('cd_mid_crate', 0, 0, 2.0, 1.35, 2.0, 'military_crate'),
  prop('cd_mid_bar_n', 0, -3.2, 2.6, 1.15, 0.65, 'concrete_wall'),
  prop('cd_mid_bar_s', 0, 3.2, 2.6, 1.15, 0.65, 'concrete_wall'),

  prop('cd_lane_w1', -7.2, -1.8, 1.4, 2.2, 1.4, 'military_crate'),
  prop('cd_lane_w2', -7.2, 2.2, 1.4, 1.25, 1.4, 'crate'),
  prop('cd_lane_e1', 7.2, 1.8, 1.4, 2.2, 1.4, 'military_crate'),
  prop('cd_lane_e2', 7.2, -2.2, 1.4, 1.25, 1.4, 'crate'),

  // Flank Room Interior Cover
  prop('cd_n_cover', 0, -11.5, 2.2, 1.35, 1.5, 'military_crate'),
  prop('cd_s_cover', 0, 11.5, 2.2, 1.35, 1.5, 'military_crate'),
  prop('cd_nw_box', -7.6, -10.8, 1.5, 1.3, 1.5, 'crate'),
  prop('cd_ne_box', 7.6, -10.8, 1.5, 1.3, 1.5, 'crate'),
  prop('cd_sw_box', -7.6, 10.8, 1.5, 1.3, 1.5, 'crate'),
  prop('cd_se_box', 7.6, 10.8, 1.5, 1.3, 1.5, 'crate'),

  // Spawn Containers (Left & Right)
  prop('cd_sp_l_top', -14.2, -4.0, 1.8, 2.4, 1.8, 'steel_container'),
  prop('cd_sp_l_bot', -14.2, 4.0, 1.8, 2.4, 1.8, 'steel_container'),
  prop('cd_sp_r_top', 14.2, -4.0, 1.8, 2.4, 1.8, 'steel_container'),
  prop('cd_sp_r_bot', 14.2, 4.0, 1.8, 2.4, 1.8, 'steel_container')
];

export const MAPS: Record<MapId, MapDefinition> = {
  mansion: {
    id: 'mansion',
    name: 'Manor Labirin',
    subtitle: 'Rumah Besar Labirin · CQB & Koridor Panjang',
    theme: 'wood',
    bounds: {
      minX: -24,
      maxX: 24,
      minZ: -20,
      maxZ: 20,
      ceilingY: 4.2,
      playerHeight: 1.72,
      eyeHeight: 1.56,
      crouchEyeHeight: 1.05,
      playerRadius: 0.38
    },
    boxes: MANSION_BOXES,
    spawns: {
      left: [
        { x: -22.2, y: 0, z: -4.2, yaw: -Math.PI / 2 },
        { x: -22.2, y: 0, z: 4.2, yaw: -Math.PI / 2 },
        { x: -21.8, y: 0, z: -15.5, yaw: -Math.PI / 2 },
        { x: -21.8, y: 0, z: 15.5, yaw: -Math.PI / 2 },
        { x: -19.5, y: 0, z: -4.8, yaw: -Math.PI / 2 },
        { x: -19.5, y: 0, z: 4.8, yaw: -Math.PI / 2 },
        { x: -22.4, y: 0, z: -10.5, yaw: -Math.PI / 2 },
        { x: -22.4, y: 0, z: 10.5, yaw: -Math.PI / 2 }
      ],
      right: [
        { x: 22.2, y: 0, z: 4.2, yaw: Math.PI / 2 },
        { x: 22.2, y: 0, z: -4.2, yaw: Math.PI / 2 },
        { x: 21.8, y: 0, z: 15.5, yaw: Math.PI / 2 },
        { x: 21.8, y: 0, z: -15.5, yaw: Math.PI / 2 },
        { x: 19.5, y: 0, z: 4.8, yaw: Math.PI / 2 },
        { x: 19.5, y: 0, z: -4.8, yaw: Math.PI / 2 },
        { x: 22.4, y: 0, z: 10.5, yaw: Math.PI / 2 },
        { x: 22.4, y: 0, z: -10.5, yaw: Math.PI / 2 }
      ]
    },
    lights: [
      { x: 0, y: 3.9, z: 0, color: 0xffdfad, intensity: 28, distance: 22 },
      { x: 0, y: 3.9, z: -14, color: 0xffd7a1, intensity: 22, distance: 18 },
      { x: 0, y: 3.9, z: 14, color: 0xdbeafe, intensity: 22, distance: 18 },
      { x: -17.5, y: 3.9, z: 0, color: 0xffe4bd, intensity: 20, distance: 16 },
      { x: 17.5, y: 3.9, z: 0, color: 0xffe4bd, intensity: 20, distance: 16 }
    ],
    practiceTargets: [
      { id: 't_atrium_n', x: -1.4, y: 0, z: -6.4, rotY: 0, label: 'Target A1' },
      { id: 't_atrium_s', x: 1.4, y: 0, z: 6.4, rotY: Math.PI, label: 'Target A2' },
      { id: 't_banquet', x: 0, y: 0, z: -17.5, rotY: 0, label: 'Target B1' },
      { id: 't_kitchen', x: 0, y: 0, z: 16.5, rotY: Math.PI, label: 'Target K1' },
      { id: 't_alpha_yard', x: -14.2, y: 0, z: -1.0, rotY: -Math.PI / 2, label: 'Target L1' },
      { id: 't_bravo_yard', x: 14.2, y: 0, z: 1.0, rotY: Math.PI / 2, label: 'Target R1' }
    ],
    rugs: [
      { x: 0, z: 0, w: 6.4, d: 6.4 },
      { x: 0, z: -14.2, w: 9.2, d: 4.5 },
      { x: -17.5, z: 0, w: 5.5, d: 7.5 },
      { x: 17.5, z: 0, w: 5.5, d: 7.5 }
    ],
    fogColor: 0x11151d,
    ambientSky: 0xe2e8f0,
    ambientGround: 0x3b2f26
  },

  burning_hall: {
    id: 'burning_hall',
    name: 'Burning Hall (PB)',
    subtitle: 'Gudang Terbakar Simetris · Crossfire & Duel Cepat',
    theme: 'burning_hall',
    bounds: {
      minX: -22,
      maxX: 22,
      minZ: -17,
      maxZ: 17,
      ceilingY: 5.4,
      playerHeight: 1.72,
      eyeHeight: 1.56,
      crouchEyeHeight: 1.05,
      playerRadius: 0.38
    },
    boxes: BURNING_HALL_BOXES,
    spawns: {
      left: [
        { x: -20.0, y: 0, z: 0, yaw: -Math.PI / 2 },
        { x: -20.0, y: 0, z: -3.2, yaw: -Math.PI / 2 },
        { x: -20.0, y: 0, z: 3.2, yaw: -Math.PI / 2 },
        { x: -19.5, y: 0, z: -11.5, yaw: -Math.PI / 2 },
        { x: -19.5, y: 0, z: 11.5, yaw: -Math.PI / 2 },
        { x: -16.8, y: 0, z: -2.0, yaw: -Math.PI / 2 },
        { x: -16.8, y: 0, z: 2.0, yaw: -Math.PI / 2 },
        { x: -19.0, y: 0, z: -7.8, yaw: -Math.PI / 2 }
      ],
      right: [
        { x: 20.0, y: 0, z: 0, yaw: Math.PI / 2 },
        { x: 20.0, y: 0, z: 3.2, yaw: Math.PI / 2 },
        { x: 20.0, y: 0, z: -3.2, yaw: Math.PI / 2 },
        { x: 19.5, y: 0, z: 11.5, yaw: Math.PI / 2 },
        { x: 19.5, y: 0, z: -11.5, yaw: Math.PI / 2 },
        { x: 16.8, y: 0, z: 2.0, yaw: Math.PI / 2 },
        { x: 16.8, y: 0, z: -2.0, yaw: Math.PI / 2 },
        { x: 19.0, y: 0, z: 7.8, yaw: Math.PI / 2 }
      ]
    },
    lights: [
      { x: 0, y: 5.0, z: 0, color: 0xff8c42, intensity: 36, distance: 26 },
      { x: 0, y: 5.0, z: -12, color: 0xffa65c, intensity: 24, distance: 20 },
      { x: 0, y: 5.0, z: 12, color: 0xffa65c, intensity: 24, distance: 20 },
      { x: -17, y: 4.8, z: 0, color: 0xffd199, intensity: 22, distance: 18 },
      { x: 17, y: 4.8, z: 0, color: 0xffd199, intensity: 22, distance: 18 }
    ],
    practiceTargets: [
      { id: 'bh_t1', x: -2.6, y: 0, z: -2.5, rotY: -Math.PI / 2, label: 'Hall W' },
      { id: 'bh_t2', x: 2.6, y: 0, z: 2.5, rotY: Math.PI / 2, label: 'Hall E' },
      { id: 'bh_t3', x: 0, y: 0, z: -15.2, rotY: 0, label: 'Flank N' },
      { id: 'bh_t4', x: 0, y: 0, z: 15.2, rotY: Math.PI, label: 'Flank S' }
    ],
    rugs: [],
    fogColor: 0x1d120e,
    ambientSky: 0xffd8b8,
    ambientGround: 0x3b1f16
  },

  crackdown: {
    id: 'crackdown',
    name: 'Crackdown (PB)',
    subtitle: 'Arena Beton Urban · Jalur Sniper Tengah & CQB Samping',
    theme: 'crackdown',
    bounds: {
      minX: -18,
      maxX: 18,
      minZ: -16,
      maxZ: 16,
      ceilingY: 4.6,
      playerHeight: 1.72,
      eyeHeight: 1.56,
      crouchEyeHeight: 1.05,
      playerRadius: 0.38
    },
    boxes: CRACKDOWN_BOXES,
    spawns: {
      left: [
        { x: -16.2, y: 0, z: 0, yaw: -Math.PI / 2 },
        { x: -16.2, y: 0, z: -2.4, yaw: -Math.PI / 2 },
        { x: -16.2, y: 0, z: 2.4, yaw: -Math.PI / 2 },
        { x: -15.8, y: 0, z: -9.0, yaw: -Math.PI / 2 },
        { x: -15.8, y: 0, z: 9.0, yaw: -Math.PI / 2 },
        { x: -14.2, y: 0, z: -12.5, yaw: -Math.PI / 2 },
        { x: -14.2, y: 0, z: 12.5, yaw: -Math.PI / 2 },
        { x: -15.5, y: 0, z: -6.2, yaw: -Math.PI / 2 }
      ],
      right: [
        { x: 16.2, y: 0, z: 0, yaw: Math.PI / 2 },
        { x: 16.2, y: 0, z: 2.4, yaw: Math.PI / 2 },
        { x: 16.2, y: 0, z: -2.4, yaw: Math.PI / 2 },
        { x: 15.8, y: 0, z: 9.0, yaw: Math.PI / 2 },
        { x: 15.8, y: 0, z: -9.0, yaw: Math.PI / 2 },
        { x: 14.2, y: 0, z: 12.5, yaw: Math.PI / 2 },
        { x: 14.2, y: 0, z: -12.5, yaw: Math.PI / 2 },
        { x: 15.5, y: 0, z: 6.2, yaw: Math.PI / 2 }
      ]
    },
    lights: [
      { x: 0, y: 4.3, z: 0, color: 0xe2e8f0, intensity: 30, distance: 24 },
      { x: 0, y: 4.3, z: -10, color: 0xfef3c7, intensity: 22, distance: 18 },
      { x: 0, y: 4.3, z: 10, color: 0xfef3c7, intensity: 22, distance: 18 },
      { x: -14, y: 4.3, z: 0, color: 0xdbeafe, intensity: 20, distance: 16 },
      { x: 14, y: 4.3, z: 0, color: 0xdbeafe, intensity: 20, distance: 16 }
    ],
    practiceTargets: [
      { id: 'cd_t1', x: -3.4, y: 0, z: 0, rotY: -Math.PI / 2, label: 'Mid W' },
      { id: 'cd_t2', x: 3.4, y: 0, z: 0, rotY: Math.PI / 2, label: 'Mid E' },
      { id: 'cd_t3', x: 0, y: 0, z: -14.2, rotY: 0, label: 'Wing N' },
      { id: 'cd_t4', x: 0, y: 0, z: 14.2, rotY: Math.PI, label: 'Wing S' }
    ],
    rugs: [],
    fogColor: 0x161b22,
    ambientSky: 0xdbeafe,
    ambientGround: 0x334155
  }
};

export const MAP_LIST: MapDefinition[] = [MAPS.mansion, MAPS.burning_hall, MAPS.crackdown];

export function getMapDef(mapId: MapId = 'mansion'): MapDefinition {
  return MAPS[mapId] || MAPS.mansion;
}

// Legacy exports kept for backward compatibility
export const MAP_BOXES = MAPS.mansion.boxes;
export const TEAM_SPAWNS = MAPS.mansion.spawns;
export const CEILING_LIGHTS = MAPS.mansion.lights;
export const PRACTICE_TARGETS = MAPS.mansion.practiceTargets;

/**
 * Fast Circle vs AABB collision resolution on XZ plane for 60fps player movement.
 */
export function resolvePlayerCollisions(
  x: number,
  z: number,
  mapId: MapId = 'mansion',
  radius = MAP_BOUNDS.playerRadius,
  playerTopY = MAP_BOUNDS.playerHeight
): { x: number; z: number } {
  const def = getMapDef(mapId);
  const { bounds, boxes } = def;
  let px = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, x));
  let pz = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, z));

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const boxMinY = box.y - box.h / 2;
      const boxMaxY = box.y + box.h / 2;
      if (boxMinY >= playerTopY || boxMaxY <= 0.1) continue;

      const minX = box.x - box.w / 2;
      const maxX = box.x + box.w / 2;
      const minZ = box.z - box.d / 2;
      const maxZ = box.z + box.d / 2;

      const closestX = Math.max(minX, Math.min(px, maxX));
      const closestZ = Math.max(minZ, Math.min(pz, maxZ));

      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          const penLeft = Math.abs(px - minX);
          const penRight = Math.abs(maxX - px);
          const penTop = Math.abs(pz - minZ);
          const penBottom = Math.abs(maxZ - pz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) px = minX - radius;
          else if (minPen === penRight) px = maxX + radius;
          else if (minPen === penTop) pz = minZ - radius;
          else pz = maxZ + radius;
        }
      }
    }
  }

  return { x: px, z: pz };
}

/**
 * Slab method Ray vs AABB intersection test. Returns distance t >= 0 or Infinity.
 */
export function intersectRayBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): number {
  let tmin = 0;
  let tmax = Infinity;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return Infinity;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ox) * invD;
    let t2 = (maxX - ox) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return Infinity;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - oy) * invD;
    let t2 = (maxY - oy) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return Infinity;
  } else {
    const invD = 1 / dz;
    let t1 = (minZ - oz) * invD;
    let t2 = (maxZ - oz) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }

  return tmin >= 0 ? tmin : Infinity;
}

/**
 * Finds the nearest wall/floor/ceiling hit distance along a normalized ray.
 */
export function raycastMapDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxRange: number,
  mapId: MapId = 'mansion'
): number {
  const def = getMapDef(mapId);
  let closest = maxRange;

  if (dy < -1e-6) {
    const tFloor = -oy / dy;
    if (tFloor >= 0 && tFloor < closest) closest = tFloor;
  } else if (dy > 1e-6) {
    const tCeil = (def.bounds.ceilingY - oy) / dy;
    if (tCeil >= 0 && tCeil < closest) closest = tCeil;
  }

  const boxes = def.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const t = intersectRayBox(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      b.x - b.w / 2,
      b.y - b.h / 2,
      b.z - b.d / 2,
      b.x + b.w / 2,
      b.y + b.h / 2,
      b.z + b.d / 2
    );
    if (t < closest) closest = t;
  }

  return closest;
}
