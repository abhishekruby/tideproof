// Take "game": the real Reddit game screen on Day 3. Build → tide (live defence) → result →
// tap a leaderboard name → their replay.
//   node game-take.mjs            full capture to out/clips/game.mp4
//   node game-take.mjs rehearse   stills only; QUICK=1 stops after the tide and prints the result
//   TAPS / DEF (JSON {frame: [x, y]}) override the build and defence taps
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './cdp.mjs';
import { mockFor } from './mock.mjs';
import { FX, OUT, director, encoder } from './director.mjs';

const rehearse = process.argv[2] === 'rehearse';
const b = await launch({ mock: mockFor('2026-12-09'), profile: `${OUT}prof-game` });
const out = rehearse ? null : encoder(OUT + 'clips/game.mp4');
const stills = rehearse ? Object.assign(new Set(), { name: process.env.STILLS ?? 'game' }) : null;
const d = director(b, out, stills);
const still = (...fs) => fs.forEach((x) => stills?.add(x));
try {
  await b.send('Page.navigate', { url: 'http://localhost:5173/game.html' });
  // warm up in real time so textures and fonts finish loading
  for (let i = 0; i < 90; i++) { await sleep(30); await b.js('window.__advance && __advance(16.667)'); }
  await b.js(FX);

  // BUILD: towers where Pip stands and around it (screen points of cells from the home camera)
  const taps = process.env.TAPS ? JSON.parse(process.env.TAPS) : { 20: [556, 407], 55: [472, 389], 90: [651, 428], 125: [612, 376], 185: [640, 678] };
  still(10, 40, 80, 120, 160, 184);
  await d.frames(186, async (i) => { if (taps[i]) { if (i === 185) d.mark('tideStart'); await d.tap(...taps[i]); } });

  // TIDE: 30 s; as the rogue-wave warning shows, pick Pour and pour sand along the front wall
  const t0 = d.frame() - 1;
  const defend = process.env.DEF ? JSON.parse(process.env.DEF) : { 440: [640, 613] };
  for (const k of [60, 400, 445, 458, 470, 482, 530, 560, 700, 880]) still(t0 + k);
  // POUR: {"at": k, "from": [x, y], "to": [x, y], "len": frames} drags the Pour tool across a wall
  const pour = process.env.POUR ? JSON.parse(process.env.POUR) : { at: 452, from: [585, 372], to: [650, 372], len: 30 };
  await d.frames(900 + 45 - 1, async (i) => {
    const k = i + 1;
    if (defend[k]) await d.tap(...defend[k]);
    if (pour && k >= pour.at && k <= pour.at + pour.len) {
      const u = (k - pour.at) / pour.len;
      const x = Math.round(pour.from[0] + (pour.to[0] - pour.from[0]) * u);
      const y = Math.round(pour.from[1] + (pour.to[1] - pour.from[1]) * u);
      if (k === pour.at) { await b.js(`__ripple(${x}, ${y})`); await b.mouse('mouseMoved', x, y); await b.mouse('mousePressed', x, y, 1); }
      else if (k === pour.at + pour.len) await b.mouse('mouseReleased', x, y, 0);
      else await b.mouse('mouseMoved', x, y, 1);
    }
  });
  d.mark('outroEnd');
  const result = (await b.js('document.body.innerText')).split('\n').filter(Boolean).slice(0, 3).join(' | ');
  console.log('RESULT', process.env.TAPS ?? '', process.env.DEF ?? '', '→', result);
  if (!process.env.QUICK) {
    // RESULT: the sheet sits, then tap moatmaster_k on the board and watch their castle
    still(d.frame() + 30, d.frame() + 70);
    await d.frames(75);
    const row = await b.js(`(() => { const el = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('moatmaster_k')); if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
    d.mark('rowTap');
    if (row) await d.tap(...row);
    still(d.frame() + 20, d.frame() + 60, d.frame() + 110);
    await d.frames(120);
    d.mark('end');
    writeFileSync(OUT + 'clips/game.marks.json', JSON.stringify(d.marks));
    console.log('marks', JSON.stringify(d.marks));
  }
} finally {
  b.close();
  if (out) await out.end();
}
