# Trailer score + SFX, synthesized from scratch (no samples, so no licences).
# Warm pluck groove C–G–Am–F at 100 BPM over an ocean bed, cued to the edit
# in edit.sh. Writes out/music.wav (48 kHz stereo, 49 s).
import wave
from pathlib import Path

import numpy as np

SR = 48000
LEN = 49.0
N = int(SR * LEN)
rng = np.random.default_rng(7)
OUT = Path(__file__).parent / "out"

BEAT = 0.6           # 100 BPM
BAR = BEAT * 4
GROOVE = (6.0, 43.0)  # beat drops on the white flash, stops for the logo
CHORDS = [  # (bass, triad) midi
    (36, (60, 64, 67)),  # C
    (43, (55, 59, 62)),  # G
    (45, (57, 60, 64)),  # Am
    (41, (53, 57, 60)),  # F
]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def t_(dur):
    return np.arange(int(SR * dur)) / SR


L = np.zeros(N)
R = np.zeros(N)
verb_send = np.zeros(N)


def put(sig, at, gain=1.0, pan=0.0, verb=0.0):
    i = int(at * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    L[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    R[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))
    if verb:
        verb_send[i : i + len(sig)] += sig * verb


def shaped_noise(n, lo, hi, tilt=0.0):
    """White noise band-passed in the frequency domain (no scipy needed)."""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    mask = (f > lo) & (f < hi)
    spec *= mask * (np.maximum(f, 1) / 1000.0) ** tilt
    out = np.fft.irfft(spec, n)
    return out / (np.abs(out).max() + 1e-9)


def swept_noise(dur, f0, f1, q=0.5):
    """Noise through a band that glides f0→f1 (overlap-add blocks)."""
    n, blk = int(SR * dur), 2048
    out = np.zeros(n + blk)
    win = np.hanning(blk)
    f = np.fft.rfftfreq(blk, 1 / SR)
    for s in range(0, n, blk // 2):
        c = f0 * (f1 / f0) ** (s / n)
        spec = np.fft.rfft(rng.standard_normal(blk)) * np.exp(-(((f - c) / (c * q)) ** 2))
        out[s : s + blk] += np.fft.irfft(spec, blk) * win
    out = out[:n]
    return out / (np.abs(out).max() + 1e-9)


def env_ad(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(t / a, 1.0) * np.exp(-np.maximum(t - a, 0) / d)


# ---- instruments -------------------------------------------------------------
def pluck(m, dur=1.4, bright=1.0):
    t = t_(dur)
    f = hz(m)
    s = np.zeros_like(t)
    for k in range(1, 8):
        if f * k > 12000:
            break
        s += (bright ** (k - 1)) / k**1.2 * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (2.2 + 2.8 * k))
    s *= np.minimum(t / 0.003, 1)
    return s


def pad(ms, dur):
    t = t_(dur)
    s = np.zeros_like(t)
    for m in ms:
        for det in (-0.07, 0.0, 0.06):
            f = hz(m + det)
            s += np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t)
    fade = min(0.9, dur / 3)
    s *= np.minimum(t / fade, 1) * np.minimum((dur - t) / fade, 1)
    return s / (len(ms) * 3)


def bass(m, dur):
    t = t_(dur)
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t)
    return s * np.minimum(t / 0.01, 1) * np.exp(-t * 1.6) * np.minimum((dur - t) / 0.05, 1)


def kick():
    t = t_(0.45)
    ph = 2 * np.pi * np.cumsum(45 + 75 * np.exp(-t * 28)) / SR
    return np.sin(ph) * np.exp(-t * 7) + 0.3 * shaped_noise(len(t), 1000, 6000) * np.exp(-t * 120)


def shaker():
    n = int(SR * 0.09)
    return shaped_noise(n, 5000, 14000) * env_ad(n, 0.004, 0.025)


def clap():
    n = int(SR * 0.25)
    t = np.arange(n) / SR
    burst = sum(np.exp(-np.maximum(t - o, 0) * 60) * (t >= o) for o in (0, 0.011, 0.022))
    return shaped_noise(n, 900, 5000) * burst * 0.8


def thump():  # bucket tower landing in sand
    t = t_(0.5)
    ph = 2 * np.pi * np.cumsum(55 + 70 * np.exp(-t * 18)) / SR
    return np.sin(ph) * np.exp(-t * 9) + 0.5 * shaped_noise(len(t), 150, 2500, -0.5) * np.exp(-t * 22)


def crash_wave(dur=2.6):  # big wave breaking
    n = int(SR * dur)
    t = np.arange(n) / SR
    body = shaped_noise(n, 80, 9000, -0.6) * np.minimum(t / 0.12, 1) * np.exp(-t / 0.9)
    hiss = shaped_noise(n, 3000, 14000) * np.minimum(t / 0.3, 1) * np.exp(-t / 1.2) * 0.4
    boom = np.sin(2 * np.pi * 42 * t) * np.exp(-t * 3.5)
    return body + hiss + 0.8 * boom


def whoosh(dur, up=True):
    s = swept_noise(dur, 300, 6000) if up else swept_noise(dur, 5000, 300)
    t = t_(dur)
    e = np.sin(np.pi * t / dur) ** 2 if not up else (t / dur) ** 2.2
    return s[: len(t)] * e


def impact():
    t = t_(1.8)
    ph = 2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 20)) / SR
    return np.sin(ph) * np.exp(-t * 3) + 0.5 * shaped_noise(len(t), 2000, 12000) * np.exp(-t * 5)


def chime(base=84):
    s = np.zeros(int(SR * 2.4))
    for i, m in enumerate((base, base + 4, base + 7, base + 12)):
        p = pluck(m, 2.0, 0.55)
        o = int(i * 0.07 * SR)
        s[o : o + len(p)] += p
    return s


# ---- ocean bed (whole length) -----------------------------------------------
t = np.arange(N) / SR
ocean = shaped_noise(N, 60, 4500, -0.9)
swell = 0.55 + 0.45 * np.sin(2 * np.pi * t / 6.1 - 1.2) ** 2
ocean_lvl = np.interp(t, [0, 5, 6, 15, 24, 36.5, 43, 49], [0.9, 1.1, 0.45, 0.6, 0.85, 0.5, 0.6, 0.0])
put(ocean * swell * ocean_lvl, 0, 0.12)

# ---- hook 0–6: suspense pad, riser, the rogue wave, whoosh into the flash -----
put(pad((57, 60, 64, 69), 3.0), 0.0, 0.22, verb=0.3)   # Am
put(pad((53, 57, 60, 65), 3.2), 2.8, 0.24, verb=0.3)   # F → into G
put(pad((55, 59, 62, 67), 0.9), 5.1, 0.24, verb=0.2)
for i, m in enumerate((69, 72, 76)):
    put(pluck(m, 1.6, 0.6), 0.35 + i * 0.45, 0.18, pan=-0.3 + 0.3 * i, verb=0.6)
put(crash_wave(), 3.45, 0.6, verb=0.25)
put(whoosh(1.0, up=True), 4.85, 0.22)
put(impact(), 5.98, 0.5, verb=0.3)

# ---- groove 6–43 --------------------------------------------------------------
g0, g1 = GROOVE
nbars = int(np.ceil((g1 - g0) / BAR))
ARP = (0, 2, 1, 3, 2, 4, 3, 2)
for b in range(nbars):
    bt = g0 + b * BAR
    bs, tri = CHORDS[b % 4]
    tones = list(tri) + [tri[0] + 12, tri[1] + 12]
    tide = 15.0 <= bt < 24.0
    if bt < g1:
        put(pad(tri, min(BAR + 0.4, g1 - bt + 0.4)), bt, 0.10, verb=0.2)
    for e in range(8):
        at = bt + e * BEAT / 2
        if at >= g1:
            break
        put(pluck(tones[ARP[e]], 1.2, 0.7), at, 0.17, pan=0.35 if e % 2 else -0.35, verb=0.35)
        if tide and e in (1, 4, 6):  # counter-line an octave up while the sea hits
            put(pluck(tones[ARP[(e + 3) % 8]] + 12, 0.8, 0.5), at, 0.07, pan=0.6, verb=0.5)
    for q in range(4):
        at = bt + q * BEAT
        if at >= g1:
            break
        if q in (0, 2) or (tide and q == 3):
            put(kick(), at, 0.42)
        if q in (1, 3) and bt >= 15.0:
            put(clap(), at, 0.13, verb=0.3)
        put(bass(bs, BEAT * 0.95), at, 0.24)
        for s16 in (1, 2, 3):
            put(shaker(), at + s16 * BEAT / 4, 0.05 if s16 == 2 else 0.025, pan=0.4)

# ---- cues ---------------------------------------------------------------------
for at in (6.67, 7.83, 9.0, 10.17):                     # bucket towers land
    put(thump(), at, 0.38)
put(swept_noise(1.4, 900, 9000) * env_ad(int(SR * 1.4), 0.05, 0.4), 15.05, 0.10)  # tide rolls in
put(crash_wave(2.0), 15.2, 0.2, verb=0.2)
put(crash_wave(2.0), 18.4, 0.18, verb=0.2)
put(shaped_noise(int(SR * 1.1), 2500, 11000) * env_ad(int(SR * 1.1), 0.06, 0.5), 21.8, 0.06)  # sand pour
put(crash_wave(2.2), 22.6, 0.24, verb=0.2)              # rogue wave hits the patched wall
put(chime(84), 24.3, 0.2, pan=0.2, verb=0.7)            # TIDEPROOF!
put(pluck(91, 1.0, 0.4), 30.15, 0.12, pan=0.3, verb=0.5)  # tap on the board
put(chime(79), 34.2, 0.12, pan=-0.2, verb=0.6)          # share card
for at in (36.5, 38.0, 39.6, 40.9):                     # day cuts
    put(whoosh(0.55, up=False), at - 0.25, 0.14)
put(crash_wave(2.0), 40.95, 0.26, verb=0.3)             # King Tide storm

# ---- end card 43–49 -----------------------------------------------------------
put(whoosh(0.5, up=True), 42.9, 0.18)
put(impact(), 43.4, 0.6, verb=0.4)
put(pad((48, 55, 60, 64, 67, 72), 5.6), 43.4, 0.34, verb=0.5)
for i, m in enumerate((48, 55, 60, 64, 67, 72, 76)):
    put(pluck(m, 3.5, 0.6), 43.4 + i * 0.045, 0.16, pan=-0.5 + i / 6, verb=0.6)
put(chime(84), 44.8, 0.13, verb=0.8)

# ---- cheap stereo reverb (FFT convolution with decaying noise) ----------------
ir_n = int(SR * 2.2)
ir_t = np.arange(ir_n) / SR
for ch, seed in ((L, 1), (R, 2)):
    ir = np.random.default_rng(seed).standard_normal(ir_n) * np.exp(-ir_t / 0.55)
    ir[: int(0.012 * SR)] = 0
    size = 1 << int(np.ceil(np.log2(N + ir_n)))
    wet = np.fft.irfft(np.fft.rfft(verb_send, size) * np.fft.rfft(ir, size), size)[:N]
    ch += wet / np.abs(ir).sum() * 9

# master: gentle tanh limiter, fade out, normalise to -1 dBFS
fade = np.clip((LEN - 0.4 - t) / 1.6, 0, 1)
mix = np.stack([L, R], 1) * fade[:, None]
mix = np.tanh(mix * 1.4) / 1.4
mix *= 10 ** (-1 / 20) / np.abs(mix).max()

OUT.mkdir(exist_ok=True)
with wave.open(str(OUT / "music.wav"), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
print("music.wav", LEN, "s")
