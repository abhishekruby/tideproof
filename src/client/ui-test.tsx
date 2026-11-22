import './index.css';
import './fonts/fonts.css';

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dock, type Tool } from './ui/Dock';
import { Hud } from './ui/Hud';
import { ResultSheet } from './ui/ResultSheet';

type DemoPhase = 'build' | 'tide' | 'result-silver' | 'result-gold';

const TOOLS: { id: Tool; label: string }[] = [
  { id: 'bucket', label: 'Bucket' },
  { id: 'pour', label: 'Pour' },
  { id: 'dig', label: 'Dig' },
  { id: 'flag', label: 'Flag' },
];

const HINTS: Record<Tool, string> = {
  bucket: 'Tap the beach to drop a packed sand tower.',
  pour: 'Drag to pour dry sand and widen your base.',
  dig: 'Carve a trench to slow the incoming surge.',
  flag: 'Plant your flag high — ready to bring the tide.',
};

const PHASE_OPTIONS: { id: DemoPhase; label: string }[] = [
  { id: 'build', label: 'Build' },
  { id: 'tide', label: 'Tide' },
  { id: 'result-silver', label: 'Silver' },
  { id: 'result-gold', label: 'Tideproof' },
];

const initialDemo = (): DemoPhase => {
  const p = new URLSearchParams(window.location.search).get('phase');
  if (p === 'tide' || p === 'result-silver' || p === 'result-gold') return p;
  return 'build';
};

export const UiTest = () => {
  const [demo, setDemo] = useState<DemoPhase>(initialDemo);
  const [tool, setTool] = useState<Tool | null>('bucket');
  const [sand, setSand] = useState(0.62);
  const [hasFlag, setHasFlag] = useState(true);
  const [muted, setMuted] = useState(false);
  const [tide, setTide] = useState(0.61);

  const hudPhase: 'build' | 'tide' | 'result' =
    demo === 'build' ? 'build' : demo === 'tide' ? 'tide' : 'result';

  const pickTool = (next: Tool): void => {
    setTool(next);
    if (next === 'flag') setHasFlag(true);
  };

  return (
    <div className="relative flex h-dvh w-full flex-col items-center justify-between overflow-hidden bg-[#F6C89F]">
      {/* Blurred golden-hour 3D beach placeholder scene */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #F3B987 0%, #FBE4BE 34%, #82B9CB 44%, #3E8FB0 55%, #B98B4E 63%, #E8C27A 78%, #D9AE68 100%)',
          }}
        />
        <div className="absolute top-[11%] left-[18%] h-36 w-36 rounded-full bg-[#FFF7E2]/80 blur-2xl" />
        <div className="absolute top-[41%] right-[-10%] h-24 w-[85%] rounded-full bg-[#EAF6F8]/45 blur-xl" />
        <div className="absolute top-[46%] left-[22%] h-40 w-44 rounded-t-[44px] bg-[#CFA35F]/75 blur-[6px]" />
        <div className="absolute top-[52%] left-[52%] h-32 w-40 rounded-t-[36px] bg-[#B98B4E]/55 blur-[8px]" />
      </div>

      {/* Top floating HUD */}
      <div className="relative z-10 flex w-full justify-center">
        <Hud
          phase={hudPhase}
          sand={sand}
          sandLabel={`${Math.round(sand * 100)}%`}
          time={(tide * 30).toFixed(1)}
          tide={tide}
          goal="Silver at 20 s"
          muted={muted}
          onMute={() => setMuted((m) => !m)}
        />
      </div>

      {/* Discreet phase switcher for previewing all states */}
      <div className="relative z-10 flex flex-col items-center gap-2 px-4">
        <div
          role="group"
          aria-label="Preview phase"
          className="inline-flex items-center gap-1 rounded-full border border-[#3A2A1F]/12 bg-[#FFF8EC]/68 p-1 shadow-[0_8px_22px_-10px_rgba(58,42,31,0.22)] ring-1 ring-white/60 backdrop-blur-md"
        >
          {PHASE_OPTIONS.map((opt) => {
            const selected = demo === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDemo(opt.id)}
                className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-[#3A2A1F] text-[#FFF8EC]'
                    : 'text-[#3A2A1F]/80 hover:bg-[#3A2A1F]/8'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {demo === 'build' && (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF8EC]/60 px-3 py-1 text-[11px] font-semibold text-[#3A2A1F]/80 backdrop-blur-md">
            <label htmlFor="demo-sand">Sand</label>
            <input
              id="demo-sand"
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={sand}
              onChange={(e) => setSand(Number(e.target.value))}
              className="w-24 accent-[#CFA35F]"
            />
            <button
              type="button"
              onClick={() => setHasFlag((f) => !f)}
              className="rounded-full bg-[#3A2A1F]/10 px-2 py-0.5 text-[11px]"
            >
              {hasFlag ? 'Flag: on' : 'Flag: off'}
            </button>
          </div>
        )}

        {demo === 'tide' && (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF8EC]/60 px-3 py-1 text-[11px] font-semibold text-[#3A2A1F]/80 backdrop-blur-md">
            <label htmlFor="demo-tide">Tide</label>
            <input
              id="demo-tide"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={tide}
              onChange={(e) => setTide(Number(e.target.value))}
              className="w-28 accent-[#3E8FB0]"
            />
          </div>
        )}
      </div>

      {/* Bottom floating Dock or ResultSheet */}
      <div className="relative z-10 flex w-full justify-center">
        {demo === 'build' && (
          <Dock
            tools={TOOLS}
            tool={tool}
            onTool={pickTool}
            canUndo={sand < 0.98}
            onUndo={() => setSand((s) => Math.min(1, s + 0.12))}
            hint={tool ? HINTS[tool] : 'Pick a tool to start sculpting.'}
            primary={{
              label: 'BRING THE TIDE',
              disabled: !hasFlag,
              onClick: () => setDemo('tide'),
            }}
          />
        )}

        {demo === 'tide' && <div className="h-6" />}

        {demo === 'result-silver' && (
          <ResultSheet
            headline="23.1 s"
            medal="silver"
            line="Your moat was more of a suggestion."
            next="Gold at 30 s"
            againLabel="Tweak & retry"
            onAgain={() => setDemo('build')}
            onWatch={() => setDemo('tide')}
            onNew={() => setDemo('build')}
          />
        )}

        {demo === 'result-gold' && (
          <ResultSheet
            headline="TIDEPROOF!"
            medal="gold"
            line="The sea gave up first."
            next={null}
            againLabel="Tweak & retry"
            onAgain={() => setDemo('build')}
            onWatch={() => setDemo('tide')}
            onNew={() => setDemo('build')}
          />
        )}
      </div>
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <UiTest />
    </StrictMode>
  );
}
