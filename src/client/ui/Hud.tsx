import { useId } from 'react';

export type HudProps = {
  phase: 'build' | 'tide' | 'result';
  sand: number;
  sandLabel: string;
  time: string;
  tide: number;
  goal: string | null;
  muted: boolean;
  onMute: () => void;
  badge?: string | null; // "Day 3 · Restless Sea · scored try"
};

const clamp01 = (v: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

const RING_R = 14;
const RING_C = 2 * Math.PI * RING_R;

const SandBucketMeter = ({ fill }: { fill: number }) => {
  const clipId = useId();
  const pct = clamp01(fill);
  const sandY = 7 + (1 - pct) * 14;
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M5.5 7.5H18.5L16.8 20.5C16.65 21.35 15.9 22 15 22H9C8.1 22 7.35 21.35 7.2 20.5L5.5 7.5Z" />
        </clipPath>
      </defs>
      <path
        d="M7.5 7.2C7.5 4.4 9.5 2.5 12 2.5C14.5 2.5 16.5 4.4 16.5 7.2"
        stroke="#3A2A1F"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M5.5 7.5H18.5L16.8 20.5C16.65 21.35 15.9 22 15 22H9C8.1 22 7.35 21.35 7.2 20.5L5.5 7.5Z"
        fill="#3A2A1F"
        fillOpacity="0.09"
      />
      <g clipPath={`url(#${clipId})`}>
        <rect
          x="4"
          y={sandY}
          width="16"
          height="16"
          fill="#E8C27A"
          className="transition-all duration-200 motion-reduce:transition-none"
        />
        <rect
          x="4"
          y={sandY}
          width="16"
          height="2.5"
          fill="#F5DA9D"
          className="transition-all duration-200 motion-reduce:transition-none"
        />
      </g>
      <path
        d="M4.5 7.5H19.5"
        stroke="#3A2A1F"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M5.5 7.5L7.2 20.3C7.33 21.25 8.12 22 9.08 22H14.92C15.88 22 16.67 21.25 16.8 20.3L18.5 7.5"
        stroke="#3A2A1F"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const TideRing = ({ progress }: { progress: number }) => {
  const p = clamp01(progress);
  const offset = RING_C * (1 - p);
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="18"
        cy="18"
        r={RING_R}
        stroke="#3A2A1F"
        strokeOpacity="0.12"
        strokeWidth="3"
      />
      <circle
        cx="18"
        cy="18"
        r={RING_R}
        stroke="#3E8FB0"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={RING_C}
        strokeDashoffset={offset}
        transform="rotate(-90 18 18)"
        className="transition-[stroke-dashoffset] duration-150 motion-reduce:transition-none"
      />
      <path
        d="M12.5 19.2C14 17.5 15.8 17.5 17.2 19C18.6 20.5 20.5 20.5 23.5 18"
        stroke="#3E8FB0"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
};

const SoundIcon = ({ muted }: { muted: boolean }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M5 9.5H8.5L13.5 5.5V18.5L8.5 14.5H5C4.45 14.5 4 14.05 4 13.5V10.5C4 9.95 4.45 9.5 5 9.5Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    {muted ? (
      <path
        d="M17 9.5L21 14.5M21 9.5L17 14.5"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    ) : (
      <>
        <path
          d="M16.5 9.2C17.6 10.6 17.6 13.4 16.5 14.8"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
        <path
          d="M19.2 7C21.1 9.6 21.1 14.4 19.2 17"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </>
    )}
  </svg>
);

const GLASS =
  'border border-[#3A2A1F]/12 bg-[#FFF8EC]/88 shadow-[0_8px_24px_-10px_rgba(58,42,31,0.24)] ring-1 ring-white/65';

export const Hud = ({
  phase,
  sand,
  sandLabel,
  time,
  tide,
  goal,
  muted,
  onMute,
  badge = null,
}: HudProps) => {
  const sandPct = Math.round(clamp01(sand) * 100);
  const tidePct = Math.round(clamp01(tide) * 100);

  return (
    <header className="pointer-events-none flex w-full max-w-[430px] items-start justify-between gap-3 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] text-[#3A2A1F] select-none">
      <div className="min-w-0 flex-1">
        {phase === 'build' && badge && (
          <p className="pointer-events-none mb-1.5 flex w-fit max-w-full rounded-full bg-[#FFF8EC]/88 px-3 py-1 text-xs font-semibold text-[#3A2A1F]/85 shadow-[0_4px_14px_-6px_rgba(58,42,31,0.2)] ring-1 ring-white/55">
            <span className="truncate">{badge}</span>
          </p>
        )}
        {phase === 'build' && (
          <div
            role="progressbar"
            aria-label="Sand remaining"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={sandPct}
            className={`pointer-events-auto inline-flex items-center gap-2.5 rounded-full px-3.5 py-2 ${GLASS}`}
          >
            <SandBucketMeter fill={sand} />
            <div className="h-2.5 w-24 overflow-hidden rounded-full bg-[#3A2A1F]/10 sm:w-28">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#CFA35F] to-[#E8C27A] transition-[width] duration-150 motion-reduce:transition-none"
                style={{ width: `${sandPct}%` }}
              />
            </div>
            <span className="font-display min-w-[3ch] text-right text-[15px] font-bold tabular-nums">
              {sandLabel}
            </span>
          </div>
        )}

        {phase === 'tide' && (
          <div className="flex flex-col items-start gap-1.5">
            <div className="flex items-center gap-2">
              <div
                role="progressbar"
                aria-label="Tide progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={tidePct}
                className={`pointer-events-auto inline-flex items-center gap-2.5 rounded-full py-1.5 pr-4 pl-2 ${GLASS}`}
              >
                <TideRing progress={tide} />
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-[28px] leading-none font-bold tracking-tight tabular-nums">
                    {time}
                  </span>
                  <span className="font-display text-sm font-semibold text-[#3A2A1F]/60">
                    s
                  </span>
                </div>
              </div>
              {/* defence sand: what's left to patch breaches with (empty label = replay) */}
              {sandLabel && (
                <div
                  aria-label={`Sand left ${sandLabel}`}
                  className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 ${GLASS} ${
                    sandPct === 0 ? 'opacity-55' : ''
                  }`}
                >
                  <SandBucketMeter fill={sand} />
                  <span className="font-display text-[14px] font-bold tabular-nums">
                    {sandLabel}
                  </span>
                </div>
              )}
            </div>

            {goal && (
              <div className="pointer-events-auto inline-flex items-center rounded-full border border-[#3A2A1F]/10 bg-[#FFF8EC]/85 px-3 py-1 text-xs font-semibold text-[#3A2A1F]/88 shadow-[0_4px_14px_-6px_rgba(58,42,31,0.2)] ring-1 ring-white/55">
                {goal}
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onMute}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        className={`pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:ring-offset-2 focus-visible:outline-none ${GLASS} ${
          muted ? 'text-[#3A2A1F]/48' : 'text-[#3A2A1F]'
        }`}
      >
        <SoundIcon muted={muted} />
      </button>
    </header>
  );
};
