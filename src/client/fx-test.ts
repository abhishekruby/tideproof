// A stand-in beach size for this test page.
const W = 128;
const H = 144;
import { createFx } from './canvas/fx';

const stage = document.getElementById('stage');
const base = document.getElementById('base');
const overlay = document.getElementById('overlay');
const sandBtn = document.getElementById('btn-sand');
const foamBtn = document.getElementById('btn-foam');
const sparkBtn = document.getElementById('btn-spark');
const shakeBtn = document.getElementById('btn-shake');
const metaEl = document.getElementById('meta');

if (
  !(stage instanceof HTMLDivElement) ||
  !(base instanceof HTMLCanvasElement) ||
  !(overlay instanceof HTMLCanvasElement)
) {
  throw new Error('Missing canvas elements');
}

stage.style.aspectRatio = `${W} / ${H}`;

const baseCtx = base.getContext('2d');
if (!baseCtx) throw new Error('Canvas 2D is not available');

const fx = createFx(overlay);

const randSpot = (minY: number, maxY: number): [number, number] => [
  16 + Math.random() * (W - 32),
  minY + Math.random() * (maxY - minY),
];

const setMeta = (text: string): void => {
  if (metaEl) metaEl.textContent = text;
};

if (sandBtn instanceof HTMLButtonElement) {
  sandBtn.addEventListener('click', () => {
    const [x, y] = randSpot(H * 0.35, H * 0.8);
    const count = 6 + Math.floor(Math.random() * 9);
    fx.puff(x, y, 'sand', count);
    setMeta(`Sand puff (${count}) at (${x.toFixed(1)}, ${y.toFixed(1)})`);
  });
}

if (foamBtn instanceof HTMLButtonElement) {
  foamBtn.addEventListener('click', () => {
    const [x, y] = randSpot(H * 0.35, H * 0.8);
    fx.puff(x, y, 'foam', 16);
    setMeta(`Foam spray at (${x.toFixed(1)}, ${y.toFixed(1)})`);
  });
}

if (sparkBtn instanceof HTMLButtonElement) {
  sparkBtn.addEventListener('click', () => {
    const [x, y] = randSpot(H * 0.2, H * 0.55);
    fx.puff(x, y, 'spark', 28);
    setMeta(`Win sparks at (${x.toFixed(1)}, ${y.toFixed(1)})`);
  });
}

if (shakeBtn instanceof HTMLButtonElement) {
  shakeBtn.addEventListener('click', () => {
    fx.shake(0.85);
    setMeta('Camera shake (0.85 trauma)');
  });
}

const drawBase = (ox: number, oy: number): number => {
  const rect = base.getBoundingClientRect();
  const cssW = rect.width;
  const cssH = rect.height;
  if (cssW <= 0 || cssH <= 0) return 1;

  const dpr = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
  const targetW = Math.max(1, Math.round(cssW * dpr));
  const targetH = Math.max(1, Math.round(cssH * dpr));
  if (base.width !== targetW || base.height !== targetH) {
    base.width = targetW;
    base.height = targetH;
  }

  const pxPerCell = cssW / W;
  baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  baseCtx.fillStyle = '#E8C27A';
  baseCtx.fillRect(0, 0, cssW, cssH);

  // Subtle beach bands and landmark silhouette so camera shake is immediately visible.
  baseCtx.save();
  baseCtx.translate(ox * pxPerCell, oy * pxPerCell);
  baseCtx.fillStyle = '#F6C89F';
  baseCtx.fillRect(-20, -20, cssW + 40, cssH * 0.42 + 20);
  baseCtx.fillStyle = '#3E8FB0';
  baseCtx.fillRect(-20, cssH * 0.42, cssW + 40, cssH * 0.14);
  baseCtx.fillStyle = '#E8C27A';
  baseCtx.fillRect(-20, cssH * 0.56, cssW + 40, cssH * 0.44 + 20);
  baseCtx.fillStyle = '#CFA35F';
  baseCtx.fillRect(cssW * 0.24, cssH * 0.48, cssW * 0.22, cssH * 0.16);
  baseCtx.fillStyle = '#3A2A1F';
  baseCtx.fillRect(cssW * 0.35, cssH * 0.39, 2, cssH * 0.09);
  baseCtx.fillStyle = '#E4572E';
  baseCtx.fillRect(cssW * 0.35 + 2, cssH * 0.39, cssW * 0.08, cssH * 0.04);
  baseCtx.restore();

  return pxPerCell;
};

let last = performance.now();
const frame = (now: number): void => {
  const dt = now - last;
  last = now;
  fx.update(dt);
  const [ox, oy] = fx.shakeOffset();
  const pxPerCell = drawBase(ox, oy);
  fx.draw((x, y) => [(x + ox) * pxPerCell, (y + oy) * pxPerCell], pxPerCell);
  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
