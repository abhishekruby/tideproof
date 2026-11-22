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

function syncState(): void {
  if (!ctx || ctx.state === 'closed') return;
  if (muted || isHidden()) {
    stopSeaNodes();
    if (ctx.state === 'running') void ctx.suspend().catch(() => {});
    return;
  }
  if (unlocked) {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (seaWanted && !activeSea) startSeaNodes(ctx);
  }
}

function readyCtx(): AudioContext | null {
  if (!unlocked || muted || !ctx || ctx.state === 'closed') return null;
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
