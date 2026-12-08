// Cinematic takes with the UI hidden and a moving camera.
//   node cine-take.mjs              Day 3: the whole tide + Pip's victory → out/clips/cine.mp4
//   node cine-take.mjs 2026-12-13   a 2.5 s shot of that day's sky mid-tide → out/clips/day-<key>.mp4
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './cdp.mjs';
import { mockFor } from './mock.mjs';
import { FX, OUT, director, encoder } from './director.mjs';

const day = process.argv[2] ?? '2026-12-09';
const full = !process.argv[2];
const b = await launch({ mock: mockFor(day), profile: `${OUT}prof-cine` });
const out = encoder(`${OUT}clips/${full ? 'cine' : `day-${day}`}.mp4`);
const quiet = director(b, null, null); // advances without capturing
const d = director(b, out, null);
try {
  await b.send('Page.navigate', { url: 'http://localhost:5173/game.html' });
  for (let i = 0; i < 90; i++) { await sleep(30); await b.js('window.__advance && __advance(16.667)'); }
  await b.js(FX);
  // the same castle as the game take, then the tide, from the home camera
  const taps = { 5: [556, 407], 15: [472, 389], 25: [651, 428], 35: [612, 376], 60: [640, 678] };
  await quiet.frames(61, async (i) => { if (taps[i]) await quiet.tap(...taps[i], false); });
  await b.js("document.body.classList.add('cine')");

  // camera: closer and lower, then a slow orbit (one long drag; ~0.005 rad per px)
  let mx = 700, my = 500;
  await b.mouse('mouseMoved', mx, my);
  await b.mouse('mousePressed', mx, my, 1);
  const move = async (dx, dy) => { mx += dx; my += dy; await b.mouse('mouseMoved', mx, my, 1); };
  for (let i = 0; i < 4; i++) await b.wheel(640, 360, -120);

  if (full) {
    // whole tide (900) + outro zoom to Pip (45) + his victory (100)
    await d.frames(1045, async (i) => {
      if (i < 40) await move(0, -1.6); // lower towards the horizon
      if (i >= 40 && i < 880) await move(0.3, 0); // slow orbit
      if (i === 880) await b.mouse('mouseReleased', mx, my, 0);
    });
  } else {
    // skip to mid-tide quietly, then a short drifting shot
    await quiet.frames(330, async (i) => { if (i < 40) await move(0, -1.6); if (i >= 40 && i < 120) await move(2, 0); });
    await d.frames(75, async () => { await move(0.6, 0); });
    await b.mouse('mouseReleased', mx, my, 0);
  }
} finally {
  b.close();
  await out.end();
}
