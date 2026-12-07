import './index.css';
import './fonts/fonts.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/api';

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

const Scene = () => (
  <svg
    aria-hidden="true"
    className="absolute inset-0 h-full w-full"
    viewBox="0 0 400 300"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#7EC3E0" />
        <stop offset="0.55" stopColor="#CFE7EE" />
        <stop offset="1" stopColor="#F6E3C6" />
      </linearGradient>
      <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2F7FA6" />
        <stop offset="1" stopColor="#5CC1C4" />
      </linearGradient>
      <linearGradient id="sand" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#E9CB98" />
        <stop offset="1" stopColor="#D2A86F" />
      </linearGradient>
      <radialGradient id="sun" cx="0.78" cy="0.22" r="0.35">
        <stop offset="0" stopColor="#FFF6D8" stopOpacity="0.95" />
        <stop offset="1" stopColor="#FFF6D8" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="400" height="300" fill="url(#sky)" />
    <rect width="400" height="300" fill="url(#sun)" />
    <path d="M0 150 H400 V215 H0Z" fill="url(#sea)" />
    <g className="tp-swell" stroke="#F4FBFB" strokeLinecap="round" fill="none">
      <path
        d="M-20 172 q25 -8 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      <path
        d="M-40 192 q30 -9 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0"
        strokeOpacity="0.8"
        strokeWidth="3"
      />
    </g>
    <path
      d="M0 206 C70 196 130 214 200 204 C270 194 330 212 400 202 V300 H0Z"
      fill="#F4FBFB"
      opacity="0.85"
    />
    <path
      d="M0 212 C80 204 140 220 210 210 C280 200 340 216 400 208 V300 H0Z"
      fill="url(#sand)"
    />
    {/* a small castle with Pip's banner */}
    <g transform="translate(250 196)">
      <path
        d="M0 52 V18 h8 v-6 h6 v6 h8 v-6 h6 v6 h8 V52Z"
        fill="#D9B27C"
        stroke="#9C7346"
        strokeWidth="1.5"
      />
      <path
        d="M36 52 V4 h6 v-5 h5 v5 h6 v-5 h5 v5 h6 V52Z"
        fill="#E4C08A"
        stroke="#9C7346"
        strokeWidth="1.5"
      />
      <path
        d="M70 52 V22 h7 v-5 h6 v5 h7 V52Z"
        fill="#D9B27C"
        stroke="#9C7346"
        strokeWidth="1.5"
      />
      <path d="M52 -1 V-26" stroke="#5B3A22" strokeWidth="2" />
      <path d="M52 -26 L70 -20 L52 -14Z" fill="#E4572E" />
      <rect
        x="46"
        y="32"
        width="12"
        height="20"
        rx="6"
        fill="#9C7346"
        opacity="0.55"
      />
    </g>
  </svg>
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
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden text-[#3A2A1F] select-none">
      <style>{`
        @keyframes tp-swell { from { transform: translateX(0) } to { transform: translateX(-50px) } }
        .tp-swell { animation: tp-swell 6s linear infinite }
        @media (prefers-reduced-motion: reduce) { .tp-swell { animation: none } }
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
