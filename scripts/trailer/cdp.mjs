// Minimal Chrome DevTools Protocol driver for frame-exact capture of the game (trailer only).
// The page runs on a fake clock: each __advance(ms) moves time and runs one animation frame, so
// every captured frame is smooth however slowly the laptop renders it.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

export const W = 1280, H = 720, DPR = 1.5;

// Fake clock + rAF queue (the game reads performance.now / rAF only), and canned /api replies.
const PRELUDE = (mock) => `(() => {
  try { localStorage.setItem('tideproof:coached', '1'); } catch {}
  let now = 1000; let q = []; let id = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { q.push([++id, cb]); return id; };
  window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); };
  window.__advance = (ms) => { now += ms; const run = q; q = []; for (const [, cb] of run) { try { cb(now); } catch (e) { console.error(e); } } };
  const MOCK = ${JSON.stringify(mock)};
  const real = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    const u = String(url);
    const reply = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith('/api/today')) return reply(MOCK.today);
    if (u === '/api/castle' && init && init.method === 'POST') { window.__submitted = JSON.parse(init.body); return reply(MOCK.castle); }
    if (u.startsWith('/api/castle')) return reply(MOCK.replay || null);
    if (u.startsWith('/api/share')) return reply({ ok: true, message: 'Posted!' });
    return real(url, init);
  };
})();`;

// Every Chrome we start dies with this process, however it ends (an orphaned headless Chrome
// holding a GPU context is what ran the laptop out of memory once).
const alive = new Set();
const killAll = () => { for (const c of alive) { try { c.kill('SIGKILL'); } catch {} } alive.clear(); };
process.on('exit', killAll);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { killAll(); process.exit(130); });
process.on('uncaughtException', (e) => { console.error(e); killAll(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); killAll(); process.exit(1); });

export const launch = async ({ mock, port = 9333, profile }) => {
  const chrome = spawn('google-chrome', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-sandbox', '--no-first-run', '--mute-audio', '--hide-scrollbars',
    '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=default',
    `--window-size=${W},${H}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore'] });
  alive.add(chrome);
  chrome.on('exit', () => alive.delete(chrome));
  let list = [];
  for (let i = 0; i < 100 && !list.length; i++) {
    try { list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === 'page'); } catch {}
    if (!list.length) await sleep(100);
  }
  if (!list.length) throw new Error('Chrome did not start');
  const ws = new WebSocket(list[0].webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pending = new Map(); const logs = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + m.params.exceptionDetails.exception?.description);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++seq; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PRELUDE(mock) });
  const js = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const shot = async (quality = 93) => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true })).data, 'base64');
  const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  const wheel = (x, y, deltaY) => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  const close = () => { try { ws.close(); } catch {} try { chrome.kill('SIGKILL'); } catch {} alive.delete(chrome); };
  return { send, js, shot, mouse, wheel, close, logs };
};
