import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { N, UNIT, WS, X, Z, type World } from '../../shared/sim/beach';
import { createFlag } from './flag';

// The 3D beach: the sim's height map drawn as warm low-poly sand and a living sea at golden hour.
// One sim cell = one world unit; heights are divided by UNIT. What you see eases towards the sim,
// so towers rise, chunks slump and holes open instead of popping.

// The sea's swell this frame: the same formula the sim steers its open sea with, so the ocean
// out to the horizon and the simulated surf line up.
export type Swell = { level: number; amp: number; cycles: number };

export type Beach3D = {
  draw: (w: World, seconds: number, swell: Swell) => void;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  // Grid cell + height (world units) → CSS pixels on the canvas, for the particle overlay.
  project: (x: number, y: number, z: number) => [number, number];
  height: (x: number, z: number) => number; // displayed sand height in world units
  setOneFingerOrbit: (on: boolean) => void; // off while a drag tool (pour, dig) is in hand
  bucketDrop: (x: number, z: number) => void;
  tideMark: (level: number | null) => void; // a ghost sheet at peak tide while building
  focus: (k: number) => void; // 0 = free camera, 0..1 = moving in on the flag, 1 = there
  resetView: () => void;
  shake: (dx: number, dy: number) => void;
  dispose: () => void;
};

const MARGIN = 26; // mesh cells drawn beyond the sim on the land side and both ends
const RX = X + MARGIN;
const RZ = Z + MARGIN * 2;
const SUN_DIR = new THREE.Vector3(0.2, 0.36, -0.91).normalize(); // low, to the left: side-light
const EASE = 10; // per second: how fast the shown terrain catches up with the sim

const SAND_DRY = new THREE.Color(0xf7e0b5);
const SAND_FLOOR = new THREE.Color(0xf0d3a2);
const SAND_WET = new THREE.Color(0xa77b4c);
const SAND_PACKED = new THREE.Color(0xe7b877);
const SEA_SHALLOW = new THREE.Color(0x3fb6bd);
const SEA_DEEP = new THREE.Color(0x13789a);
const FOAM = new THREE.Color(0xffffff);
const ZENITH = new THREE.Color(0x6f9cc9);
const MID = new THREE.Color(0xf6c79b);
const HORIZON = new THREE.Color(0xffad78);
const FOG = new THREE.Color(0xf6dcc4);

const clampX = (x: number): number => Math.min(X - 1, Math.max(0, x));
const clampZ = (z: number): number => Math.min(Z - 1, Math.max(0, z));

const gridGeometry = (): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(RX * RZ * 3);
  const col = new Float32Array(RX * RZ * 3);
  for (let rz = 0; rz < RZ; rz++) {
    for (let rx = 0; rx < RX; rx++) {
      const v = rz * RX + rx;
      pos[v * 3] = rx - MARGIN - X / 2;
      pos[v * 3 + 2] = rz - MARGIN - Z / 2;
    }
  }
  const idx: number[] = [];
  for (let rz = 0; rz < RZ - 1; rz++) {
    for (let rx = 0; rx < RX - 1; rx++) {
      const a = rz * RX + rx;
      idx.push(a, a + RX, a + 1, a + 1, a + RX, a + RX + 1);
    }
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};

// Ocean: the sim's swell (peaked, squared sine travelling to the shore) plus a little chop,
// with analytic normals, crest foam and a turquoise glow where crests face the light.
// Inside the sim's footprint it ducks under the simulated water, which draws itself.
const oceanMaterial = (): {
  material: THREE.MeshStandardMaterial;
  uniforms: Record<string, THREE.IUniform<number>>;
} => {
  const uniforms: Record<string, THREE.IUniform<number>> = {
    uLevel: { value: 0 },
    uAmp: { value: 0 },
    uCycles: { value: 0 },
    uTime: { value: 0 },
  };
  const material = new THREE.MeshStandardMaterial({
    color: SEA_DEEP,
    roughness: 0.22,
    metalness: 0,
    envMapIntensity: 0.5,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLevel; uniform float uAmp; uniform float uCycles; uniform float uTime;
        varying float vFoam; varying float vCrest;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec4 wp0 = modelMatrix * vec4(position, 1.0);
        float cx = wp0.x + ${(X / 2).toFixed(1)};
        float cz = wp0.z + ${(Z / 2).toFixed(1)};
        float th = 6.2831853 * (uCycles + (cx * 10.0 + cz * 2.0) / 256.0);
        float s = (sin(th) + 1.0) * 0.5;
        // two more wave trains at other angles and lengths, so the open sea isn't corduroy
        float a2 = cx * 0.21 + cz * 0.16 - uTime * 1.1;
        float a3 = cx * 0.12 - cz * 0.31 - uTime * 1.45;
        float a4 = cx * 0.55 + uTime * 1.7;
        float chop = sin(a2) * 0.55 + sin(a3) * 0.35 + sin(a4) * 0.12;
        // flat and tucked away inside the sim's footprint, full swell outside it
        float inSim = step(cx, ${(X - 2).toFixed(1)}) * step(1.0, cz) * step(cz, ${(Z - 2).toFixed(1)});
        float m = 1.0 - inSim;
        float hy = (uLevel + uAmp * s * s - uAmp * 0.125) / ${UNIT.toFixed(1)} + chop * m;
        float dhdth = uAmp * (sin(th) + 1.0) * cos(th) * 0.5 / ${UNIT.toFixed(1)};
        float dx = (dhdth * 6.2831853 * 10.0 / 256.0
          + cos(a2) * 0.55 * 0.21 + cos(a3) * 0.35 * 0.12 + cos(a4) * 0.12 * 0.55) * m;
        float dz = (dhdth * 6.2831853 * 2.0 / 256.0
          + cos(a2) * 0.55 * 0.16 - cos(a3) * 0.35 * 0.31) * m;
        vec3 objectNormal = normalize(vec3(-dx, 1.0, -dz));
        vFoam = smoothstep(0.78, 0.97, s) * clamp(uAmp / 40.0, 0.0, 1.0) * m;
        vCrest = smoothstep(0.45, 0.9, s) * m;`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        transformed.y = mix(uLevel / ${UNIT.toFixed(1)} - 0.5, hy, m);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vFoam; varying float vCrest;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.78, 0.78), vCrest * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), vFoam * 0.85);`
      );
  };
  return { material, uniforms };
};

// A beach bucket that slams down where a tower is set and lifts off again.
const makeBucket = (): THREE.Group => {
  const g = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({
    color: 0x2fa9b8,
    roughness: 0.45,
  });
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(
      3.9,
      4.6,
      11,
      24,
      1,
      true
    ) /* upside down: open end on the sand */,
    plastic
  );
  body.material.side = THREE.DoubleSide;
  body.position.y = 5.5;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.35, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.5 })
  );
  rim.rotation.x = Math.PI / 2;
  const base = new THREE.Mesh(new THREE.CircleGeometry(3.9, 24), plastic);
  base.rotation.x = -Math.PI / 2;
  base.position.y = 11;
  g.add(body, rim, base);
  g.traverse((o) => {
    o.castShadow = true;
  });
  g.visible = false;
  return g;
};

export const createBeach3D = (canvas: HTMLCanvasElement): Beach3D => {
  // Phones and laptops share weak GPUs: no MSAA, plain shadow filtering, and a resolution that
  // adapts to hold the frame rate (see adapt() below).
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const maxRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  let ratio = maxRatio;
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 140, 650);

  // golden-hour sky dome: a hand-tuned gradient and a glowing sun; it also lights reflections
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenith: { value: ZENITH },
        mid: { value: MID },
        horizon: { value: HORIZON },
        sunDir: { value: SUN_DIR },
      },
      vertexShader: `varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          float h = max(vDir.y, 0.0);
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h));
          c = mix(c, zenith, smoothstep(0.15, 0.75, h));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          c += vec3(1.0, 0.72, 0.42) * (pow(s, 12.0) * 0.22 + pow(s, 96.0) * 0.45);
          c = mix(c, vec3(1.0, 0.96, 0.86), smoothstep(0.9993, 0.9996, s));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  skyScene.add(sky.clone());
  scene.environment = pmrem.fromScene(skyScene, 0, 1, 3000).texture; // far enough to see the dome
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffc48a, 2.4);
  sun.position.copy(SUN_DIR).multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0xc79a62, 0.9));

  const sandGeo = gridGeometry();
  const sand = new THREE.Mesh(
    sandGeo,
    // flat-shaded facets: a soft low-poly diorama look that reads as design, not as a grid
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metalness: 0,
    })
  );
  sand.castShadow = true;
  sand.receiveShadow = true;
  scene.add(sand);

  const waterGeo = gridGeometry();
  const water = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      roughness: 0.22,
      metalness: 0,
      envMapIntensity: 0.5,
    })
  );
  water.receiveShadow = true;
  scene.add(water);

  // the ocean out to the horizon
  const ocean = oceanMaterial();
  const oceanGeo = new THREE.PlaneGeometry(900, 900, 180, 180);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, ocean.material);
  oceanMesh.position.set(-2 + 450, 0, 0);
  oceanMesh.receiveShadow = true;
  oceanMesh.frustumCulled = false; // the shader moves it
  scene.add(oceanMesh);

  // the dry beach behind the sim, out to the dunes, so there's never an edge
  const land = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({
      color: SAND_FLOOR,
      flatShading: true,
      roughness: 0.95,
    })
  );
  land.rotation.x = -Math.PI / 2;
  land.position.set(-1000 - 2, 8 - 0.05, 0);
  land.receiveShadow = true;
  scene.add(land);

  const flag = createFlag();
  flag.group.scale.setScalar(0.62);
  scene.add(flag.group);

  // peak-tide ghost: a faint shimmering sheet showing how high the sea will come
  const markMat = new THREE.MeshBasicMaterial({
    color: 0xd6f6f4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(X + MARGIN * 2, Z + MARGIN * 2),
    markMat
  );
  mark.rotation.x = -Math.PI / 2;
  mark.visible = false;
  scene.add(mark);

  const bucket = makeBucket();
  scene.add(bucket);
  let bucketStart = -1;
  const bucketAt = new THREE.Vector3();

  // camera: drag to orbit the castle, pinch or scroll to zoom
  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 2000);
  // low enough to keep the horizon and the golden sky in frame
  const HOME_POS = new THREE.Vector3(-70, 31, 34);
  const HOME_TARGET = new THREE.Vector3(-4, 6, -3);
  camera.position.copy(HOME_POS);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME_TARGET);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 22;
  controls.maxDistance = 130;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = 1.35; // never below the beach
  controls.rotateSpeed = 0.6;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  controls.update();

  const focusFromPos = new THREE.Vector3();
  const focusFromTarget = new THREE.Vector3();
  const flagLook = new THREE.Vector3();
  const focusPos = new THREE.Vector3();
  let focusing = false;
  let focusDone = false;
  let shakeX = 0;
  let shakeY = 0;

  // Adaptive resolution: every second, step the render scale down when frames run slow and back
  // up when there's headroom. Pixels drawn are the main cost on integrated and phone GPUs.
  const MIN_RATIO = 0.75; // floor: throttled browsers (battery saver, 30 Hz) must not go blurry
  let frames = 0;
  let windowStart = -1;
  const adapt = (seconds: number): void => {
    if (windowStart < 0) windowStart = seconds;
    frames++;
    const span = seconds - windowStart;
    if (span < 1) return;
    const fps = frames / span;
    frames = 0;
    windowStart = seconds;
    const next =
      fps < 45
        ? Math.max(MIN_RATIO, ratio * 0.85)
        : fps > 57
          ? Math.min(maxRatio, ratio * 1.08)
          : ratio;
    if (Math.abs(next - ratio) > 0.01) {
      ratio = next;
      renderer.setPixelRatio(ratio);
    }
  };

  const resize = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (
      canvas.width !== Math.round(w * ratio) ||
      canvas.height !== Math.round(h * ratio)
    ) {
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / h;
    // keep the beach in frame on narrow portrait screens
    camera.fov = camera.aspect < 0.75 ? 56 : 46;
    camera.updateProjectionMatrix();
  };

  const sandPos = sandGeo.getAttribute('position');
  const sandCol = sandGeo.getAttribute('color');
  const waterPos = waterGeo.getAttribute('position');
  const waterCol = waterGeo.getAttribute('color');
  const c = new THREE.Color();

  // what's on screen: the sand height per cell, easing towards the sim
  const shown = new Float32Array(N);
  let shownReady = false;
  let lastSeconds = -1;

  // Water surface per cell, averaged over its wet neighbours: a smooth sheet instead of a film
  // that copies every bump of sand underneath. NaN = no water nearby.
  const sea = new Float32Array(N);
  const smoothSea = (w: World): void => {
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let sum = 0;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const nz = z + dz;
            if (nx < 0 || nx >= X || nz < 0 || nz >= Z) continue;
            const j = nz * X + nx;
            const wd = w.water[j] ?? 0;
            if (wd === 0) continue;
            sum +=
              ((w.ground[j] ?? 0) + (w.sand[j] ?? 0)) / UNIT + wd / WS / UNIT;
            n++;
          }
        }
        sea[z * X + x] = n > 0 ? sum / n : NaN;
      }
    }
  };

  const draw = (w: World, seconds: number, swell: Swell): void => {
    adapt(seconds);
    resize();
    const dt = lastSeconds < 0 ? 0 : Math.min(0.1, seconds - lastSeconds);
    lastSeconds = seconds;
    const k = shownReady ? 1 - Math.exp(-EASE * dt) : 1;
    shownReady = true;
    for (let i = 0; i < N; i++) {
      const target = ((w.ground[i] ?? 0) + (w.sand[i] ?? 0)) / UNIT;
      const s = shown[i] ?? target;
      shown[i] = s + (target - s) * k;
    }
    smoothSea(w);

    for (let rz = 0; rz < RZ; rz++) {
      const z = clampZ(rz - MARGIN);
      for (let rx = 0; rx < RX; rx++) {
        const x = clampX(rx - MARGIN);
        const i = z * X + x;
        const v = rz * RX + rx;
        // outside the sim, carry the beach floor and sea on, but not the player's sand
        const outside = rx - MARGIN !== x || rz - MARGIN !== z;
        const s = outside ? 0 : (w.sand[i] ?? 0);
        const h = outside ? (w.ground[i] ?? 0) / UNIT : (shown[i] ?? 0);
        sandPos.setY(v, h);
        // colour: floor sand, the player's dry sand, packed bucket sand, darker when wet
        const wd = w.water[i] ?? 0;
        if (s === 0) c.copy(SAND_FLOOR);
        else c.copy(SAND_DRY).lerp(SAND_PACKED, (w.hard[i] ?? 0) / s);
        if (w.wet[i]) c.lerp(SAND_WET, 0.55);
        else if (wd > 0) c.lerp(SAND_WET, 0.35);
        sandCol.setXYZ(v, c.r, c.g, c.b);

        const d = wd / WS; // depth in height units
        const smooth = sea[i] ?? NaN;
        if (Number.isNaN(smooth)) {
          waterPos.setY(v, h - 2); // dry and away from the water: hidden under the sand
          waterCol.setXYZ(v, SEA_SHALLOW.r, SEA_SHALLOW.g, SEA_SHALLOW.b);
        } else if (d > 0) {
          waterPos.setY(v, smooth);
          c.copy(SEA_SHALLOW).lerp(SEA_DEEP, Math.min(1, d / (2.5 * UNIT)));
          const flow =
            ((w.fr[i] ?? 0) +
              (w.fl[i] ?? 0) +
              (w.ff[i] ?? 0) +
              (w.fb[i] ?? 0)) /
            WS;
          const foam = Math.min(
            1,
            Math.max(0, flow / 10 - 0.1) + (d < UNIT ? 0.35 : 0)
          );
          c.lerp(FOAM, foam * 0.85);
          waterCol.setXYZ(v, c.r, c.g, c.b);
        } else {
          // a dry cell beside water: meet the wall flat at the waterline (the wall hides the rest)
          waterPos.setY(v, smooth);
          waterCol.setXYZ(v, FOAM.r, FOAM.g, FOAM.b);
        }
      }
    }
    sandPos.needsUpdate = true;
    sandCol.needsUpdate = true;
    waterPos.needsUpdate = true;
    waterCol.needsUpdate = true;
    sandGeo.computeVertexNormals();
    waterGeo.computeVertexNormals();

    const u = ocean.uniforms;
    if (u.uLevel) u.uLevel.value = swell.level;
    if (u.uAmp) u.uAmp.value = swell.amp;
    if (u.uCycles) u.uCycles.value = swell.cycles;
    if (u.uTime) u.uTime.value = seconds;

    const f = w.flag;
    flag.setVisible(f >= 0);
    if (f >= 0) {
      const fx = f % X;
      const fz = (f - fx) / X;
      const fy = shown[f] ?? 0;
      flag.group.position.set(fx - X / 2, fy, fz - Z / 2);
      flagLook.set(fx - X / 2, fy + 3, fz - Z / 2);
    }
    flag.update(seconds);
    if (mark.visible) markMat.opacity = 0.16 + 0.06 * Math.sin(seconds * 2.2);

    // the bucket: drop, squash, lift off
    if (bucketStart >= 0) {
      const t = seconds - bucketStart;
      bucket.visible = t < 0.65;
      const groundY = bucketAt.y;
      if (t < 0.16) {
        const p = t / 0.16;
        bucket.position.set(bucketAt.x, groundY + 14 * (1 - p * p), bucketAt.z);
        bucket.scale.set(1, 1, 1);
      } else if (t < 0.3) {
        const p = (t - 0.16) / 0.14;
        const squash = 1 - 0.14 * Math.sin(p * Math.PI);
        bucket.position.set(bucketAt.x, groundY, bucketAt.z);
        bucket.scale.set(
          1 + (1 - squash) * 0.6,
          squash,
          1 + (1 - squash) * 0.6
        );
      } else {
        const p = (t - 0.3) / 0.35;
        bucket.position.set(bucketAt.x, groundY + 16 * p * p, bucketAt.z);
        bucket.scale.setScalar(1 - 0.3 * p);
      }
      if (!bucket.visible) bucketStart = -1;
    }

    controls.update();
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    renderer.render(scene, camera);
    camera.position.x -= shakeX;
    camera.position.y -= shakeY;
  };

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(
      ((clientX - r.left) / r.width) * 2 - 1,
      -((clientY - r.top) / r.height) * 2 + 1
    );
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(sand)[0];
    if (!hit) return null;
    const x = Math.round(hit.point.x + X / 2);
    const z = Math.round(hit.point.z + Z / 2);
    if (x < 0 || x >= X || z < 0 || z >= Z) return null;
    return { x, z };
  };

  const tmp = new THREE.Vector3();
  const project = (x: number, y: number, z: number): [number, number] => {
    tmp.set(x - X / 2, y, z - Z / 2).project(camera);
    return [
      ((tmp.x + 1) / 2) * canvas.clientWidth,
      ((1 - tmp.y) / 2) * canvas.clientHeight,
    ];
  };

  const focus = (k: number): void => {
    if (k <= 0) {
      if (focusing) {
        focusing = false;
        focusDone = false;
        controls.enabled = true;
      }
      return;
    }
    if (focusDone) return; // arrived: the player has the camera again
    if (!focusing) {
      focusing = true;
      controls.enabled = false;
      focusFromPos.copy(camera.position);
      focusFromTarget.copy(controls.target);
      // keep looking from the side the player chose, closer in
      focusPos
        .copy(camera.position)
        .sub(controls.target)
        .setLength(34)
        .add(flagLook);
      focusPos.y = Math.max(focusPos.y, flagLook.y + 6);
    }
    camera.position.lerpVectors(focusFromPos, focusPos, k);
    controls.target.lerpVectors(focusFromTarget, flagLook, k);
    // at the end, hand the camera back so the player can look around their ruins
    if (k >= 1) {
      focusDone = true;
      controls.enabled = true;
    }
  };

  return {
    draw,
    pick,
    project,
    height: (x, z) => shown[clampZ(z) * X + clampX(x)] ?? 0,
    setOneFingerOrbit: (on) => {
      controls.touches.ONE = on ? THREE.TOUCH.ROTATE : null;
      controls.mouseButtons.LEFT = on ? THREE.MOUSE.ROTATE : null;
    },
    bucketDrop: (x, z) => {
      bucketAt.set(x - X / 2, shown[clampZ(z) * X + clampX(x)] ?? 0, z - Z / 2);
      bucketStart = lastSeconds < 0 ? 0 : lastSeconds;
    },
    tideMark: (level) => {
      mark.visible = level !== null;
      if (level !== null) mark.position.set(0, level / UNIT, 0);
    },
    focus,
    resetView: () => {
      focusing = false;
      focusDone = false;
      controls.enabled = true;
      camera.position.copy(HOME_POS);
      controls.target.copy(HOME_TARGET);
      controls.update();
    },
    shake: (dx, dy) => {
      shakeX = dx;
      shakeY = dy;
    },
    dispose: () => {
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
};
