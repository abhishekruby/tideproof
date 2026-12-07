import { redis } from '@devvit/web/server';
import type { ChampionResponse, Score } from '../../shared/api';
import { packBuild, parseActions, unpackBuild } from '../../shared/codec';
import { TIDE_TICKS } from '../../shared/sim/tide';

// Redis layout (docs/05-architecture.md §5.6), everything per UTC day and kept for 30 days.
export const TTL_S = 30 * 86_400;
export const ttl = (): Date => new Date(Date.now() + TTL_S * 1000);
export const scoresKey = (day: string): string => `day:${day}:scores`;
export const playedKey = (day: string): string => `day:${day}:played`;
export const castleKey = (day: string, name: string): string =>
  `day:${day}:castle:${name}`;

// One number that sorts the leaderboard: time dry first, then sand left standing as the tie-break.
const SAND_CAP = 999_999;
export const scoreOf = (
  ticks: number,
  survived: boolean,
  sandLeft: number
): number =>
  (survived ? TIDE_TICKS : Math.min(ticks, TIDE_TICKS - 1)) * (SAND_CAP + 1) +
  Math.min(SAND_CAP, Math.max(0, sandLeft));
export const splitScore = (score: number): Omit<Score, 'name'> => {
  const ticks = Math.floor(score / (SAND_CAP + 1));
  return { ticks, survived: ticks >= TIDE_TICKS };
};

// A player's best castle today, or the champion's when no name is given.
export const castleOf = async (
  day: string,
  who?: string
): Promise<ChampionResponse> => {
  const [top] = await redis.zRange(scoresKey(day), 0, 0, {
    by: 'rank',
    reverse: true,
  });
  const name = who ?? top?.member;
  if (!name) return null;
  const score = await redis.zScore(scoresKey(day), name);
  if (score === undefined) return null;
  const best = { member: name, score };
  const raw = await redis.get(castleKey(day, best.member));
  if (!raw) return null;
  const saved: unknown = JSON.parse(raw);
  if (typeof saved !== 'object' || saved === null || !('build' in saved))
    return null;
  const build = unpackBuild(saved.build);
  if (!build) return null;
  return {
    name: best.member,
    ticks: splitScore(best.score).ticks,
    build: packBuild(build),
    actions: parseActions('actions' in saved ? saved.actions : null),
  };
};
