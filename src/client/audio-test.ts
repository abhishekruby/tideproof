import {
  bucket,
  crumble,
  fail,
  isMuted,
  pat,
  pourStart,
  pourStop,
  seaLevel,
  seaStart,
  seaStop,
  setMuted,
  splash,
  unlockAudio,
  wave,
  win,
} from './audio';

const muteBtn = document.getElementById('btn-mute');
const seaBtn = document.getElementById('btn-sea');
const pourBtn = document.getElementById('btn-pour');
const patBtn = document.getElementById('btn-pat');
const bucketBtn = document.getElementById('btn-bucket');
const splashBtn = document.getElementById('btn-splash');
const waveBtn = document.getElementById('btn-wave');
const crumbleBtn = document.getElementById('btn-crumble');
const failBtn = document.getElementById('btn-fail');
const winBtn = document.getElementById('btn-win');
const seaLevelInput = document.getElementById('sea-level');
const seaLevelValue = document.getElementById('sea-level-value');
const strengthInput = document.getElementById('wave-strength');
const strengthValue = document.getElementById('wave-strength-value');
const statusEl = document.getElementById('status');

let pouring = false;
let seaOn = false;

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
renderPour();
