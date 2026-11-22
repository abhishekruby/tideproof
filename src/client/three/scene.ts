import * as THREE from 'three';
import { top, UNIT, WS, X, Z, type World } from '../../shared/sim/beach';
import { createFlag } from './flag';
import { makeSandTextures } from './textures';

// The 3D beach: the sim's height map drawn as warm sand and a see-through sea at golden hour.
// One sim cell = one world unit; heights are divided by UNIT. The mesh reaches past the sim's
// edges (clamped samples) so the beach and sea carry on out of frame.

export type Beach3D = {
  draw: (w: World, seconds: number, seaLevel: number) => void;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  // Grid cell + height (world units) → CSS pixels on the canvas, for the particle overlay.
  project: (x: number, y: number, z: number) => [number, number];
  focus: (k: number) => void; // 0 = normal view, 1 = close on the flag
  shake: (dx: number, dy: number) => void;
  dispose: () => void;
};

const MARGIN = 26; // mesh cells drawn beyond each side of the sim
const RX = X + MARGIN; // land side only gets the margin; the sea side meets the open-sea plane
const RZ = Z + MARGIN * 2;
const SUN_DIR = new THREE.Vector3(0.2, 0.36, -0.91).normalize(); // low, off to the left: side-light, no glare in frame

const SAND_DRY = new THREE.Color(0xf7e0b5);
const SAND_FLOOR = new THREE.Color(0xf0d3a2);
const SAND_WET = new THREE.Color(0xa77b4c);
const SAND_PACKED = new THREE.Color(0xe7b877);
const SEA_SHALLOW = new THREE.Color(0x4fd0cf);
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
  const uv = new Float32Array(RX * RZ * 2);
  for (let rz = 0; rz < RZ; rz++) {
    for (let rx = 0; rx < RX; rx++) {
      const v = rz * RX + rx;
      pos[v * 3] = rx - MARGIN - X / 2;
      pos[v * 3 + 2] = rz - MARGIN - Z / 2;
      uv[v * 2] = rx / 6;
      uv[v * 2 + 1] = rz / 6;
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
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

export const createBeach3D = (canvas: HTMLCanvasElement): Beach3D => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 200, 900);

  // golden-hour sky dome: a hand-tuned gradient and a glowing sun. It also lights the
  // water's reflections, so the sea picks up the warm horizon instead of washing out white.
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

  const { map } = makeSandTextures();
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
      opacity: 0.86,
      roughness: 0.3,
      metalness: 0,
      envMapIntensity: 0.4,
    })
  );
  water.receiveShadow = true;
  scene.add(water);

  // the open sea beyond the sim, out to the horizon
  const farSea = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({
      color: SEA_DEEP,
      roughness: 0.35,
      metalness: 0,
      envMapIntensity: 0.4,
    })
  );
  farSea.rotation.x = -Math.PI / 2;
  // starts at the top of the beach slope so nothing shows through beside the sim area;
  // inside the sim it sits just under the simulated water
  farSea.position.x = -2 + 1000;
  scene.add(farSea);

  // the dry beach behind the sim, out to the dunes, so there's never an edge
  const land = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({ color: SAND_FLOOR, map, roughness: 0.97 })
  );
  land.rotation.x = -Math.PI / 2;
  land.position.set(-1000 - 2, 8 - 0.05, 0);
  land.receiveShadow = true;
  scene.add(land);

  const flag = createFlag();
  flag.group.scale.setScalar(0.62);
  scene.add(flag.group);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 2000);
  // behind the castle area on the land side, looking out to sea
  const homePos = new THREE.Vector3(-72, 44, 36);
  const homeLook = new THREE.Vector3(-4, 3, -3);
  const flagLook = new THREE.Vector3();
  const look = new THREE.Vector3();
  let focusK = 0;
  let shakeX = 0;
  let shakeY = 0;

  const resize = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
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

  // Water surface per cell, averaged over its wet neighbours: a smooth sheet instead of a film
  // that copies every bump of sand underneath. NaN = no water nearby.
  const sea = new Float32Array(X * Z);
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
            sum += top(w, j) + wd / WS;
            n++;
          }
        }
        sea[z * X + x] = n > 0 ? sum / n / UNIT : NaN;
      }
    }
  };

  // The sim's last columns of sea ease down to the open-sea plane, so swells rise out of it
  // instead of ending in a wall of water.
  const TAPER = 8;
  const taper = (y: number, x: number, seaLevel: number): number => {
    const k = (x - (X - 1 - TAPER)) / TAPER;
    return k <= 0 ? y : y + (seaLevel / UNIT - y) * Math.min(1, k);
  };

  const draw = (w: World, seconds: number, seaLevel: number): void => {
    resize();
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
        const t = (w.ground[i] ?? 0) + s;
        const h = t / UNIT;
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
          waterPos.setY(v, taper(smooth, rx - MARGIN, seaLevel));
          const depth = Math.min(1, d / (5 * UNIT));
          c.copy(SEA_SHALLOW).lerp(SEA_DEEP, depth);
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
          waterPos.setY(v, taper(smooth, rx - MARGIN, seaLevel));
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
    farSea.position.y = seaLevel / UNIT - 0.15;

    const f = w.flag;
    flag.setVisible(f >= 0);
    if (f >= 0) {
      const fx = f % X;
      const fz = (f - fx) / X;
      flag.group.position.set(fx - X / 2, top(w, f) / UNIT, fz - Z / 2);
      flagLook.set(fx - X / 2, top(w, f) / UNIT + 3, fz - Z / 2);
    }
    flag.update(seconds);

    // gentle drift so the scene feels alive, then the outro move towards the flag
    const drift = Math.sin(seconds * 0.15) * 1.5;
    camera.position.set(homePos.x, homePos.y, homePos.z + drift);
    look.copy(homeLook);
    if (focusK > 0 && f >= 0) {
      camera.position.lerp(
        new THREE.Vector3(flagLook.x - 22, flagLook.y + 9, flagLook.z + 12),
        focusK
      );
      look.lerp(flagLook, focusK);
    }
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    camera.lookAt(look);
    renderer.render(scene, camera);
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

  return {
    draw,
    pick,
    project,
    focus: (k) => {
      focusK = k;
    },
    shake: (dx, dy) => {
      shakeX = dx;
      shakeY = dy;
    },
    dispose: () => {
      pmrem.dispose();
      renderer.dispose();
    },
  };
};
