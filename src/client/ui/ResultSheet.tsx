import { useId } from 'react';

export type ResultSheetProps = {
  headline: string;
  medal: 'bronze' | 'silver' | 'gold' | null;
  line: string;
  next: string | null;
  againLabel: string; // e.g. "Tweak & retry"
  onAgain: () => void;
  onWatch: () => void;
  onNew: () => void; // start over on a clean beach
  status?: string | null; // "#4 of 31 today · 3-day streak"
  board?: { name: string; rank: number; time: string; me: boolean }[]; // today's best
  onRow?: (name: string) => void; // watch that castle's tide
  extras?: { label: string; onClick: () => void; busy?: boolean }[];
};

type Medal = 'bronze' | 'silver' | 'gold';

const SHEET_CSS = `
@keyframes tp-sheet-in {
  from { opacity: 0; transform: translateY(28px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes tp-medal-pop {
  0% { opacity: 0; transform: scale(0.62) rotate(-8deg); }
  68% { opacity: 1; transform: scale(1.07) rotate(2deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}
@media (prefers-reduced-motion: reduce) {
  .tp-sheet-in { animation: none !important; }
  .tp-medal-pop { animation: none !important; }
}
`;

const MEDAL_THEME: Record<
  Medal,
  {
    hi: string;
    mid: string;
    lo: string;
    rim: string;
    ink: string;
    label: string;
  }
> = {
  bronze: {
    hi: '#F6C89E',
    mid: '#CE8147',
    lo: '#8C4B21',
    rim: '#733B18',
    ink: '#5B2C0E',
    label: 'Bronze medal',
  },
  silver: {
    hi: '#FAFCFD',
    mid: '#C7D4DD',
    lo: '#8295A3',
    rim: '#657785',
    ink: '#465866',
    label: 'Silver medal',
  },
  gold: {
    hi: '#FFF0A8',
    mid: '#F2B83B',
    lo: '#BA7814',
    rim: '#945B0B',
    ink: '#704206',
    label: 'Gold medal',
  },
};

const MedalCoin = ({ medal }: { medal: Medal }) => {
  const c = MEDAL_THEME[medal];
  const gradId = useId();
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 56 56"
      fill="none"
      role="img"
      aria-label={c.label}
      className="tp-medal-pop shrink-0 drop-shadow-[0_6px_12px_rgba(58,42,31,0.2)]"
      style={{
        animation: 'tp-medal-pop 440ms cubic-bezier(0.22,1,0.36,1) both',
      }}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="8"
          y1="6"
          x2="48"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={c.hi} />
          <stop offset="52%" stopColor={c.mid} />
          <stop offset="100%" stopColor={c.lo} />
        </linearGradient>
      </defs>
      <circle
        cx="28"
        cy="28"
        r="25"
        fill={`url(#${gradId})`}
        stroke={c.rim}
        strokeWidth="2"
      />
      <circle
        cx="28"
        cy="28"
        r="20"
        fill="none"
        stroke={c.hi}
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <circle
        cx="28"
        cy="28"
        r="18.2"
        fill="none"
        stroke={c.ink}
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      {medal === 'gold' ? (
        <path
          d="M17.5 33L19.5 21.5L24.5 26L28 19L31.5 26L36.5 21.5L38.5 33H17.5Z"
          fill={c.hi}
          fillOpacity="0.92"
          stroke={c.ink}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <path
            d="M16 28.5C18.8 24.8 22.2 24.8 25 28C27.8 31.2 31.2 31.2 34 27.5C35.8 25.2 38 24.6 40 25.8"
            stroke={c.ink}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M18.5 33.5C21 31 24 31 26.5 33.2C29 35.4 32 35.2 35 32.5"
            stroke={c.ink}
            strokeOpacity="0.65"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
      <path
        d="M16 14.5C20 10.5 26 9.2 31.5 10.5"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const ResultSheet = ({
  headline,
  medal,
  line,
  next,
  againLabel,
  onAgain,
  onWatch,
  onNew,
  status = null,
  board = [],
  onRow,
  extras = [],
}: ResultSheetProps) => {
  return (
    <section
      aria-label="Run result"
      className="tp-sheet-in pointer-events-auto w-full max-w-[430px] rounded-[28px] border border-[#3A2A1F]/12 bg-[#FFF8EC]/95 px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#3A2A1F] shadow-[0_-14px_38px_-12px_rgba(58,42,31,0.24)] ring-1 ring-white/75 select-none mb-3 [@media(max-height:480px)]:px-4 [@media(max-height:480px)]:pt-2"
      style={{
        animation: 'tp-sheet-in 340ms cubic-bezier(0.22,1,0.36,1) both',
      }}
    >
      <style>{SHEET_CSS}</style>

      <div
        className="mx-auto mb-3 h-1 w-9 rounded-full bg-[#3A2A1F]/16"
        aria-hidden="true"
      />

      <div className="flex items-center gap-3.5">
        {medal && <MedalCoin medal={medal} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-[34px] leading-none font-bold tracking-tight tabular-nums">
              {headline}
            </h2>
            {next && (
              <span className="inline-flex items-center rounded-full bg-[#3E8FB0]/14 px-2.5 py-1 text-xs font-semibold text-[#286680]">
                {next}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[14px] leading-snug text-[#3A2A1F]/78">
            {line}
          </p>
        </div>
      </div>

      {status && (
        <p className="font-display mt-3 rounded-2xl bg-[#3E8FB0]/12 px-3 py-2 text-center text-[14px] font-semibold text-[#286680]">
          {status}
        </p>
      )}

      {board.length > 0 && (
        <ol
          aria-label="Today's best castles. Tap one to watch its tide."
          className="mt-2 space-y-0.5 text-[13px]"
        >
          {board.map((row) => (
            <li key={row.name}>
              <button
                type="button"
                onClick={() => onRow?.(row.name)}
                className={`flex min-h-[30px] w-full items-center justify-between gap-2 rounded-lg px-2 text-left hover:bg-[#3E8FB0]/10 active:bg-[#3E8FB0]/16 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none ${row.me ? 'bg-[#E8C27A]/35 font-bold' : ''}`}
              >
                <span className="truncate">
                  {row.rank === 1 ? '👑' : `${row.rank}.`} u/{row.name}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                  {row.time}
                  <span aria-hidden="true" className="text-[#286680]">
                    ▶
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onAgain}
          className="font-display min-h-[48px] flex-[1.35] rounded-full bg-gradient-to-b from-[#EE6A3E] to-[#E4572E] px-5 text-[16px] font-bold tracking-wide text-[#FFF8EC] shadow-[0_10px_22px_-8px_rgba(228,87,46,0.58)] ring-1 ring-white/25 ring-inset transition-transform duration-150 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {againLabel}
        </button>
        <button
          type="button"
          onClick={onWatch}
          className="font-display min-h-[48px] flex-1 rounded-full border border-[#3A2A1F]/16 bg-[#3A2A1F]/7 px-4 text-[15px] font-semibold text-[#3A2A1F] transition-colors duration-150 hover:bg-[#3A2A1F]/12 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Watch again
        </button>
      </div>
      {extras.length > 0 && (
        <div className="mt-2 flex items-center gap-2.5">
          {extras.map((x) => (
            <button
              key={x.label}
              type="button"
              onClick={x.onClick}
              disabled={x.busy}
              className="font-display min-h-[44px] flex-1 rounded-full border border-[#3E8FB0]/30 bg-[#3E8FB0]/10 px-3 text-[14px] font-semibold text-[#286680] transition-colors duration-150 hover:bg-[#3E8FB0]/18 active:scale-[0.98] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none"
            >
              {x.busy ? '…' : x.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={onNew}
        className="mx-auto mt-2 block min-h-[44px] px-4 text-[13px] font-semibold text-[#3A2A1F]/60 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none"
      >
        New beach
      </button>
    </section>
  );
};
