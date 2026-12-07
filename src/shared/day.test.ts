import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayFor, dayKey } from './day.ts';
import { createBeach, type World } from './sim/beach.ts';
import { buildOf, runTide, type Build } from './sim/run.ts';
import { step } from './sim/step.ts';
import { calm, SAMPLE_CONDITIONS, TIDE_TICKS, TPS } from './sim/tide.ts';
import { applyTool, plantFlag, sandSpent } from './sim/tools.ts';

const make = (towers: [number, number][]): Build => {
  const w: World = createBeach(SAMPLE_CONDITIONS.startLevel);
  for (const [x, z] of towers) applyTool(w, 'bucket', x, z, 1e9);
  plantFlag(w, 30, 32);
  for (let t = 0; t < 120; t++) step(w, calm(SAMPLE_CONDITIONS, t));
  return buildOf(w);
};
// A decent castle (towers in front and to the sides, a double keep) and a lazy single tower.
const CASTLE = make([
  [30, 24],
  [30, 40],
  [38, 32],
  [30, 32],
  [30, 32],
]);
const LAZY = make([[30, 32]]);

void test('the date decides the day, the same for everyone', () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 7, 23, 59)), '2026-12-07');
  assert.equal(dayFor('2026-12-07').number, 1);
  assert.equal(dayFor('2026-12-13').name, 'King Tide'); // a Sunday
  assert.deepEqual(dayFor('2026-12-09'), dayFor('2026-12-09'));
  assert.notDeepEqual(
    dayFor('2026-12-09').conditions,
    dayFor('2026-12-10').conditions
  );
});

// Calibration: over a whole week a good castle is always worth building (silver or better) and
// a lazy tower never survives, so every day is solvable but never trivial.
void test('every day of the week is fair: castles last, lazy towers fall', () => {
  for (let d = 7; d <= 13; d++) {
    const day = dayFor(`2026-12-${String(d).padStart(2, '0')}`);
    const c = day.conditions;
    assert.ok(sandSpent(createBeach(c.startLevel)) === 0);
    const good = runTide(CASTLE, c).ticks;
    const lazy = runTide(LAZY, c).ticks;
    assert.ok(good >= 20 * TPS, `${day.key} ${day.name}: castle ${good}`);
    assert.ok(lazy < TIDE_TICKS, `${day.key} ${day.name}: lazy ${lazy}`);
  }
});
