import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { N, UNIT, WS, X, Z, type World } from '../../shared/sim/beach';
import { createKnight, type Mood } from './knight';
import type { Sky } from '../../shared/day';
import skyUrl from '../assets/sky.jpg';
import sandUrl from '../assets/sand.jpg';
import sandNormalUrl from '../assets/sand-normal.jpg';
import waterNormalUrl from '../assets/water-normal.jpg';

// The 3D beach: the sim's height map drawn as warm low-poly sand and a living sea at golden hour.
// One sim cell = one world unit; heights are divided by UNIT. What you see eases towards the sim,
// so towers rise, chunks slump and holes open instead of popping.

// The sea's swell this frame: the same formula the sim steers its open sea with, so the ocean
// out to the horizon and the simulated surf line up.
export type Swell = { level: number; amp: number; cycles: number };

export type Beach3D = {
  // pip: the cell Pip stands on (-1 = hidden); usually w.flag, a preview while building
  draw: (w: World, seconds: number, pip: number, swell: Swell) => void;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  // Grid cell + height (world units) → CSS pixels on the canvas, for the particle overlay.
  project: (x: number, y: number, z: number) => [number, number];
  height: (x: number, z: number) => number; // displayed sand height in world units
  mood: (m: Mood) => void; // Pip, the knight standing where the flag is planted
  hop: () => void;
  setOneFingerOrbit: (on: boolean) => void; // off while a drag tool (pour, dig) is in hand
  bucketDrop: (x: number, z: number) => void;
  tideMark: (level: number | null) => void;
  setSky: (sky: Sky) => void; // the day's light and weather // a ghost sheet at peak tide while building
  focus: (k: number) => void; // 0 = free camera, 0..1 = moving in on the flag, 1 = there
  resetView: () => void;
  shake: (dx: number, dy: number) => void;
  dispose: () => void;
};

const MARGIN = 26; // mesh cells drawn beyond the sim on the land side
const MZ = 44; // ... and at both ends (wide: where the surf hands over to the ocean is far out)
const RX = X + MARGIN;
const RZ = Z + MZ * 2;
// Beyond the sim, surf data is borrowed from the sim's edge rows, mirrored back and forth over
// a band this wide: the waves and foam carry on with their own variety instead of a straight
// extrusion of the last row (which drew as a square slab of water).
const BAND = 12;
const pingPong = (u: number, size: number): number => {
  const t = u % (2 * BAND);
  return Math.min(size - 1, t < BAND ? t : 2 * BAND - 1 - t);
};
// the land side is still flood water up to the dune: carry the edge column's level straight on
const borrowX = (xr: number): number => Math.max(0, xr);
const borrowZ = (zr: number): number =>
  zr < 0 ? pingPong(-zr - 1, Z) : zr >= Z ? Z - 1 - pingPong(zr - Z, Z) : zr;
// where the sun sits in the sky photo (blouberg_sunrise_2), lifted a little for readable shadows
const SUN_DIR = new THREE.Vector3(-0.94, 0.3, -0.34).normalize();
// The simulated sea is drawn only in the surf zone; past it the ocean takes over (its waves
// are the same swell the sim is steered to out there), so the sim's footprint never shows.
const SURF_FROM = 50;
const SURF_TO = 60;
const TILE = 14; // world units per repeat of the sand and ripple textures
const EASE = 10; // per second: how fast the shown terrain catches up with the sim

// sand colours multiply the photo texture, so they are tints, not paint
const SAND_DRY = new THREE.Color(1.3, 1.12, 0.88);
const SAND_FLOOR = new THREE.Color(1.3, 1.14, 0.92);
const SAND_WET = new THREE.Color(0.6, 0.5, 0.4);
const SAND_PACKED = new THREE.Color(1.26, 1.04, 0.78);
const SEA_SHALLOW = new THREE.Color(0.37, 0.82, 0.77); // = the ocean shader's shallows
const SEA_DEEP = new THREE.Color(0x0e5a6e);
const FOAM = new THREE.Color(0xf4f7f4);
const FOG = new THREE.Color(0xbfc2bf); // the photo's horizon haze over the sea

type SkyLook = {
  sun: number;
  sunI: number;
  hemi: number;
  hemiI: number;
  exposure: number;
  bg: number; // sky photo brightness
  env: number; // reflections
  fog: number;
  fogNear: number;
  fogFar: number;
};
const SKY_LOOKS: Record<Sky, SkyLook> = {
  sunny: {
    sun: 0xfff0dc,
    sunI: 2.6,
    hemi: 0xd6e8f6,
    hemiI: 0.45,
    exposure: 0.86,
    bg: 1.05,
    env: 1,
    fog: 0xc4cacb,
    fogNear: 200,
    fogFar: 2600,
  },
  golden: {
    sun: 0xffd6a8,
    sunI: 2.2,
    hemi: 0xcfe0f0,
    hemiI: 0.35,
    exposure: 0.78,
    bg: 1,
    env: 1,
    fog: 0xbfc2bf,
    fogNear: 180,
    fogFar: 2400,
  },
  overcast: {
    sun: 0xe2e6ea,
    sunI: 1.15,
    hemi: 0xc8d2da,
    hemiI: 0.75,
    exposure: 0.74,
    bg: 0.72,
    env: 0.8,
    fog: 0xa9afb2,
    fogNear: 160,
    fogFar: 1500,
  },
  storm: {
    sun: 0xbfc8d2,
    sunI: 0.75,
    hemi: 0xa4b2be,
    hemiI: 0.7,
    exposure: 0.66,
    bg: 0.45,
    env: 0.6,
    fog: 0x7f888e,
    fogNear: 120,
    fogFar: 900,
  },
};

const clampX = (x: number): number => Math.min(X - 1, Math.max(0, x));
const clampZ = (z: number): number => Math.min(Z - 1, Math.max(0, z));

const gridGeometry = (channels: 3 | 4): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(RX * RZ * 3);
  const col = new Float32Array(RX * RZ * channels);
  const uv = new Float32Array(RX * RZ * 2);
  for (let rz = 0; rz < RZ; rz++) {
    for (let rx = 0; rx < RX; rx++) {
      const v = rz * RX + rx;
      pos[v * 3] = rx - MARGIN - X / 2;
      pos[v * 3 + 2] = rz - MZ - Z / 2;
      uv[v * 2] = (pos[v * 3] ?? 0) / TILE;
      uv[v * 2 + 1] = (pos[v * 3 + 2] ?? 0) / TILE;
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
  g.setAttribute('color', new THREE.BufferAttribute(col, channels));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

// Ocean: the sim's swell (peaked, squared sine travelling to the shore) plus a little chop,
// with analytic normals, crest foam and a turquoise glow where crests face the light.
// Inside the sim's footprint it ducks under the simulated water, which draws itself.
const oceanMaterial = (
  normalMap: THREE.Texture
): {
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
    roughness: 0.06,
    metalness: 0,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    transparent: true, // clear in the shallows, like the simulated surf
  });
  // the seabed under any point, as outerHeight() draws it (kept in step with it)
  const seabed = `
    float seabed(vec2 p) {
      float a = max(0.0, abs(p.y) - ${(Z / 2 + 2).toFixed(1)});
      float bump = 34.0 * smoothstep(0.0, 260.0, a) + 5.0 * sin(a / 23.0) * smoothstep(0.0, 60.0, a);
      float sx = p.x + ${(X / 2).toFixed(1)} - bump;
      float g = sx < -12.0 ? 64.0 + min(36.0, (-sx - 12.0) * 3.0)
        : sx < 40.0 ? 64.0 : 64.0 - (sx - 40.0) * 64.0 / 56.0;
      return max(-48.0, g) / ${UNIT.toFixed(1)};
    }`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLevel; uniform float uAmp; uniform float uCycles; uniform float uTime;
        varying float vFoam; varying float vCrest; varying vec3 vOW;
        ${seabed}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec4 wp0 = modelMatrix * vec4(position, 1.0);
        float cx = wp0.x + ${(X / 2).toFixed(1)};
        float cz = wp0.z + ${(Z / 2).toFixed(1)};
        // the sim's swell (tide.ts swellIndex/swellReach): each crest bent along the shore and
        // taller in places, the shape travelling with the crest
        float base = uCycles * 256.0 + cx * 10.0 + cz * 2.0;
        float crestK = floor(base / 256.0);
        float bendP = 39.7 * sin(6.2831853 * (cz + crestK * 13.0) / 64.0);
        float reach = (224.0 + 31.75 * sin(6.2831853 * (cz * 2.0 + crestK * 29.0) / 64.0)) / 256.0;
        float th = 6.2831853 * (base + bendP) / 256.0;
        float s = (sin(th) + 1.0) * 0.5;
        // two more wave trains at other angles and lengths, so the open sea isn't corduroy
        float a2 = cx * 0.21 + cz * 0.16 - uTime * 1.1;
        float a3 = cx * 0.12 - cz * 0.31 - uTime * 1.45;
        float a4 = cx * 0.55 + uTime * 1.7;
        float chop = sin(a2) * 0.55 + sin(a3) * 0.35 + sin(a4) * 0.12;
        // tucked away inside the sim's footprint, full swell outside it; the edges blend over a few
        // cells where the simulated water fades out, so there's no step between the two seas
        float inSim = (1.0 - smoothstep(${SURF_FROM.toFixed(1)}, ${SURF_TO.toFixed(1)}, cx))
          * smoothstep(${(-MZ).toFixed(1)}, ${(6 - MZ).toFixed(1)}, cz)
          * (1.0 - smoothstep(${(Z + MZ - 7).toFixed(1)}, ${(Z + MZ - 1).toFixed(1)}, cz));
        // and the waves die away towards the edge of this patch, where a flat far sea takes over
        float edgeD = max(max(0.0, wp0.x - 448.0), abs(wp0.z)); // not on the land side
        float m = (1.0 - inSim) * (1.0 - smoothstep(280.0, 440.0, edgeD));
        float lv = uLevel / ${UNIT.toFixed(1)};
        // swells shrink as the water gets shallow (they'd sit on the beach as blobs otherwise)
        m *= smoothstep(0.2, 3.0, lv - seabed(wp0.xz));
        float hy = lv + ((uAmp * s * s - uAmp * 0.125) / ${UNIT.toFixed(1)} * reach + chop) * m;
        float dhdth = uAmp * (sin(th) + 1.0) * cos(th) * 0.5 / ${UNIT.toFixed(1)} * m * reach;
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
        // inside the sim it hides under the simulated water; elsewhere it is the sea
        transformed.y = mix(lv - 1.5, hy, max(m, 1.0 - inSim));
        vOW = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vFoam; varying float vCrest; varying vec3 vOW;
        ${seabed}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.62, 0.6), vCrest * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), vFoam * 0.8);
        // shallows: turquoise and see-through over the sand, a soft foam line at the edge
        float depth = vOW.y - seabed(vOW.xz);
        float shallow = 1.0 - smoothstep(0.0, 3.2, depth);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.37, 0.82, 0.77), shallow * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96), (1.0 - smoothstep(0.0, 0.3, depth)) * 0.55);
        diffuseColor.a = mix(1.0, 0.3, shallow) * smoothstep(-0.05, 0.12, depth);`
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

// How far the beach reaches out to sea at a distance along the shore: nothing next to the sim,
// then the coast curves seaward into the horns of a bay.
const bayBump = (zw: number): number => {
  const a = Math.max(0, Math.abs(zw) - Z / 2 - 2);
  return (
    34 * THREE.MathUtils.smoothstep(a, 0, 260) +
    5 * Math.sin(a / 23) * THREE.MathUtils.smoothstep(a, 0, 60)
  );
};
// Beach height (world units) anywhere around the sim: the sim's own profile (flat dry beach,
// then a straight slope into the sea), shifted seaward by the bay.
const outerHeight = (xw: number, zw: number): number => {
  const sx = xw + X / 2 - bayBump(zw);
  // behind the sim, a dune rises above the highest tide, so a flood has a shore to stop at
  const g =
    sx < -12
      ? 64 + Math.min(36, (-sx - 12) * 3)
      : sx < 40
        ? 64
        : 64 - ((sx - 40) * 64) / 56;
  return Math.max(-48, g) / UNIT;
};
// dry floor sand above the tide's reach, darker towards the waterline
const shoreTint = (h: number, out: THREE.Color): void => {
  out.copy(SAND_WET).lerp(SAND_FLOOR, THREE.MathUtils.smoothstep(h, 4.5, 7.6));
};
const c0 = new THREE.Color();
// where the tide post stands: in the shallows, in front of the beach, at the floor's height
const POST_AT = new THREE.Vector3(
  46 - X / 2,
  (64 - (6 * 64) / 56) / UNIT,
  42 - Z / 2
);
const smoothstepJs = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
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
  scene.fog = new THREE.Fog(FOG, 180, 2400);
  scene.background = FOG.clone();

  const loader = new THREE.TextureLoader();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget: THREE.WebGLRenderTarget | null = null;
  // a real beach at sunrise (CC0, Poly Haven): the backdrop and the light every surface reflects
  loader.load(skyUrl, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    envTarget = pmrem.fromEquirectangular(tex);
    scene.environment = envTarget.texture;
  });
  const repeatTex = (url: string, srgb: boolean): THREE.Texture => {
    const t = loader.load(url);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const sandMap = repeatTex(sandUrl, true);
  const sandNormal = repeatTex(sandNormalUrl, false);
  const waterNormal = repeatTex(waterNormalUrl, false);

  const sun = new THREE.DirectionalLight(0xffd6a8, 2.2);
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
  const hemi = new THREE.HemisphereLight(0xcfe0f0, 0xb08a60, 0.35);
  scene.add(hemi);

  // The day's weather: the same photo sky, relit. Rougher tides get greyer, darker days.
  const setSky = (sky: Sky): void => {
    const p = SKY_LOOKS[sky];
    sun.color.set(p.sun);
    sun.intensity = p.sunI;
    hemi.color.set(p.hemi);
    hemi.intensity = p.hemiI;
    renderer.toneMappingExposure = p.exposure;
    scene.backgroundIntensity = p.bg;
    scene.environmentIntensity = p.env;
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.set(p.fog);
      scene.fog.near = p.fogNear;
      scene.fog.far = p.fogFar;
    }
  };

  const sandGeo = gridGeometry(3);
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandMap,
    normalMap: sandNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.6,
  });
  // Triplanar: tower walls take the grain from the side instead of a texture smeared down them,
  // and the ripple relief fades out on steep faces.

  sandMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos; varying vec3 vTriNrm;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz / ${TILE.toFixed(1)};
        vTriNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos; varying vec3 vTriNrm;`
      )
      .replace(
        '#include <map_fragment>',
        `vec3 triW = pow(abs(normalize(vTriNrm)), vec3(4.0));
        triW /= triW.x + triW.y + triW.z;
        diffuseColor *= texture2D(map, vTriPos.zy) * triW.x
          + texture2D(map, vTriPos.xz) * triW.y
          + texture2D(map, vTriPos.xy) * triW.z;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;',
          'mapN.xy *= normalScale * triW.y;'
        )
      );
  };
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.castShadow = true;
  sand.receiveShadow = true;
  scene.add(sand);

  // the simulated sea: clear in the shallows, deep teal further out, foam where it runs fast;
  // vertex alpha fades it out at the waterline instead of a hard edge
  const waterGeo = gridGeometry(4);
  const waterFoam = new Float32Array(RX * RZ);
  waterGeo.setAttribute('foam', new THREE.BufferAttribute(waterFoam, 1));
  // signed water depth per vertex (negative on dry ground): the shader cuts the water where the
  // interpolated depth crosses zero, so the waterline is a smooth curve, not grid-cell steps
  const waterDepth = new Float32Array(RX * RZ);
  waterGeo.setAttribute('depth', new THREE.BufferAttribute(waterDepth, 1));
  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.06,
    metalness: 0,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  // Whitewater: per-vertex foam (where water is rushing in, and the thin leading edge) is drawn
  // per pixel through drifting noise, so a wave arrives as a ragged white front, not a pane.
  const foamUniforms = { uTime: { value: 0 } };
  waterMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, foamUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float foam; attribute float depth;
        varying float vFoamW; varying float vDepthW; varying vec2 vWXZ;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vFoamW = foam;
        vDepthW = depth;
        vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; varying float vFoamW; varying float vDepthW; varying vec2 vWXZ;
        float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
                     mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float fn = vnoise(vWXZ * 1.5 + vec2(uTime * 0.7, uTime * 0.2)) * 0.5
          + vnoise(vWXZ * 4.1 - vec2(uTime * 0.5, -uTime * 0.9)) * 0.35
          + vnoise(vWXZ * 9.0 + vec2(uTime * 1.3, uTime * 0.4)) * 0.15;
        float lace = smoothstep(1.05 - vFoamW, 1.3 - vFoamW, fn + 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.98, 0.97), lace);
        diffuseColor.a = max(diffuseColor.a, lace * 0.92);
        // the waterline: where the depth crosses zero, a little ragged
        diffuseColor.a *= smoothstep(-0.02, 0.1, vDepthW + (fn - 0.5) * 0.14);`
      );
  };
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.receiveShadow = true;
  scene.add(water);

  // the ocean out to the horizon
  const ocean = oceanMaterial(waterNormal);
  // reaches back over the dry beach (under the sand until a high tide floods it)
  const oceanGeo = new THREE.PlaneGeometry(990, 900, 198, 180);
  oceanGeo.rotateX(-Math.PI / 2);
  oceanGeo.translate(-92 + 495, 0, 0);
  {
    // ripple texture in world units, matching the simulated water's
    const p = oceanGeo.getAttribute('position');
    const uv = oceanGeo.getAttribute('uv');
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
  }
  const oceanMesh = new THREE.Mesh(oceanGeo, ocean.material);
  oceanMesh.receiveShadow = true;
  oceanMesh.frustumCulled = false; // the shader moves it
  scene.add(oceanMesh);
  // the far sea, flat, in three strips around the detailed patch (which is flat at its edge),
  // out to the horizon: nothing overlaps, so nothing pokes through
  const farMat = new THREE.MeshStandardMaterial({
    color: SEA_DEEP,
    roughness: 0.06,
    metalness: 0,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });
  const far = new THREE.Group();
  const strips: [number, number, number, number][] = [
    [898, 16000, -8000, 8000],
    [-2, 898, 450, 8000],
    [-2, 898, -8000, -450],
  ];
  for (const [x0, x1, z0, z1] of strips) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
    far.add(new THREE.Mesh(g, farMat));
  }
  scene.add(far);

  // The beach beyond the sim, out to the dunes and round a bay: the same slope, curving out to
  // sea on both sides so the sea meets it along a natural line. Static, built once, with a hole
  // where the sand mesh is (or it would cover every moat dug on the dry beach).
  const x0 = -MARGIN - X / 2;
  const x1 = X / 2 - 1;
  const z0 = -MZ - Z / 2;
  const z1 = RZ - 1 - MZ - Z / 2;
  const lines = (
    fine: [number, number, number],
    coarse: number[],
    edges: number[]
  ) =>
    [
      ...new Set([
        ...coarse,
        ...edges,
        ...Array.from(
          { length: Math.floor((fine[1] - fine[0]) / fine[2]) + 1 },
          (_, k) => fine[0] + k * fine[2]
        ),
      ]),
    ].sort((a, b) => a - b);
  const xs = lines(
    [-68, 170, 2],
    [-3000, -1200, -500, -240, -130, 260, 500, 1000],
    [x0, x1]
  );
  const zs = lines(
    [-330, 330, 3],
    [-3000, -1200, -600],
    [z0, z1, 600, 1200, 3000]
  );
  const outerGeo = new THREE.BufferGeometry();
  {
    const pos: number[] = [];
    const col: number[] = [];
    const uv: number[] = [];
    for (const z of zs) {
      for (const x of xs) {
        const h = outerHeight(x, z);
        pos.push(x, h, z);
        uv.push(x / TILE, z / TILE);
        shoreTint(h, c0);
        col.push(c0.r, c0.g, c0.b);
      }
    }
    const idx: number[] = [];
    const nx = xs.length;
    for (let j = 0; j < zs.length - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const cx = ((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2;
        const cz = ((zs[j] ?? 0) + (zs[j + 1] ?? 0)) / 2;
        if (cx > x0 && cx < x1 && cz > z0 && cz < z1) continue; // the sand mesh is here
        const a = j * nx + i;
        idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
      }
    }
    outerGeo.setIndex(idx);
    outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    outerGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    outerGeo.computeVertexNormals();
  }
  const land = new THREE.Mesh(
    outerGeo,
    new THREE.MeshStandardMaterial({
      map: sandMap,
      normalMap: sandNormal,
      vertexColors: true,
      roughness: 1,
      envMapIntensity: 0.6,
    })
  );
  land.receiveShadow = true;
  scene.add(land);

  const flag = createKnight();
  flag.group.scale.setScalar(1.7); // readable on a phone from the default camera
  scene.add(flag.group);
  const faceDir = new THREE.Vector3();

  const bucket = makeBucket();
  scene.add(bucket);

  // A wooden tide post in the surf with a glowing band at the height today's tide will reach:
  // the warning, without painting anything onto the player's castle.
  const post = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({
    color: 0x8a6440,
    roughness: 0.9,
  });
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.72, 9, 12),
    wood
  );
  pole.position.y = 4.5 - 1.2; // a little buried
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.7, 12), wood);
  cap.position.y = 9 - 1.2 + 0.25;
  const postBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 0.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7fe9ff })
  );
  post.add(pole, cap, postBand);
  post.traverse((o) => {
    o.castShadow = true;
  });
  post.position.copy(POST_AT);
  post.visible = false;
  scene.add(post);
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
  controls.maxDistance = 105;
  controls.minPolarAngle = 0.7; // not straight down: from above, a beach looks like a board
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
  const PIXEL_BUDGET = 900_000; // most pixels drawn per frame, whatever the screen
  const MIN_RATIO = 0.55; // floor: throttled browsers (battery saver, 30 Hz) must not go blurry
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
    ratio = next; // resize() applies it, under the pixel budget
  };

  const resize = (): void => {
    const w = canvas.clientWidth;
    if (w === 0 || canvas.clientHeight === 0) return; // collapsed iframe: keep the last size
    const h = canvas.clientHeight;
    // a pixel budget on top: a full-HD monitor shouldn't cost twice a phone
    const eff = Math.min(ratio, Math.sqrt(PIXEL_BUDGET / (w * h)));
    if (Math.abs(renderer.getPixelRatio() - eff) > 0.01)
      renderer.setPixelRatio(eff);
    if (
      canvas.width !== Math.round(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.round(h * renderer.getPixelRatio())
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
  let drawCount = 0;
  let lastSeconds = -1;

  // Water surface per cell, averaged over its wet neighbours: a smooth sheet instead of a film
  // that copies every bump of sand underneath. NaN = no water nearby.
  const sea = new Float32Array(N);
  const slowDepth = new Float32Array(N);
  const rise = new Float32Array(N);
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

  const draw = (w: World, seconds: number, pip: number, swell: Swell): void => {
    adapt(seconds);
    resize();
    const dt = lastSeconds < 0 ? 0 : Math.min(0.1, seconds - lastSeconds);
    lastSeconds = seconds;
    const k = shownReady ? 1 - Math.exp(-EASE * dt) : 1;
    let moved = !shownReady; // has any sand moved on screen since last frame?
    shownReady = true;
    for (let i = 0; i < N; i++) {
      const own = (w.ground[i] ?? 0) + (w.sand[i] ?? 0);
      let target = own / UNIT;
      // Loose sand is drawn softened with its neighbours: a lone washed-off chunk reads as a
      // lump, not a spike. Packed walls stay crisp. (Display only; the sim is untouched.)
      if ((w.hard[i] ?? 0) === 0 && (w.sand[i] ?? 0) > 0) {
        const x = i % X;
        const l = x > 0 ? i - 1 : i;
        const r = x < X - 1 ? i + 1 : i;
        const f = i >= X ? i - X : i;
        const bk = i + X < N ? i + X : i;
        const avg =
          ((w.ground[l] ?? 0) +
            (w.sand[l] ?? 0) +
            (w.ground[r] ?? 0) +
            (w.sand[r] ?? 0) +
            (w.ground[f] ?? 0) +
            (w.sand[f] ?? 0) +
            (w.ground[bk] ?? 0) +
            (w.sand[bk] ?? 0)) /
          4;
        target = (own * 0.35 + avg * 0.65) / UNIT;
      }
      const s = shown[i] ?? target;
      const next = s + (target - s) * k;
      if (Math.abs(next - s) > 1e-4) moved = true;
      shown[i] = next;
    }
    smoothSea(w);
    // how fast each cell's water is rising (a wave arriving), against a slow average
    const kSlow = 1 - Math.exp(-3 * dt);
    for (let i = 0; i < N; i++) {
      const d = (w.water[i] ?? 0) / WS / UNIT;
      const sl = dt === 0 ? d : (slowDepth[i] ?? d); // first frame: no surge
      rise[i] = d - sl;
      slowDepth[i] = sl + (d - sl) * kSlow;
    }
    const lv = swell.level / UNIT;

    for (let rz = 0; rz < RZ; rz++) {
      const z = borrowZ(rz - MZ);
      for (let rx = 0; rx < RX; rx++) {
        const x = borrowX(rx - MARGIN);
        const i = z * X + x;
        const v = rz * RX + rx;
        // outside the sim, carry the beach floor and sea on, but not the player's sand
        const outside = rx < MARGIN || rz < MZ || rz >= MZ + Z;
        const s = outside ? 0 : (w.sand[i] ?? 0);
        const h = outside
          ? outerHeight(rx - MARGIN - X / 2, rz - MZ - Z / 2)
          : (shown[i] ?? 0);
        sandPos.setY(v, h);
        // colour: floor sand, the player's dry sand, packed bucket sand, darker when wet
        const wd = w.water[i] ?? 0;
        if (s === 0) c.copy(SAND_FLOOR);
        else c.copy(SAND_DRY).lerp(SAND_PACKED, (w.hard[i] ?? 0) / s);
        // outside the sim: the outer beach's colours, so the two meet without a seam
        if (outside) shoreTint(h, c);
        else if (w.wet[i]) c.lerp(SAND_WET, 0.55);
        else if (wd > 0) c.lerp(SAND_WET, 0.35);
        sandCol.setXYZ(v, c.r, c.g, c.b);

        const smooth = sea[i] ?? NaN;
        // Fade the simulated sea out at the mesh's outer edges and past the surf zone, where the
        // ocean takes over. Beyond the sim it carries the edge cells' water level on over the
        // surrounding beach, so a flood spreads naturally instead of stopping in a box.
        const edge = Math.min(
          1,
          rz / 6,
          (RZ - 1 - rz) / 6,
          rx / 6,
          (SURF_TO - x) / (SURF_TO - SURF_FROM)
        );
        // water depth here, in world units
        const world = outside
          ? Number.isNaN(smooth)
            ? 0
            : smooth - h
          : wd / WS / UNIT;
        // The sim's near-shore waves are gentle; drawn 2.2× taller over water that is deep at
        // rest, so swells read as swells. (Display only, and never below the sand.)
        const rest = Math.max(0, lv - h);
        const lift = 1.2 * smoothstepJs(0.3, 1.5, rest);
        const surface = Number.isNaN(smooth)
          ? smooth
          : Math.max(h + 0.03, smooth + (smooth - lv) * lift);
        // whitewater: water arriving (depth rising), the thin leading edge, fast flow
        const rising = Math.min(1, Math.max(0, (rise[i] ?? 0) * 1.6));
        const surfZone = 1 - smoothstepJs(2, 4.5, rest);
        if (Number.isNaN(smooth) || edge <= 0) {
          waterPos.setY(v, h - 0.6); // dry and away from the water: hidden under the sand
          waterCol.setXYZW(v, SEA_SHALLOW.r, SEA_SHALLOW.g, SEA_SHALLOW.b, 0);
          waterFoam[v] = 0;
          waterDepth[v] = -1;
        } else if (world > 0) {
          waterPos.setY(v, surface);
          waterDepth[v] = world;
          // the same depth colouring as the ocean's shader, so the two waters can't be told apart
          const t = Math.min(1, Math.max(0, world / 3.2));
          const shallow = 1 - t * t * (3 - 2 * t);
          c.copy(SEA_DEEP).lerp(SEA_SHALLOW, shallow * 0.75);
          const flow =
            ((w.fr[i] ?? 0) +
              (w.fl[i] ?? 0) +
              (w.ff[i] ?? 0) +
              (w.fb[i] ?? 0)) /
            WS;
          const foam = Math.min(1, Math.max(0, flow / 12 - 0.15));
          c.lerp(FOAM, foam * 0.4);
          // clear where it's shallow, so the wet sand shows through
          const a = Math.min(1, 1 - 0.7 * shallow + foam * 0.4);
          waterCol.setXYZW(v, c.r, c.g, c.b, a * edge);
          const thin = Math.max(0, 1 - world / 0.35) * 0.55;
          waterFoam[v] =
            Math.min(1, Math.max(rising * surfZone, thin, foam)) * edge;
        } else {
          // a dry cell beside water: the waterline, faded, with a lace of foam
          // the water's level carried over the dry ground (never up a wall): the shader cuts it
          // where its depth goes negative
          waterPos.setY(v, smooth);
          waterDepth[v] = smooth - h;
          waterCol.setXYZW(
            v,
            SEA_SHALLOW.r,
            SEA_SHALLOW.g,
            SEA_SHALLOW.b,
            0.3 * edge
          );
          waterFoam[v] = 0.6 * edge;
        }
      }
    }
    sandCol.needsUpdate = true;
    waterGeo.getAttribute('foam').needsUpdate = true;
    waterGeo.getAttribute('depth').needsUpdate = true;
    waterPos.needsUpdate = true;
    waterCol.needsUpdate = true;
    // the sand's shape only needs re-uploading and re-lighting when it moved
    if (moved) {
      sandPos.needsUpdate = true;
      sandGeo.computeVertexNormals();
    }
    // the water's lighting at half rate: the surface is smooth and the eye can't tell
    if ((drawCount++ & 1) === 0) waterGeo.computeVertexNormals();

    const u = ocean.uniforms;
    if (u.uLevel) u.uLevel.value = swell.level;
    far.position.y = swell.level / UNIT;
    if (u.uAmp) u.uAmp.value = swell.amp;
    if (u.uCycles) u.uCycles.value = swell.cycles;
    if (u.uTime) u.uTime.value = seconds;
    waterNormal.offset.set(seconds * 0.018, seconds * 0.011); // drifting ripples
    foamUniforms.uTime.value = seconds;

    const f = pip;
    flag.setVisible(f >= 0);
    if (f >= 0) {
      const fx = f % X;
      const fz = (f - fx) / X;
      const fy = shown[f] ?? 0;
      flag.group.position.set(fx - X / 2, fy, fz - Z / 2);
      // Pip turns to the player, with one eye on the sea (+x)
      faceDir
        .copy(camera.position)
        .sub(flag.group.position)
        .setY(0)
        .normalize();
      faceDir.multiplyScalar(0.7).x += 0.3;
      flag.group.rotation.y = Math.atan2(-faceDir.z, faceDir.x);
      flagLook.set(fx - X / 2, fy + 2, fz - Z / 2);
    }
    flag.update(seconds);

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
    // behind the camera: off-screen, not mirrored onto the other side
    if (tmp.z > 1) return [-9999, -9999];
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
    mood: (m) => flag.setMood(m),
    hop: () => flag.hop(),
    setOneFingerOrbit: (on) => {
      controls.touches.ONE = on ? THREE.TOUCH.ROTATE : null;
      controls.mouseButtons.LEFT = on ? THREE.MOUSE.ROTATE : null;
    },
    bucketDrop: (x, z) => {
      bucketAt.set(x - X / 2, shown[clampZ(z) * X + clampX(x)] ?? 0, z - Z / 2);
      bucketStart = lastSeconds < 0 ? 0 : lastSeconds;
    },
    tideMark: (level) => {
      post.visible = level !== null;
      if (level !== null) postBand.position.y = level / UNIT - POST_AT.y;
    },
    focus,
    setSky,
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
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const mats: THREE.Material[] = Array.isArray(o.material)
          ? o.material
          : [o.material];
        for (const m of mats) m.dispose();
      });
      for (const t of [sandMap, sandNormal, waterNormal]) t.dispose();
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      controls.dispose();
      envTarget?.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
};
