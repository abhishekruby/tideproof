import { context, reddit } from '@devvit/web/server';
import { dayKey, today } from '../../shared/day';
import { TPS } from '../../shared/sim/tide';
import { champion } from './keys';

// Today's post. Every post plays today's tide (the server's date), so an older post or the demo
// post is never stale.
export const createPost = async () => {
  const day = today();
  return await reddit.submitCustomPost({
    title: `🏖️ Tideproof Day ${day.number}: ${day.name}`,
    textFallback: {
      text: `One bucket of sand, one tide. Build a sandcastle and keep Pip the knight dry. Today: ${day.name}.`,
    },
  });
};

// 00:00 UTC: crown yesterday's longest survivor, then open today's beach.
export const dailyRollover = async () => {
  const post = await createPost();
  const best = await champion(dayKey(Date.now() - 86_400_000));
  if (!best) return post;
  const time = (best.ticks / TPS).toFixed(1);
  try {
    const comment = await reddit.submitComment({
      id: post.id,
      text: `👑 Yesterday's champion: u/${best.name}, dry for ${time} s. Can you beat it today?`,
      runAs: 'APP',
    });
    await comment.distinguish(true);
  } catch (e) {
    console.error('champion comment failed', e);
  }
  try {
    await reddit.setUserFlair({
      subredditName: context.subredditName ?? '',
      username: best.name,
      text: '👑 Tideproof',
    });
  } catch (e) {
    console.error('champion flair failed', e);
  }
  return post;
};
