import { N } from './sim/beach.ts';
import type { Build } from './sim/run.ts';
import type { Action } from './sim/tools.ts';

// A build as text for storage and transport: run-length "value*count" pairs. Most of the beach is
// untouched (0 sand, flat ground), so a castle packs into a few KB instead of 64 KB of numbers.

export type PackedBuild = {
  sand: string;
  hard: string;
  ground: string;
  flag: number;
};

const pack = (a: Int32Array): string => {
  const out: string[] = [];
  for (let i = 0; i < a.length;) {
    let j = i + 1;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(j - i === 1 ? `${a[i]}` : `${a[i]}*${j - i}`);
    i = j;
  }
  return out.join(',');
};

// Returns null for anything that isn't exactly N small integers (the server's trust boundary).
const unpack = (s: unknown): Int32Array | null => {
  if (typeof s !== 'string' || s.length > 200_000) return null;
  const a = new Int32Array(N);
  let i = 0;
  for (const part of s.split(',')) {
    const [v, n = '1'] = part.split('*');
    const value = Number(v);
    const count = Number(n);
    if (!Number.isInteger(value) || Math.abs(value) > 1_000_000) return null;
    if (!Number.isInteger(count) || count < 1 || i + count > N) return null;
    a.fill(value, i, i + count);
    i += count;
  }
  return i === N ? a : null;
};

export const packBuild = (b: Build): PackedBuild => ({
  sand: pack(b.sand),
  hard: pack(b.hard),
  ground: pack(b.ground),
  flag: b.flag,
});

export const unpackBuild = (p: unknown): Build | null => {
  if (typeof p !== 'object' || p === null) return null;
  const sand = unpack('sand' in p ? p.sand : null);
  const hard = unpack('hard' in p ? p.hard : null);
  const ground = unpack('ground' in p ? p.ground : null);
  const flag = 'flag' in p ? p.flag : null;
  if (!sand || !hard || !ground || typeof flag !== 'number') return null;
  if (!Number.isInteger(flag) || flag < 0 || flag >= N) return null;
  return { sand, hard, ground, flag };
};

// Defence log from the network: keep well-formed entries only (cleanActions then checks the rules).
export const parseActions = (x: unknown): Action[] => {
  if (!Array.isArray(x) || x.length > 4000) return [];
  const out: Action[] = [];
  for (const a of x) {
    if (typeof a !== 'object' || a === null) continue;
    const tool = 'tool' in a ? a.tool : null;
    const tick = 'tick' in a ? a.tick : null;
    const ax = 'x' in a ? a.x : null;
    const az = 'z' in a ? a.z : null;
    if (tool !== 'bucket' && tool !== 'pour' && tool !== 'dig') continue;
    if (
      typeof tick !== 'number' ||
      typeof ax !== 'number' ||
      typeof az !== 'number'
    )
      continue;
    out.push({ tick, tool, x: ax, z: az });
  }
  return out;
};
