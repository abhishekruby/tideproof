// A real castle for the trailer's leaderboard: the balance test's reference castle on Day 3.
// Its time comes from the sim, so tapping its name replays exactly what the board says.
// node --experimental-strip-types scripts/trailer/replay.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { dayFor } from '../../src/shared/day.ts';
import { createBeach } from '../../src/shared/sim/beach.ts';
import { buildOf, runTide } from '../../src/shared/sim/run.ts';
import { applyTool, plantFlag } from '../../src/shared/sim/tools.ts';
import { step } from '../../src/shared/sim/step.ts';
import { calm } from '../../src/shared/sim/tide.ts';
import { packBuild } from '../../src/shared/codec.ts';

const c = dayFor('2026-12-09').conditions;
const w = createBeach(c.startLevel);
let budget = c.budget;
for (const [x, z] of [[30, 24], [30, 40], [38, 32], [30, 32], [30, 32]] as const)
  budget -= applyTool(w, 'bucket', x, z, budget);
plantFlag(w, 30, 32);
for (let t = 0; t < 120; t++) step(w, calm(c, t));
const build = buildOf(w);
const r = runTide(build, c);
const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('replay.json', out), JSON.stringify({ name: 'moatmaster_k', ticks: r.ticks, build: packBuild(build), actions: [] }));
console.log('moatmaster_k', r.ticks, r.survived);
