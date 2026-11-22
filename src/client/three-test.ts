import * as THREE from 'three';
import { createFlag } from './three/flag';
import { makeSandTextures } from './three/textures';

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #scene canvas');
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6c89f);
scene.fog = new THREE.Fog(0xfbe7c6, 28, 65);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
camera.position.set(7.5, 8.2, 14.5);
camera.lookAt(1.6, 4.4, 0);

const hemi = new THREE.HemisphereLight(0xfbe7c6, 0xb98b4e, 0.9);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1d2, 2.3);
sun.position.set(-12, 16, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 45;
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.0005;
scene.add(sun);

const { map, normalMap } = makeSandTextures();
map.repeat.set(8, 8);
normalMap.repeat.set(8, 8);

const planeGeo = new THREE.PlaneGeometry(42, 42, 24, 24);
const pos = planeGeo.getAttribute('position');
const colors = new Float32Array(pos.count * 3);
const dry = new THREE.Color(0xe8c27a);
const wet = new THREE.Color(0xcfa35f);
const tmp = new THREE.Color();
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i);
  const t = Math.min(1, Math.max(0, (x + 21) / 42));
  tmp.copy(dry).lerp(wet, t * 0.65);
  colors[i * 3] = tmp.r;
  colors[i * 3 + 1] = tmp.g;
  colors[i * 3 + 2] = tmp.b;
}
planeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const sandMat = new THREE.MeshStandardMaterial({
  map,
  normalMap,
  normalScale: new THREE.Vector2(0.85, 0.85),
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
});
const ground = new THREE.Mesh(planeGeo, sandMat);
ground.rotation.x = -Math.PI * 0.5;
ground.receiveShadow = true;
scene.add(ground);

const flag = createFlag();
flag.group.position.set(0, 0, 0);
scene.add(flag.group);

const toggleBtn = document.getElementById('toggle-flag');
let visible = true;
if (toggleBtn instanceof HTMLButtonElement) {
  toggleBtn.addEventListener('click', () => {
    visible = !visible;
    flag.setVisible(visible);
    toggleBtn.textContent = visible ? 'Hide flag' : 'Show flag';
  });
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
  flag.update((now - start) / 1000);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
