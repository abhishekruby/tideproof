// Sample server replies for the trailer. Day conditions are the real ones from shared/day.ts;
// moatmaster_k's castle is a real build whose time comes from the sim (see replay.ts).
import { readFileSync } from 'node:fs';
const replay = JSON.parse(readFileSync(new URL('./out/replay.json', import.meta.url)));
const DAYS = {
  '2026-12-07': { number: 1, name: 'Glassy Morning', sky: 'sunny', conditions: { seed: 1085241201, startLevel: 56, maxLevel: 80, period: 158, waveHeight: 40, rogueTick: -1, budget: 31000 } },
  '2026-12-09': { number: 3, name: 'Restless Sea', sky: 'golden', conditions: { seed: 984575487, startLevel: 56, maxLevel: 80, period: 153, waveHeight: 45, rogueTick: 1050, budget: 28000 } },
  '2026-12-11': { number: 5, name: 'Spring Surge', sky: 'overcast', conditions: { seed: 1186054010, startLevel: 56, maxLevel: 88, period: 150, waveHeight: 50, rogueTick: 1109, budget: 32000 } },
  '2026-12-13': { number: 7, name: 'King Tide', sky: 'storm', conditions: { seed: 1152498772, startLevel: 56, maxLevel: 96, period: 146, waveHeight: 56, rogueTick: 1041, budget: 28000 } },
};
const others = [
  { name: 'moatmaster_k', ticks: replay.ticks, survived: false },
  { name: 'sandy_pip_fan', ticks: 1102, survived: false },
  { name: 'tidewatcher', ticks: 846, survived: false },
];
export const mockFor = (day = '2026-12-09') => ({
  today: { day, ...DAYS[day], triesLeft: 3, username: 'abhishekruby', me: null, top: others, total: 23, nextInMs: 9 * 3600_000 },
  castle: {
    me: { name: 'abhishekruby', ticks: 1800, survived: true, rank: 1, streak: 3 },
    top: [{ name: 'abhishekruby', ticks: 1800, survived: true }, ...others],
    total: 24, triesLeft: 2, ticks: 1800, survived: true, best: true,
  },
  replay,
});
