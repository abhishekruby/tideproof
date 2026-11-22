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

const muteBtn = document.getElementById('btn-mute');
const seaBtn = document.getElementById('btn-sea');
const gullsBtn = document.getElementById('btn-gulls');
const pourBtn = document.getElementById('btn-pour');
const patBtn = document.getElementById('btn-pat');
const bucketBtn = document.getElementById('btn-bucket');
const splashBtn = document.getElementById('btn-splash');
const surfHissBtn = document.getElementById('btn-surf-hiss');
const waveBtn = document.getElementById('btn-wave');
const crumbleBtn = document.getElementById('btn-crumble');
const failBtn = document.getElementById('btn-fail');
const winBtn = document.getElementById('btn-win');
const pipHopBtn = document.getElementById('btn-pip-hop');
const pipNervousBtn = document.getElementById('btn-pip-nervous');
const pipCheerBtn = document.getElementById('btn-pip-cheer');
const pipYelpBtn = document.getElementById('btn-pip-yelp');
const pipWinBtn = document.getElementById('btn-pip-win');
const seaLevelInput = document.getElementById('sea-level');
const seaLevelValue = document.getElementById('sea-level-value');
const strengthInput = document.getElementById('wave-strength');
const strengthValue = document.getElementById('wave-strength-value');
const statusEl = document.getElementById('status');

let pouring = false;
let seaOn = false;
let gullsOn = false;

function setStatus(text: string): void {
  if (statusEl) statusEl.textContent = text;
}

function getStrength(): number {
  return strengthInput instanceof HTMLInputElement
    ? Number(strengthInput.value)
    : 0.7;
}

function renderMute(): void {
  if (!(muteBtn instanceof HTMLButtonElement)) return;
  const muted = isMuted();
  muteBtn.setAttribute('aria-pressed', String(muted));
  muteBtn.textContent = muted ? 'Muted' : 'Sound: ON';
}

function renderSea(): void {
  if (!(seaBtn instanceof HTMLButtonElement)) return;
  seaBtn.setAttribute('aria-pressed', String(seaOn));
  seaBtn.textContent = seaOn ? 'Sea (stop)' : 'Sea (start)';
}

function renderGulls(): void {
  if (!(gullsBtn instanceof HTMLButtonElement)) return;
  gullsBtn.setAttribute('aria-pressed', String(gullsOn));
  gullsBtn.textContent = gullsOn ? 'Gulls (stop)' : 'Gulls (start)';
}

function renderPour(): void {
  if (!(pourBtn instanceof HTMLButtonElement)) return;
  pourBtn.setAttribute('aria-pressed', String(pouring));
  pourBtn.textContent = pouring ? 'Pour (stop)' : 'Pour (start)';
}

function stopPourUi(): void {
  if (!pouring) return;
  pouring = false;
  pourStop();
  renderPour();
}

document.addEventListener('pointerdown', () => {
  unlockAudio();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopPourUi();
});

if (muteBtn instanceof HTMLButtonElement) {
  muteBtn.addEventListener('click', () => {
    unlockAudio();
    const next = !isMuted();
    if (next) stopPourUi();
    setMuted(next);
    renderMute();
    setStatus(next ? 'Audio muted.' : 'Audio unmuted.');
  });
}

if (seaBtn instanceof HTMLButtonElement) {
  seaBtn.addEventListener('click', () => {
    unlockAudio();
    if (seaOn) {
      seaOn = false;
      seaStop();
      renderSea();
      setStatus('Stopped sea ambience (0.5 s fade).');
    } else {
      seaOn = true;
      if (seaLevelInput instanceof HTMLInputElement) {
        seaLevel(Number(seaLevelInput.value));
      }
      seaStart();
      renderSea();
      setStatus(
        isMuted()
          ? 'Sea armed (will resume on unmute).'
          : 'Playing calm sea ambience...'
      );
    }
  });
}

if (gullsBtn instanceof HTMLButtonElement) {
  gullsBtn.addEventListener('click', () => {
    unlockAudio();
    if (gullsOn) {
      gullsOn = false;
      gullsStop();
      renderGulls();
      setStatus('Stopped distant seagulls.');
    } else {
      gullsOn = true;
      gullsStart();
      renderGulls();
      setStatus(
        isMuted()
          ? 'Gulls armed (will schedule after unmute).'
          : 'Gulls enabled (random 4–11 s gaps).'
      );
    }
  });
}

if (pourBtn instanceof HTMLButtonElement) {
  pourBtn.addEventListener('click', () => {
    unlockAudio();
    if (isMuted()) {
      setStatus('Unmute to hear pour.');
      return;
    }
    if (pouring) {
      stopPourUi();
      setStatus('Stopped pour (40 ms fade).');
    } else {
      pouring = true;
      pourStart();
      renderPour();
      setStatus('Pouring sand...');
    }
  });
}

if (patBtn instanceof HTMLButtonElement) {
  patBtn.addEventListener('click', () => {
    unlockAudio();
    pat();
    setStatus('Played pat.');
  });
}

if (bucketBtn instanceof HTMLButtonElement) {
  bucketBtn.addEventListener('click', () => {
    unlockAudio();
    bucket();
    setStatus('Played bucket.');
  });
}

if (splashBtn instanceof HTMLButtonElement) {
  splashBtn.addEventListener('click', () => {
    unlockAudio();
    const s = getStrength();
    splash(s);
    setStatus(`Played splash (${s.toFixed(2)}).`);
  });
}

if (surfHissBtn instanceof HTMLButtonElement) {
  surfHissBtn.addEventListener('click', () => {
    unlockAudio();
    const s = getStrength();
    surfHiss(s);
    setStatus(`Played surfHiss (${s.toFixed(2)}, 0.4 s rate limit).`);
  });
}

if (waveBtn instanceof HTMLButtonElement) {
  waveBtn.addEventListener('click', () => {
    unlockAudio();
    const s = getStrength();
    wave(s);
    setStatus(`Played wave (${s.toFixed(2)}).`);
  });
}

if (crumbleBtn instanceof HTMLButtonElement) {
  crumbleBtn.addEventListener('click', () => {
    unlockAudio();
    const s = getStrength();
    crumble(s);
    setStatus(`Played crumble (${s.toFixed(2)}).`);
  });
}

if (failBtn instanceof HTMLButtonElement) {
  failBtn.addEventListener('click', () => {
    unlockAudio();
    fail();
    setStatus('Played fail.');
  });
}

if (winBtn instanceof HTMLButtonElement) {
  winBtn.addEventListener('click', () => {
    unlockAudio();
    win();
    setStatus('Played win.');
  });
}

if (pipHopBtn instanceof HTMLButtonElement) {
  pipHopBtn.addEventListener('click', () => {
    unlockAudio();
    pipHop();
    setStatus('Played pipHop ("hup!").');
  });
}

if (pipNervousBtn instanceof HTMLButtonElement) {
  pipNervousBtn.addEventListener('click', () => {
    unlockAudio();
    pipNervous();
    setStatus('Played pipNervous ("uh-oh", 2.5 s rate limit).');
  });
}

if (pipCheerBtn instanceof HTMLButtonElement) {
  pipCheerBtn.addEventListener('click', () => {
    unlockAudio();
    pipCheer();
    setStatus('Played pipCheer ("yay-ya!", 1.5 s rate limit).');
  });
}

if (pipYelpBtn instanceof HTMLButtonElement) {
  pipYelpBtn.addEventListener('click', () => {
    unlockAudio();
    pipYelp();
    setStatus('Played pipYelp ("waah!").');
  });
}

if (pipWinBtn instanceof HTMLButtonElement) {
  pipWinBtn.addEventListener('click', () => {
    unlockAudio();
    pipWin();
    setStatus('Played pipWin (5-syllable babble).');
  });
}

if (seaLevelInput instanceof HTMLInputElement) {
  seaLevelInput.addEventListener('input', () => {
    const v = Number(seaLevelInput.value);
    if (seaLevelValue) seaLevelValue.textContent = v.toFixed(2);
    seaLevel(v);
  });
}

if (strengthInput instanceof HTMLInputElement) {
  strengthInput.addEventListener('input', () => {
    if (strengthValue)
      strengthValue.textContent = Number(strengthInput.value).toFixed(2);
  });
}

renderMute();
renderSea();
renderGulls();
renderPour();
