const MUTE_KEY = 'tideproof:muted';
const POUR_FADE_S = 0.04;
const SEA_FADE_S = 0.5;

type PourHandle = {
  src: AudioBufferSourceNode;
  gain: GainNode;
  timer: ReturnType<typeof setInterval>;
};

type SeaHandle = {
  src: AudioBufferSourceNode;
  lfo: OscillatorNode;
  filter: BiquadFilterNode;
  lfoFreq: GainNode;
  levelGain: GainNode;
  fadeGain: GainNode;
};

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let unlocked = false;
let visibilityBound = false;
let activePour: PourHandle | null = null;
let activeSea: SeaHandle | null = null;
let seaWanted = false;
let seaIntensity = 0.3;
let gullsWanted = false;
let gullTimer: ReturnType<typeof setTimeout> | null = null;
let lastPipNervous = -Infinity;
let lastPipCheer = -Infinity;
let lastSurfHiss = -Infinity;
let muted = (() => {
  try {
    return globalThis.localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
})();

const clamp01 = (v: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

const isHidden = (): boolean =>
  typeof document !== 'undefined' && document.visibilityState === 'hidden';

function startSeaNodes(ac: AudioContext): void {
  if (activeSea) return;
  const t = ac.currentTime;
  const s = seaIntensity;
  const src = makeNoise(ac);
  const filter = makeFilter(ac, 'lowpass', 280 + s * 620, t, 0.7);
  const swellGain = ac.createGain();
  swellGain.gain.setValueAtTime(1, t);

  const lfo = ac.createOscillator();
  lfo.frequency.setValueAtTime(0.1, t);
  const lfoAmp = ac.createGain();
  lfoAmp.gain.setValueAtTime(0.28, t);
  const lfoFreq = ac.createGain();
  lfoFreq.gain.setValueAtTime(110 + s * 220, t);
  lfo.connect(lfoAmp).connect(swellGain.gain);
  lfo.connect(lfoFreq).connect(filter.frequency);

  const levelGain = ac.createGain();
  levelGain.gain.setValueAtTime(0.028 + s * 0.055, t);
  const fadeGain = ac.createGain();
  fadeGain.gain.setValueAtTime(0, t);
  fadeGain.gain.linearRampToValueAtTime(1, t + SEA_FADE_S);

  src
    .connect(filter)
    .connect(swellGain)
    .connect(levelGain)
    .connect(fadeGain)
    .connect(ac.destination);
  src.start(t, Math.random() * 1.5);
  lfo.start(t);
  activeSea = { src, lfo, filter, lfoFreq, levelGain, fadeGain };
}

function stopSeaNodes(): void {
  if (!activeSea) return;
  const { src, lfo, fadeGain } = activeSea;
  activeSea = null;
  if (!ctx || ctx.state === 'closed') return;
  const t = ctx.currentTime;
  fadeGain.gain.cancelScheduledValues(t);
  fadeGain.gain.setValueAtTime(fadeGain.gain.value, t);
  fadeGain.gain.linearRampToValueAtTime(0, t + SEA_FADE_S);
  const stopAt = t + SEA_FADE_S + 0.02;
  try {
    src.stop(stopAt);
    lfo.stop(stopAt);
  } catch {
    /* already stopped */
  }
}

function clearGullTimer(): void {
  if (gullTimer === null) return;
  clearTimeout(gullTimer);
  gullTimer = null;
}

function playGullCall(ac: AudioContext): void {
  const t0 = ac.currentTime;
  const squawks = Math.random() < 0.55 ? 2 : 3;
  const panVal = (Math.random() * 2 - 1) * 0.85;
  const out: AudioNode =
    typeof ac.createStereoPanner === 'function'
      ? (() => {
          const p = ac.createStereoPanner();
          p.pan.setValueAtTime(panVal, t0);
          p.connect(ac.destination);
          return p;
        })()
      : ac.destination;

  let offset = 0;
  for (let i = 0; i < squawks; i++) {
    const start = t0 + offset;
    const dur = 0.24 + Math.random() * 0.08;
    const base = (1580 + Math.random() * 240) * (1 - i * 0.06);
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, start);
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, start + 0.055);
    osc.frequency.exponentialRampToValueAtTime(base * 0.66, start + dur);

    // Subtle FM rasp gives the gull cry a natural nasal edge.
    const fm = ac.createOscillator();
    fm.frequency.setValueAtTime(24 + Math.random() * 8, start);
    const fmGain = ac.createGain();
    fmGain.gain.setValueAtTime(26, start);
    fm.connect(fmGain).connect(osc.frequency);

    const bp = makeFilter(ac, 'bandpass', base * 1.1, start, 3.4);
    bp.frequency.exponentialRampToValueAtTime(base * 0.78, start + dur);
    const env = makeEnv(
      ac,
      start,
      0.011 + Math.random() * 0.005,
      0.025,
      start + dur
    );
    osc.connect(bp).connect(env).connect(out);
    osc.start(start);
    fm.start(start);
    osc.stop(start + dur + 0.02);
    fm.stop(start + dur + 0.02);
    offset += dur + 0.09 + Math.random() * 0.07;
  }
}

function scheduleGull(): void {
  if (
    gullTimer !== null ||
    !gullsWanted ||
    !unlocked ||
    muted ||
    isHidden() ||
    !ctx ||
    ctx.state === 'closed'
  ) {
    return;
  }
  const delayMs = 4000 + Math.random() * 7000;
  gullTimer = setTimeout(() => {
    gullTimer = null;
    if (
      !gullsWanted ||
      !unlocked ||
      muted ||
      isHidden() ||
      !ctx ||
      ctx.state === 'closed'
    ) {
      return;
    }
    if (ctx.state === 'running') playGullCall(ctx);
    scheduleGull();
  }, delayMs);
}

function syncState(): void {
  if (!ctx || ctx.state === 'closed') return;
  if (muted || isHidden()) {
    stopSeaNodes();
    clearGullTimer();
    if (ctx.state === 'running') void ctx.suspend().catch(() => {});
    return;
  }
  if (unlocked) {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (seaWanted && !activeSea) startSeaNodes(ctx);
    if (gullsWanted && gullTimer === null) scheduleGull();
  }
}

function readyCtx(): AudioContext | null {
  if (!unlocked || muted || isHidden() || !ctx || ctx.state === 'closed')
    return null; // hidden: drop it, don't queue it for a burst on return
  syncState();
  return ctx;
}

function makeNoise(ac: AudioContext): AudioBufferSourceNode {
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}

function makeFilter(
  ac: AudioContext,
  type: BiquadFilterType,
  freq: number,
  t: number,
  q = 1
): BiquadFilterNode {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.Q.setValueAtTime(q, t);
  return f;
}

function makeEnv(
  ac: AudioContext,
  t: number,
  peak: number,
  atk: number,
  end: number
): GainNode {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(peak, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0005, end);
  return g;
}

function tone(
  ac: AudioContext,
  f0: number,
  f1: number,
  t: number,
  dur: number,
  peak: number,
  atk = 0.005
): void {
  const osc = ac.createOscillator();
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
  osc.connect(makeEnv(ac, t, peak, atk, t + dur)).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(
  ac: AudioContext,
  type: BiquadFilterType,
  f0: number,
  f1: number,
  q: number,
  t: number,
  dur: number,
  peak: number,
  atk: number
): void {
  const src = makeNoise(ac);
  const f = makeFilter(ac, type, f0, t, q);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  src
    .connect(f)
    .connect(makeEnv(ac, t, peak, atk, t + dur))
    .connect(ac.destination);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.02);
}

export function unlockAudio(): void {
  if (typeof globalThis.AudioContext !== 'function') return;
  unlocked = true;
  if (!ctx || ctx.state === 'closed') {
    ctx = new globalThis.AudioContext();
    noiseBuf = null;
    lastPipNervous = -Infinity;
    lastPipCheer = -Infinity;
    lastSurfHiss = -Infinity;
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (isHidden()) pourStop();
      syncState();
    });
  }
  syncState();
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    globalThis.localStorage.setItem(MUTE_KEY, next ? 'true' : 'false');
  } catch {
    /* ignore */
  }
  if (next) pourStop();
  syncState();
}

export function isMuted(): boolean {
  return muted;
}

export function seaStart(): void {
  seaWanted = true;
  const ac = readyCtx();
  if (!ac || isHidden()) return;
  startSeaNodes(ac);
}

export function seaStop(): void {
  seaWanted = false;
  stopSeaNodes();
}

export function seaLevel(intensity: number): void {
  const s = clamp01(intensity);
  seaIntensity = s;
  if (!activeSea || !ctx || ctx.state === 'closed') return;
  const t = ctx.currentTime;
  activeSea.filter.frequency.setTargetAtTime(280 + s * 620, t, 0.12);
  activeSea.lfoFreq.gain.setTargetAtTime(110 + s * 220, t, 0.12);
  activeSea.levelGain.gain.setTargetAtTime(0.028 + s * 0.055, t, 0.12);
}

export function pourStart(): void {
  const ac = readyCtx();
  if (!ac || activePour) return;
  const t = ac.currentTime;
  const src = makeNoise(ac);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.13, t + POUR_FADE_S);
  src
    .connect(makeFilter(ac, 'bandpass', 2900, t, 1.1))
    .connect(gain)
    .connect(ac.destination);
  src.start(t, Math.random() * 1.5);
  const timer = setInterval(() => {
    if (!activePour || muted || ac.state !== 'running' || Math.random() >= 0.75)
      return;
    const freq = 2400 + Math.random() * 4400;
    noise(
      ac,
      'bandpass',
      freq,
      freq,
      5.5,
      ac.currentTime,
      0.011,
      0.025 + Math.random() * 0.035,
      0.002
    );
  }, 42);
  activePour = { src, gain, timer };
}

export function pourStop(): void {
  if (!activePour) return;
  const { src, gain, timer } = activePour;
  activePour = null;
  clearInterval(timer);
  if (!ctx || ctx.state === 'closed') return;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + POUR_FADE_S);
  try {
    src.stop(t + POUR_FADE_S + 0.005);
  } catch {
    /* already stopped */
  }
}

export function pat(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 145, 48, t, 0.095, 0.34, 0.006);
  noise(ac, 'lowpass', 580, 580, 0.8, t, 0.055, 0.15, 0.003);
}

export function bucket(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 220, 115, t, 0.095, 0.26, 0.005);
  tone(ac, 390, 305, t, 0.075, 0.11, 0.004);
  noise(ac, 'bandpass', 760, 520, 2.4, t, 0.04, 0.11, 0.003);
  noise(ac, 'bandpass', 1350, 420, 1.2, t + 0.075, 0.275, 0.14, 0.035);
}

export function splash(strength: number): void {
  const ac = readyCtx();
  if (!ac) return;
  const s = clamp01(strength);
  const t = ac.currentTime;
  tone(ac, 185 + s * 60, 65, t, 0.075, 0.08 + s * 0.18, 0.004);
  noise(
    ac,
    'bandpass',
    1400 + s * 1600,
    500,
    0.9,
    t,
    0.16 + s * 0.14,
    0.08 + s * 0.24,
    0.012
  );
  noise(
    ac,
    'highpass',
    2400,
    1800,
    0.7,
    t + 0.01,
    0.11 + s * 0.1,
    0.04 + s * 0.11,
    0.015
  );
}

export function wave(strength: number): void {
  const ac = readyCtx();
  if (!ac) return;
  const s = clamp01(strength);
  const t = ac.currentTime;
  const crest = t + 0.44;
  const tail = 0.6 + s * 0.6;
  const whoosh = makeNoise(ac);
  const bp = makeFilter(ac, 'bandpass', 180, t, 1.0);
  bp.frequency.exponentialRampToValueAtTime(520 + s * 1100, crest);
  bp.frequency.exponentialRampToValueAtTime(220, crest + tail);
  whoosh
    .connect(bp)
    .connect(makeEnv(ac, t, 0.07 + s * 0.14, 0.44, crest + tail))
    .connect(ac.destination);
  whoosh.start(t, Math.random());
  whoosh.stop(crest + tail + 0.02);
  noise(
    ac,
    'lowpass',
    1200 + s * 3600,
    420,
    0.7,
    crest - 0.01,
    tail,
    0.06 + s * 0.34,
    0.04
  );
  tone(ac, 92, 36, crest, 0.26, 0.03 + s * 0.24, 0.02);
}

export function crumble(size = 0.5): void {
  const ac = readyCtx();
  if (!ac) return;
  const s = clamp01(size);
  const pitchVar = 0.85 + Math.random() * 0.3;
  const lenVar = 0.85 + Math.random() * 0.3;
  const dur = (0.26 + s * 0.3) * lenVar;
  const t = ac.currentTime;

  noise(
    ac,
    'bandpass',
    (1750 - s * 500) * pitchVar,
    (360 - s * 110) * pitchVar,
    1.0,
    t,
    dur,
    0.12 + s * 0.14,
    0.02 + s * 0.015
  );
  if (s > 0.3) {
    tone(
      ac,
      (95 - s * 20) * pitchVar,
      38,
      t + 0.02,
      0.12 * lenVar,
      0.05 + s * 0.1,
      0.015
    );
  }
  const clumps = 3 + Math.round(s * 3);
  for (let i = 0; i < clumps; i++) {
    const frac = i / clumps;
    const offset = 0.015 + frac * dur * 0.65 + Math.random() * 0.02;
    const f = (1150 - frac * 550) * pitchVar * (0.9 + Math.random() * 0.2);
    noise(
      ac,
      'bandpass',
      f,
      f * 0.8,
      1.8,
      t + offset,
      (0.055 + s * 0.04) * lenVar,
      (0.11 + s * 0.06) * (1 - frac * 0.55),
      0.01
    );
  }
}

export function fail(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.frequency.setValueAtTime(780, t);
  osc.frequency.exponentialRampToValueAtTime(860, t + 0.05);
  osc.frequency.exponentialRampToValueAtTime(430, t + 0.28);
  osc.frequency.exponentialRampToValueAtTime(465, t + 0.33);
  osc.frequency.exponentialRampToValueAtTime(185, t + 0.64);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
  gain.gain.setValueAtTime(0.18, t + 0.56);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.67);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.68);
}

export function win(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  [1046.5, 1318.5, 1568].forEach((freq, i) => {
    const start = t + i * 0.085;
    const dur = i === 2 ? 0.95 : 0.52;
    tone(ac, freq, freq, start, dur, 0.17);
    tone(ac, freq * 2.756, freq * 2.756, start, dur * 0.35, 0.045);
  });
}

// Short Animal-Crossing-style formant vocal blip for Pip's gibberish syllables.
function pipBlip(
  ac: AudioContext,
  start: number,
  f0: number,
  f1: number,
  dur: number,
  formant: number,
  peak = 0.14
): void {
  const voice = ac.createOscillator();
  voice.type = 'sawtooth';
  voice.frequency.setValueAtTime(f0, start);
  if (f1 !== f0) {
    voice.frequency.exponentialRampToValueAtTime(f1, start + dur * 0.88);
  }
  const bp = makeFilter(ac, 'bandpass', formant, start, 2.8);
  const env = makeEnv(ac, start, peak, 0.009, start + dur);
  voice.connect(bp).connect(env).connect(ac.destination);
  voice.start(start);
  voice.stop(start + dur + 0.015);

  // Soft fundamental sine keeps each syllable warm and round.
  tone(ac, f0, f1, start, dur, peak * 0.38, 0.008);
}

export function pipHop(): void {
  const ac = readyCtx();
  if (!ac) return;
  const v = 0.94 + Math.random() * 0.12;
  const t = ac.currentTime;
  pipBlip(ac, t, 470 * v, 710 * v, 0.075, 1580 * v, 0.14);
}

export function pipNervous(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  if (t - lastPipNervous < 2.5) return;
  lastPipNervous = t;
  const v = 0.94 + Math.random() * 0.12;
  pipBlip(ac, t, 530 * v, 465 * v, 0.065, 1340 * v, 0.12);
  pipBlip(ac, t + 0.08, 450 * v, 355 * v, 0.082, 1080 * v, 0.125);
}

export function pipCheer(): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  if (t - lastPipCheer < 1.5) return;
  lastPipCheer = t;
  const v = 0.94 + Math.random() * 0.12;
  const syllables: readonly (readonly [number, number, number])[] =
    Math.random() < 0.5
      ? [
          [510, 610, 1550],
          [615, 725, 1780],
          [730, 875, 2020],
        ]
      : [
          [490, 565, 1500],
          [580, 665, 1680],
          [675, 770, 1880],
          [760, 900, 2100],
        ];
  let offset = 0;
  for (let i = 0; i < syllables.length; i++) {
    const syl = syllables[i];
    if (!syl) continue;
    const [f0, f1, form] = syl;
    const dur = i === syllables.length - 1 ? 0.088 : 0.066;
    pipBlip(ac, t + offset, f0 * v, f1 * v, dur, form * v, 0.13);
    offset += dur + 0.014;
  }
}

export function pipYelp(): void {
  const ac = readyCtx();
  if (!ac) return;
  const v = 0.95 + Math.random() * 0.1;
  const t = ac.currentTime;
  const dur = 0.24;
  const osc = ac.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(740 * v, t);
  osc.frequency.exponentialRampToValueAtTime(930 * v, t + 0.038);
  osc.frequency.exponentialRampToValueAtTime(400 * v, t + dur);
  const bp = makeFilter(ac, 'bandpass', 2100 * v, t, 2.6);
  bp.frequency.exponentialRampToValueAtTime(1120 * v, t + dur);
  const env = makeEnv(ac, t, 0.15, 0.012, t + dur);
  osc.connect(bp).connect(env).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);

  tone(ac, 740 * v, 400 * v, t, dur, 0.055, 0.012);
}

export function pipWin(): void {
  const ac = readyCtx();
  if (!ac) return;
  const v = 0.95 + Math.random() * 0.1;
  const t = ac.currentTime;
  const notes: readonly (readonly [number, number, number, number])[] = [
    [520, 560, 0.068, 1520],
    [650, 695, 0.068, 1740],
    [775, 830, 0.072, 1940],
    [660, 710, 0.065, 1780],
    [880, 990, 0.092, 2180],
  ];
  let offset = 0;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (!n) continue;
    const [f0, f1, dur, form] = n;
    pipBlip(ac, t + offset, f0 * v, f1 * v, dur, form * v, 0.14);
    offset += dur + 0.018;
  }
}

export function gullsStart(): void {
  gullsWanted = true;
  if (!unlocked || muted || isHidden() || !ctx || ctx.state === 'closed') {
    return;
  }
  syncState();
  scheduleGull();
}

export function gullsStop(): void {
  gullsWanted = false;
  clearGullTimer();
}

export function surfHiss(intensity: number): void {
  const ac = readyCtx();
  if (!ac) return;
  const t = ac.currentTime;
  if (t - lastSurfHiss < 0.4) return;
  lastSurfHiss = t;
  const s = clamp01(intensity);
  const dur = 0.6 + s * 0.6;
  noise(
    ac,
    'bandpass',
    950 + s * 1900,
    340 + s * 280,
    0.85,
    t,
    dur,
    0.045 + s * 0.14,
    0.11
  );
  noise(
    ac,
    'highpass',
    2200 + s * 1400,
    900,
    0.7,
    t + 0.02,
    dur * 0.75,
    0.015 + s * 0.055,
    0.09
  );
}
