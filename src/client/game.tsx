import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import type {
  CastleRequest,
  CastleResponse,
  ChampionResponse,
  ErrorResponse,
  ShareResponse,
  TodayResponse,
} from '../shared/api';
import { packBuild } from '../shared/codec';
import { setConditions, Toy, type Online } from './toy';

// The expanded post: load today's tide from the server, then play it.

const call = async <T,>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
  });
  if (!res.ok) {
    const err: Partial<ErrorResponse> | null = await res
      .json()
      .catch(() => null);
    throw new Error(err?.error ?? `Request failed (${res.status})`);
  }
  const data: T = await res.json();
  return data;
};

const online = (today: TodayResponse): Online => ({
  today,
  submit: (build, actions) =>
    call<CastleResponse>('/api/castle', {
      day: today.day,
      build: packBuild(build),
      actions,
    } satisfies CastleRequest),
  castle: (name) =>
    call<ChampionResponse>(
      name ? `/api/castle/${encodeURIComponent(name)}` : '/api/castle'
    ),
  share: async () => {
    const r = await call<ShareResponse>('/api/share', {});
    showToast(r.message);
  },
});

const Game = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    call<TodayResponse>('/api/today').then(
      (t) => {
        setConditions(t.conditions);
        setToday(t);
      },
      () =>
        setError('The tide is out. Check your connection and reopen the post.')
    );
  }, []);
  if (today) return <Toy online={online(today)} />;
  return (
    <div className="flex h-dvh w-full items-center justify-center bg-gradient-to-b from-[#9ED3E6] via-[#F3E2C4] to-[#E8C27A] p-6 text-center text-[#3A2A1F]">
      <p className="font-display text-xl font-bold">
        {error || 'The tide is coming in…'}
      </p>
    </div>
  );
};

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <Game />
    </StrictMode>
  );
