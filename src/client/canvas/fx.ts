export type Fx = {
  puff: (
    x: number,
    y: number,
    kind: 'sand' | 'foam' | 'spark',
    count: number
  ) => void;
  shake: (strength: number) => void;
  update: (dtMs: number) => void;
  draw: (
    toScreen: (x: number, y: number) => [number, number],
    pxPerCell: number
  ) => void;
  shakeOffset: () => [number, number];
};

type Kind = 'sand' | 'foam' | 'spark';

type Particle = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  color: string;
  angle: number;
  spin: number;
  phase: number;
};

const MAX_PARTICLES = 400;
const TRAUMA_DECAY_PER_SEC = 1 / 0.4;
const MAX_SHAKE_CELLS = 3;
// matched to the photo sand on the beach, so flying grains read as the same stuff
const SAND_COLORS = ['#D9BC92', '#C8A678', '#B89466', '#A88559', '#E2C9A3'];
const SPARK_COLORS = ['#FFD36B', '#E4572E'];

const rand = (min: number, max: number): number =>
  min + Math.random() * (max - min);

const pick = (items: readonly string[], fallback: string): string =>
  items[Math.floor(Math.random() * items.length)] ?? fallback;

const hash1 = (n: number): number => {
  let h = Math.imul(n, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 0xffffffff) * 2 - 1;
};

const smoothNoise = (t: number, seed: number): number => {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i + seed) * (1 - u) + hash1(i + 1 + seed) * u;
};

export const createFx = (overlay: HTMLCanvasElement): Fx => {
  let viewW = Infinity;
  let viewH = Infinity;
  const ctx = overlay.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');

  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  const reducedMotion = (): boolean => motionQuery?.matches ?? false;

  const particles: Particle[] = [];
  let trauma = 0;
  let elapsed = 0;

  const puff = (x: number, y: number, kind: Kind, count: number): void => {
    const n = Math.max(0, Math.floor(count));
    if (n === 0) return;
    const soft = reducedMotion();

    for (let i = 0; i < n; i++) {
      if (kind === 'sand') {
        const angle = rand(-Math.PI * 0.88, -Math.PI * 0.12);
        const speed = rand(14, 34);
        particles.push({
          kind,
          x: x + rand(-0.6, 0.6),
          y: y + rand(-0.4, 0.4),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: rand(0.25, 0.6),
          age: 0,
          life: rand(0.45, 0.8),
          color: pick(SAND_COLORS, '#E8C27A'),
          angle: rand(0, Math.PI * 2),
          spin: rand(-6, 6),
          phase: 0,
        });
      } else if (kind === 'foam') {
        const scale = soft ? 0.55 : 1;
        particles.push({
          kind,
          x: x + rand(-1, 1),
          y: y + rand(-0.8, 0.8),
          vx: rand(-22, 22) * scale,
          vy: rand(-26, -7) * scale,
          size: rand(0.85, 1.75),
          age: 0,
          life: rand(0.45, 0.72),
          color: '#F4FBFB',
          angle: 0,
          spin: 0,
          phase: soft ? 0.55 : 0.9,
        });
      } else {
        particles.push({
          kind,
          x: x + rand(-1.5, 1.5),
          y: y + rand(-1, 1),
          vx: rand(-28, 28),
          vy: rand(-46, -16),
          size: rand(0.9, 1.55),
          age: 0,
          life: rand(1.0, 1.7),
          color: pick(SPARK_COLORS, '#FFD36B'),
          angle: rand(0, Math.PI * 2),
          spin: rand(5, 11),
          phase: rand(0, Math.PI * 2),
        });
      }
    }

    if (particles.length > MAX_PARTICLES) {
      particles.splice(0, particles.length - MAX_PARTICLES);
    }
  };

  const shake = (strength: number): void => {
    if (!Number.isFinite(strength) || strength <= 0) return;
    trauma = Math.min(1, trauma + Math.min(1, strength));
  };

  const update = (dtMs: number): void => {
    if (!Number.isFinite(dtMs) || dtMs <= 0) return;
    const dt = Math.min(dtMs, 100) / 1000;
    elapsed += dt;
    if (trauma > 0) {
      trauma = Math.max(0, trauma - dt * TRAUMA_DECAY_PER_SEC);
    }

    let write = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p) continue;
      p.age += dt;
      if (p.age >= p.life) continue;

      if (p.kind === 'sand') {
        const drag = Math.exp(-1.1 * dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 88 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
      } else if (p.kind === 'foam') {
        const drag = Math.exp(-2.2 * dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 34 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        const drag = Math.exp(-2.6 * dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 38 * dt;
        p.x += (p.vx + Math.sin(p.age * 7 + p.phase) * 11) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * 0.45 * dt;
      }

      // Cull particles well outside the overlay (sized in particle units by the last draw).
      if (p.x < -12 || p.x > viewW + 12 || p.y > viewH + 12 || p.y < -32)
        continue;
      particles[write++] = p;
    }
    particles.length = write;
  };

  let blank = false;
  const draw = (
    toScreen: (x: number, y: number) => [number, number],
    pxPerCell: number
  ): void => {
    // nothing flying and already blank: skip the layout read and the full-screen clear
    if (particles.length === 0 && blank) return;
    blank = particles.length === 0;
    const rect = overlay.getBoundingClientRect();
    const cssW = rect.width;
    const cssH = rect.height;
    if (cssW <= 0 || cssH <= 0) return;
    viewW = cssW / pxPerCell;
    viewH = cssH / pxPerCell;

    const dpr = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (overlay.width !== targetW || overlay.height !== targetH) {
      overlay.width = targetW;
      overlay.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p) continue;
      const t = p.age / p.life;
      const alpha = Math.max(0, 1 - t);
      const [sx, sy] = toScreen(p.x, p.y);
      const sz = Math.max(1, p.size * pxPerCell);

      ctx.fillStyle = p.color;
      if (p.kind === 'sand') {
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy, sz * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'foam') {
        ctx.globalAlpha = alpha * alpha * p.phase;
        ctx.beginPath();
        ctx.arc(sx, sy, sz * (0.55 + t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
        const flip = Math.max(
          0.2,
          Math.abs(Math.cos(p.age * p.spin + p.phase))
        );
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(p.angle);
        ctx.fillRect(-sz * 0.7, -sz * 0.38 * flip, sz * 1.4, sz * 0.76 * flip);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  };

  const shakeOffset = (): [number, number] => {
    if (trauma <= 0 || reducedMotion()) return [0, 0];
    const amp = trauma * trauma * MAX_SHAKE_CELLS;
    const t = elapsed * 26;
    return [amp * smoothNoise(t, 17), amp * smoothNoise(t, 97)];
  };

  return { puff, shake, update, draw, shakeOffset };
};
