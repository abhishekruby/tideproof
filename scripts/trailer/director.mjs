// Shared bits for the takes: tap ripples, a "cine" mode that hides the UI, an ffmpeg encoder
// fed by screenshots, and a frame-stepping director.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

export const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT + 'clips', { recursive: true });
mkdirSync(OUT + 'stills', { recursive: true });

export const FX = `(() => {
  if (window.__fxReady) return; window.__fxReady = true;
  const st = document.createElement('style');
  st.textContent = 'body.cine #root *{visibility:hidden!important} body.cine #root canvas{visibility:visible!important} #__fx{position:fixed;inset:0;pointer-events:none;z-index:99}';
  document.head.appendChild(st);
  const fx = document.createElement('div'); fx.id = '__fx'; document.body.appendChild(fx);
  const rip = [];
  window.__ripple = (x, y) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.35);box-shadow:0 0 22px rgba(255,255,255,.85)';
    d.style.left = x + 'px'; d.style.top = y + 'px'; fx.appendChild(d); rip.push({ d, t: performance.now() });
  };
  const adv = window.__advance;
  window.__advance = (ms) => {
    adv(ms); const n = performance.now();
    for (let i = rip.length - 1; i >= 0; i--) {
      const r = rip[i]; const k = (n - r.t) / 500;
      if (k >= 1) { r.d.remove(); rip.splice(i, 1); continue; }
      r.d.style.opacity = String(1 - k * k); r.d.style.transform = 'scale(' + (0.55 + k * 0.9) + ')';
    }
  };
})()`;

export const encoder = (file) => {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((r) => ff.on('close', r));
  return {
    write: (buf) => (ff.stdin.write(buf) ? Promise.resolve() : new Promise((r) => ff.stdin.once('drain', r))),
    end: async () => { ff.stdin.end(); await done; },
  };
};

// One output frame = two 60 Hz game frames (the renderer's frame-rate adaptation stays at full res).
export const director = (b, out, stills) => {
  let f = 0; const marks = {};
  const tap = async (x, y, ripple = true) => {
    if (ripple) await b.js(`__ripple(${x}, ${y})`);
    await b.mouse('mouseMoved', x, y);
    await b.mouse('mousePressed', x, y, 1);
    await b.mouse('mouseReleased', x, y, 0);
  };
  const frames = async (n, each) => {
    for (let i = 0; i < n; i++, f++) {
      if (each) await each(i);
      await b.js('__advance(16.667); __advance(16.667)');
      if (out) await out.write(await b.shot());
      else if (stills && stills.has(f)) writeFileSync(`${OUT}stills/${stills.name}-${String(f).padStart(4, '0')}.jpg`, await b.shot(80));
    }
  };
  const mark = (k) => { marks[k] = f; };
  return { tap, frames, mark, marks, frame: () => f };
};
