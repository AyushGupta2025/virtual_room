import { RoomScene } from '../types/scene';
import { VisualState } from '../types/agents';

export interface FurnitureAnchor {
  id: string;
  label: string;
  approachPoint: [number, number, number];
  posePoint: [number, number, number];
  facingDeg: number;
  supportedStates: VisualState[];
  category: 'workstation' | 'bookshelf' | 'bed' | 'floor' | 'room';
}

export interface BedBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function getBedBounds(scene: RoomScene): BedBounds | null {
  const bed = scene.objects.find((o) => o.type === 'bed');
  if (!bed) return null;
  const [bx, , bz] = bed.position;
  const [dx, , dz] = bed.dimensions;
  return {
    minX: bx - dx / 2,
    maxX: bx + dx / 2,
    minZ: bz - dz / 2,
    maxZ: bz + dz / 2,
  };
}

/**
 * Dynamically derives calibrated furniture interaction anchors from the current scene dimensions & objects.
 */
export function getAnchorsForScene(scene: RoomScene): FurnitureAnchor[] {
  const L = scene.architecture.dimensions.length;
  const W = scene.architecture.dimensions.width;

  const bed = scene.objects.find((o) => o.type === 'bed');
  const chair = scene.objects.find((o) => o.type === 'chair');
  const desk = scene.objects.find((o) => o.type === 'desk');
  const wardrobe = scene.objects.find((o) => o.type === 'wardrobe');
  const chalkboard = scene.objects.find((o) => o.type === 'chalkboard');
  const bookWide = scene.objects.find((o) => o.id === 'bookshelf_wide_01' || o.type === 'bookshelf');
  const bookNarrow = scene.objects.find((o) => o.id === 'bookshelf_narrow_01');
  const win = scene.objects.find((o) => o.type === 'window');
  const rug = scene.objects.find((o) => o.type === 'rug');

  const bedX = bed ? bed.position[0] : L - 3.25;
  const bedZ = bed ? bed.position[2] : W * 0.43;
  const bedLen = bed ? bed.dimensions[0] : 6.4;
  const bedApproachX = Number((bedX - bedLen / 2 - 0.85).toFixed(2));

  const chairX = chair ? chair.position[0] : L * 0.48 - 0.5;
  const chairZ = chair ? chair.position[2] : 8.5;
  const deskX = desk ? desk.position[0] : L * 0.48;
  const deskZ = desk ? desk.position[2] : 10.8;

  const wardX = wardrobe ? wardrobe.position[0] : L / 2;
  const wardLen = wardrobe ? wardrobe.dimensions[0] : L - 0.1;
  // Center of the compact far-left openable wardrobe bay
  const topLeftWardX = Number((wardX - wardLen * 0.37).toFixed(2));

  const chalkX = chalkboard ? chalkboard.position[0] : 3.6;
  const bwZ = bookWide ? bookWide.position[2] : 7.2;
  const bnZ = bookNarrow ? bookNarrow.position[2] : 9.05;
  const winZ = win ? win.position[2] : 10.8;
  const rugX = rug ? rug.position[0] : L - 3.2;
  const rugZ = rug ? rug.position[2] : 8.5;

  return [
    {
      id: 'desk_workstation_1',
      label: 'Workstation Chair & Desk',
      approachPoint: [Number((chairX - 0.65).toFixed(2)), 0, Number((chairZ - 0.65).toFixed(2))],
      posePoint: [chairX, 0.92, Number((chairZ + 0.52).toFixed(2))],
      facingDeg: 0,
      supportedStates: ['typing', 'sitting'],
      category: 'workstation',
    },
    {
      id: 'desk_workstation_2',
      label: 'Coding Laptop Station',
      approachPoint: [Number((deskX + 1.45).toFixed(2)), 0, Number((deskZ - 1.9).toFixed(2))],
      posePoint: [Number((deskX + 1.45).toFixed(2)), 0, Number((deskZ - 1.75).toFixed(2))],
      facingDeg: 0,
      supportedStates: ['typing', 'inspecting'],
      category: 'workstation',
    },
    {
      id: 'desk_chalkboard',
      label: 'Study Chalkboard',
      approachPoint: [chalkX, 0, Number((W - 1.6).toFixed(2))],
      posePoint: [chalkX, 0, Number((W - 1.4).toFixed(2))],
      facingDeg: 0,
      supportedStates: ['reading', 'inspecting'],
      category: 'workstation',
    },
    {
      id: 'bookshelf_reading',
      label: 'Bookshelf & Telescope',
      approachPoint: [1.85, 0, bwZ],
      posePoint: [1.85, 0, bwZ],
      facingDeg: -90,
      supportedStates: ['reading', 'inspecting'],
      category: 'bookshelf',
    },
    {
      id: 'bookshelf_skincare',
      label: 'Narrow Display Shelf',
      approachPoint: [1.8, 0, bnZ],
      posePoint: [1.8, 0, bnZ],
      facingDeg: -90,
      supportedStates: ['inspecting', 'reading'],
      category: 'bookshelf',
    },
    {
      id: 'window_lookout',
      label: 'Curtained Window',
      approachPoint: [1.75, 0, winZ],
      posePoint: [1.65, 0, winZ],
      facingDeg: -90,
      supportedStates: ['relaxing', 'inspecting'],
      category: 'room',
    },
    {
      id: 'bed_sleep',
      label: 'Bed (Nap / Sleep)',
      approachPoint: [bedApproachX, 0, bedZ],
      posePoint: [Number((bedX - 0.35).toFixed(2)), 2.02, bedZ],
      facingDeg: -90,
      supportedStates: ['sleeping', 'relaxing'],
      category: 'bed',
    },
    {
      id: 'bed_sit',
      label: 'Bed Edge',
      approachPoint: [bedApproachX, 0, Number((bedZ - 0.85).toFixed(2))],
      posePoint: [Number((bedApproachX + 0.35).toFixed(2)), 0.88, Number((bedZ - 0.85).toFixed(2))],
      facingDeg: -90,
      supportedStates: ['sitting', 'relaxing'],
      category: 'bed',
    },
    {
      id: 'rug_relax',
      label: 'Bedside Woven Rug',
      approachPoint: [rugX, 0.08, rugZ],
      posePoint: [rugX, 0.08, rugZ],
      facingDeg: -90,
      supportedStates: ['relaxing', 'stretching', 'exercising'],
      category: 'floor',
    },
    {
      id: 'floor_center_1',
      label: 'Open Floor (West)',
      approachPoint: [4.4, 0, 5.1],
      posePoint: [4.4, 0, 5.1],
      facingDeg: 45,
      supportedStates: ['exercising', 'stretching', 'relaxing'],
      category: 'floor',
    },
    {
      id: 'floor_center_2',
      label: 'Open Floor (Center)',
      approachPoint: [Number((L * 0.42).toFixed(2)), 0, 5.2],
      posePoint: [Number((L * 0.42).toFixed(2)), 0, 5.2],
      facingDeg: 0,
      supportedStates: ['exercising', 'stretching', 'relaxing'],
      category: 'floor',
    },
    {
      id: 'floor_center_3',
      label: 'Open Floor (South-West)',
      approachPoint: [4.5, 0, 7.6],
      posePoint: [4.5, 0, 7.6],
      facingDeg: 90,
      supportedStates: ['stretching', 'relaxing', 'exercising'],
      category: 'floor',
    },
    {
      id: 'wardrobe_inspect',
      label: 'Top-Left Wardrobe',
      approachPoint: [topLeftWardX, 0, 2.75],
      posePoint: [topLeftWardX, 0, 2.75],
      facingDeg: 180,
      supportedStates: ['inspecting'],
      category: 'room',
    },
    {
      id: 'teal_wall_switches',
      label: 'Teal Wall & Switches',
      approachPoint: [Number((L - 2.25).toFixed(2)), 0, 9.4],
      posePoint: [Number((L - 2.25).toFixed(2)), 0, 9.4],
      facingDeg: 90,
      supportedStates: ['inspecting', 'relaxing'],
      category: 'room',
    },
  ];
}

export const ROOM_ANCHORS: FurnitureAnchor[] = getAnchorsForScene({
  version: '1.0',
  roomName: 'My Room',
  source: 'demo_preset',
  architecture: {
    dimensions: { length: 18, width: 12, height: 10 },
    wallColor: '#f1f2ee',
    accentWall: { wall: 'east_xMax', color: '#2e7d82', pattern: 'damask_teal' },
    floor: { color: '#dcdcd2', secondaryColor: '#c2c4ba', style: 'marble' },
    ceiling: { color: '#f4f6f9', accentColor: '#58b0e3', style: 'false_ceiling_blue_white' },
    ambientLighting: [],
  },
  objects: [],
  excludedClutter: [],
  notes: [],
});

export function getAnchorById(id?: string, anchors: FurnitureAnchor[] = ROOM_ANCHORS): FurnitureAnchor | undefined {
  return anchors.find((a) => a.id === id);
}

const CELL_SIZE = 0.5; // 0.5 ft grid resolution

export interface NavGrid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
  length: number;
  width: number;
  bedBounds: BedBounds | null;
}

/**
 * Builds a 2D collision grid from the preserved room furniture so characters never walk through walls or furniture.
 */
export function buildNavGrid(scene: RoomScene): NavGrid {
  const { length: L, width: W } = scene.architecture.dimensions;
  const cols = Math.ceil(L / CELL_SIZE);
  const rows = Math.ceil(W / CELL_SIZE);
  const blocked = new Uint8Array(cols * rows);

  const markRect = (minX: number, maxX: number, minZ: number, maxZ: number, pad = 0.38) => {
    const c0 = Math.max(0, Math.floor((minX - pad) / CELL_SIZE));
    const c1 = Math.min(cols - 1, Math.floor((maxX + pad) / CELL_SIZE));
    const r0 = Math.max(0, Math.floor((minZ - pad) / CELL_SIZE));
    const r1 = Math.min(rows - 1, Math.floor((maxZ + pad) / CELL_SIZE));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        blocked[r * cols + c] = 1;
      }
    }
  };

  // Room outer boundary wall margin
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = (c + 0.5) * CELL_SIZE;
      const wz = (r + 0.5) * CELL_SIZE;
      if (wx < 0.65 || wx > L - 0.65 || wz < 0.65 || wz > W - 0.65) {
        blocked[r * cols + c] = 1;
      }
    }
  }

  // Protruding washroom wall beside washroom gate
  markRect(0, 1.76, 2.02, 3.58, 0.35);

  // Mark floor-standing / obstructing furniture from the current scene
  for (const obj of scene.objects) {
    if (
      obj.type === 'rug' ||
      obj.type === 'ceiling_fan' ||
      obj.type === 'air_conditioner' ||
      obj.type === 'mirror' ||
      obj.type === 'chalkboard' ||
      obj.type === 'wall_art' ||
      obj.type === 'switchboard' ||
      obj.type === 'lamp' ||
      obj.type === 'laptop' ||
      obj.type === 'monitor' ||
      obj.type === 'router'
    ) {
      continue;
    }
    if (obj.position[1] > 3.5) continue;

    const [cx, , cz] = obj.position;
    const [dx, , dz] = obj.dimensions;
    const pad = obj.type === 'chair' ? 0.12 : obj.type === 'bed' ? 0.72 : 0.48;
    markRect(cx - dx / 2, cx + dx / 2, cz - dz / 2, cz + dz / 2, pad);
  }

  return { cols, rows, blocked, length: L, width: W, bedBounds: getBedBounds(scene) };
}

function toCell(x: number, z: number, grid: NavGrid): [number, number] {
  const c = Math.max(0, Math.min(grid.cols - 1, Math.floor(x / CELL_SIZE)));
  const r = Math.max(0, Math.min(grid.rows - 1, Math.floor(z / CELL_SIZE)));
  return [c, r];
}

function toWorld(c: number, r: number): [number, number] {
  return [(c + 0.5) * CELL_SIZE, (r + 0.5) * CELL_SIZE];
}

function findNearestWalkable(c0: number, r0: number, grid: NavGrid): [number, number] {
  if (grid.blocked[r0 * grid.cols + c0] === 0) return [c0, r0];
  for (let rad = 1; rad <= 10; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const nc = c0 + dc;
        const nr = r0 + dr;
        if (nc >= 0 && nc < grid.cols && nr >= 0 && nr < grid.rows) {
          if (grid.blocked[nr * grid.cols + nc] === 0) return [nc, nr];
        }
      }
    }
  }
  return [c0, r0];
}

function hasLineOfSight(
  a: [number, number, number],
  b: [number, number, number],
  grid: NavGrid
): boolean {
  const dist = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const steps = Math.max(3, Math.ceil(dist / (CELL_SIZE * 0.35)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const wx = a[0] + (b[0] - a[0]) * t;
    const wz = a[2] + (b[2] - a[2]) * t;
    const [c, r] = toCell(wx, wz, grid);
    if (grid.blocked[r * grid.cols + c] === 1) return false;
  }
  return true;
}

function smoothPath(
  raw: Array<[number, number, number]>,
  start: [number, number, number],
  grid: NavGrid
): Array<[number, number, number]> {
  if (raw.length <= 2) return raw;
  const smoothed: Array<[number, number, number]> = [];
  let curr: [number, number, number] = start;
  let i = 0;
  while (i < raw.length) {
    let furthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (hasLineOfSight(curr, raw[j], grid)) {
        furthest = j;
        break;
      }
    }
    smoothed.push(raw[furthest]);
    curr = raw[furthest];
    i = furthest + 1;
  }
  return smoothed;
}

/**
 * Computes a smooth, collision-free A* path in 3D room coordinates [x, 0, z].
 */
export function findRoomPath(
  start: [number, number, number],
  goal: [number, number, number],
  grid: NavGrid
): Array<[number, number, number]> {
  const [sc0, sr0] = toCell(start[0], start[2], grid);
  const [gc0, gr0] = toCell(goal[0], goal[2], grid);

  const [sc, sr] = findNearestWalkable(sc0, sr0, grid);
  const [gc, gr] = findNearestWalkable(gc0, gr0, grid);

  if (sc === gc && sr === gr) {
    return [[goal[0], 0, goal[2]]];
  }

  const total = grid.cols * grid.rows;
  const gScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const startIdx = sr * grid.cols + sc;
  const goalIdx = gr * grid.cols + gc;
  gScore[startIdx] = 0;

  const open: Array<{ idx: number; f: number }> = [
    { idx: startIdx, f: Math.hypot(gc - sc, gr - sr) },
  ];

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const curr = open.shift()!;
    if (curr.idx === goalIdx) {
      const path: Array<[number, number, number]> = [];
      let p = goalIdx;
      while (p !== -1 && p !== startIdx) {
        const pc = p % grid.cols;
        const pr = Math.floor(p / grid.cols);
        const [wx, wz] = toWorld(pc, pr);
        path.unshift([wx, 0, wz]);
        p = cameFrom[p];
      }
      if (path.length > 0) {
        path[path.length - 1] = [goal[0], 0, goal[2]];
      }
      return smoothPath(path, start, grid);
    }

    if (closed[curr.idx]) continue;
    closed[curr.idx] = 1;

    const cc = curr.idx % grid.cols;
    const cr = Math.floor(curr.idx / grid.cols);

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const nIdx = nr * grid.cols + nc;
      if (closed[nIdx] || grid.blocked[nIdx] === 1) continue;

      if (dc !== 0 && dr !== 0) {
        if (
          grid.blocked[cr * grid.cols + nc] === 1 ||
          grid.blocked[nr * grid.cols + cc] === 1
        ) {
          continue;
        }
      }

      const tentative = gScore[curr.idx] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = curr.idx;
        gScore[nIdx] = tentative;
        const h = Math.hypot(gc - nc, gr - nr);
        open.push({ idx: nIdx, f: tentative + h });
      }
    }
  }

  return [[goal[0], 0, goal[2]]];
}
