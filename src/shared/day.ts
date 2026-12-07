import { hash32, mulberry32 } from './sim/prng.ts';
import { UNIT } from './sim/beach.ts';
import type { Conditions } from './sim/tide.ts';

// The daily tide. Everything comes from the UTC date, so every player (and the server) gets the
// same sea without storing anything. Difficulty follows the week: Monday is gentle, Sunday is the
// King Tide. Each knob stays close to the hand-tuned sample day, so every day is solvable
// (pinned by day.test.ts) without a calibration bot.

// The day's light and weather (looks only, never the sim): rougher seas get darker skies.
export type Sky = 'sunny' | 'golden' | 'overcast' | 'storm';
const SKIES: Sky[] = [
  'sunny',
  'sunny',
  'golden',
  'golden',
  'overcast',
  'overcast',
  'storm',
];

export type Day = {
  key: string; // YYYY-MM-DD, UTC
  number: number; // Day 1 = launch day
  name: string; // "Choppy Waters"
  sky: Sky;
  conditions: Conditions;
};

const LAUNCH = Date.UTC(2026, 11, 7); // Day 1
const DAY_MS = 86_400_000;

// 0 = Monday (gentlest) … 6 = Sunday (King Tide)
const NAMES: string[][] = [
  ['Lazy Low Tide', 'Sleepy Swell', 'Glassy Morning'],
  ['Gentle Swell', 'Easy Breakers', 'Sunny Shallows'],
  ['Choppy Waters', 'Brisk Breakers', 'Restless Sea'],
  ['Rolling Surf', 'Steady Surge', 'Whitecap Day'],
  ['Rough Surf', 'Big Swell', 'Spring Surge'],
  ['Storm Surge', 'Heavy Seas', 'Wild Water'],
  ['King Tide', 'King Tide', 'King Tide'],
];

export const dayKey = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 10);

export const dayFor = (key: string): Day => {
  const ms = Date.parse(`${key}T00:00:00Z`);
  const seed = hash32(new TextEncoder().encode(`tideproof:${key}`));
  const rnd = mulberry32(seed);
  const week = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  const pick = (n: number): number => rnd() % n;
  const names = NAMES[week] ?? ['King Tide'];
  return {
    key,
    number: Math.max(1, Math.floor((ms - LAUNCH) / DAY_MS) + 1),
    name: names[pick(names.length)] ?? 'King Tide',
    sky: SKIES[week] ?? 'sunny',
    conditions: {
      seed,
      startLevel: 7 * UNIT,
      maxLevel: 10 * UNIT + (week >= 4 ? UNIT : 0) + (week === 6 ? UNIT : 0),
      period: 130 + pick(41),
      waveHeight: 5 * UNIT + Math.floor((week * 2 * UNIT) / 6),
      rogueTick: week < 2 ? -1 : 900 + pick(700),
      budget: 28_000 + pick(5) * 1000,
    },
  };
};

export const today = (now: number = Date.now()): Day => dayFor(dayKey(now));

// Seconds until the next tide (00:00 UTC), for "next tide in 5 h".
export const msToNextDay = (now: number = Date.now()): number =>
  DAY_MS - (now % DAY_MS);
