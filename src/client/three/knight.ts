import * as THREE from 'three';

export type Mood = 'idle' | 'nervous' | 'brace' | 'cheer' | 'wet' | 'win';

export type KnightMesh = {
  group: THREE.Group;
  update: (seconds: number) => void;
  setVisible: (v: boolean) => void;
  setMood: (m: Mood) => void;
  hop: () => void;
};

type Pose = {
  rigY: number;
  rigRotZ: number;
  rigYaw: number;
  bodyY: number;
  bodyLeanZ: number;
  bodyScaleY: number;
  bodyScaleXZ: number;
  headYaw: number;
  headPitchZ: number;
  plumeZ: number;
  lArmX: number;
  lArmY: number;
  lArmZ: number;
  rArmX: number;
  rArmY: number;
  rArmZ: number;
  swordZ: number;
  legSwing: number;
};

const HOP_AIR_S = 0.35;
const HOP_SQUASH_S = 0.12;
const HOP_HEIGHT = 1.2;
const BLEND_TAU = 0.085; // ~95% blended in 0.25 s

const makePose = (): Pose => ({
  rigY: 0,
  rigRotZ: 0,
  rigYaw: 0,
  bodyY: 0,
  bodyLeanZ: 0,
  bodyScaleY: 1,
  bodyScaleXZ: 1,
  headYaw: 0,
  headPitchZ: 0,
  plumeZ: 0,
  lArmX: 0,
  lArmY: 0,
  lArmZ: 0,
  rArmX: 0,
  rArmY: 0,
  rArmZ: 0,
  swordZ: -1.18,
  legSwing: 0,
});

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

const shadowMesh = (
  geo: THREE.BufferGeometry,
  mat: THREE.Material
): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export const createKnight = (): KnightMesh => {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Shared materials (warm stylised palette)
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xc9ced6,
    roughness: 0.4,
    metalness: 0.38,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0xe4572e,
    roughness: 0.78,
    metalness: 0,
  });
  const shieldWoodMat = new THREE.MeshStandardMaterial({
    color: 0x8a5a33,
    roughness: 0.82,
    metalness: 0,
  });
  const shieldRimMat = new THREE.MeshStandardMaterial({
    color: 0xf2b83b,
    roughness: 0.42,
    metalness: 0.45,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf5c9a0,
    roughness: 0.72,
    metalness: 0,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.85,
    metalness: 0,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x1e1510,
    roughness: 0.2,
    metalness: 0.05,
  });

  // Shared primitives
  const legGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.5, 10);
  const bootGeo = new THREE.BoxGeometry(0.52, 0.24, 0.34);
  const armGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.56, 8);
  const handGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const eyeGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const pauldronGeo = new THREE.SphereGeometry(
    0.26,
    10,
    8,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.6
  );

  // Stubby legs (bottom of boots sits cleanly at y = 0)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(0, 0.72, -0.32);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0, 0.72, 0.32);
  for (const pivot of [leftLegPivot, rightLegPivot]) {
    const leg = shadowMesh(legGeo, leatherMat);
    leg.position.y = -0.25;
    pivot.add(leg);
    const boot = shadowMesh(bootGeo, leatherMat);
    boot.position.set(0.08, -0.6, 0);
    pivot.add(boot);
    rig.add(pivot);
  }

  // Body pivot (tunic, belt, pauldrons, arms, head)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.68, 0);
  rig.add(bodyPivot);

  const torso = shadowMesh(
    new THREE.CylinderGeometry(0.48, 0.64, 0.96, 12),
    tunicMat
  );
  torso.position.y = 0.48;
  bodyPivot.add(torso);

  const belt = shadowMesh(
    new THREE.CylinderGeometry(0.6, 0.62, 0.16, 12),
    leatherMat
  );
  belt.position.y = 0.28;
  bodyPivot.add(belt);

  const buckle = shadowMesh(
    new THREE.BoxGeometry(0.1, 0.2, 0.24),
    shieldRimMat
  );
  buckle.position.set(0.59, 0.28, 0);
  bodyPivot.add(buckle);

  const leftPauldron = shadowMesh(pauldronGeo, helmetMat);
  leftPauldron.position.set(0, 0.84, -0.58);
  leftPauldron.rotation.x = -0.35;
  bodyPivot.add(leftPauldron);

  const rightPauldron = shadowMesh(pauldronGeo, helmetMat);
  rightPauldron.position.set(0, 0.84, 0.58);
  rightPauldron.rotation.x = 0.35;
  bodyPivot.add(rightPauldron);

  // Big head (~45% of total 4.2 height: y = 1.62 .. 4.20 with helmet & plume)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.94, 0);
  bodyPivot.add(headPivot);

  const headSkin = shadowMesh(new THREE.SphereGeometry(0.76, 14, 12), skinMat);
  headSkin.position.y = 0.78;
  headPivot.add(headSkin);

  // Expressive dark eyes facing +X, clearly visible through the visor slit
  const leftEye = shadowMesh(eyeGeo, eyeMat);
  leftEye.position.set(0.7, 0.8, -0.25);
  headPivot.add(leftEye);

  const rightEye = shadowMesh(eyeGeo, eyeMat);
  rightEye.position.set(0.7, 0.8, 0.25);
  headPivot.add(rightEye);

  // Cardboard-style bucket helmet with front visor opening facing +X
  const helmUpper = shadowMesh(
    new THREE.CylinderGeometry(0.86, 0.91, 0.64, 14),
    helmetMat
  );
  helmUpper.position.y = 1.3;
  headPivot.add(helmUpper);

  const helmDome = shadowMesh(
    new THREE.SphereGeometry(0.86, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    helmetMat
  );
  helmDome.position.y = 1.62;
  helmDome.scale.y = 0.32; // slightly flat cardboard crown
  headPivot.add(helmDome);

  const helmLower = shadowMesh(
    new THREE.CylinderGeometry(0.9, 0.84, 0.44, 14),
    helmetMat
  );
  helmLower.position.y = 0.34;
  headPivot.add(helmLower);

  // Back + side helmet wrap around the visor band (leaves +X front slit open)
  const helmBack = shadowMesh(
    new THREE.CylinderGeometry(
      0.91,
      0.91,
      0.44,
      14,
      1,
      false,
      Math.PI * 0.8,
      Math.PI * 1.4
    ),
    helmetMat
  );
  helmBack.position.y = 0.78;
  headPivot.add(helmBack);

  // Visor brow bar for crisp silhouette contrast on small phone screens
  const helmBrow = shadowMesh(
    new THREE.BoxGeometry(0.28, 0.11, 1.24),
    helmetMat
  );
  helmBrow.position.set(0.84, 1.0, 0);
  helmBrow.rotation.z = -0.14;
  headPivot.add(helmBrow);

  // Red helmet plume curving gracefully backward from crown to y = 4.20
  const plumePivot = new THREE.Group();
  plumePivot.position.set(0.05, 1.88, 0);
  headPivot.add(plumePivot);

  const plumeGeo1 = new THREE.SphereGeometry(0.26, 10, 8);
  const plume1 = shadowMesh(plumeGeo1, tunicMat);
  plume1.position.set(0.04, 0.32, 0);
  plume1.scale.set(1.2, 1.3, 0.75);
  plumePivot.add(plume1);

  const plume2 = shadowMesh(plumeGeo1, tunicMat);
  plume2.position.set(-0.28, 0.42, 0);
  plume2.scale.set(1.35, 1.08, 0.7);
  plumePivot.add(plume2);

  const plume3 = shadowMesh(plumeGeo1, tunicMat);
  plume3.position.set(-0.62, 0.24, 0);
  plume3.scale.set(1.15, 0.82, 0.62);
  plumePivot.add(plume3);

  // Left arm (-Z) carrying round wooden shield with gold rim
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.06, 0.78, -0.66);
  bodyPivot.add(leftArmPivot);

  const leftSleeve = shadowMesh(armGeo, tunicMat);
  leftSleeve.position.y = -0.24;
  leftArmPivot.add(leftSleeve);

  const leftHand = shadowMesh(handGeo, skinMat);
  leftHand.position.y = -0.54;
  leftArmPivot.add(leftHand);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0.2, -0.42, -0.24);
  shieldGroup.rotation.y = Math.PI * 0.36; // angled slightly forward toward +X
  leftArmPivot.add(shieldGroup);

  const shieldDisc = shadowMesh(
    new THREE.CylinderGeometry(0.68, 0.68, 0.12, 16),
    shieldWoodMat
  );
  shieldDisc.rotation.x = Math.PI * 0.5;
  shieldGroup.add(shieldDisc);

  const shieldRim = shadowMesh(
    new THREE.TorusGeometry(0.68, 0.075, 8, 20),
    shieldRimMat
  );
  shieldGroup.add(shieldRim);

  const shieldBoss = shadowMesh(
    new THREE.SphereGeometry(0.15, 10, 8),
    helmetMat
  );
  shieldBoss.position.z = 0.08;
  shieldBoss.scale.z = 0.6;
  shieldGroup.add(shieldBoss);

  // Right arm (+Z) carrying short wooden stick sword
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.06, 0.78, 0.66);
  bodyPivot.add(rightArmPivot);

  const rightSleeve = shadowMesh(armGeo, tunicMat);
  rightSleeve.position.y = -0.24;
  rightArmPivot.add(rightSleeve);

  const rightHand = shadowMesh(handGeo, skinMat);
  rightHand.position.y = -0.54;
  rightArmPivot.add(rightHand);

  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.18, -0.52, 0.05);
  swordGroup.rotation.z = -1.18; // stick points forward and slightly upward toward +X
  rightArmPivot.add(swordGroup);

  const stick = shadowMesh(
    new THREE.CylinderGeometry(0.055, 0.075, 1.38, 8),
    shieldWoodMat
  );
  stick.position.y = 0.54;
  swordGroup.add(stick);

  const guard = shadowMesh(new THREE.BoxGeometry(0.12, 0.1, 0.44), leatherMat);
  guard.position.y = 0.06;
  swordGroup.add(guard);

  // Procedural animation state (all pre-allocated, zero per-frame garbage)
  let mood: Mood = 'idle';
  let initialized = false;
  let lastSeconds = 0;
  let hopAge = -1;
  let moodElapsed = 0;
  const cur = makePose();
  const target = makePose();

  const fillTarget = (m: Mood, t: number, mt: number): void => {
    target.rigY = 0;
    target.rigRotZ = 0;
    target.rigYaw = 0;
    target.bodyY = 0;
    target.bodyLeanZ = 0;
    target.bodyScaleY = 1;
    target.bodyScaleXZ = 1;
    target.headYaw = 0;
    target.headPitchZ = 0;
    target.plumeZ = 0;
    target.lArmX = 0.12;
    target.lArmY = 0;
    target.lArmZ = 0.15;
    target.rArmX = -0.1;
    target.rArmY = 0;
    target.rArmZ = 0.18;
    target.swordZ = -1.18;
    target.legSwing = 0;

    if (m === 'idle') {
      const breath = Math.sin(t * 2.4);
      target.bodyY = breath * 0.045;
      target.bodyScaleY = 1 + breath * 0.025;
      target.bodyScaleXZ = 1 - breath * 0.015;
      // Occasional calm look left / right
      const lookWave = Math.sin(t * 0.72);
      target.headYaw =
        Math.abs(lookWave) > 0.55
          ? Math.sign(lookWave) * ((Math.abs(lookWave) - 0.55) / 0.45) * 0.45
          : 0;
      target.plumeZ = Math.sin(t * 2.4 - 0.6) * 0.08;
      target.rArmZ = 0.16 + breath * 0.05;
      target.lArmZ = 0.12 - breath * 0.04;
    } else if (m === 'nervous') {
      const bob = Math.sin(t * 7.5);
      const shiver = Math.sin(t * 36) * 0.035;
      target.bodyY = bob * 0.06;
      target.bodyLeanZ = -0.08 + shiver;
      // Repeatedly peeks straight toward +X (the sea) with quick anxious checks
      target.headYaw = Math.sin(t * 4.2) * 0.18 + Math.sin(t * 1.9) * 0.1;
      target.headPitchZ = -0.06 + Math.abs(Math.sin(t * 3.1)) * 0.1;
      target.plumeZ = shiver * 3.5 + bob * 0.12;
      // Shield raised partway defensively
      target.lArmX = 0.36;
      target.lArmY = 0.45;
      target.lArmZ = 0.75 + bob * 0.06;
      target.rArmZ = 0.48 + shiver;
      target.swordZ = -1.05;
    } else if (m === 'brace') {
      // Crouch ~15%, lean forward toward +X, shield squarely up in front
      const tense = Math.sin(t * 14) * 0.018;
      target.bodyY = -0.22;
      target.bodyScaleY = 0.85;
      target.bodyScaleXZ = 1.09;
      target.bodyLeanZ = -0.28 + tense;
      target.headPitchZ = 0.18;
      target.plumeZ = 0.22 + tense * 2;
      target.lArmX = 0.45;
      target.lArmY = 0.78;
      target.lArmZ = 1.32;
      target.rArmX = -0.22;
      target.rArmZ = 0.62;
      target.swordZ = -1.25;
      target.legSwing = 0.22;
    } else if (m === 'cheer') {
      const phase = Math.abs(Math.sin(t * 6.4));
      target.rigY = phase * 0.68;
      target.bodyScaleY = 0.94 + phase * 0.1;
      target.bodyScaleXZ = 1.04 - phase * 0.05;
      target.headPitchZ = 0.14;
      target.plumeZ = -0.25 + phase * 0.55;
      // Sword arm raised high overhead and angled outward (+X rot) clear of the big helmet
      target.rArmZ = 2.85;
      target.rArmX = 0.62 + Math.sin(t * 12.8) * 0.25;
      target.swordZ = -2.95 + Math.sin(t * 12.8) * 0.3;
      target.lArmZ = 0.85 + phase * 0.35;
      target.lArmX = -0.25;
      target.legSwing = Math.sin(t * 6.4) * 0.35;
    } else if (m === 'wet') {
      // Knocked ~80 deg backwards, arms flailing, then gently bobbing in the surf
      const flail = Math.exp(-mt * 0.45) * 0.6 + 0.4;
      target.rigRotZ = 1.4; // ~80 degrees backwards
      target.rigY = 0.5 + Math.sin(t * 2.5) * 0.14;
      target.headPitchZ = -0.22 + Math.sin(t * 5) * 0.12;
      target.plumeZ = 0.35 + Math.sin(t * 6) * 0.2;
      target.lArmZ = 1.4 + Math.sin(t * 11.5) * 0.85 * flail;
      target.lArmX = 0.3 + Math.cos(t * 9.5) * 0.35 * flail;
      target.rArmZ = 1.4 - Math.sin(t * 11.5) * 0.85 * flail;
      target.rArmX = 0.35 + Math.sin(t * 8.5) * 0.35 * flail;
      target.swordZ = -1.4;
      target.legSwing = Math.sin(t * 10.5) * 0.55 * flail;
    } else {
      // win: heroic sword-up victory pose + celebratory 360° spin every 2 s
      const bob = Math.sin(t * 3.8);
      const cycle = mt % 2.0;
      let spin = 0;
      if (cycle > 1.42) {
        const u = (cycle - 1.42) / 0.58;
        const smooth = u * u * (3 - 2 * u);
        spin = smooth * Math.PI * 2;
      }
      target.rigY = Math.max(0, Math.sin(cycle * Math.PI)) * 0.18;
      target.rigYaw = spin;
      target.bodyY = bob * 0.04;
      target.bodyLeanZ = 0.06;
      target.headPitchZ = 0.16;
      target.plumeZ = -0.15 + bob * 0.16;
      target.rArmZ = 2.95;
      target.rArmX = 0.52;
      target.swordZ = -3.0 + bob * 0.08;
      target.lArmZ = 0.55;
      target.lArmX = -0.25;
    }
  };

  const update = (seconds: number): void => {
    const dt = initialized
      ? Math.min(0.1, Math.max(0, seconds - lastSeconds))
      : 0;
    lastSeconds = seconds;
    moodElapsed += dt;

    fillTarget(mood, seconds, moodElapsed);

    const k = initialized ? 1 - Math.exp(-dt / BLEND_TAU) : 1;
    initialized = true;

    cur.rigY = lerp(cur.rigY, target.rigY, k);
    cur.rigRotZ = lerp(cur.rigRotZ, target.rigRotZ, k);
    cur.bodyY = lerp(cur.bodyY, target.bodyY, k);
    cur.bodyLeanZ = lerp(cur.bodyLeanZ, target.bodyLeanZ, k);
    cur.bodyScaleY = lerp(cur.bodyScaleY, target.bodyScaleY, k);
    cur.bodyScaleXZ = lerp(cur.bodyScaleXZ, target.bodyScaleXZ, k);
    cur.headYaw = lerp(cur.headYaw, target.headYaw, k);
    cur.headPitchZ = lerp(cur.headPitchZ, target.headPitchZ, k);
    cur.plumeZ = lerp(cur.plumeZ, target.plumeZ, k);
    cur.lArmX = lerp(cur.lArmX, target.lArmX, k);
    cur.lArmY = lerp(cur.lArmY, target.lArmY, k);
    cur.lArmZ = lerp(cur.lArmZ, target.lArmZ, k);
    cur.rArmX = lerp(cur.rArmX, target.rArmX, k);
    cur.rArmY = lerp(cur.rArmY, target.rArmY, k);
    cur.rArmZ = lerp(cur.rArmZ, target.rArmZ, k);
    cur.swordZ = lerp(cur.swordZ, target.swordZ, k);
    cur.legSwing = lerp(cur.legSwing, target.legSwing, k);
    // Keep win spin crisp without backward unwinding across 2*PI wrap
    cur.rigYaw = mood === 'win' ? target.rigYaw : lerp(cur.rigYaw, 0, k);

    // Layer one-shot hop (0.35 s parabolic jump of 1.2 units + landing squash)
    let hopY = 0;
    let hopScaleY = 1;
    let hopScaleXZ = 1;
    let hopPlume = 0;
    if (hopAge >= 0) {
      hopAge += dt;
      if (hopAge < HOP_AIR_S) {
        const u = hopAge / HOP_AIR_S;
        hopY = 4 * u * (1 - u) * HOP_HEIGHT;
        const stretch = Math.sin(u * Math.PI) * 0.1;
        hopScaleY = 1 + stretch;
        hopScaleXZ = 1 - stretch * 0.45;
        hopPlume = (0.5 - u) * 0.45;
      } else if (hopAge < HOP_AIR_S + HOP_SQUASH_S) {
        const v = (hopAge - HOP_AIR_S) / HOP_SQUASH_S;
        const sq = Math.sin(v * Math.PI) * 0.22;
        hopScaleY = 1 - sq;
        hopScaleXZ = 1 + sq * 0.55;
        hopPlume = sq * 1.4;
      } else {
        hopAge = -1;
      }
    }

    rig.position.y = cur.rigY + hopY;
    rig.rotation.set(0, cur.rigYaw, cur.rigRotZ);
    rig.scale.set(
      cur.bodyScaleXZ * hopScaleXZ,
      cur.bodyScaleY * hopScaleY,
      cur.bodyScaleXZ * hopScaleXZ
    );

    bodyPivot.position.y = 0.68 + cur.bodyY;
    bodyPivot.rotation.z = cur.bodyLeanZ;

    headPivot.rotation.set(0, cur.headYaw, cur.headPitchZ);
    plumePivot.rotation.z = cur.plumeZ + hopPlume;

    leftArmPivot.rotation.set(cur.lArmX, cur.lArmY, cur.lArmZ);
    rightArmPivot.rotation.set(cur.rArmX, cur.rArmY, cur.rArmZ);
    swordGroup.rotation.z = cur.swordZ;

    leftLegPivot.rotation.z = cur.legSwing;
    rightLegPivot.rotation.z = -cur.legSwing;
  };

  const setMood = (m: Mood): void => {
    if (m === mood) return;
    mood = m;
    moodElapsed = 0;
  };

  const setVisible = (v: boolean): void => {
    group.visible = v;
  };

  const hop = (): void => {
    hopAge = 0;
  };

  update(0);
  return { group, update, setVisible, setMood, hop };
};
