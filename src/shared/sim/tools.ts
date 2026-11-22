import { groundAt, top, UNIT, X, Z, type World } from './beach.ts';

// Build and defence tools. Shared, so the server replays defence actions exactly as the client did.
export type Tool = 'bucket' | 'pour' | 'dig';
export type Action = { tick: number; tool: Tool; x: number; z: number };

const BUCKET_R2 = 18; // tower radius² in cells (about 4.2 cells)
const RIM_R2 = 9; // cells further out than this are the rim
const TOWER = 12 * UNIT;
const MERLON = 2 * UNIT; // battlements: every other rim cell stands taller
const POUR = UNIT + (UNIT >> 1); // sand added at the centre per pour tick
const DIG = UNIT; // dug per tick at the centre of the spade
const DIG_FLOOR = 3 * UNIT; // how far below the beach a hole can go

// Integer cells only: a fractional coordinate would index past the arrays and turn costs into NaN.
const inside = (x: number, z: number): boolean =>
  Number.isInteger(x) &&
  Number.isInteger(z) &&
  x >= 0 &&
  x < X &&
  z >= 0 &&
  z < Z;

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

// What a bucket at this cell would cost now (0 = nothing to add), so the client can say "not
// enough sand" instead of faking a drop.
export const bucketCost = (w: World, x: number, z: number): number =>
  inside(x, z) ? bucketPlan(w, x, z, false) : 0;

// Applies a tool at a cell if the budget covers it. Returns the sand spent (0 if nothing happened).
export const applyTool = (
  w: World,
  tool: Tool,
  x: number,
  z: number,
  budget: number
): number => {
  if (!inside(x, z) || !(budget >= 0)) return 0; // also rejects a NaN budget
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
  if (tool === 'dig') return dig(w, x, z);
  return 0;
};

// A defence log as the server should trust it: known tools, integer cells, ticks inside the tide,
// in tick order (stable, so same-tick actions keep the order they were made in).
export const cleanActions = (
  actions: readonly Action[],
  maxTick: number
): Action[] =>
  actions
    .filter(
      (a) =>
        (a.tool === 'bucket' || a.tool === 'pour' || a.tool === 'dig') &&
        Number.isInteger(a.tick) &&
        a.tick >= 0 &&
        a.tick < maxTick &&
        inside(a.x, a.z)
    )
    .sort((a, b) => a.tick - b.tick);

// Digging moves sand, it doesn't delete it: the hole goes into castle sand and then the beach
// itself, and what comes out is thrown onto a rim around the hole. Moats fill with seawater.
const dig = (w: World, x: number, z: number): number => {
  let moved = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!inside(x + dx, z + dz)) continue;
      const i = (z + dz) * X + x + dx;
      let n = dx === 0 && dz === 0 ? DIG : DIG >> 1;
      const fromSand = Math.min(w.sand[i], n);
      w.sand[i] -= fromSand;
      if (w.hard[i] > w.sand[i]) w.hard[i] = w.sand[i];
      n -= fromSand;
      const fromBeach = Math.min(
        n,
        Math.max(0, w.ground[i] - Math.max(0, groundAt(x + dx) - DIG_FLOOR))
      );
      w.ground[i] -= fromBeach;
      moved += fromSand + fromBeach;
    }
  }
  // throw it evenly onto the ring of cells just outside the spade
  const ring: number[] = [];
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (
        (dx === -2 || dx === 2 || dz === -2 || dz === 2) &&
        inside(x + dx, z + dz)
      ) {
        ring.push((z + dz) * X + x + dx);
      }
    }
  }
  if (ring.length === 0) return 0;
  const share = Math.floor(moved / ring.length);
  let rest = moved - share * ring.length;
  for (const i of ring) {
    w.sand[i] += share + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
  }
  return 0;
};

// Sand the player has added to the beach: what's on it, minus anything dug out of the beach
// itself (digging moves sand around, it doesn't cost any).
export const sandSpent = (w: World): number => {
  let n = 0;
  for (let i = 0; i < w.sand.length; i++)
    n += w.sand[i] + w.ground[i] - groundAt(i % X);
  return Math.max(0, n);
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
