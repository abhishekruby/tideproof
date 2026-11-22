import { top, UNIT, X, Z, type World } from './beach.ts';

// Build and defence tools. Shared, so the server replays defence actions exactly as the client did.
export type Tool = 'bucket' | 'pour' | 'dig';
export type Action = { tick: number; tool: Tool; x: number; z: number };

const BUCKET_R2 = 18; // tower radius² in cells (about 4.2 cells)
const RIM_R2 = 9; // cells further out than this are the rim
const TOWER = 12 * UNIT;
const MERLON = 2 * UNIT; // battlements: every other rim cell stands taller
const POUR = UNIT + (UNIT >> 1); // sand added at the centre per pour tick
const DIG = 2 * UNIT;

const inside = (x: number, z: number): boolean =>
  x >= 0 && x < X && z >= 0 && z < Z;

// Sand the bucket would add: a packed round tower set down on the surface under its centre.
// Taller ground inside the footprint stays as it is, so towers merge into slopes and stack up.
const bucketPlan = (
  w: World,
  cx: number,
  cz: number,
  place: boolean
): number => {
  const base = top(w, cz * X + cx);
  let cost = 0;
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const r2 = dx * dx + dz * dz;
      if (r2 > BUCKET_R2 || !inside(cx + dx, cz + dz)) continue;
      // battlements in 2×2 blocks around the rim (single cells read as spikes)
      const merlon =
        r2 > RIM_R2 && ((((dx + 8) >> 1) + ((dz + 8) >> 1)) & 1) === 0;
      const target = base + TOWER + (merlon ? MERLON : 0);
      const i = (cz + dz) * X + cx + dx;
      const add = target - top(w, i);
      if (add <= 0) continue;
      cost += add;
      if (place) {
        w.sand[i] += add;
        w.hard[i] += add;
      }
    }
  }
  return cost;
};

// Applies a tool at a cell if the budget covers it. Returns the sand spent (0 if nothing happened).
export const applyTool = (
  w: World,
  tool: Tool,
  x: number,
  z: number,
  budget: number
): number => {
  if (!inside(x, z)) return 0;
  if (tool === 'bucket') {
    const cost = bucketPlan(w, x, z, false);
    if (cost === 0 || cost > budget) return 0;
    return bucketPlan(w, x, z, true);
  }
  if (tool === 'pour') {
    let spent = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!inside(x + dx, z + dz)) continue;
        const add = dx === 0 && dz === 0 ? POUR : POUR >> 1;
        if (spent + add > budget) return spent;
        w.sand[(z + dz) * X + x + dx] += add;
        spent += add;
      }
    }
    return spent;
  }
  // dig: lowers the sand around the tap; the sand is gone, not refunded
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!inside(x + dx, z + dz)) continue;
      const i = (z + dz) * X + x + dx;
      const n = Math.min(w.sand[i], dx === 0 && dz === 0 ? DIG : DIG >> 1);
      w.sand[i] -= n;
      if (w.hard[i] > w.sand[i]) w.hard[i] = w.sand[i];
    }
  }
  return 0;
};

// Plants the flag on the highest flat, dry spot near the tap, so "on top of the castle" just works
// when a finger lands on a wall. Flat means its neighbours are within a step of it, which keeps the
// flag off the battlements; ties go to the spot nearest the tap.
const FLAG_SNAP = 5;
const flat = (w: World, x: number, z: number): boolean => {
  const t = top(w, z * X + x);
  const near = (nx: number, nz: number): boolean =>
    !inside(nx, nz) || Math.abs(top(w, nz * X + nx) - t) <= UNIT;
  return near(x - 1, z) && near(x + 1, z) && near(x, z - 1) && near(x, z + 1);
};
export const plantFlag = (w: World, x: number, z: number): boolean => {
  let best = -1;
  let bestTop = 0;
  let bestD = 0;
  for (let dz = -FLAG_SNAP; dz <= FLAG_SNAP; dz++) {
    for (let dx = -FLAG_SNAP; dx <= FLAG_SNAP; dx++) {
      const d = dx * dx + dz * dz;
      if (d > FLAG_SNAP * FLAG_SNAP || !inside(x + dx, z + dz)) continue;
      const i = (z + dz) * X + x + dx;
      if (w.water[i] > 0 || !flat(w, x + dx, z + dz)) continue;
      const t = top(w, i);
      if (best < 0 || t > bestTop || (t === bestTop && d < bestD)) {
        best = i;
        bestTop = t;
        bestD = d;
      }
    }
  }
  if (best < 0) return false;
  w.flag = best;
  return true;
};

export const sandUsed = (sand: Int32Array): number => {
  let n = 0;
  for (let i = 0; i < sand.length; i++) n += sand[i];
  return n;
};
