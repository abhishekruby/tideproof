export type Tool = 'bucket' | 'pour' | 'dig' | 'flag';

export type DockProps = {
  tools: { id: Tool; label: string }[];
  tool: Tool | null;
  onTool: (t: Tool) => void;
  canUndo: boolean;
  onUndo?: () => void; // omitted: no Undo (during the tide)
  hint: string;
  // 'secondary' = a quiet pill (e.g. speed), so the tools stay the thing to look at
  primary: {
    label: string;
    disabled: boolean;
    onClick: () => void;
    variant?: 'cta' | 'secondary';
  } | null;
};

const DOCK_CSS = `
@keyframes tp-dock-hint {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes tp-cta-glow {
  0%, 100% { box-shadow: 0 10px 26px -8px rgba(228, 87, 46, 0.52), 0 0 0 0 rgba(228, 87, 46, 0.24); }
  50% { box-shadow: 0 12px 28px -6px rgba(228, 87, 46, 0.66), 0 0 0 6px rgba(228, 87, 46, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .tp-dock-hint, .tp-cta-pulse { animation: none !important; }
}
`;

const ToolIcon = ({ id, active }: { id: Tool; active: boolean }) => {
  const accent = active ? '#E4572E' : '#CFA35F';
  if (id === 'bucket') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M7.2 8.2C7.2 5.3 9.3 3.2 12 3.2C14.7 3.2 16.8 5.3 16.8 8.2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <path
          d="M5.8 8.5H18.2L16.7 19.6C16.58 20.4 15.9 21 15.1 21H8.9C8.1 21 7.42 20.4 7.3 19.6L5.8 8.5Z"
          fill={accent}
          fillOpacity={active ? '0.22' : '0.18'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M4.6 8.5H19.4"
          stroke="currentColor"
          strokeWidth="1.95"
          strokeLinecap="round"
        />
        <path
          d="M9.5 13H14.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeOpacity="0.45"
        />
      </svg>
    );
  }
  if (id === 'pour') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M5.5 20C7.4 15.6 9.5 14 12 14C14.5 14 16.6 15.6 18.5 20H5.5Z"
          fill={accent}
          fillOpacity={active ? '0.28' : '0.22'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="5" r="1.25" fill="currentColor" />
        <circle
          cx="10.2"
          cy="8.4"
          r="1.1"
          fill="currentColor"
          fillOpacity="0.85"
        />
        <circle
          cx="13.8"
          cy="8.8"
          r="1.1"
          fill="currentColor"
          fillOpacity="0.85"
        />
        <circle
          cx="12"
          cy="11.5"
          r="1.05"
          fill="currentColor"
          fillOpacity="0.7"
        />
      </svg>
    );
  }
  if (id === 'dig') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M15.2 4.5L19.5 8.8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M17.3 6.7L11.8 12.2"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M9.7 10.6L13.4 14.3L10.3 18.2C8.9 19.9 6.2 20.1 4.6 18.7C3.7 17.9 4 15.3 5.7 13.8L9.7 10.6Z"
          fill={accent}
          fillOpacity={active ? '0.24' : '0.18'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  // Pip: a round bucket helmet with a visor slit and a plume
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 2.6C13.6 2.6 14.6 3.6 14.2 5.2"
        stroke="#E4572E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeOpacity={active ? '1' : '0.6'}
      />
      <path
        d="M5.5 9.5C5.5 6.8 8.4 5.4 12 5.4C15.6 5.4 18.5 6.8 18.5 9.5V17.5C18.5 19.2 15.6 20.6 12 20.6C8.4 20.6 5.5 19.2 5.5 17.5V9.5Z"
        fill={accent}
        fillOpacity={active ? '0.22' : '0.14'}
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 12.6H16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

const UndoIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M8.5 7.5L4.5 11.2L8.5 15"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5.2 11.2H14C17.04 11.2 19.5 13.4 19.5 16.2C19.5 17.5 18.95 18.65 18 19.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export const Dock = ({
  tools,
  tool,
  onTool,
  canUndo,
  onUndo,
  hint,
  primary,
}: DockProps) => {
  return (
    <div className="pointer-events-none flex w-full max-w-[410px] flex-col items-center gap-2.5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#3A2A1F] select-none">
      <style>{DOCK_CSS}</style>

      {hint && (
        <p
          key={hint}
          className="tp-dock-hint rounded-full border border-[#3A2A1F]/10 bg-[#FFF8EC]/74 px-3.5 py-1 text-center text-[13px] font-medium text-[#3A2A1F]/90 shadow-[0_6px_16px_-8px_rgba(58,42,31,0.22)] ring-1 ring-white/60 backdrop-blur-md"
          style={{
            animation: 'tp-dock-hint 240ms cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          {hint}
        </p>
      )}

      {(tools.length > 0 || onUndo) && (
        <nav
          aria-label="Build tools"
          className="pointer-events-auto flex w-full items-center gap-1.5 rounded-[24px] border border-[#3A2A1F]/12 bg-[#FFF8EC]/80 p-1.5 shadow-[0_14px_32px_-12px_rgba(58,42,31,0.28)] ring-1 ring-white/70 backdrop-blur-xl"
        >
          {tools.map((item) => {
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTool(item.id)}
                aria-pressed={active}
                className={`flex min-h-[54px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] px-1.5 py-1.5 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none motion-reduce:transition-none ${
                  active
                    ? '-translate-y-1.5 bg-[#FFF8EC] text-[#3A2A1F] shadow-[0_8px_20px_-4px_rgba(228,87,46,0.42)] ring-2 ring-[#E4572E]/85 motion-reduce:translate-y-0'
                    : 'text-[#3A2A1F]/76 hover:bg-[#3A2A1F]/6 active:scale-95'
                }`}
              >
                <ToolIcon id={item.id} active={active} />
                <span className="font-display text-[11px] leading-none font-semibold tracking-wide">
                  {item.label}
                </span>
              </button>
            );
          })}

          {onUndo && (
            <>
              <div
                className="mx-0.5 h-7 w-px shrink-0 bg-[#3A2A1F]/12"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Undo"
                className="flex min-h-[54px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[18px] px-2 text-[#3A2A1F]/80 transition-all duration-150 hover:bg-[#3A2A1F]/6 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-32 disabled:hover:bg-transparent disabled:active:scale-100"
              >
                <UndoIcon />
                <span className="font-display text-[11px] leading-none font-semibold tracking-wide">
                  Undo
                </span>
              </button>
            </>
          )}
        </nav>
      )}

      {primary && (
        <button
          type="button"
          onClick={primary.onClick}
          disabled={primary.disabled}
          className={
            primary.variant === 'secondary'
              ? 'pointer-events-auto font-display min-h-[44px] rounded-full border border-[#3A2A1F]/14 bg-[#FFF8EC]/80 px-5 text-[14px] font-semibold text-[#3A2A1F] shadow-[0_6px_16px_-8px_rgba(58,42,31,0.3)] backdrop-blur-md transition-transform duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:outline-none'
              : `pointer-events-auto font-display min-h-[52px] w-full rounded-full px-6 text-[17px] font-bold tracking-[0.04em] transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#3E8FB0] focus-visible:ring-offset-2 focus-visible:outline-none ${
                  primary.disabled
                    ? 'cursor-not-allowed border border-[#3A2A1F]/10 bg-[#FFF8EC]/52 text-[#3A2A1F]/38 backdrop-blur-md'
                    : 'tp-cta-pulse bg-gradient-to-b from-[#EE6A3E] to-[#E4572E] text-[#FFF8EC] ring-1 ring-white/30 ring-inset active:scale-[0.98]'
                }`
          }
          style={
            primary.disabled || primary.variant === 'secondary'
              ? undefined
              : { animation: 'tp-cta-glow 2.4s ease-in-out infinite' }
          }
        >
          {primary.label}
        </button>
      )}
    </div>
  );
};
