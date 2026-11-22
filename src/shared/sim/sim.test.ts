import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBeach, N, type World } from './beach.ts';
import { hash32 } from './prng.ts';
import { advance, buildOf, createRun, runTide, type Build } from './run.ts';
import { step } from './step.ts';
import {
  calm,
  SAMPLE_CONDITIONS as C,
  TIDE_TICKS,
  type Conditions,
} from './tide.ts';
import { applyTool, plantFlag, sandSpent, type Action } from './tools.ts';

// Fixture builds, made the way a player makes them, then settled by the calm sea.
const make = (draw: (w: World) => void): Build => {
  const w = createBeach(C.startLevel);
  draw(w);
  for (let t = 0; t < 120; t++) step(w, calm(C, t));
  return buildOf(w);
};
const buckets = (w: World, at: [number, number][]): void => {
  for (const [x, z] of at) applyTool(w, 'bucket', x, z, 1e9);
};
const pile = (w: World, x: number, z: number, pours: number): void => {
  for (let k = 0; k < pours; k++) applyTool(w, 'pour', x, z, 1e9);
};

const FIXTURES: Record<string, Build> = {
  noFlag: make((w) => buckets(w, [[30, 32]])),
  bareFlag: make((w) => plantFlag(w, 30, 32)),
  lazyPile: make((w) => {
    pile(w, 30, 32, 120);
    plantFlag(w, 30, 32);
  }),
  oneTower: make((w) => {
    buckets(w, [[30, 32]]);
    plantFlag(w, 30, 32);
  }),
  twoStack: make((w) => {
    buckets(w, [
      [30, 32],
      [30, 32],
    ]);
    plantFlag(w, 30, 32);
  }),
  castle: make((w) => {
    buckets(w, [
      [30, 24],
      [30, 40],
      [38, 32],
      [30, 32],
      [30, 32],
    ]);
    plantFlag(w, 30, 32);
  }),
  shoreTwo: make((w) => {
    buckets(w, [
      [46, 32],
      [46, 32],
    ]);
    plantFlag(w, 46, 32);
  }),
};
const fixture = (name: string): Build => {
  const b = FIXTURES[name];
  if (!b) throw new Error(`no fixture ${name}`);
  return b;
};
const ticks = (
  name: string,
  c: Conditions = C,
  actions: Action[] = []
): number => runTide(fixture(name), c, actions).ticks;

const OTHER_DAY: Conditions = {
  ...C,
  seed: 0x1234,
  period: 110,
  rogueTick: -1,
};

// Golden values: tick counts per fixture on two tides. A sim change that moves any of these
// must update them on purpose, with the reason in the commit message.
const GOLDEN: Record<string, [number, number]> = {
  noFlag: [0, 0],
  bareFlag: [449, 548],
  lazyPile: [844, 824],
  oneTower: [1106, 1114],
  twoStack: [1580, 1579],
  castle: [1800, 1800],
  shoreTwo: [659, 681],
};

void test('golden tick counts', () => {
  const actual: Record<string, [number, number]> = {};
  for (const name of Object.keys(FIXTURES))
    actual[name] = [ticks(name), ticks(name, OTHER_DAY)];
  assert.deepEqual(actual, GOLDEN);
});

void test('same build, day and defence give the same beach, tick by tick', () => {
  const actions: Action[] = [
    { tick: 200, tool: 'bucket', x: 38, z: 32 },
    { tick: 450, tool: 'pour', x: 36, z: 30 },
  ];
  const a = createRun(fixture('twoStack'), C, actions);
  const b = createRun(fixture('twoStack'), C, actions);
  for (let t = 0; t < 900; t++) {
    advance(a);
    advance(b);
    if (t % 100 === 0)
      assert.equal(
        hash32(new Uint8Array(a.world.sand.buffer)),
        hash32(new Uint8Array(b.world.sand.buffer)),
        `tick ${t}`
      );
  }
  assert.equal(
    hash32(new Uint8Array(a.world.water.buffer)),
    hash32(new Uint8Array(b.world.water.buffer))
  );
});

void test('the skill ladder: bare flag < sand pile < one tower < two towers', () => {
  assert.ok(ticks('bareFlag') < ticks('lazyPile'));
  assert.ok(ticks('lazyPile') < ticks('oneTower'));
  assert.ok(ticks('oneTower') < ticks('twoStack'));
});

void test('a big castle survives the full tide', () => {
  const r = runTide(fixture('castle'), C);
  assert.equal(r.survived, true);
  assert.equal(r.ticks, TIDE_TICKS);
});

void test('building at the waterline is worse than further up the beach', () => {
  assert.ok(ticks('shoreTwo') < ticks('twoStack'));
});

void test('defending during the tide can save a castle', () => {
  const undefended = ticks('oneTower');
  // a second tower set down beside the first, early in the tide, on the sea side
  const defended = ticks('oneTower', C, [
    { tick: 60, tool: 'bucket', x: 37, z: 32 },
  ]);
  assert.ok(defended > undefended, `defended ${defended} vs ${undefended}`);
});

void test('defence cannot spend more sand than the day allows', () => {
  const r = createRun(fixture('castle'), C, [
    { tick: 0, tool: 'bucket', x: 20, z: 10 },
  ]);
  const before = r.budget;
  advance(r);
  assert.ok(r.budget >= 0 && r.budget <= before);
});

void test('digging moves sand instead of deleting it, and costs nothing', () => {
  const w = createBeach(C.startLevel);
  applyTool(w, 'bucket', 30, 32, 1e9);
  const spent = sandSpent(w);
  const floor = w.ground[32 * 84 + 20] ?? 0;
  for (let k = 0; k < 20; k++) applyTool(w, 'dig', 20, 32, 0);
  assert.equal(sandSpent(w), spent);
  assert.ok(
    (w.ground[32 * 84 + 20] ?? 0) < floor,
    'the hole goes into the beach'
  );
  assert.ok((w.sand[32 * 84 + 22] ?? 0) > 0, 'the dug sand lands on the rim');
});

void test('a build without a flag scores nothing', () => {
  assert.equal(ticks('noFlag'), 0);
});

void test('a wrong-sized build is rejected', () => {
  const ten = new Int32Array(10);
  assert.throws(() =>
    createRun({ sand: ten, hard: ten, ground: ten, flag: 0 }, C)
  );
});

void test('server re-sim stays inside the 3 s budget', () => {
  const t0 = performance.now();
  runTide(fixture('castle'), C);
  const ms = performance.now() - t0;
  assert.ok(ms < 3000, `took ${ms.toFixed(0)} ms`);
});

void test('the beach has the expected size', () => {
  assert.equal(N, 84 * 64);
});

// QA-001: a fractional or NaN input must never buy sand for free
void test('bad tool input spends nothing and never poisons the budget', () => {
  const w = createBeach(C.startLevel);
  assert.equal(applyTool(w, 'bucket', 25.5, 32, 1e9), 0);
  assert.equal(applyTool(w, 'bucket', 25, 32, NaN), 0);
  const r = createRun(fixture('oneTower'), C, [
    { tick: 0, tool: 'bucket', x: 25.5, z: 32 },
    ...Array.from({ length: 60 }, (_, i) => ({
      tick: 1 + i,
      tool: 'bucket' as const,
      x: 25,
      z: 32,
    })),
  ]);
  for (let t = 0; t < 70; t++) advance(r);
  assert.ok(Number.isFinite(r.budget) && r.budget >= 0, `budget ${r.budget}`);
});

// QA-009: digging the sea slope must not push the beach below zero
void test('digging never takes the beach below zero', () => {
  const w = createBeach(C.startLevel);
  for (let k = 0; k < 20; k++)
    for (let x = 60; x < 84; x++) applyTool(w, 'dig', x, 32, 0);
  assert.ok(w.ground.every((g) => g >= 0));
});

// QA-011: the server sorts and filters a defence log before replaying it
void test('an unsorted defence log scores the same as the sorted one', () => {
  const b = fixture('oneTower');
  const log: Action[] = [
    { tick: 100, tool: 'bucket', x: 35, z: 32 },
    { tick: 10, tool: 'bucket', x: 38, z: 32 },
  ];
  const sorted = [...log].sort((a, c) => a.tick - c.tick);
  const junk: Action[] = [{ tick: -5, tool: 'bucket', x: 30, z: 30 }, ...log];
  assert.deepEqual(runTide(b, C, log), runTide(b, C, sorted));
  assert.deepEqual(runTide(b, C, junk), runTide(b, C, sorted));
});
