# Research: Ocean Visuals, Tactile Feel, Mobile Camera & Replayability

> **Context:** Tideproof runs on `three@0.187.0` inside a Reddit WebView on mid-range WebGL1-class phones (~60 fps budget), driven by a deterministic `84×64` shallow-water height-map sim (`src/shared/sim/`).  
> **Owner verdict on current v3 build:** *"waves don't feel like real waves, I can't move the camera, digging feels like an eraser, it's not engaging, I don't want to play again."*

Everything below is filtered for **Impact ÷ Effort** on our exact stack — no heavy render-to-texture depth passes, no planar reflection cameras, no extra dependencies.

---

## 1. Stylized-Realistic Ocean on Mobile (Three.js + 84×64 Sim)

**Why our waves currently look like a plastic tarp (`src/client/three/scene.ts`):**
- `water` is a plain `MeshStandardMaterial` with vertex colours only — no normal map, no scrolling ripples, no Fresnel sky reflection, no sun sparkle, no crest translucency.
- `smoothSea()` runs a 3×3 box average over an already-coarse `84×64` grid, flattening every wave crest into a soft bump.
- `farSea` is a completely static flat plane, so swells appear out of nowhere at the sim boundary instead of rolling in from the horizon.

**Key mobile advantage we already have:** Most stylized-water tutorials require a WebGL2 `DepthTexture` pre-pass to compute water depth ([Roystan](https://roystan.net/articles/toon-water.html), [Alexander Ameye](https://alexanderameye.github.io/stylized-water-shader/index.html)). **We don't need one.** Our `84×64` sim already knows exact per-vertex water depth (`d = w.water[i] / WS`) and flow velocity (`flow`) on the CPU. Passing `vec3 aWater = (depth, flow, crest)` as a single vertex attribute gives us depth colour, shoreline foam, crest foam, and subsurface glow in **one single draw call** that runs at 60 fps on WebGL1-class phones.

### Techniques ranked by mobile payoff

1. **Dual-scrolling normal-map ripples + golden-hour sun glitter (Huge impact, Effort S)**  
   - **What good mobile games do:** Sample one seamless tangent-space ripple normal map (`makeWaterNormals()`) twice at different scales and counter-drifting speeds, blend them, and compute a tight Blinn-Phong specular path toward the low sun ([three.js `Water.js`](https://github.com/mrdoob/three.js/blob/master/examples/jsm/objects/Water.js), [three.js `webgl_shaders_ocean.html`](https://github.com/mrdoob/three.js/blob/master/examples/webgl_shaders_ocean.html)).
   - **GLSL notes:**
     ```glsl
     vec2 uv1 = vWorldPos.xz * 0.055 + vec2(-uTime * 0.035,  uTime * 0.012);
     vec2 uv2 = vWorldPos.xz * 0.095 + vec2(-uTime * 0.022, -uTime * 0.028);
     vec3 n1 = texture2D(uWaterNorm, uv1).xyz * 2.0 - 1.0;
     vec3 n2 = texture2D(uWaterNorm, uv2).xyz * 2.0 - 1.0;
     // Perturb mesh normal in world space (XZ plane approximation works great on gentle swells)
     vec3 N = normalize(vNormal + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * 0.45);
     vec3 H = normalize(uSunDir + V);
     float glitter = pow(max(dot(N, H), 0.0), 192.0) * 1.4 + pow(max(dot(N, H), 0.0), 24.0) * 0.25;
     ```

2. **Schlick Fresnel sky reflection (Huge impact, Effort S)**  
   - Water viewed straight down shows sand/turquoise; water viewed at grazing angles reflects our warm peach-gold horizon (`#FFAD78` → `#F6C79B`). Skip planar reflection cameras; sample the exact same 3-stop sky gradient from `scene.ts` using `reflect(-V, N).y`.
   - **GLSL notes:**
     ```glsl
     float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
     vec3 R = reflect(-V, N);
     vec3 skyRefl = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, max(R.y, 0.0)));
     color = mix(color, skyRefl, fresnel * 0.72);
     ```

3. **Gerstner / trochoidal wave steepening on `farSea` + `water` (Huge impact, Effort M)**  
   - Pure sine waves look like jelly because crests are as round as troughs. Real ocean waves are **trochoidal**: water particles orbit in circles, pinching crests sharp and widening troughs ([GPU Gems Ch. 1](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models), [Catlike Coding — Waves](https://catlikecoding.com/unity/tutorials/flow/waves/)).
   - **Our trick:** Run 3 lightweight Gerstner waves in the vertex shader on **both** `farSea` (subdivided near-shore strip) and the open-sea outer columns of `water`, phase-locked to our sim's wave period! Incoming swells visibly march in from the horizon with sharp pinched crests, then seamlessly hand off into the shallow-water run-up.
   - **GLSL notes (per wave `i`, 3 waves total):**
     ```glsl
     float phase = dot(dir, pos.xz) * k - uTime * speed;
     float s = sin(phase), c = cos(phase);
     pos.xz += dir * (steepness * amp * c); // pinches crests sharp
     pos.y  += amp * s;
     ```

4. **Depth-based Beer-Lambert colour + fake subsurface glow through crests (High impact, Effort S)**  
   - Real coastal water shifts from warm clear turquoise over shallow sand to deep teal-blue offshore via exponential absorption ([Catlike Coding — Looking Through Water](https://catlikecoding.com/unity/tutorials/flow/looking-through-water/)).
   - Backlit golden-hour wave crests glow emerald-aqua from within (fake subsurface scattering, ~3 ALU ops):
     ```glsl
     vec3 absorption = exp(-vDepth * vec3(0.42, 0.14, 0.07));
     vec3 waterCol = mix(uSeaDeep, uSeaShallow, absorption.r);
     float sss = pow(clamp(dot(V, -uSunDir + N * 0.45), 0.0, 1.0), 3.0)
               * smoothstep(0.15, 0.9, vCrest);
     waterCol += vec3(0.32, 0.92, 0.78) * sss * 0.55;
     ```

5. **Animated shoreline foam + breaking crest foam (High impact, Effort S–M)**  
   - Static white vertex blobs at `d < UNIT` look painted on. Instead, distort `vDepth` with scrolling ripple noise (`n1.x`) and use `smoothstep` bands for animated receding lacey foam lines (like *The Wind Waker* — [Nathan Gordon breakdown](https://medium.com/@gordonnl/the-ocean-170fdfd659f1), [Daniel Ilett](https://danielilett.com/2020-04-05-tut5-3-urp-stylised-water/)) plus whitecap foam wherever `vFlow` or crest steepness crosses a threshold:
     ```glsl
     float shoreBand = sin(vDepth * 10.0 - uTime * 3.2 + n1.x * 2.5);
     float shoreFoam = smoothstep(0.65, 0.92, shoreBand) * smoothstep(1.6, 0.15, vDepth);
     float edgeFoam  = smoothstep(0.45, 0.05, vDepth + n2.x * 0.12);
     float crestFoam = smoothstep(0.45, 0.95, vFlow + n1.y * 0.25);
     float foam = clamp(max(max(edgeFoam, shoreFoam * 0.65), crestFoam), 0.0, 1.0);
     color = mix(color, vec3(0.97, 0.99, 1.0), foam * 0.92);
     ```

6. **3D-projected spray particles on impact (Medium impact, Effort S)**  
   - Our `fx.ts` overlay already has `foam` and `sand` particles and `scene.ts` already exports `project(x, y, z)`. Spawn directional upward foam bursts whenever high-flow water meets a steep sand slope (`Δh > 1.5`), scaled by wave strength — turns wave impacts from "mesh intersects mesh" into physical crashes.

---

## 2. Game Feel for Building & Digging

**Why digging feels like an eraser right now:** The terrain snaps instantaneously to the new integer height with no motion easing, no visual footprint preview, no displaced sand clods, and no tactile kick.

What makes *Townscaper* ([Oskar Stålberg](https://oskarstalberg.com/Townscaper/)), *Tiny Glade* ([Pounce Light devlogs](https://store.steampowered.com/news/app/2198150)), and *Islanders* feel irresistible to poke even with zero score:

1. **Render-side spring easing & squash-and-stretch (Effort S, Huge feel win)**  
   - Never touch the deterministic integer sim — keep a separate `visHeight: Float32Array` in `scene.ts` that eases toward `simHeight` with a critically-or-slightly-underdamped spring (`~140 ms` settle, ~8% overshoot on Bucket drop).
   - *Townscaper* and *Tiny Glade* make every placed piece *plump* into existence with a brief squash-pop; a bucket tower should compress slightly on impact (`0.88×` height for 60 ms) then rebound to `1.0×` while sand dust puffs outward from its base ([*Juice it or lose it*, GDC Europe 2012](https://www.youtube.com/watch?v=Fy0aCDmgnxg)).

2. **Live ground brush cursor / footprint ring (Effort S)**  
   - Draw a crisp translucent ring (or ghost battlements cylinder for Bucket) directly on the sand mesh under the finger/pointer. Players immediately understand *radius* and *height* before committing, eliminating "why did my tap land there?" frustration.

3. **Make digging feel like excavating, not erasing (Effort S–M)**  
   - **Displaced clods:** every dig stroke spawns 5–8 sand particles flying *up and outward* along the drag velocity (using `fx.puff`), instead of sand vanishing into thin air.
   - **Fresh wet core:** newly excavated troughs slightly expose darker damp sand (`wet` tint on freshly dug floor) and subtly push a tiny 1-cell rim lip around the trench, so a moat looks hand-scooped.
   - **Micro-feedback:** subtle `0.06` trauma bump ([*The Art of Screenshake*](https://www.youtube.com/watch?v=AJdEqssNZ-U), [Squirrel Eiserloh GDC 2016](https://www.youtube.com/watch?v=DuVlMkcTNzk)) + grainy scoop audio.

4. **Layered, pitch-stepped audio (Effort S)**  
   - *Townscaper* and *Islanders* reward consecutive placements with gently rising pentatonic pitch shifts (`×1.0, ×1.06, ×1.12, ×1.19`) that reset after 0.8 s idle. Adding subtle pitch variation to `bucket()` and a soft tactile scoop to `dig` makes sculpting feel musical instead of mechanical.

5. **Subtle mobile haptics via `navigator.vibrate` (Effort S)**  
   - Guard with `if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')` ([MDN `Navigator.vibrate()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate)):
     - Bucket stamp: `navigator.vibrate(12)`
     - Flag plant: `navigator.vibrate([10, 25, 16])`
     - Rogue wave crash: `navigator.vibrate([20, 25, 35])`
   - Silently no-ops on iOS Safari (where Web Vibration API is unsupported) while giving Android phones instant physical weight.

---

## 3. Mobile Camera Conventions for Small 3D Builders

**The core rule on phones:** *Never make the player toggle a "Camera Mode" button just to rotate.* Mode toggles kill flow.

Proven pattern from mobile *Townscaper*, *Pocket Build*, and Three.js touch builders ([Three.js `OrbitControls` docs](https://threejs.org/docs/#examples/en/controls/OrbitControls)):

| Gesture | Action | Notes |
|---|---|---|
| **1-finger tap / drag on beach** | Active build tool (Bucket / Pour / Dig / Flag) | Immediate on `pointerdown` — preserves the 5-second rule. |
| **1-finger drag on sky / open sea** (optional) | Gentle orbit | Only if the pointer starts *outside* the buildable beach (zero accidental digging when grabbing the sky). |
| **2-finger drag + pinch** | Orbit azimuth/polar + pinch zoom | Cancel any in-progress 1-finger stroke if a 2nd finger lands within 80 ms! |
| **Corner camera toggle button** | Quick-flip **Build angle** ↔ **Front/Sea-level angle** | Essential fallback for one-handed thumb play on a train. |

**Hard limits (non-negotiable so players never get lost):**
- **Polar angle (elevation):** clamp `24°` (low dramatic surf view) to `68°` (high sculpting view). Never allow going under the sand or 90° flat top-down.
- **Azimuth (orbit around castle):** clamp `-75°` to `+75°` around the default coastal angle so the ocean always stays intuitively framed and controls never invert.
- **Zoom distance:** clamp `42` (close tower detail) to `105` (full beach + approaching swells), with exponential damping (`~0.12` per frame) so camera motion glides like silk.
- **Auto-framing:** When the player hits **Bring the tide**, smoothly ease to a heroic mid-low coastal angle showing both the approaching waves and the castle — and immediately hand control back if the player pinches/orbits during the tide.

---

## 4. Why People Replay a 60-Second Daily Game (Blunt Diagnosis)

### Why our current build does NOT make you want to play again
Be honest about the loop right now:
1. **You build blind.** During Build you have no visual cue for where high tide will reach or how big the rogue wave is. So you plop random towers, hit go, and watch something unpredictable happen. That's a screensaver, not a game.
2. **You can't learn from failure in 5 seconds.** When your castle falls, **Build again** wipes the entire beach. Players don't want to re-sculpt 90% of a good castle from scratch just to reinforce the one seaward corner that failed.
3. **Losses don't feel like near-misses.** A dry number (`17.2 s`) without showing *how close* you were to Silver (`20 s`) or *which exact wave breached which wall* creates apathy instead of "wait — ONE more bucket on the left wall and I beat it!"
4. **No visible spatial target in the world.** *Trackmania* and *Poly Bridge* are addictive because you can literally *see* the ghost or height line you're trying to beat. Right now the beach is empty context.
5. **The 30-second tide lacks rising drama.** Waves need a readable rhythm + a loud, unmistakable 2-second visual/audio buildup before the rogue wave so live defending (patching a breach right before the big wave lands!) creates real adrenaline.

### The 5 changes most likely to make Tideproof genuinely replayable
(Informed by [Josh Wardle's GDC 2022 Wordle talk](https://gdcvault.com/play/1027812/Wordle-Doing-the-Opposite-of) — shared daily seed, scarcity, spoiler-free sharing — plus *Trackmania* ghost loops and *Poly Bridge* rapid iteration):

1. **"Tweak & retry" as the default practice action (keep your last castle, plus a Clear button).**  
   This single UX change turns a 60-second chore into a 10-second hypothesis test: *"My front wall washed out at 18 s → add a moat + buttress → hit Tide → 26 s!"* Instant engineering addiction.
2. **Visible tide-line stakes on the beach + 2-second rogue-wave telegraph.**  
   Put subtle weathered driftwood stakes / faint foam mark on the sand during Build showing today's peak tide line so players *strategize* before tapping. During the tide, trigger a distinct low sea-swell pause + audio cue + HUD flash 2 s before the rogue wave so live patching feels clutch.
3. **Near-miss & breach-point finale.**  
   During the freeze-zoom on failure, highlight the exact breach/flag drop and tell the player the gap in plain English: **"1.4 s from Silver — your seaward wall collapsed first."** People replay near-misses compulsively.
4. **Translucent ghost of your personal best (or today's champion) toggleable in Build.**  
   Render a faint wireframe/hologram sand contour of the best build on the beach (1 toggle chip). Seeing *how* the #1 castle used a moat or stepped terrace teaches physics silently and sparks immediate "I can beat that" rivalry.
5. **Daily streak + 1-tap spoiler-free scorecard for Reddit comments.**  
   Per Wardle's Wordle formula, one shared daily tide + streak flame + compact share card (`🏰 Tideproof Day 12 · 23.4 s · 🥈 · #41/230`) gives players a social reason to come back tomorrow even after they're done today.

---

## Top-10 Ranked Action List (Impact ÷ Effort)

| Rank | Change | Expected Impact | Effort |
|---|---|---|---|
| **1** | **Custom mobile water shader** (`ShaderMaterial` or `onBeforeCompile` on `water` + `farSea`): dual-scrolling `makeWaterNormals()`, Schlick Fresnel sky reflection, golden-hour sun glitter, depth colour + crest SSS glow, animated shoreline & crest foam using sim `depth`/`flow` attributes. | Transforms "plastic tarp" into an unmistakable golden-hour ocean at 60 fps on WebGL1 phones. | **M** |
| **2** | **2-finger orbit + pinch zoom + 1-tap angle flip** (with polar `24°–68°`, azimuth `±75°`, distance `42–105` limits and damped auto-framing on tide start). | Immediately fixes "I can't move the camera" while keeping 1-finger sculpting effortless. | **S–M** |
| **3** | **"Tweak & retry" (preserve last castle on practice retry, plus Clear button).** | Biggest single replayability jump: turns every failure into a 10-second fix instead of a full reset. | **S** |
| **4** | **Render-side spring easing + squash-pop on terrain & Bucket drops**, plus live ground brush ring cursor. | Instantly makes building feel like *Townscaper* / *Tiny Glade* without touching deterministic sim math. | **S** |
| **5** | **Excavation feel for Dig**: directional flying sand clods (`fx.puff`), damp-core tint on dug troughs, micro-shake (`0.06`), grainy scoop sound, Android `navigator.vibrate`. | Fixes "digging feels like an eraser" in a few dozen lines. | **S** |
| **6** | **Gerstner wave displacement on `farSea` + outer `water` columns**, phase-locked to sim wave period. | Waves visibly build and march in from the horizon with pinched crests instead of bobbing in place. | **M** |
| **7** | **Visible high-tide markers during Build + 2 s rogue-wave telegraph during Tide.** | Gives players a clear spatial puzzle before building and a heroic climax moment for live defence. | **S** |
| **8** | **Near-miss result framing** ("0.8 s from Silver") + freeze-zoom on breach/flag + pitch-stepped building audio. | Sharpens emotional feedback and directly triggers the "one more try" impulse. | **S** |
| **9** | **3D-projected spray bursts** (`fx.puff(..., 'foam')` where fast water slams steep sand walls). | Adds visceral kinetic impact to wave crashes using existing `fx.ts` + `scene.project()`. | **S** |
| **10** | **Toggleable translucent ghost of personal best / today's champion** during Build + 1-tap share card. | Creates silent mastery learning and daily community rivalry on the Reddit post. | **M** |
