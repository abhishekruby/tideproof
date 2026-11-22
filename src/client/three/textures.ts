import * as THREE from 'three';

const SIZE = 256;
const MASK = SIZE - 1;

const hash2 = (x: number, y: number, seed: number): number => {
  let h =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
};

// Periodic smooth value noise on a [0, period) torus so the texture tiles seamlessly.
const periodicNoise = (
  x: number,
  y: number,
  period: number,
  seed: number
): number => {
  const gx = (x / SIZE) * period;
  const gy = (y / SIZE) * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0 % period, y0 % period, seed);
  const b = hash2(x1, y0 % period, seed);
  const c = hash2(x0 % period, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
};

const makeCanvas = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  return [canvas, ctx];
};

export const makeSandTextures = (): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} => {
  const height = new Float32Array(SIZE * SIZE);
  const [albedoCanvas, albedoCtx] = makeCanvas();
  const albedoImg = albedoCtx.createImageData(SIZE, SIZE);
  const px = albedoImg.data;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const coarse = periodicNoise(x, y, 16, 11);
      const medium = periodicNoise(x, y, 64, 29);
      const grain = hash2(x, y, 71);
      const h = coarse * 0.28 + medium * 0.24 + grain * 0.48;
      height[i] = h;

      // Near-white warm base so vertex colours drive the final dry/wet/packed sand hue.
      const delta = (h - 0.5) * 26;
      let r = 244 + delta;
      let g = 240 + delta * 0.96;
      let b = 232 + delta * 0.88;

      // Subtle dark mineral flecks and occasional bright quartz grains.
      const speck = hash2(x, y, 137);
      if (speck < 0.04) {
        r -= 24;
        g -= 29;
        b -= 36;
      } else if (speck > 0.97) {
        r = 254;
        g = 252;
        b = 247;
      }

      const o = i * 4;
      px[o] = Math.max(0, Math.min(255, Math.round(r)));
      px[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
      px[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
      px[o + 3] = 255;
    }
  }
  albedoCtx.putImageData(albedoImg, 0, 0);

  const [normalCanvas, normalCtx] = makeCanvas();
  const normalImg = normalCtx.createImageData(SIZE, SIZE);
  const np = normalImg.data;
  const bumpStrength = 2.6;

  for (let y = 0; y < SIZE; y++) {
    const ym = (y - 1) & MASK;
    const yp = (y + 1) & MASK;
    for (let x = 0; x < SIZE; x++) {
      const xm = (x - 1) & MASK;
      const xp = (x + 1) & MASK;
      const dx =
        ((height[y * SIZE + xp] ?? 0) - (height[y * SIZE + xm] ?? 0)) *
        bumpStrength;
      const dy =
        ((height[yp * SIZE + x] ?? 0) - (height[ym * SIZE + x] ?? 0)) *
        bumpStrength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const o = (y * SIZE + x) * 4;
      np[o] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      np[o + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      np[o + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      np[o + 3] = 255;
    }
  }
  normalCtx.putImageData(normalImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.needsUpdate = true;

  return { map, normalMap };
};

// Periodic quintic gradient (Perlin) noise on a [0, period) torus:
// C2-continuous so its normal map has soft rounded ripples with zero grid creases.
const gradDot = (
  ix: number,
  iy: number,
  fx: number,
  fy: number,
  seed: number
): number => {
  const angle = hash2(ix, iy, seed) * Math.PI * 2;
  return Math.cos(angle) * fx + Math.sin(angle) * fy;
};

const periodicPerlin = (
  u: number,
  v: number,
  period: number,
  seed: number
): number => {
  const gx = (((u % 1) + 1) % 1) * period;
  const gy = (((v % 1) + 1) % 1) * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const n00 = gradDot(x0, y0, fx, fy, seed);
  const n10 = gradDot(x1, y0, fx - 1, fy, seed);
  const n01 = gradDot(x0, y1, fx, fy - 1, seed);
  const n11 = gradDot(x1, y1, fx - 1, fy - 1, seed);
  return (n00 + (n10 - n00) * ux) * (1 - uy) + (n01 + (n11 - n01) * ux) * uy;
};

export const makeWaterNormals = (): THREE.CanvasTexture => {
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      // Gentle periodic domain warp turns isotropic cells into soft flowing ripples.
      const wu = u + periodicPerlin(u, v, 5, 31) * 0.045;
      const wv = v + periodicPerlin(u, v, 5, 67) * 0.045;
      const h =
        periodicPerlin(wu, wv, 6, 101) * 0.5 +
        periodicPerlin(wu, wv, 11, 149) * 0.28 +
        periodicPerlin(wu, wv, 19, 197) * 0.14 +
        periodicPerlin(wu, wv, 32, 251) * 0.08;
      height[y * SIZE + x] = h;
    }
  }

  const [canvas, ctx] = makeCanvas();
  const img = ctx.createImageData(SIZE, SIZE);
  const px = img.data;
  const strength = 5.2;

  for (let y = 0; y < SIZE; y++) {
    const ym = (y - 1) & MASK;
    const yp = (y + 1) & MASK;
    for (let x = 0; x < SIZE; x++) {
      const xm = (x - 1) & MASK;
      const xp = (x + 1) & MASK;
      const dx =
        ((height[y * SIZE + xp] ?? 0) - (height[y * SIZE + xm] ?? 0)) *
        strength;
      const dy =
        ((height[yp * SIZE + x] ?? 0) - (height[ym * SIZE + x] ?? 0)) *
        strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const o = (y * SIZE + x) * 4;
      px[o] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      px[o + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      px[o + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const normalMap = new THREE.CanvasTexture(canvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.needsUpdate = true;
  return normalMap;
};
