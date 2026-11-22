import './index.css';
import './fonts/fonts.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBeach,
  N,
  top,
  UNIT,
  X,
  Z,
  type World,
} from '../shared/sim/beach';
import {
  advance,
  buildOf,
  createRun,
  type Build,
  type Run,
} from '../shared/sim/run';
import { step } from '../shared/sim/step';
import {
  calm,
  forcingAt,
  SAMPLE_CONDITIONS as C,
  TIDE_TICKS,
  TPS,
} from '../shared/sim/tide';
import {
  applyTool,
  plantFlag,
  sandSpent,
  type Action,
} from '../shared/sim/tools';
import {
  bucket,
  crumble,
  fail,
  gullsStart,
  gullsStop,
  isMuted,
  pat,
  pipCheer,
  pipHop,
  pipNervous,
  pipWin,
  pipYelp,
  pourStart,
  pourStop,
  seaLevel,
  seaStart,
  seaStop,
  setMuted,
  splash,
  surfHiss,
  unlockAudio,
  wave,
  win,
} from './audio';
import { createFx } from './canvas/fx';
import { createBeach3D, type Beach3D } from './three/scene';
import type { Mood } from './three/knight';
import { Dock, type Tool } from './ui/Dock';
import { Hud } from './ui/Hud';
import { ResultSheet } from './ui/ResultSheet';

// The toy (v3): a 3D beach. Build with buckets, call the tide, then defend live with the sand
// you kept back. ponytail: local only, no Devvit backend; T11 moves this into game.html.

type Phase = 'build' | 'tide' | 'outro' | 'result';
type Snapshot = {
  sand: Int32Array;
  hard: Int32Array;
  ground: Int32Array;
  flag: number;
};
type Game = {
  phase: Phase;
  world: World; // the beach while building
  build: Build | null; // what was handed to the tide
  run: Run | null;
  actions: Action[]; // defence log, appended live during the tide
  replay: boolean; // watching a finished run again: no new defence
  tool: Tool | null;
  fast: boolean;
  undo: Snapshot[];
};
type Ui = {
  phase: Phase;
  tool: Tool | null;
  fast: boolean;
  replay: boolean;
  muted: boolean;
  hasFlag: boolean;
  built: boolean;
  canUndo: boolean;
  sand: number; // 0..1 left
  ticks: number;
  survived: boolean;
  rogueSoon: boolean;
};
type MedalInfo = {
  ticks: number;
  medal: 'bronze' | 'silver' | 'gold';
  label: string;
};

const UNDO_LIMIT = 10;
const ROGUE_WARNING = 2 * TPS; // ticks of warning before the rogue wave lands
const OUTRO_MS = 1300;
const PX = 6; // overlay pixels per particle unit
// Ticks into each wave cycle when its crest reaches the castle (sound starts a little early).
const WAVE_SOUND_AT = 40;
const MEDALS: MedalInfo[] = [
  { ticks: 10 * TPS, medal: 'bronze', label: 'Bronze' },
  { ticks: 20 * TPS, medal: 'silver', label: 'Silver' },
  { ticks: TIDE_TICKS, medal: 'gold', label: 'Gold' },
];
const FAIL_LINES = [
  'The sea sends its regards.',
  'Gone. Reduced to atoms.',
  'Your moat was more of a suggestion.',
  'The tide says thanks for the snack.',
];
const BUILD_TOOLS: { id: Tool; label: string }[] = [
  { id: 'bucket', label: 'Bucket' },
  { id: 'pour', label: 'Pour' },
  { id: 'dig', label: 'Dig' },
  { id: 'flag', label: 'Pip' },
];
const DEFEND_TOOLS = BUILD_TOOLS.filter((t) => t.id !== 'flag');

const freshGame = (): Game => ({
  phase: 'build',
  world: createBeach(C.startLevel),
  build: null,
  run: null,
  actions: [],
  replay: false,
  tool: 'bucket',
  fast: false,
  undo: [],
});

const sandLeft = (g: Game): number =>
  g.run && g.phase !== 'build'
    ? g.run.budget
    : Math.max(0, C.budget - sandSpent(g.world));

const uiOf = (g: Game): Ui => ({
  phase: g.phase,
  tool: g.tool,
  fast: g.fast,
  replay: g.replay,
  muted: isMuted(),
  hasFlag: g.world.flag >= 0,
  built: sandSpent(g.world) > 0,
  canUndo: g.undo.length > 0,
  sand: sandLeft(g) / C.budget,
  ticks: g.run?.ticks ?? 0,
  survived: g.run?.survived ?? false,
  rogueSoon:
    g.phase === 'tide' &&
    C.rogueTick >= 0 &&
    (g.run?.ticks ?? 0) >= C.rogueTick - ROGUE_WARNING &&
    (g.run?.ticks ?? 0) < C.rogueTick,
});

const INITIAL_UI: Ui = {
  phase: 'build',
  tool: 'bucket',
  fast: false,
  replay: false,
  muted: isMuted(),
  hasFlag: false,
  built: false,
  canUndo: false,
  sand: 1,
  ticks: 0,
  survived: false,
  rogueSoon: false,
};

const seconds = (ticks: number): string => (ticks / TPS).toFixed(1);
const medalFor = (ticks: number): MedalInfo | null =>
  [...MEDALS].reverse().find((m) => ticks >= m.ticks) ?? null;
const nextMedal = (ticks: number): MedalInfo | null =>
  MEDALS.find((m) => ticks < m.ticks) ?? null;

const hintFor = (ui: Ui): string => {
  if (ui.phase === 'tide' && ui.rogueSoon)
    return 'Rogue wave! Patch the front wall!';
  if (ui.phase === 'tide') {
    return ui.replay ? 'Replay' : 'Defend! Tap walls to patch them';
  }
  if (ui.phase !== 'build') return '';
  if (!ui.built) return 'Tap the sand to build a tower';
  if (!ui.hasFlag) return 'The glowing line is high tide. Build above it';
  return 'Save some sand to defend, then go!';
};

// A short buzz on phones that support it (Android); silently nothing elsewhere.
const buzz = (ms: number): void => {
  if ('vibrate' in navigator) navigator.vibrate(ms);
};

const easeInOut = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

export const Toy = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const beachRef = useRef<Beach3D | null>(null);
  const game = useRef<Game>(freshGame());
  const [ui, setUi] = useState<Ui>(INITIAL_UI);
  const sync = () => setUi(uiOf(game.current));

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;
    let beach: ReturnType<typeof createBeach3D>;
    try {
      beach = createBeach3D(canvas);
    } catch (e) {
      // no WebGL: say so in place of the beach instead of failing silently
      if (errorRef.current) {
        errorRef.current.textContent =
          e instanceof Error ? e.message : 'This device cannot draw the beach.';
        errorRef.current.hidden = false;
      }
      return;
    }
    beachRef.current = beach;
    const fx = createFx(overlay);
    const ac = new AbortController();
    const on = { signal: ac.signal };
    document.addEventListener('pointerdown', unlockAudio, on);
    seaStart(); // plays once the first tap unlocks audio
    gullsStart();
    seaLevel(0.15);

    const pointer = { down: false, x: 0, z: 0, valid: false };
    const aim = (e: PointerEvent) => {
      const cell = beach.pick(e.clientX, e.clientY);
      pointer.valid = cell !== null;
      if (cell) {
        pointer.x = cell.x;
        pointer.z = cell.z;
      }
    };
    const puffAt = (
      x: number,
      z: number,
      w: World,
      kind: 'sand' | 'foam' | 'spark',
      n: number
    ) => {
      const i = z * X + x;
      const [sx, sy] = beach.project(
        x,
        ((w.ground[i] ?? 0) + (w.sand[i] ?? 0)) / UNIT,
        z
      );
      fx.puff(sx / PX, sy / PX, kind, n);
    };

    // A tap: build actions change the beach now; defence is logged and applied on the next tick.
    const tap = () => {
      const g = game.current;
      if (!pointer.valid || !g.tool) return;
      if (g.phase === 'build') {
        g.undo.push({
          sand: g.world.sand.slice(),
          hard: g.world.hard.slice(),
          ground: g.world.ground.slice(),
          flag: g.world.flag,
        });
        if (g.undo.length > UNDO_LIMIT) g.undo.shift();
        let changed = g.tool === 'pour' || g.tool === 'dig'; // these act while held
        if (g.tool === 'flag') {
          changed = plantFlag(g.world, pointer.x, pointer.z);
          if (changed) {
            pat();
            beach.hop();
            pipHop();
          }
        } else if (g.tool === 'bucket') {
          changed =
            applyTool(g.world, 'bucket', pointer.x, pointer.z, sandLeft(g)) > 0;
          if (changed) {
            bucket();
            buzz(15);
            beach.bucketDrop(pointer.x, pointer.z);
            puffAt(pointer.x, pointer.z, g.world, 'sand', 12);
          }
        }
        if (!changed) g.undo.pop();
        setUi(uiOf(g));
      } else if (
        g.phase === 'tide' &&
        g.run &&
        !g.replay &&
        g.tool === 'bucket'
      ) {
        g.actions.push({
          tick: g.run.ticks,
          tool: 'bucket',
          x: pointer.x,
          z: pointer.z,
        });
        bucket();
        buzz(15);
        beach.bucketDrop(pointer.x, pointer.z);
        puffAt(pointer.x, pointer.z, g.run.world, 'sand', 12);
      }
    };
    // Pour and dig act while the finger is down. Bucket and flag act on a tap, so the same finger
    // can drag to orbit the camera without building anything.
    const TAP_SLOP = 10; // px a tap may wander
    const TAP_MS = 450;
    const press = { x: 0, y: 0, at: 0, moved: false, fingers: 0 };
    const dragTool = (): boolean => {
      const t = game.current.tool;
      return t === 'pour' || t === 'dig';
    };
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        press.fingers++;
        press.x = e.clientX;
        press.y = e.clientY;
        press.at = performance.now();
        press.moved = press.fingers > 1;
        aim(e);
        pointer.down = dragTool() && press.fingers === 1;
        if (pointer.down) tap();
      },
      on
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP)
          press.moved = true;
        aim(e);
      },
      on
    );
    const up = (e: PointerEvent) => {
      press.fingers = Math.max(0, press.fingers - 1);
      const wasTap = !press.moved && performance.now() - press.at < TAP_MS;
      if (wasTap && !dragTool()) {
        aim(e);
        tap();
      }
      pointer.down = false;
    };
    canvas.addEventListener('pointerup', up, on);
    canvas.addEventListener(
      'pointercancel',
      () => {
        press.fingers = 0;
        pointer.down = false;
      },
      on
    );

    // Where the sea knocked packed sand off since the last look: puffs, crumbles, splashes.
    const lastHard = new Int32Array(N);
    const erosionFx = (w: World) => {
      let lost = 0;
      let shown = 0;
      for (let i = 0; i < N; i++) {
        const now = w.hard[i] ?? 0;
        const d = (lastHard[i] ?? 0) - now;
        lastHard[i] = now;
        if (d <= 0) continue;
        lost += d;
        if (shown < 3 && Math.random() < 0.3) {
          shown++;
          const x = i % X;
          puffAt(x, (i - x) / X, w, Math.random() < 0.5 ? 'sand' : 'foam', 5);
        }
      }
      if (lost > 60) {
        crumble(Math.min(1, lost / 400));
        splash(Math.min(1, lost / 300));
        fx.shake(Math.min(0.5, lost / 800));
      }
    };

    let pouring = false;
    let outroStart = 0;
    let uiClock = 0;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let buildTick = 0;
    let digClock = 0;

    // Digging: clods of sand fly off the spade, with a little scrape and buzz.
    const digFx = (w: World) => {
      if (++digClock % 5 !== 0) return;
      puffAt(pointer.x, pointer.z, w, 'sand', 4);
      buzz(6);
      if (digClock % 15 === 0) crumble(0.12);
    };

    // Pip's mood follows the phase, the rogue wave and how close the water gets. A wave that
    // reached the castle and left the flag dry earns a cheer.
    let cheerUntil = 0;
    let lastMood: Mood = 'idle';
    let nearThisWave = false;
    let lastWave = 0;
    const waterNear = (w: World): boolean => {
      const f = w.flag;
      if (f < 0) return false;
      const fx = f % X;
      const fz = (f - fx) / X;
      for (let z = Math.max(0, fz - 6); z <= Math.min(Z - 1, fz + 6); z++)
        for (let x = Math.max(0, fx - 6); x <= Math.min(X - 1, fx + 6); x++)
          if ((w.water[z * X + x] ?? 0) > 0) return true;
      return false;
    };
    const moodOf = (g: Game, now: number): Mood => {
      const r = g.run;
      if (g.phase === 'build' || !r) return 'idle';
      if (g.phase !== 'tide') return r.survived ? 'win' : 'wet';
      const t = r.ticks;
      if (
        t >= C.rogueTick - ROGUE_WARNING &&
        t < C.rogueTick + WAVE_SOUND_AT + 30
      )
        return 'brace';
      if (waterNear(r.world)) nearThisWave = true;
      const wave = Math.floor((t - WAVE_SOUND_AT - 45) / C.period);
      if (wave !== lastWave) {
        lastWave = wave;
        if (nearThisWave && !r.over) cheerUntil = now + 900;
        nearThisWave = false;
      }
      if (now < cheerUntil) return 'cheer';
      return waterNear(r.world) ? 'nervous' : 'idle';
    };

    // ?debug: frame rate and sim speed in the corner, for playtests on real phones
    const debugEl = new URLSearchParams(location.search).has('debug')
      ? document.body.appendChild(document.createElement('div'))
      : null;
    if (debugEl)
      debugEl.style.cssText =
        'position:fixed;left:6px;top:6px;z-index:99;font:12px monospace;color:#fff;background:#0008;padding:2px 6px;border-radius:4px;pointer-events:none';
    let debugFrames = 0;
    let debugStart = performance.now();
    let debugTicks = 0;

    const frame = (now: number) => {
      if (debugEl) {
        debugFrames++;
        if (now - debugStart > 500) {
          const t = game.current.run?.ticks ?? buildTick;
          debugEl.textContent = `${Math.round((debugFrames * 1000) / (now - debugStart))} fps · ${Math.round(((t - debugTicks) * 1000) / (now - debugStart))} ticks/s`;
          debugFrames = 0;
          debugStart = now;
          debugTicks = t;
        }
      }
      const dt = Math.min(now - last, 100);
      acc += dt;
      last = now;
      const g = game.current;
      const canAct = g.phase === 'build' || (g.phase === 'tide' && !g.replay);
      const holding =
        canAct &&
        pointer.down &&
        pointer.valid &&
        (g.tool === 'pour' || g.tool === 'dig');
      const pourNow = holding && g.tool === 'pour' && sandLeft(g) > 0;
      if (pourNow !== pouring) {
        pouring = pourNow;
        if (pouring) pourStart();
        else pourStop();
      }
      while (acc >= 1000 / TPS) {
        acc -= 1000 / TPS;
        const tool = g.tool === 'dig' ? 'dig' : 'pour';
        if (g.phase === 'build') {
          if (holding) {
            applyTool(g.world, tool, pointer.x, pointer.z, sandLeft(g));
            if (tool === 'dig') digFx(g.world);
          }
          step(g.world, calm(C, buildTick++));
        } else if (g.phase === 'tide' && g.run) {
          const r = g.run;
          if (holding) {
            g.actions.push({ tick: r.ticks, tool, x: pointer.x, z: pointer.z });
            if (tool === 'dig') digFx(r.world);
          }
          for (let s = g.fast ? 2 : 1; s > 0 && !r.over; s--) {
            advance(r);
            const t = r.ticks;
            if (t % C.period === WAVE_SOUND_AT)
              wave(0.45 + (0.55 * t) / TIDE_TICKS);
            // the wash running up the sand once the wave has broken
            if (t % C.period === WAVE_SOUND_AT + 25)
              surfHiss(0.35 + (0.65 * t) / TIDE_TICKS);
            if (t === C.rogueTick - ROGUE_WARNING) {
              // the warning: a rumble out at sea and a tremor, then two seconds to brace
              wave(0.25);
              fx.shake(0.3);
              buzz(60);
              setUi(uiOf(g));
            }
            if (t === C.rogueTick) setUi(uiOf(g));
            if (t === C.rogueTick + WAVE_SOUND_AT) {
              wave(1);
              fx.shake(0.9);
              buzz(120);
            }
            if (t % 30 === 0) seaLevel(0.15 + (0.85 * t) / TIDE_TICKS);
            if (t % 6 === 0) erosionFx(r.world);
          }
          if (r.over) {
            g.phase = 'outro';
            outroStart = now;
            const f = r.world.flag;
            if (f >= 0) {
              const fxc = f % X;
              puffAt(
                fxc,
                (f - fxc) / X,
                r.world,
                r.survived ? 'spark' : 'foam',
                r.survived ? 50 : 20
              );
            }
            if (r.survived) win();
            else {
              fail();
              fx.shake(0.5);
              buzz(90);
            }
            setUi(uiOf(g));
          }
        }
      }

      if (g.phase === 'outro' && now - outroStart > OUTRO_MS) {
        g.phase = 'result';
        setUi(uiOf(g));
      }
      const focused = g.phase === 'outro' || g.phase === 'result';
      beach.focus(
        focused ? easeInOut(Math.min(1, (now - outroStart) / OUTRO_MS)) : 0
      );
      fx.update(dt);
      const [sx, sy] = fx.shakeOffset();
      beach.shake(sx * 0.6, sy * 0.6);
      const live = g.run && g.phase !== 'build' ? g.run : null;
      // the swell, with the part-tick since the last sim step so the ocean moves smoothly
      const frac = acc / (1000 / TPS);
      const sea = live ? forcingAt(C, live.ticks) : calm(C, buildTick);
      beach.setOneFingerOrbit(!dragTool() || !canAct);
      const mood = moodOf(g, now);
      if (mood !== lastMood) {
        // Pip says something each time the mood turns
        if (mood === 'nervous' || mood === 'brace') pipNervous();
        else if (mood === 'cheer') pipCheer();
        else if (mood === 'wet') pipYelp();
        else if (mood === 'win') pipWin();
        lastMood = mood;
      }
      beach.mood(mood);
      beach.tideMark(g.phase === 'build' ? C.maxLevel : null);
      beach.draw(live ? live.world : g.world, now / 1000, {
        level: sea.level,
        amp: sea.amp,
        cycles:
          ((live ? live.ticks : buildTick) + (live && live.over ? 0 : frac)) /
          C.period,
      });
      fx.draw((x, y) => [x * PX, y * PX], PX);
      // the HUD's numbers move every frame; React only needs them a few times a second
      if (now - uiClock > 100) {
        uiClock = now;
        setUi(uiOf(g));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ac.abort();
      pourStop();
      seaStop();
      gullsStop();
      beach.dispose();
    };
  }, []);

  const pickTool = (t: Tool) => {
    game.current.tool = t;
    sync();
  };
  const undo = () => {
    const g = game.current;
    const s = g.undo.pop();
    if (!s) return;
    g.world.sand.set(s.sand);
    g.world.hard.set(s.hard);
    g.world.ground.set(s.ground);
    g.world.flag = s.flag;
    sync();
  };
  const bringTide = () => {
    const g = game.current;
    // no spot chosen: Pip climbs the highest point of the castle
    if (g.world.flag < 0) {
      // aim at the middle of the castle's highest part, not a corner of it
      let max = 0;
      for (let i = 0; i < N; i++) max = Math.max(max, top(g.world, i));
      let sx = 0;
      let sz = 0;
      let n = 0;
      for (let i = 0; i < N; i++) {
        if ((g.world.sand[i] ?? 0) === 0 || top(g.world, i) < max - 2 * UNIT)
          continue;
        sx += i % X;
        sz += (i - (i % X)) / X;
        n++;
      }
      if (n > 0) plantFlag(g.world, Math.round(sx / n), Math.round(sz / n));
      // towers far apart: the middle is open beach, so take the tallest one instead
      if (g.world.flag < 0 || top(g.world, g.world.flag) < max - 2 * UNIT) {
        let best = 0;
        for (let i = 1; i < N; i++)
          if (top(g.world, i) > top(g.world, best)) best = i;
        plantFlag(g.world, best % X, (best - (best % X)) / X);
      }
    }
    g.build = buildOf(g.world);
    g.actions = [];
    g.run = createRun(g.build, C, g.actions); // the run reads the log as it grows
    g.replay = false;
    g.phase = 'tide';
    if (g.tool === 'flag') g.tool = 'bucket';
    sync();
  };
  const watchAgain = () => {
    const g = game.current;
    if (!g.build) return;
    // same build, same defence log: the replay is identical by construction
    g.run = createRun(g.build, C, g.actions.slice());
    g.replay = true;
    g.phase = 'tide';
    beachRef.current?.focus(0);
    sync();
  };
  // Back to building with the same castle, so a failure becomes a quick fix, not a rebuild.
  const retry = () => {
    const g = game.current;
    if (!g.build) return;
    const fresh = freshGame();
    fresh.world.sand.set(g.build.sand);
    fresh.world.hard.set(g.build.hard);
    fresh.world.ground.set(g.build.ground);
    fresh.world.flag = g.build.flag;
    fresh.tool = g.tool === 'flag' ? 'bucket' : g.tool;
    seaLevel(0.15);
    beachRef.current?.resetView();
    game.current = fresh;
    sync();
  };
  const buildAgain = () => {
    seaLevel(0.15);
    beachRef.current?.resetView();
    game.current = freshGame();
    sync();
  };
  const toggleMute = () => {
    setMuted(!isMuted());
    sync();
  };
  const toggleFast = () => {
    game.current.fast = !game.current.fast;
    sync();
  };

  const medal = medalFor(ui.ticks);
  const goal = nextMedal(ui.ticks);
  const fastButton = {
    label: ui.fast ? 'Normal speed' : 'Fast-forward',
    disabled: false,
    onClick: toggleFast,
  };
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#F3C9A0] text-[#3A2A1F] select-none">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full touch-none"
      />
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <p
        ref={errorRef}
        hidden
        className="absolute inset-0 flex items-center justify-center bg-[#FFF8EC] p-6 text-center"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-md p-3 [&>*]:pointer-events-auto">
        <Hud
          phase={
            ui.phase === 'build'
              ? 'build'
              : ui.phase === 'tide'
                ? 'tide'
                : 'result'
          }
          sand={ui.sand}
          sandLabel={`${Math.round(ui.sand * 100)}%`}
          time={seconds(ui.ticks)}
          tide={ui.ticks / TIDE_TICKS}
          goal={
            goal && ui.phase === 'tide'
              ? `${goal.label} at ${seconds(goal.ticks)} s`
              : null
          }
          muted={ui.muted}
          onMute={toggleMute}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto max-w-md p-3 [&>*]:pointer-events-auto">
        {ui.phase === 'result' && (
          <ResultSheet
            headline={ui.survived ? 'TIDEPROOF!' : `${seconds(ui.ticks)} s`}
            medal={medal?.medal ?? null}
            line={
              ui.survived
                ? 'The sea gave up first.'
                : (FAIL_LINES[ui.ticks % FAIL_LINES.length] ?? '')
            }
            next={
              goal && !ui.survived
                ? `${seconds(goal.ticks - ui.ticks)} s from ${goal.label}`
                : null
            }
            againLabel="Tweak & retry"
            onAgain={retry}
            onWatch={watchAgain}
            onNew={buildAgain}
          />
        )}
        {ui.phase === 'build' && (
          <Dock
            tools={BUILD_TOOLS}
            tool={ui.tool}
            onTool={pickTool}
            canUndo={ui.canUndo}
            onUndo={undo}
            hint={hintFor(ui)}
            primary={{
              label: 'BRING THE TIDE',
              disabled: !ui.built && !ui.hasFlag,
              onClick: bringTide,
            }}
          />
        )}
        {ui.phase === 'tide' && (
          <Dock
            tools={ui.replay ? [] : DEFEND_TOOLS}
            tool={ui.tool}
            onTool={pickTool}
            canUndo={false}
            onUndo={undo}
            hint={hintFor(ui)}
            primary={fastButton}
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
      <Toy />
    </StrictMode>
  );
}
