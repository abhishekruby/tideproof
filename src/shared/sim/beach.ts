// The 3D beach as a height map. x runs from the land edge (0) to the sea edge (X - 1),
// z runs along the beach. Heights are integers in UNIT steps per cell width.
export const X = 84;
export const Z = 64;
export const N = X * Z;
export const UNIT = 8;
// Water is tracked 16× finer than sand, or gentle slopes would round down to no flow at all.
export const WS = 16;

export type World = {
  ground: Int32Array; // fixed beach floor
  sand: Int32Array; // player sand on top of the floor
  hard: Int32Array; // the packed part of that sand (≤ sand)
  water: Int32Array; // water depth, in 1/WS height units
  wet: Uint8Array; // 1 once the sea has touched this sand
  dmg: Int32Array; // wave damage building up on a wall cell
  fl: Int32Array; // water flux towards x - 1
  fr: Int32Array; // towards x + 1
  fb: Int32Array; // towards z - 1
  ff: Int32Array; // towards z + 1
  tick: number;
  flag: number; // cell index, -1 = none
  flagBase: number; // top height under the flag when the tide starts
};

// Flat beach where you build, then a slope down into the sea.
export const groundAt = (x: number): number =>
  x < 40 ? 8 * UNIT : 8 * UNIT - Math.floor(((x - 40) * 8 * UNIT) / 56);

export const top = (w: World, i: number): number => w.ground[i] + w.sand[i];

export const createBeach = (seaLevel: number): World => {
  const ground = new Int32Array(N);
  const water = new Int32Array(N);
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const i = z * X + x;
      ground[i] = groundAt(x);
      water[i] = Math.max(0, seaLevel - ground[i]) * WS;
    }
  }
  return {
    ground,
    sand: new Int32Array(N),
    hard: new Int32Array(N),
    water,
    wet: new Uint8Array(N),
    dmg: new Int32Array(N),
    fl: new Int32Array(N),
    fr: new Int32Array(N),
    fb: new Int32Array(N),
    ff: new Int32Array(N),
    tick: 0,
    flag: -1,
    flagBase: 0,
  };
};
