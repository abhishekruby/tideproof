import { Hono } from 'hono';
import { dailyRollover } from '../core/post';

export const scheduler = new Hono();

scheduler.post('/daily', async (c) => {
  try {
    const post = await dailyRollover();
    return c.json({ status: 'ok', postId: post.id });
  } catch (e) {
    console.error('daily post failed', e);
    return c.json({ status: 'error' }, 500);
  }
});
