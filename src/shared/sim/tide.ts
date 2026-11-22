import { UNIT } from './beach.ts';

export const TPS = 60; // sim ticks per second
export const TIDE_TICKS = 30 * TPS;
const ROGUE_TICKS = 90;

export type Conditions = {
  seed: number; // day seed
  startLevel: number; // sea level (height units) while building and at tide start
  maxLevel: number; // sea level at the end of the tide
  period: number; // ticks between wave crests
  waveHeight: number; // crest height at full strength (height units)
  rogueTick: number; // tick the rogue wave starts, -1 = none
  budget: number; // sand for the whole day, build plus defence (height units)
};

// What the sea does this tick at its edge.
export type Forcing = { level: number; amp: number; phase: number };

// ponytail: one hand-tuned day for the toy; T9 (day.ts) generates these from the date.
export const SAMPLE_CONDITIONS: Conditions = {
  seed: 0x7d1e,
  startLevel: 7 * UNIT,
  maxLevel: 11 * UNIT,
  period: 150,
  waveHeight: 6 * UNIT,
  rogueTick: 1500,
  budget: 30000,
};

// 64-step integer sine, -127..127: floats are not allowed in the sim.
const SIN = [
  0, 12, 25, 37, 49, 60, 71, 81, 90, 98, 106, 112, 117, 122, 125, 126, 127, 126,
  125, 122, 117, 112, 106, 98, 90, 81, 71, 60, 49, 37, 25, 12, 0, -12, -25, -37,
  -49, -60, -71, -81, -90, -98, -106, -112, -117, -122, -125, -126, -127, -126,
  -125, -122, -117, -112, -106, -98, -90, -81, -71, -60, -49, -37, -25, -12,
];

// Gentle swell while building (not scored).
export const calm = (c: Conditions, tick: number): Forcing => ({
  level: c.startLevel,
  amp: c.waveHeight >> 2,
  phase: Math.floor((tick * 256) / c.period),
});

// Waves build through the tide: half height at the start, full height at the end.
export const forcingAt = (c: Conditions, tick: number): Forcing => {
  const level =
    c.startLevel +
    Math.floor(((c.maxLevel - c.startLevel) * tick) / TIDE_TICKS);
  let amp = Math.floor((c.waveHeight * (TIDE_TICKS + tick)) / (2 * TIDE_TICKS));
  if (
    c.rogueTick >= 0 &&
    tick >= c.rogueTick &&
    tick < c.rogueTick + ROGUE_TICKS
  ) {
    amp += c.waveHeight * 2;
  }
  return { level, amp, phase: Math.floor((tick * 256) / c.period) };
};

// One wave cycle of sea heights for this tick: peaked swells (squared sine).
export const swellTable = (f: Forcing, out: Int32Array): void => {
  for (let k = 0; k < 64; k++) {
    const s = SIN[k] + 127; // 0..254
    out[k] = f.level + Math.floor((f.amp * s * s) / (254 * 254)) - (f.amp >> 3);
  }
};

// Where (x, z) sits in the swell cycle: crests travel towards the shore (−x) at a slight angle,
// about 26 cells apart. Each crest is bent along the shore by up to ±4 cells and runs 3/4 to
// full height in places; the shape belongs to the crest (k counts crests), so it keeps its
// shape as it travels and the next one comes in different.
const crest = (f: Forcing, x: number, z: number): number =>
  (f.phase + x * 10 + z * 2) >> 8;

export const swellIndex = (f: Forcing, x: number, z: number): number => {
  const k = crest(f, x, z);
  const bend = ((SIN[(z + k * 13) & 63] ?? 0) * 40) >> 7;
  return ((f.phase + x * 10 + z * 2 + bend) >> 2) & 63;
};

// out of 256
export const swellReach = (f: Forcing, x: number, z: number): number =>
  224 + (((SIN[(z * 2 + crest(f, x, z) * 29) & 63] ?? 0) * 32) >> 7);
