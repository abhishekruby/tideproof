// mulberry32: a small 32-bit integer PRNG. Returns uint32; callers take ranges with % or &.
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
};

// FNV-1a over bytes.
export const hash32 = (bytes: Uint8Array): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++)
    h = Math.imul(h ^ bytes[i], 0x01000193);
  return h >>> 0;
};
