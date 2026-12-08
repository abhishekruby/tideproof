// Renders titles.html frame by frame on a transparent background → out/titles.mov (with alpha).
//   node titles.mjs [still seconds...]   with seconds: just PNG stills to check the look
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './cdp.mjs';
import { OUT } from './director.mjs';

const DURATION = 49.0, FPS = 30;
const stills = process.argv.slice(2).map(Number);
const b = await launch({ mock: {}, profile: `${OUT}prof-titles` });
let ff = null, done = null;
try {
  await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await b.send('Page.navigate', { url: `file://${new URL('./titles.html', import.meta.url).pathname}` });
  await sleep(1500);
  await b.js('document.fonts.ready.then(() => true)');
  const png = async () => Buffer.from((await b.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  if (stills.length) {
    for (const s of stills) { await b.js(`render(${s})`); writeFileSync(`${OUT}title-${s}.png`, await png()); }
  } else {
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
      '-c:v', 'qtrle', '-pix_fmt', 'argb', `${OUT}titles.mov`], { stdio: ['pipe', 'inherit', 'inherit'] });
    done = new Promise((r) => ff.on('close', r));
    for (let f = 0; f < DURATION * FPS; f++) {
      await b.js(`render(${f / FPS})`);
      if (!ff.stdin.write(await png())) await new Promise((r) => ff.stdin.once('drain', r));
    }
  }
} finally {
  b.close();
  if (ff) { ff.stdin.end(); await done; }
}
