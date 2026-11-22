import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createKnight, type Mood } from './three/knight';

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #scene canvas');
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6c89f);
scene.fog = new THREE.Fog(0xfbe7c6, 18, 52);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(6.2, 4.6, 7.2);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.set(0, 2.0, 0);
controls.minDistance = 4;
controls.maxDistance = 24;
controls.maxPolarAngle = Math.PI * 0.49;

const hemi = new THREE.HemisphereLight(0xfff0d6, 0xb98b4e, 0.95);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffdfba, 2.3);
sun.position.set(7, 12, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 34;
sun.shadow.camera.left = -8;
sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8;
sun.shadow.camera.bottom = -8;
sun.shadow.bias = -0.0005;
scene.add(sun);

// Sand-coloured beach ground
const sandGround = new THREE.Mesh(
  new THREE.CylinderGeometry(16, 16, 0.4, 36),
  new THREE.MeshStandardMaterial({
    color: 0xe8c27a,
    roughness: 0.92,
    metalness: 0,
  })
);
sandGround.position.y = -0.2;
sandGround.receiveShadow = true;
scene.add(sandGround);

// Sea strip on +X side so it is immediately clear Pip faces the sea
const seaStrip = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 34),
  new THREE.MeshStandardMaterial({
    color: 0x3e8fb0,
    roughness: 0.35,
    metalness: 0,
  })
);
seaStrip.rotation.x = -Math.PI * 0.5;
seaStrip.position.set(17, -0.05, 0);
scene.add(seaStrip);

const knight = createKnight();
scene.add(knight.group);

const labelEl = document.getElementById('label');
const moodButtons = Array.from(document.querySelectorAll('button[data-mood]'));

const isMood = (v: string | null): v is Mood =>
  v === 'idle' ||
  v === 'nervous' ||
  v === 'brace' ||
  v === 'cheer' ||
  v === 'wet' ||
  v === 'win';

const applyMood = (m: Mood): void => {
  knight.setMood(m);
  if (labelEl) labelEl.textContent = `Pip — Mood: ${m} (faces +X sea)`;
  for (const el of moodButtons) {
    if (el instanceof HTMLButtonElement) {
      el.setAttribute('aria-pressed', String(el.dataset.mood === m));
    }
  }
};

for (const el of moodButtons) {
  if (el instanceof HTMLButtonElement) {
    el.addEventListener('click', () => {
      const m = el.dataset.mood ?? null;
      if (isMood(m)) applyMood(m);
    });
  }
}

const hopBtn = document.getElementById('btn-hop');
if (hopBtn instanceof HTMLButtonElement) {
  hopBtn.addEventListener('click', () => {
    knight.hop();
  });
}

const initialMood = new URLSearchParams(window.location.search).get('mood');
if (isMood(initialMood)) {
  applyMood(initialMood);
  for (let i = 1; i <= 20; i++) knight.update(i * 0.03);
}

const resize = (): void => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
};
window.addEventListener('resize', resize);
resize();

const start = performance.now();
const loop = (now: number): void => {
  knight.update((now - start) / 1000);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
