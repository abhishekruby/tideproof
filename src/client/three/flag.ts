import * as THREE from 'three';

export type FlagMesh = {
  group: THREE.Group;
  update: (seconds: number) => void;
  setVisible: (v: boolean) => void;
};

const POLE_HEIGHT = 9;
const POLE_TOP_R = 0.055;
const POLE_BOT_R = 0.072;
const PENNANT_LEN = 4.5;
const PENNANT_HALF_H = 1.15;
const PENNANT_CENTER_Y = 7.6;
const SEG_X = 16;
const SEG_Y = 6;

export const createFlag = (): FlagMesh => {
  const group = new THREE.Group();

  const poleGeo = new THREE.CylinderGeometry(
    POLE_TOP_R,
    POLE_BOT_R,
    POLE_HEIGHT,
    8
  );
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x7c5032,
    roughness: 0.86,
    metalness: 0,
  });
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = POLE_HEIGHT * 0.5;
  pole.castShadow = true;
  pole.receiveShadow = true;
  group.add(pole);

  const finialGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const finialMat = new THREE.MeshStandardMaterial({
    color: 0x5c3b26,
    roughness: 0.72,
    metalness: 0,
  });
  const finial = new THREE.Mesh(finialGeo, finialMat);
  finial.position.y = POLE_HEIGHT + 0.04;
  finial.castShadow = true;
  group.add(finial);

  // Subdivided triangular pennant grid so travelling waves ripple cleanly to the tip.
  const cols = SEG_X + 1;
  const rows = SEG_Y + 1;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const baseX = new Float32Array(count);
  const baseY = new Float32Array(count);
  const uVals = new Float32Array(count);
  const vVals = new Float32Array(count);

  for (let ix = 0; ix < cols; ix++) {
    const u = ix / SEG_X;
    const x = POLE_TOP_R * 0.75 + u * PENNANT_LEN;
    const halfH = PENNANT_HALF_H * (1 - u);
    for (let iy = 0; iy < rows; iy++) {
      const v = iy / SEG_Y;
      const idx = ix * rows + iy;
      const y = PENNANT_CENTER_Y + (v - 0.5) * 2 * halfH;
      baseX[idx] = x;
      baseY[idx] = y;
      uVals[idx] = u;
      vVals[idx] = v;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = 0;
    }
  }

  const indices: number[] = [];
  for (let ix = 0; ix < SEG_X; ix++) {
    for (let iy = 0; iy < SEG_Y; iy++) {
      const a = ix * rows + iy;
      const b = (ix + 1) * rows + iy;
      const c = (ix + 1) * rows + (iy + 1);
      const d = ix * rows + (iy + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const posAttr = new THREE.BufferAttribute(positions, 3);
  const clothGeo = new THREE.BufferGeometry();
  clothGeo.setAttribute('position', posAttr);
  clothGeo.setIndex(indices);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xe4572e,
    roughness: 0.62,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const pennant = new THREE.Mesh(clothGeo, clothMat);
  pennant.castShadow = true;
  pennant.receiveShadow = true;
  group.add(pennant);

  const update = (seconds: number): void => {
    for (let idx = 0; idx < count; idx++) {
      const u = uVals[idx] ?? 0;
      const v = vVals[idx] ?? 0;
      const bx = baseX[idx] ?? 0;
      const by = baseY[idx] ?? 0;
      const amp = u * Math.sqrt(u);
      const primary = Math.sin(u * 6.4 - seconds * 7.2) * 0.48 * amp;
      const ripple = Math.sin(u * 13.2 - seconds * 12.6 + v * 1.5) * 0.1 * amp;
      const z = primary + ripple;
      const dy = Math.cos(u * 5.0 - seconds * 5.4) * 0.14 * amp;
      const dx = -0.14 * z * z;
      posAttr.setXYZ(idx, bx + dx, by + dy, z);
    }
    posAttr.needsUpdate = true;
    clothGeo.computeVertexNormals();
  };

  const setVisible = (v: boolean): void => {
    group.visible = v;
  };

  update(0);
  return { group, update, setVisible };
};
