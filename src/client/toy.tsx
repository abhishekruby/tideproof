import './index.css';
import './fonts/fonts.css';

import { useEffect, useRef, useState } from 'react';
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
  SAMPLE_CONDITIONS,
  TIDE_TICKS,
  TPS,
  type Conditions,
} from '../shared/sim/tide';
import type {
  CastleResponse,
  ChampionResponse,
  Mine,
  Score,
  TodayResponse,
} from '../shared/api';
import { unpackBuild } from '../shared/codec';
import {
  applyTool,
  bucketCost,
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

// The game: a 3D beach. Build with buckets, call the tide, then defend live with the sand you
// kept back. On Reddit (game.tsx) the day's first tide is scored by the server; the local toy page
// plays the sample day offline.

// What the Reddit post hands the game. Absent = the offline toy.
export type Online = {
  today: TodayResponse;
  submit: (build: Build, actions: Action[]) => Promise<CastleResponse>;
  castle: (name?: string) => Promise<ChampionResponse>; // no name = the champion
  share: () => Promise<void>;
};
// What happened to the last scored tide.
type Scoring =
  | { state: 'idle' }
  | { state: 'sending' }
  | ({ state: 'done' } & CastleResponse)
  | { state: 'error'; message: string };

// ponytail: the day's conditions as a module value (one game per page); set before <Toy> mounts.
let C: Conditions = SAMPLE_CONDITIONS;
export const setConditions = (c: Conditions): void => {
  C = c;
};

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
  lastRun: Run | null; // the scored run, kept while its replay plays
  notice: string; // a short message that replaces the hint for a moment
  noticeUntil: number;
  scored: boolean; // this tide is today's scored one
  scoredRun: Run | null; // the run that was sent for scoring
  watching: string; // replaying someone else's castle: their name
  coach: boolean; // first visit: show where to tap and number the steps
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
  aboveTide: boolean; // some of the castle stands above the high-tide line
  notice: string;
  watching: string;
  scoredRun: boolean;
  coach: boolean; // the run on screen is today's scored one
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
  'Pip is a fish now.',
  'The tide says thanks for the snack.',
];
const BUILD_TOOLS: { id: Tool; label: string }[] = [
  { id: 'bucket', label: 'Bucket' },
  { id: 'pour', label: 'Pour' },
  { id: 'dig', label: 'Dig' },
  { id: 'flag', label: 'Pip' },
];
const DEFEND_TOOLS = BUILD_TOOLS.filter((t) => t.id !== 'flag');

// The coach shows once per device, until the player's first tide. Storage can be blocked inside
// the Reddit iframe; then the coach simply shows again next time.
const COACH_KEY = 'tideproof:coached';
const coachDone = (): boolean => {
  try {
    return localStorage.getItem(COACH_KEY) === '1';
  } catch {
    return false;
  }
};
const markCoached = (): void => {
  try {
    localStorage.setItem(COACH_KEY, '1');
  } catch {
    // blocked: nothing to remember
  }
};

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
  lastRun: null,
  notice: '',
  noticeUntil: 0,
  scored: false,
  scoredRun: null,
  watching: '',
  coach: !coachDone(),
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
  aboveTide: g.world.sand.some((s, i) => s > 0 && top(g.world, i) > C.maxLevel),
  notice: performance.now() < g.noticeUntil ? g.notice : '',
  watching: g.watching,
  scoredRun: g.run !== null && g.run === g.scoredRun,
  coach: g.coach,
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
  aboveTide: false,
  notice: '',
  watching: '',
  scoredRun: false,
  coach: false,
};

const seconds = (ticks: number): string => (ticks / TPS).toFixed(1);
const medalFor = (ticks: number): MedalInfo | null =>
  [...MEDALS].reverse().find((m) => ticks >= m.ticks) ?? null;
const nextMedal = (ticks: number): MedalInfo | null =>
  MEDALS.find((m) => ticks < m.ticks) ?? null;

const hintFor = (ui: Ui): string => {
  if (ui.notice) return ui.notice;
  const empty = ui.sand < 0.02;
  if (ui.phase === 'tide') {
    if (ui.replay) return ui.watching ? `u/${ui.watching}'s castle` : 'Replay';
    if (empty) return 'Out of sand. Hold on, Pip!';
    return ui.rogueSoon
      ? 'Rogue wave! Patch the front wall!'
      : 'Defend! Tap walls to patch them';
  }
  if (ui.phase !== 'build') return '';
  if (ui.coach) {
    if (!ui.built) return '1 of 3 · Tap the glowing ring to set a tower';
    if (!ui.aboveTide)
      return '2 of 3 · Build taller than the blue mark on the post';
    // one lone tower always falls (day.test.ts): push for a wall before the tide
    if (ui.sand > 0.5) return '2 of 3 · Tap beside it to make a thick wall';
    return '3 of 3 · Keep some sand, then bring the tide!';
  }
  if (!ui.built) return 'Keep Pip dry! Tap the sand to build';
  if (!ui.aboveTide) return 'Build taller than the blue mark on the post';
  if (empty) return 'Out of sand. Bring the tide!';
  return 'Save some sand to defend, then go!';
};

// Where Pip stands if the player hasn't chosen: the middle of the castle's highest part, the
// tallest tower when towers are far apart, or the dry beach when nothing is built. -1 = nowhere.
const pipSpot = (w: World): number => {
  const keep = w.flag;
  let max = 0;
  for (let i = 0; i < N; i++)
    if ((w.sand[i] ?? 0) > 0) max = Math.max(max, top(w, i));
  const tries: [number, number][] = [];
  if (max > 0) {
    let sx = 0;
    let sz = 0;
    let n = 0;
    let best = -1;
    for (let i = 0; i < N; i++) {
      if ((w.sand[i] ?? 0) === 0) continue;
      if (best < 0 || top(w, i) > top(w, best)) best = i;
      if (top(w, i) < max - 2 * UNIT) continue;
      sx += i % X;
      sz += (i - (i % X)) / X;
      n++;
    }
    if (n > 0) tries.push([Math.round(sx / n), Math.round(sz / n)]);
    if (best >= 0) tries.push([best % X, (best - (best % X)) / X]);
  }
  tries.push([20, Z >> 1]); // the middle of the dry beach
  let spot = -1;
  for (const [x, z] of tries) {
    w.flag = -1;
    if (!plantFlag(w, x, z)) continue;
    // good enough if it's on the castle top (or there is no castle)
    if (max === 0 || top(w, w.flag) >= max - 2 * UNIT || spot < 0)
      spot = w.flag;
    if (max === 0 || top(w, w.flag) >= max - 2 * UNIT) break;
  }
  w.flag = keep;
  return spot;
};

// A short buzz on phones that support it (Android); silently nothing elsewhere.
const buzz = (ms: number): void => {
  if ('vibrate' in navigator) navigator.vibrate(ms);
};

const easeInOut = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

export const Toy = ({ online }: { online?: Online }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const beachRef = useRef<Beach3D | null>(null);
  const game = useRef<Game>(freshGame());
  const [ui, setUi] = useState<Ui>(INITIAL_UI);
  const sync = () => setUi(uiOf(game.current));
  const [scoring, setScoring] = useState<Scoring>({ state: 'idle' });
  const [triesLeft, setTriesLeft] = useState(
    online?.today.username ? online.today.triesLeft : 0
  );
  const canScore = triesLeft > 0 && scoring.state !== 'sending';
  // the tide button reads this outside a render
  const canScoreRef = useRef(canScore);
  const [nextTide] = useState(() =>
    online
      ? new Date(Date.now() + online.today.nextInMs).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })
      : ''
  );
  const [mine, setMine] = useState<Mine | null>(online?.today.me ?? null);
  const [board, setBoard] = useState<{ top: Score[]; total: number }>({
    top: online?.today.top ?? [],
    total: online?.today.total ?? 0,
  });
  const submit = (g: Game) => {
    if (!online || !g.build) return;
    setScoring({ state: 'sending' });
    online.submit(g.build, g.actions.slice()).then(
      (r) => {
        setScoring({ state: 'done', ...r });
        setTriesLeft(r.triesLeft);
        setMine(r.me);
        setBoard({ top: r.top, total: r.total });
      },
      (e: unknown) =>
        setScoring({
          state: 'error',
          message: e instanceof Error ? e.message : 'Could not save your score',
        })
    );
  };
  const submitRef = useRef(submit);
  useEffect(() => {
    canScoreRef.current = canScore;
    submitRef.current = submit;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    const ghost = ghostRef.current;
    if (!canvas || !overlay) return;
    let beach: ReturnType<typeof createBeach3D>;
    try {
      beach = createBeach3D(canvas);
    } catch (e) {
      // no WebGL: say so in place of the beach instead of failing silently
      if (errorRef.current) {
        console.error(e);
        errorRef.current.textContent =
          "This browser can't draw the 3D beach. Try the Reddit app, or turn on hardware acceleration.";
        errorRef.current.hidden = false;
      }
      return;
    }
    beachRef.current = beach;
    // the day's weather; the offline toy can preview any with ?sky=storm
    const skyParam = new URLSearchParams(location.search).get('sky');
    beach.setSky(
      online?.today.sky ??
        (skyParam === 'sunny' || skyParam === 'overcast' || skyParam === 'storm'
          ? skyParam
          : 'golden')
    );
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

    const notify = (g: Game, text: string) => {
      g.notice = text;
      g.noticeUntil = performance.now() + 1800;
      buzz(8);
      setUi(uiOf(g));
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
          } else notify(g, 'Pip needs a flat, dry spot');
        } else if (g.tool === 'bucket') {
          changed =
            applyTool(g.world, 'bucket', pointer.x, pointer.z, sandLeft(g)) > 0;
          if (changed) {
            bucket();
            buzz(15);
            beach.bucketDrop(pointer.x, pointer.z);
            puffAt(pointer.x, pointer.z, g.world, 'sand', 12);
          } else if (sandLeft(g) > 0) notify(g, 'Not enough sand for a tower');
        }
        if (!changed) g.undo.pop();
        setUi(uiOf(g));
      } else if (
        g.phase === 'tide' &&
        g.run &&
        !g.replay &&
        g.tool === 'bucket'
      ) {
        // no fake drop: the bucket only lands if the sand left pays for it
        const cost = bucketCost(g.run.world, pointer.x, pointer.z);
        if (cost === 0 || cost > g.run.budget) {
          if (cost > g.run.budget) notify(g, 'Not enough sand for a tower');
          return;
        }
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
    const TAP_MS = 1500; // only a long, still press stops being a tap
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
    // leaving the tab lets go of whatever was held (no phantom pour on return)
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState !== 'hidden') return;
        press.fingers = 0;
        pointer.down = false;
      },
      on
    );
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
    let seenRun: Run | null = null;
    let preview = -1; // where Pip stands while nobody has chosen
    let previewClock = 0;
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
        'position:fixed;right:64px;top:4px;z-index:99;font:11px monospace;color:#fff;background:#0008;padding:2px 6px;border-radius:4px;pointer-events:none';
    let debugFrames = 0;
    let debugStart = performance.now();
    let debugTicks = 0;

    const frame = (now: number) => {
      if (debugEl) {
        debugFrames++;
        if (now - debugStart > 500) {
          const t = game.current.run?.ticks ?? buildTick;
          debugEl.textContent = `${Math.round((debugFrames * 1000) / (now - debugStart))} fps · ${Math.max(0, Math.round(((t - debugTicks) * 1000) / (now - debugStart)))} ticks/s`;
          debugFrames = 0;
          debugStart = now;
          debugTicks = t;
        }
      }
      // catch up through slow frames (down to 4 fps) so the tide stays near real time
      const dt = Math.min(now - last, 250);
      acc += dt;
      last = now;
      const g = game.current;
      if (g.run !== seenRun) {
        // a new run (tide, replay or retry): forget the last one's erosion, waves and mood
        seenRun = g.run;
        if (g.run) lastHard.set(g.run.world.hard);
        lastWave = 0;
        nearThisWave = false;
        cheerUntil = 0;
        lastMood = 'idle';
      }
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
          for (let s = g.fast ? 2 : 1; s > 0 && !r.over; s--) {
            // held tools act once per sim tick, so fast-forward doesn't halve them
            if (holding) {
              g.actions.push({
                tick: r.ticks,
                tool,
                x: pointer.x,
                z: pointer.z,
              });
              if (tool === 'dig') digFx(r.world);
            }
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
            if (g.scored && !g.replay) {
              g.scored = false;
              g.scoredRun = r;
              submitRef.current(g);
            }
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
        if (g.replay && g.lastRun) {
          // a replay ends on the player's own result, not the replayed one
          g.run = g.lastRun;
          g.replay = false;
          g.watching = '';
        }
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
      // Pip is on the beach from the start and hops onto the castle's top as it grows
      let pip = live ? live.world.flag : g.world.flag;
      if (!live && pip < 0) {
        if (now - previewClock > 200) {
          previewClock = now;
          const next = pipSpot(g.world);
          if (next !== preview && preview >= 0 && next >= 0) {
            beach.hop();
            pipHop();
          }
          preview = next;
        }
        pip = preview;
      }
      beach.draw(live ? live.world : g.world, now / 1000, pip, {
        level: sea.level,
        amp: sea.amp,
        cycles:
          ((live ? live.ticks : buildTick) + (live && live.over ? 0 : frac)) /
          C.period,
      });
      // first visit: a glowing ring where Pip stands, so the first tap lands somewhere good
      if (ghost) {
        const show =
          g.coach &&
          g.phase === 'build' &&
          preview >= 0 &&
          sandSpent(g.world) === 0;
        ghost.hidden = !show;
        if (show) {
          const [gx, gy] = beach.project(
            preview % X,
            ((g.world.ground[preview] ?? 0) + (g.world.sand[preview] ?? 0)) /
              UNIT,
            Math.floor(preview / X)
          );
          ghost.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%) scaleY(0.55)`;
        }
      }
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
      debugEl?.remove();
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
    // no spot chosen: Pip goes where they've been standing
    if (g.world.flag < 0) g.world.flag = pipSpot(g.world);
    if (g.world.flag < 0) return; // nowhere dry and flat at all: don't start a lost run
    if (g.coach) {
      g.coach = false;
      markCoached();
    }
    g.build = buildOf(g.world);
    g.actions = [];
    g.run = createRun(g.build, C, g.actions); // the run reads the log as it grows
    g.replay = false;
    g.scored = canScoreRef.current;
    g.phase = 'tide';
    if (g.tool === 'flag') g.tool = 'bucket';
    sync();
  };
  // same build, same defence log: a replay is identical to the run by construction
  const replay = (build: Build, actions: Action[], who: string) => {
    const g = game.current;
    if (!g.replay) g.lastRun = g.run;
    g.run = createRun(build, C, actions.slice());
    g.replay = true;
    g.watching = who;
    g.fast = false;
    g.phase = 'tide';
    seaLevel(0.15);
    beachRef.current?.resetView();
    sync();
  };
  const watchAgain = () => {
    const g = game.current;
    if (g.build) replay(g.build, g.actions, '');
  };
  const [champLoading, setChampLoading] = useState(false);
  const watchCastle = (name?: string) => {
    if (!online || champLoading) return;
    setChampLoading(true);
    void online
      .castle(name)
      .then((c) => {
        const build = c ? unpackBuild(c.build) : null;
        if (c && build) replay(build, c.actions, c.name);
      })
      .finally(() => setChampLoading(false));
  };
  const skipReplay = () => {
    const g = game.current;
    if (!g.lastRun) return;
    g.run = g.lastRun;
    g.replay = false;
    g.watching = '';
    g.phase = 'result';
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
  const [shareBusy, setShareBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const share = () => {
    if (!online || shareBusy) return;
    setShareBusy(true);
    void online
      .share()
      .then(() => setShared(true))
      .finally(() => setShareBusy(false));
  };
  const timeOf = (s: { ticks: number; survived: boolean }): string =>
    s.survived ? 'Tideproof!' : `${seconds(s.ticks)} s`;
  const rankLine = (m: Mine, total: number): string =>
    `#${m.rank} of ${total} today${m.streak > 1 ? ` · 🔥 ${m.streak}-day streak` : ''}`;
  const triesLine =
    triesLeft > 0
      ? `${triesLeft} scored ${triesLeft === 1 ? 'try' : 'tries'} left`
      : `New tide at ${nextTide}`;
  const status = ((): string | null => {
    if (!online) return null;
    if (!online.today.username)
      return 'Practice run. Log in to Reddit to score.';
    if (ui.scoredRun) {
      if (scoring.state === 'sending') return 'Saving your score…';
      if (scoring.state === 'error') return scoring.message;
      if (scoring.state === 'done')
        return `${scoring.best ? '⭐ New best! ' : `Best today ${timeOf(scoring.me)} · `}${rankLine(scoring.me, scoring.total)} · ${triesLine}`;
    }
    return mine
      ? `Practice · best today ${timeOf(mine)} · ${rankLine(mine, board.total)} · ${triesLine}`
      : null;
  })();
  const showChampion =
    !!online && board.top.length > 0 && board.top[0]?.name !== mine?.name;
  const showShare = !!online && !!mine && !shared;
  const badge = online
    ? `Day ${online.today.number} · ${online.today.name} · ${canScore ? triesLine : 'practice'}`
    : null;
  // today's best three, plus the player's own row when they're further down
  const rows = board.top.slice(0, 3).map((r, i) => ({ ...r, rank: i + 1 }));
  if (mine && !rows.some((r) => r.name === mine.name)) rows.push(mine);
  const fastButton: {
    label: string;
    disabled: boolean;
    onClick: () => void;
    variant: 'secondary';
  } = {
    label: ui.fast ? '1× speed' : '2× speed',
    disabled: false,
    onClick: toggleFast,
    variant: 'secondary',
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
      <div
        ref={ghostRef}
        hidden
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0"
      >
        <span className="absolute inset-0 animate-ping rounded-full border-4 border-white/80 motion-reduce:animate-none" />
        <span className="block h-20 w-20 rounded-full border-4 border-white bg-white/25 shadow-[0_0_24px_rgba(255,255,255,0.9)]" />
      </div>
      <p
        ref={errorRef}
        hidden
        className="absolute inset-0 flex items-center justify-center bg-[#FFF8EC] p-6 text-center"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-md">
        <Hud
          phase={
            ui.phase === 'build'
              ? 'build'
              : ui.phase === 'tide'
                ? 'tide'
                : 'result'
          }
          sand={ui.sand}
          sandLabel={ui.replay ? '' : `${Math.round(ui.sand * 100)}%`}
          time={seconds(ui.ticks)}
          tide={ui.ticks / TIDE_TICKS}
          goal={
            goal && ui.phase === 'tide'
              ? `${goal.label} at ${seconds(goal.ticks)} s`
              : null
          }
          muted={ui.muted}
          onMute={toggleMute}
          badge={badge}
        />
      </div>

      {/* short landscape screens: everything moves to the right so the castle stays in view */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-md flex-col items-center [@media(max-height:480px)]:mr-2 [@media(max-height:480px)]:ml-auto [@media(max-height:480px)]:max-w-[360px]">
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
            againLabel={
              !online
                ? 'Tweak & retry'
                : canScore
                  ? `Tweak & retry (${triesLeft} left)`
                  : 'Practice: retry'
            }
            onAgain={retry}
            onWatch={watchAgain}
            onNew={buildAgain}
            status={status}
            board={rows.map((r) => ({
              name: r.name,
              rank: r.rank,
              time: timeOf(r),
              me: r.name === mine?.name,
            }))}
            onRow={(name) => watchCastle(name)}
            extras={[
              ...(showChampion
                ? [
                    {
                      label: '👑 Watch champion',
                      onClick: () => watchCastle(),
                      busy: champLoading,
                    },
                  ]
                : []),
              ...(showShare
                ? [
                    {
                      label: '💬 Post my castle',
                      onClick: share,
                      busy: shareBusy,
                    },
                  ]
                : []),
            ]}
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
            hint={hintFor(ui)}
            primary={
              ui.replay
                ? {
                    label: 'Skip replay',
                    disabled: false,
                    onClick: skipReplay,
                    variant: 'secondary',
                  }
                : fastButton
            }
          />
        )}
      </div>
    </div>
  );
};
