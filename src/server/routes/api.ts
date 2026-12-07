import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  CastleResponse,
  ChampionResponse,
  ErrorResponse,
  Mine,
  Score,
  ShareResponse,
  TodayResponse,
} from '../../shared/api';
import { packBuild, parseActions, unpackBuild } from '../../shared/codec';
import { msToNextDay, today } from '../../shared/day';
import { buildCost, runTide } from '../../shared/sim/run';
import { TIDE_TICKS, TPS } from '../../shared/sim/tide';
import {
  castleKey,
  castleOf,
  playedKey,
  scoreOf,
  scoresKey,
  splitScore,
  TTL_S,
  ttl,
} from '../core/keys';

export const api = new Hono();

const TOP = 5;
export const TRIES = 3; // scored tides per player per day; the best one counts

const topOf = async (day: string): Promise<Score[]> => {
  const rows = await redis.zRange(scoresKey(day), 0, TOP - 1, {
    by: 'rank',
    reverse: true,
  });
  return rows.map((r) => ({ name: r.member, ...splitScore(r.score) }));
};

// rank 1 = best; null if they haven't scored today
const mineOf = async (day: string, name: string): Promise<Mine | null> => {
  const [score, rank, total, user] = await Promise.all([
    redis.zScore(scoresKey(day), name),
    redis.zRank(scoresKey(day), name),
    redis.zCard(scoresKey(day)),
    redis.hGetAll(`user:${name}`),
  ]);
  if (score === undefined || rank === undefined) return null;
  return {
    name,
    ...splitScore(score),
    rank: total - rank,
    streak: Number(user.streak ?? 0) || 1,
  };
};

const triesUsed = async (day: string, name: string): Promise<number> =>
  Number((await redis.hGet(playedKey(day), name)) ?? 0);

api.get('/today', async (c) => {
  const day = today();
  const name = (await reddit.getCurrentUsername()) ?? null;
  const [me, top, total, used] = await Promise.all([
    name ? mineOf(day.key, name) : null,
    topOf(day.key),
    redis.zCard(scoresKey(day.key)),
    name ? triesUsed(day.key, name) : TRIES,
  ]);
  return c.json<TodayResponse>({
    day: day.key,
    number: day.number,
    name: day.name,
    sky: day.sky,
    conditions: day.conditions,
    triesLeft: Math.max(0, TRIES - used),
    username: name,
    me,
    top,
    total,
    nextInMs: msToNextDay(),
  });
});

// A scored tide: the server replays the build and the defence log itself, so the score can't be
// faked by a modified client. Three per player per day; the best one stands.
api.post('/castle', async (c) => {
  const name = await reddit.getCurrentUsername();
  if (!name) return c.json<ErrorResponse>({ error: 'Log in to score' }, 401);
  const body: unknown = await c.req.json().catch(() => null);
  if (typeof body !== 'object' || body === null)
    return c.json<ErrorResponse>({ error: 'Bad request' }, 400);
  const day = today();
  if (!('day' in body) || body.day !== day.key)
    return c.json<ErrorResponse>({ error: 'A new tide came in. Reload!' }, 409);
  const build = unpackBuild('build' in body ? body.build : null);
  if (!build) return c.json<ErrorResponse>({ error: 'Bad castle' }, 400);
  if (buildCost(build) > day.conditions.budget)
    return c.json<ErrorResponse>(
      { error: 'More sand than the bucket holds' },
      400
    );
  const actions = parseActions('actions' in body ? body.actions : null);

  // claim a try first (atomic), so parallel requests can't get extra tries
  const used = await redis.hIncrBy(playedKey(day.key), name, 1);
  await redis.expire(playedKey(day.key), TTL_S);
  if (used > TRIES)
    return c.json<ErrorResponse>({ error: 'No scored tries left today' }, 409);

  const result = runTide(build, day.conditions, actions);
  const ticks = Math.min(result.ticks, TIDE_TICKS);
  const score = scoreOf(ticks, result.survived, result.sandLeft);
  const before = await redis.zScore(scoresKey(day.key), name);
  const best = before === undefined || score > before;
  if (best) {
    // only a better tide replaces the castle on the board (and its replay)
    await redis.zAdd(scoresKey(day.key), { member: name, score });
    await redis.expire(scoresKey(day.key), TTL_S);
    await redis.set(
      castleKey(day.key, name),
      JSON.stringify({ build: packBuild(build), actions }),
      { expiration: ttl() }
    );
  }

  // streak: consecutive days with a scored castle
  const user = await redis.hGetAll(`user:${name}`);
  const last = Number(user.last ?? 0);
  const streak =
    last === day.number - 1
      ? Number(user.streak ?? 0) + 1
      : last === day.number
        ? Number(user.streak ?? 1)
        : 1;
  await redis.hSet(`user:${name}`, {
    last: String(day.number),
    streak: String(streak),
    best: String(Math.max(Number(user.best ?? 0), ticks)),
  });

  const [me, top, total] = await Promise.all([
    mineOf(day.key, name),
    topOf(day.key),
    redis.zCard(scoresKey(day.key)),
  ]);
  if (!me) return c.json<ErrorResponse>({ error: 'Score not saved' }, 500);
  return c.json<CastleResponse>({
    me: { ...me, streak },
    top,
    total,
    triesLeft: Math.max(0, TRIES - used),
    ticks,
    survived: result.survived,
    best,
  });
});

// Anyone's best castle today (default: the champion's), to watch its tide.
api.get('/castle/:name?', async (c) => {
  return c.json<ChampionResponse>(
    await castleOf(today().key, c.req.param('name'))
  );
});

// Posts the player's result as a comment under the post: the comment section is the beach.
api.post('/share', async (c) => {
  const name = await reddit.getCurrentUsername();
  const { postId } = context;
  if (!name || !postId)
    return c.json<ShareResponse>(
      { ok: false, message: 'Log in to share' },
      401
    );
  const day = today();
  const me = await mineOf(day.key, name);
  if (!me)
    return c.json<ShareResponse>(
      { ok: false, message: 'Score a castle first' },
      400
    );
  const total = await redis.zCard(scoresKey(day.key));
  const medal = me.survived
    ? '🥇 TIDEPROOF!'
    : me.ticks >= 20 * TPS
      ? '🥈'
      : me.ticks >= 10 * TPS
        ? '🥉'
        : '💦';
  const time = me.survived ? '30.0' : (me.ticks / TPS).toFixed(1);
  // spoiler-free strip of the tide, one block per 3 s: castle standing, then sea
  const dry = me.survived ? 10 : Math.floor(me.ticks / (3 * TPS));
  const strip =
    '🏰'.repeat(dry) + '🌊'.repeat(10 - dry) + (me.survived ? '🚩' : '');
  const text = `Tideproof Day ${day.number} · ${day.name}  \n${strip}  \n**${time} s** ${medal} · #${me.rank} of ${total} today`;
  try {
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
  } catch {
    // user actions not allowed here: the app posts it, naming them
    await reddit.submitComment({
      id: postId,
      text: `u/${name}: ${text}`,
      runAs: 'APP',
    });
  }
  return c.json<ShareResponse>({ ok: true, message: 'Posted to the comments' });
});
