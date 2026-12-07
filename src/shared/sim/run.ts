import {
  createBeach,
  groundAt,
  N,
  top,
  UNIT,
  WS,
  X,
  Z,
  type World,
} from './beach.ts';
import { step } from './step.ts';
import { calm, forcingAt, TIDE_TICKS, TPS, type Conditions } from './tide.ts';
import {
  applyTool,
  cleanActions,
  sandSpent,
  sandUsed,
  type Action,
} from './tools.ts';

// What the player hands over when they call the tide: their sand and where the flag stands.
export type Build = {
  sand: Int32Array;
  hard: Int32Array;
  ground: Int32Array; // the beach floor after digging
  flag: number;
};

export type Run = {
  world: World;
  conditions: Conditions;
  actions: readonly Action[]; // defence during the tide, sorted by tick
  next: number; // index of the next action to apply
  budget: number; // sand left for defending
  ticks: number;
  over: boolean;
  survived: boolean;
};

export type Result = { ticks: number; survived: boolean; sandLeft: number };

// Sand still falling or sliding when the tide is called gets a calm second to settle first.
const SETTLE_TICKS = TPS;
// The flag may settle a little; dropping further than this means the castle collapsed.
const MAX_FLAG_DROP = 3 * UNIT;

export const buildOf = (w: World): Build => ({
  sand: w.sand.slice(),
  hard: w.hard.slice(),
  ground: w.ground.slice(),
  flag: w.flag,
});

export const createRun = (
  build: Build,
  c: Conditions,
  actions: readonly Action[] = []
): Run => {
  if (
    build.sand.length !== N ||
    build.hard.length !== N ||
    build.ground.length !== N
  ) {
    throw new Error(`build must have ${N} cells`);
  }
  const world = createBeach(c.startLevel);
  for (let i = 0; i < N; i++) {
    const s = Math.max(0, build.sand[i]);
    world.sand[i] = s;
    world.hard[i] = Math.min(s, Math.max(0, build.hard[i]));
    // the beach can be dug into, never raised (sand goes on top as sand)
    const g = groundAt(i % X);
    world.ground[i] = Math.min(g, Math.max(0, build.ground[i]));
  }
  world.flag = build.flag >= 0 && build.flag < N ? build.flag : -1;
  // the sea starts calm and settled around the castle
  for (let i = 0; i < N; i++) {
    world.water[i] = Math.max(0, c.startLevel - top(world, i)) * WS;
  }
  for (let t = 0; t < SETTLE_TICKS; t++) step(world, calm(c, t));
  if (world.flag >= 0) world.flagBase = top(world, world.flag);
  return {
    world,
    conditions: c,
    actions,
    next: 0,
    budget: Math.max(0, c.budget - sandSpent(world)),
    ticks: 0,
    over: false,
    survived: false,
  };
};

export const flagFailed = (w: World): boolean => {
  const f = w.flag;
  if (f < 0) return true;
  if (top(w, f) < w.flagBase - MAX_FLAG_DROP) return true;
  const fx = f % X;
  const fz = (f - fx) / X;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = fx + dx;
      const z = fz + dz;
      if (x < 0 || x >= X || z < 0 || z >= Z) continue;
      const i = z * X + x;
      const surface = top(w, i) * WS + w.water[i];
      if (w.water[i] > 0 && surface >= (w.flagBase - (UNIT >> 1)) * WS)
        return true;
    }
  }
  return false;
};

// One tick of the tide. The client animation and the server score both go through here.
export const advance = (r: Run): void => {
  if (r.over) return;
  if (flagFailed(r.world)) {
    r.over = true;
    return;
  }
  if (r.ticks === TIDE_TICKS) {
    r.over = true;
    r.survived = true;
    return;
  }
  // defence actions logged for this tick (anything stale or out of order is ignored)
  while (r.next < r.actions.length) {
    const a = r.actions[r.next];
    if (a.tick > r.ticks) break;
    r.next++;
    if (a.tick === r.ticks)
      r.budget -= applyTool(r.world, a.tool, a.x, a.z, r.budget);
  }
  step(r.world, forcingAt(r.conditions, r.ticks));
  r.ticks++;
};

export const runTide = (
  build: Build,
  c: Conditions,
  actions: readonly Action[] = []
): Result => {
  const r = createRun(build, c, cleanActions(actions, TIDE_TICKS));
  while (!r.over) advance(r);
  return {
    ticks: r.ticks,
    survived: r.survived,
    sandLeft: sandUsed(r.world.sand),
  };
};

// Sand a build costs, counted the way createRun reads it (negative sand and raised beach ignored),
// so the server can refuse a castle bigger than the day's bucket.
export const buildCost = (b: Build): number => {
  let n = 0;
  for (let i = 0; i < N; i++) {
    const g = groundAt(i % X);
    n +=
      Math.max(0, b.sand[i] ?? 0) +
      Math.min(g, Math.max(0, b.ground[i] ?? 0)) -
      g;
  }
  return Math.max(0, n);
};
