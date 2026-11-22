import { N, top, UNIT, WS, X, Z, type World } from './beach.ts';
import { swellIndex, swellReach, swellTable, type Forcing } from './tide.ts';

// Shallow water on a height map ("virtual pipes"): each cell pushes water to its four neighbours
// in proportion to the difference in water surface, with momentum kept in the flux.
const FLOW = 4; // share of a surface difference passed on per tick, out of 16
const KEEP = 230; // flux momentum kept per tick, out of 256

// Wave damage: water beside a wall that sticks out of it chips the wall away in chunks.
const CHUNK = 2 * UNIT; // sand knocked off a wall cell per chunk
const LOOSE_CHUNK = 90; // damage needed to knock a chunk off loose sand
const HARD_CHUNK = 180; // ... and off packed (bucket) sand
const WET_DAMAGE = 6; // damage per tick from still water
// Loose sand on the bed is washed along by moving water.
const WASH_MIN = 6; // outflow needed before sand moves
const WASH_SHIFT = 5; // sand moved = (outflow - WASH_MIN) >> WASH_SHIFT

// Angle of repose: the height difference loose sand holds before it slides.
const DRY_REPOSE = UNIT;
const WET_REPOSE = UNIT + (UNIT >> 1); // wet sand stands a little steeper than dry

const scale = (f: number, have: number, out: number): number =>
  out > have ? Math.floor((f * have) / out) : f;

// Scratch: water surface per cell for this tick (one world steps at a time).
const surf = new Int32Array(N);

const flux = (w: World): void => {
  const { ground, sand, water, fl, fr, fb, ff } = w;
  for (let i = 0; i < N; i++) surf[i] = (ground[i] + sand[i]) * WS + water[i];
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const i = z * X + x;
      const have = water[i];
      if (have === 0) {
        // a dry cell sends nothing
        fr[i] = 0;
        fl[i] = 0;
        ff[i] = 0;
        fb[i] = 0;
        continue;
      }
      const s = surf[i];
      let r = 0;
      let l = 0;
      let f = 0;
      let b = 0;
      if (x < X - 1)
        r = Math.max(
          0,
          ((fr[i] * KEEP) >> 8) + (((s - surf[i + 1]) * FLOW) >> 4)
        );
      if (x > 0)
        l = Math.max(
          0,
          ((fl[i] * KEEP) >> 8) + (((s - surf[i - 1]) * FLOW) >> 4)
        );
      if (z < Z - 1)
        f = Math.max(
          0,
          ((ff[i] * KEEP) >> 8) + (((s - surf[i + X]) * FLOW) >> 4)
        );
      if (z > 0)
        b = Math.max(
          0,
          ((fb[i] * KEEP) >> 8) + (((s - surf[i - X]) * FLOW) >> 4)
        );
      // never send more water than the cell holds
      const out = r + l + f + b;
      fr[i] = scale(r, have, out);
      fl[i] = scale(l, have, out);
      ff[i] = scale(f, have, out);
      fb[i] = scale(b, have, out);
    }
  }
};

const move = (w: World): void => {
  const { water, fl, fr, fb, ff } = w;
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const i = z * X + x;
      let d = -(fr[i] + fl[i] + ff[i] + fb[i]);
      if (x > 0) d += fr[i - 1];
      if (x < X - 1) d += fl[i + 1];
      if (z > 0) d += ff[i - X];
      if (z < Z - 1) d += fb[i + X];
      water[i] += d;
    }
  }
};

// The open sea is steered towards travelling swells; the fluid sim takes over towards the shore,
// where waves break and run up. Pushing waves the whole way through the fluid damps them flat.
const OPEN_SEA = 62; // swell steering starts here and reaches full strength at the edge
const swell = new Int32Array(64);
const sea = (w: World, f: Forcing): void => {
  swellTable(f, swell);
  for (let x = OPEN_SEA; x < X; x++) {
    const pull = Math.min(16, ((x - OPEN_SEA) * 16) / (X - 1 - OPEN_SEA)) | 0; // out of 16
    for (let z = 0; z < Z; z++) {
      const i = z * X + x;
      const s = top(w, i) * WS + w.water[i];
      const wave = swell[swellIndex(f, x, z)] - f.level;
      const target = (f.level + ((wave * swellReach(f, x, z)) >> 8)) * WS;
      w.water[i] = Math.max(0, w.water[i] + (((target - s) * pull) >> 4));
    }
  }
};

// Takes up to n from a cell's sand, loose first. Returns what it took.
const take = (w: World, i: number, n: number): number => {
  const got = Math.min(n, w.sand[i]);
  w.sand[i] -= got;
  if (w.hard[i] > w.sand[i]) w.hard[i] = w.sand[i];
  return got;
};

const hitWall = (w: World, i: number, j: number, force: number): void => {
  if (w.sand[j] === 0) return;
  if (top(w, j) * WS <= top(w, i) * WS + w.water[i] - UNIT * WS) return;
  w.wet[j] = 1;
  w.dmg[j] += force;
  const need = w.hard[j] > 0 ? HARD_CHUNK : LOOSE_CHUNK;
  if (w.dmg[j] < need) return;
  w.dmg[j] -= need;
  w.sand[i] += take(w, j, CHUNK); // the chunk falls into the water as loose sand
};

const erode = (w: World): void => {
  const { water, sand, hard, fl, fr, fb, ff } = w;
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const i = z * X + x;
      if (water[i] === 0) continue;
      // nothing to wear away here: no sand in or around this cell
      if (
        sand[i] === 0 &&
        (x === 0 || sand[i - 1] === 0) &&
        (x === X - 1 || sand[i + 1] === 0) &&
        (z === 0 || sand[i - X] === 0) &&
        (z === Z - 1 || sand[i + X] === 0)
      )
        continue;
      if (sand[i] > 0) w.wet[i] = 1;
      const out = (fr[i] + fl[i] + ff[i] + fb[i]) >> 4; // in height units
      const force = WET_DAMAGE + out;
      if (x > 0) hitWall(w, i, i - 1, force);
      if (x < X - 1) hitWall(w, i, i + 1, force);
      if (z > 0) hitWall(w, i, i - X, force);
      if (z < Z - 1) hitWall(w, i, i + X, force);
      // loose sand on the bed rides along with the strongest outflow
      const loose = sand[i] - hard[i];
      if (loose <= 0 || out <= WASH_MIN) continue;
      let j = i;
      let best = 0;
      if (x < X - 1 && fr[i] > best) {
        j = i + 1;
        best = fr[i];
      }
      if (x > 0 && fl[i] > best) {
        j = i - 1;
        best = fl[i];
      }
      if (z < Z - 1 && ff[i] > best) {
        j = i + X;
        best = ff[i];
      }
      if (z > 0 && fb[i] > best) j = i - X;
      if (j === i) continue;
      const n = Math.min(loose, (out - WASH_MIN) >> WASH_SHIFT);
      sand[i] -= n;
      sand[j] += n;
    }
  }
};

const slidePair = (w: World, i: number, j: number): void => {
  if (w.sand[i] === 0 && w.sand[j] === 0) return;
  let hi = i;
  let lo = j;
  let diff = top(w, i) - top(w, j);
  if (diff < 0) {
    hi = j;
    lo = i;
    diff = -diff;
  }
  const loose = w.sand[hi] - w.hard[hi];
  if (loose <= 0) return;
  const hold = w.wet[hi] ? WET_REPOSE : DRY_REPOSE;
  if (diff <= hold) return;
  const n = Math.min(loose, (diff - hold + 3) >> 2);
  w.sand[hi] -= n;
  w.sand[lo] += n;
  if (w.wet[hi]) w.wet[lo] = 1;
};

// Loose sand slides until it rests at its angle of repose. Packed sand stands.
const slump = (w: World): void => {
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const i = z * X + x;
      if (x < X - 1) slidePair(w, i, i + 1);
      if (z < Z - 1) slidePair(w, i, i + X);
    }
  }
};

// One deterministic tick: integer maths only, fixed scan order.
export const step = (w: World, f: Forcing): void => {
  w.tick++;
  sea(w, f);
  flux(w);
  move(w);
  sea(w, f);
  erode(w);
  slump(w);
};
