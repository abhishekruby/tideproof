import './index.css';
import './fonts/fonts.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/api';
import shot from './assets/splash.jpg';

// The inline post in the feed: tap-only (no drags, no scrolling), light (no three.js, no sim).
// Shows today's tide at a glance and one button into the game.

const TPS = 60; // matches shared/sim/tide.ts; not imported so the sim stays out of this bundle
const UNIT = 8;

const secs = (ticks: number): string => (ticks / TPS).toFixed(1);
const clock = (ticks: number): string => {
  const s = Math.round(ticks / TPS);
  return `0:${String(s).padStart(2, '0')}`;
};
const waves = (h: number): string =>
  h <= 5 * UNIT
    ? 'Gentle'
    : h <= 6 * UNIT
      ? 'Choppy'
      : h < 7 * UNIT
        ? 'Rough'
        : 'Huge';
const hours = (ms: number): string => {
  const h = Math.floor(ms / 3_600_000);
  return h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60_000))} min`;
};

// A real frame of the game (captured from the 3D beach), so the feed shows what you'll play.
const Scene = () => (
  <>
    <img
      src={shot}
      alt=""
      aria-hidden="true"
      decoding="async"
      className="tp-drift absolute inset-0 h-full w-full object-cover object-[45%_40%]"
    />
    <div className="absolute inset-0 bg-gradient-to-b from-[#1E3C50]/45 via-transparent to-[#3A2A1F]/35" />
  </>
);

export const Splash = () => {
  const [t, setT] = useState<TodayResponse | null>(null);
  useEffect(() => {
    fetch('/api/today')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: TodayResponse | null) => setT(d))
      .catch(() => setT(null));
  }, []);

  const played = !!t?.me;
  const best = t?.top[0];
  const c = t?.conditions;
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#B9A27E] text-[#3A2A1F] select-none">
      <style>{`
        @keyframes tp-drift { from { transform: scale(1.04) } to { transform: scale(1.1) translateX(-1.5%) } }
        .tp-drift { animation: tp-drift 14s ease-in-out infinite alternate }
        @media (prefers-reduced-motion: reduce) { .tp-drift { animation: none } }
      `}</style>
      <Scene />

      <header className="relative px-4 pt-3">
        <h1 className="font-display text-[34px] leading-none font-bold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(30,60,80,0.45)]">
          Tideproof
        </h1>
        <p className="font-display mt-1 text-[15px] font-semibold text-white drop-shadow-[0_1px_4px_rgba(30,60,80,0.5)]">
          {t ? `Day ${t.number} · ${t.name}` : 'One bucket of sand. One tide.'}
        </p>
        {c && (
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-semibold">
            <span className="rounded-full bg-[#FFF8EC]/90 px-2.5 py-1">
              🌊 {waves(c.waveHeight)} waves
            </span>
            <span className="rounded-full bg-[#FFF8EC]/90 px-2.5 py-1">
              {c.rogueTick >= 0
                ? `⚠️ Rogue wave at ${clock(c.rogueTick)}`
                : '☀️ No rogue wave'}
            </span>
          </div>
        )}
      </header>

      <footer className="relative flex flex-col gap-2 px-4 pb-3">
        <p className="w-fit max-w-full rounded-2xl bg-[#FFF8EC]/92 px-3 py-1.5 text-[13px] leading-snug font-semibold">
          {!t
            ? 'Build a sandcastle. Keep Pip the knight dry.'
            : played && t.me
              ? `Your castle: ${t.me.survived ? 'Tideproof!' : `${secs(t.me.ticks)} s`} · #${t.me.rank} of ${t.total}${t.me.streak > 1 ? ` · 🔥 ${t.me.streak}` : ''} · next tide in ${hours(t.nextInMs)}`
              : best
                ? `👑 u/${best.name}: ${best.survived ? 'Tideproof!' : `${secs(best.ticks)} s`} · ${t.total} castle${t.total === 1 ? '' : 's'} today`
                : 'No castles yet today. Be the first!'}
        </p>
        <button
          type="button"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
          className="font-display min-h-[52px] w-full rounded-full bg-gradient-to-b from-[#EE6A3E] to-[#E4572E] text-[19px] font-bold tracking-wide text-[#FFF8EC] shadow-[0_10px_22px_-8px_rgba(228,87,46,0.7)] ring-1 ring-white/25 ring-inset active:scale-[0.98]"
        >
          {!played
            ? 'Build your castle'
            : t && t.triesLeft > 0
              ? `Beat your best · ${t.triesLeft} ${t.triesLeft === 1 ? 'try' : 'tries'} left`
              : 'Practice & watch the champion'}
        </button>
      </footer>
    </div>
  );
};

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
