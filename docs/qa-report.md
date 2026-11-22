# Tideproof — Comprehensive QA Report

**Build tested:** Local Vite dev target (`vite.toy.config.ts` — `/toy.html?debug`, `/audio-test.html`, `/knight-test.html`, `/fx-test.html`, `/ui-test.html`) + headless simulation (`src/shared/sim/*.ts` under Node v24.18.0 `--experimental-strip-types`).  
**Browser environment:** Headless Chromium (`chrome-headless-shell` 1228) with SwiftShader WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`) via CDP, touch emulation enabled on phone/tablet viewports.  
**Note on provenance:** Every finding below is explicitly tagged as **Observed (Browser)**, **Verified (Headless Sim)**, or **Code-inferred** (identified via static code audit without direct sensory/runtime repro).

---

## 1. Summary

### Issue Counts by Severity

| Severity | Meaning | Count |
| --- | --- | ---: |
| **P0** | Crash / stuck / data or integrity wrong | **1** |
| **P1** | Clearly broken behaviour | **12** |
| **P2** | Visual / polish / minor lifecycle bug | **10** |
| **UX improvement** | Structural UX / onboarding / delight gap | **3** |
| **Total** | | **26** |

### Top 5 Issues Hurting the Experience Most

1. **Landscape phones (`844×390`) are nearly unplayable during tide (`QA-002`, P1):** The top HUD (`108 px`) and bottom Dock (`195 px`) consume 78% of screen height, leaving an `87 px` slit where the hint pill covers Pip's chest and the Dock buries the sandcastle walls (`docs/qa/vp-844x390-tide.jpg`).
2. **Sand budget meter vanishes during Tide defence (`QA-003`, P1) while `Bucket` fakes drops when empty (`QA-004`, P1):** Players are told `"Defend! Tap walls to patch them"` with no way to see how much sand remains, and tapping `Bucket` with `< ~20%` sand plays the full drop animation, sound, and particles while placing zero sand.
3. **Broken `Watch again` replay Dock & leaked speed state (`QA-005`, P1):** Replays display an empty glass bar containing only a stray divider and a disabled `Undo` button (`docs/qa/replay-dock.jpg`), inherit `Fast-forward` (`"Normal speed"`) from the prior run, and provide no way to skip/exit replay early.
4. **Slow frames silently drop taps (`QA-006`, P1) and run the 30 s tide in slow motion (`QA-007`, P1):** `TAP_MS = 450` drops stationary Bucket/Pip taps whenever frame latency exceeds 450 ms, and `dt = Math.min(now - last, 100)` slows the tide to `0.15×–0.25×` real time below 10 fps.
5. **Non-integer coordinates break budget enforcement (`QA-001`, P0):** Passing float coordinates to `applyTool` turns `run.budget` into `NaN`, bypassing every `cost > budget` check for unlimited free sand during server-side `runTide` validation.

---

## 2. Issues Table

| ID | Severity | Area | Summary | Verification |
| --- | --- | --- | --- | --- |
| [QA-001](#qa-001) | **P0** | Sim / Integrity | Float coords in `applyTool` turn `budget` to `NaN` → infinite free sand | Verified (Headless Sim) |
| [QA-002](#qa-002) | **P1** | Layout / Mobile | Landscape (`844×390`) HUD + Dock bury castle & Pip (78% occluded) | Observed (Browser) |
| [QA-003](#qa-003) | **P1** | HUD / Tide | Sand meter hidden during Tide even though defence spends sand | Observed (Browser) |
| [QA-004](#qa-004) | **P1** | Tide / Bucket | Bucket plays drop anim, sound, buzz & puff when budget cannot afford it | Observed (Browser) |
| [QA-005](#qa-005) | **P1** | Replay / Dock | `Watch again` shows empty Dock with disabled `Undo` & leaks `fast` state | Observed (Browser) |
| [QA-006](#qa-006) | **P1** | Input / Perf | `TAP_MS = 450` silently eats Bucket/Pip taps on slow frames or holds | Observed (Browser) |
| [QA-007](#qa-007) | **P1** | Perf / Sim Loop | `dt` capped at `100 ms` slows 30 s tide to `0.15×–0.25×` real time < 10 fps | Observed (Browser) |
| [QA-008](#qa-008) | **P1** | Input / Hit-Test | `[&>*]:pointer-events-auto` creates invisible dead zones in HUD & Dock | Observed (Browser) |
| [QA-009](#qa-009) | **P1** | Sim / Digging | Digging sea slope (`x >= 74`) drives `ground < 0` → build/tide budget drift | Verified (Headless Sim) |
| [QA-010](#qa-010) | **P1** | Auto-Pip | Auto-placing Pip can teleport Pip to `(0, 0)` or fail (`0.0 s` instant loss) | Verified (Headless Sim) |
| [QA-011](#qa-011) | **P1** | Sim / Replay | Unsorted or negative-tick defence actions silently alter `runTide` results | Verified (Headless Sim) |
| [QA-012](#qa-012) | **P1** | Audio / Lifecycle | `readyCtx()` ignores `isHidden()`, queueing sounds into suspended context | Observed (Browser) |
| [QA-013](#qa-013) | **P1** | Tide / Fast-Fwd | Holding Pour/Dig in `Fast-forward` (`2×`) applies at half rate per sim-sec | Code-inferred |
| [QA-014](#qa-014) | **P2** | 3D Ocean | `farGeo` clips through `oceanGeo` wave troughs + visible grid edge seams | Observed (Browser) |
| [QA-015](#qa-015) | **P2** | UI / ResultSheet | Flat-bottom mobile `ResultSheet` floats 12 px above bottom edge (`p-3`) | Observed (Browser) |
| [QA-016](#qa-016) | **P2** | UI / Icons | `Pip` button shows a Flag icon instead of Pip/helmet | Observed (Browser) |
| [QA-017](#qa-017) | **P2** | Copy / Hints | Stale hints at `0%` sand, invisible high-tide line, non-contextual moat quip | Observed (Browser) + Code |
| [QA-018](#qa-018) | **P2** | State Reset | `lastHard`, `lastWave`, `cheerUntil`, `lastMood` not cleared between runs | Code-inferred |
| [QA-019](#qa-019) | **P2** | UI / Tide Dock | Disabled `Undo` stays in Tide dock; `Fast-forward` uses pulsing primary CTA | Observed (Browser) |
| [QA-020](#qa-020) | **P2** | Audio / Polish | `ctx.suspend()` cuts sea fade short; hidden `pourStop()` desyncs `pouring` | Code-inferred |
| [QA-021](#qa-021) | **P2** | Debug Overlay | `?debug` div leaks on unmount (StrictMode double div) & shows negative ticks/s | Observed (Browser) + Code |
| [QA-022](#qa-022) | **P2** | 3D / FX | `dispose()` leaks GPU resources; `resize()` lacks `0`-guard; `project()` behind-cam | Code-inferred |
| [QA-023](#qa-023) | **P2** | Test Page | `/knight-test.html` logs Three.js `PCFSoftShadowMap` removal warning | Observed (Browser) |
| [QA-024](#qa-024) | **UX** | Tools / Pip | Planting Pip on steep slope or water fails silently with zero feedback | Observed (Browser) |
| [QA-025](#qa-025) | **UX** | First 5 s / Goal | Empty initial beach hides Pip, goal ("keep Pip dry 30 s"), and high-tide height | Observed (Browser) |
| [QA-026](#qa-026) | **UX** | Result / Replay | Decorative sheet handle isn't draggable; no button to exit `Watch again` early | Observed (Browser) |

---

## 3. Detailed Issues

<a id="qa-001"></a>
### QA-001 — Non-integer coordinates turn `budget` into `NaN`, granting infinite free sand

- **Severity:** `P0`
- **Area:** Simulation / Server Anti-Cheat (`src/shared/sim`)
- **Viewport/device:** Headless Node v24.18.0 (affects server-side `runTide` validation)
- **Steps to reproduce:**
  1. Create a valid build with `createBeach(SAMPLE_CONDITIONS.startLevel)` and `plantFlag(b, 20, 32)`.
  2. Call `createRun(buildOf(b), SAMPLE_CONDITIONS, actions)` where `actions[0]` is `{ tick: 5, tool: 'bucket', x: 25.5, z: 32 }` followed by 60 `{ tick: 10 + i, tool: 'bucket', x: 25, z: 32 }`.
  3. Step `advance(r)` for 80 ticks.
- **Expected:** Fractional coordinates are rejected (or floored/rounded to integers) and `r.budget` stays finite and `>= 0`, preventing spending beyond `30,000`.
- **Actual:** `inside(25.5, 32)` returns `true`; `bucketPlan` indexes `w.sand[32 * 84 + 25.5]` (`undefined`), returning `NaN`. `r.budget -= NaN` sets `r.budget = NaN`, making every subsequent `cost > budget` evaluate to `false` so all 60 towers build for free.
- **Evidence (Verified — Headless Sim):**
  - `applyTool(float x bucket): ret=NaN`
  - `applyTool(NaN budget): ret=6144`
  - `Server float-defence exploit in createRun: { ticks: 80, budget: NaN, peakSandAt25: 5760, sandSpentAfter: 355760 }` (11.8× the `30,000` budget).
- **Suspected cause:** `src/shared/sim/tools.ts:15-16` (`inside` does not check `Number.isInteger`) and `src/shared/sim/tools.ts:62` (`if (cost > budget)` passes when `budget` is `NaN`), plus `src/shared/sim/run.ts:127`.
- **Suggested fix:** Require `Number.isInteger(x) && Number.isInteger(z)` in `inside()` (or truncate with `| 0` after `Number.isFinite`) and guard `if (!Number.isFinite(budget) || budget <= 0) return 0;` at the top of `applyTool`.

---

<a id="qa-002"></a>
### QA-002 — Landscape phone (`844×390`) UI buries the sandcastle and Pip during Tide and Result

- **Severity:** `P1`
- **Area:** Responsive Layout / Mobile UX
- **Viewport/device:** `844×390` (landscape phone, touch emulated)
- **Steps to reproduce:**
  1. Open `/toy.html` at `844×390` (or rotate from `390×844` mid-tide).
  2. Build a tower in the center of the beach and tap `BRING THE TIDE`.
  3. Wait for the run to end and inspect `ResultSheet`.
- **Expected:** Castle, waterline, and Pip remain clearly visible and tappable for wall patching, and `ResultSheet` leaves Pip/ruins visible.
- **Actual:**
  - **Build:** Free vertical space between HUD and Dock nav is `162 px`, and the hint pill eats another ~`36 px`, leaving mostly ocean and a narrow left wedge of dry sand (`docs/qa/vp-844x390-build.jpg`).
  - **Tide:** `hudBottom = 108 px`, `navTop = 232 px`, and the hint pill rises to `~195 px` — leaving only `~87 px` of unobstructed vertical strip. The `"Defend! Tap walls to patch them"` pill sits directly over Pip's chest while the Dock + `Fast-forward` button completely cover the castle (`docs/qa/vp-844x390-tide.jpg`).
  - **Result:** `ResultSheet` is `230 px` tall (`sheetTop = 132 px` on a `390 px` screen), covering 59% of the viewport and hiding Pip completely (`docs/qa/vp-844x390-result.jpg`).
- **Evidence (Observed — Browser):** `docs/qa/vp-844x390-build.jpg`, `docs/qa/vp-844x390-tide.jpg` (`hudBottom: 108, navTop: 232`), `docs/qa/vp-844x390-result.jpg` (`vh: 390, headerBottom: 70, sheetTop: 132, sheetH: 230`).
- **Suspected cause:** `src/client/toy.tsx:715,738` adds `p-3` on top of `Dock.tsx:210` (`pb-4`) and `Hud.tsx:186` (`pt-3.5`), and neither `Dock` nor `ResultSheet` has compact/side-rail layouts for short viewports (`max-h-[500px]`).
- **Suggested fix:** Remove duplicate outer padding in `toy.tsx`, and on short landscape viewports (`@media (max-height: 480px)`) collapse the Dock into a single horizontal row (tools left, primary action right) and shrink `ResultSheet` padding/button height or dock it to one side.

---

<a id="qa-003"></a>
### QA-003 — Sand remaining meter disappears during Tide phase

- **Severity:** `P1`
- **Area:** HUD / Tide Defence
- **Viewport/device:** All viewports (`360×740`, `390×844`, `844×390`, `768×1024`, `1440×900`)
- **Steps to reproduce:**
  1. Build a castle using ~60% of the sand budget (40% remaining).
  2. Tap `BRING THE TIDE`.
  3. Look at the top HUD while defending with `Bucket` or `Pour`.
- **Expected:** Remaining defence sand (`40%` → `0%`) remains visible so the player knows whether they can afford a Bucket (`~20%`) or Pour patch, matching the Build hint `"Save some sand to defend, then go!"`.
- **Actual:** `Hud` hides the sand meter entirely once `phase === 'tide'`, showing only the tide timer and next medal pill. Players defend blind until tools stop placing sand.
- **Evidence (Observed — Browser):** `docs/qa/tide-live.jpg` and `docs/qa/result-zoom.jpg` show only `0.3 s` / `12.9 s` and the medal pill in the top HUD while `Bucket` / `Pour` tools and `"Defend! Tap walls to patch them"` are active.
- **Suspected cause:** `src/client/ui/Hud.tsx:188-208` renders the sand meter strictly inside `{phase === 'build' && (...)}`, ignoring the `sand` and `sandLabel` props passed by `toy.tsx:724-725` during `tide`.
- **Suggested fix:** Show a compact sand pill (bucket icon + `%` label) beside the timer pill during `phase === 'tide'` (when `!replay`), turning red/muted at `0%`.

---

<a id="qa-004"></a>
### QA-004 — `Bucket` plays fake drop animation, sound, haptics, and particles during Tide when budget cannot afford it

- **Severity:** `P1`
- **Area:** Tide Defence / Feedback
- **Viewport/device:** `390×844` (reproduces on all viewports)
- **Steps to reproduce:**
  1. During Build, spend sand down to `<= 15%` (e.g., `9%`, less than one Bucket's `~20.5%` cost).
  2. Tap `BRING THE TIDE`, select `Bucket`, and tap the beach.
- **Expected:** Since `g.run.budget` cannot afford a Bucket (`applyTool` will spend `0`), no bucket drops and the player gets an "out of sand" cue (or `Bucket` disables when sand is too low).
- **Actual:** `toy.tsx` unconditionally pushes the action and fires `bucket()`, `buzz(15)`, `beach.bucketDrop(...)`, and `puffAt(...)`. The player hears the hollow thunk, sees the bucket slam down and puff sand, and then zero sand appears.
- **Evidence (Observed — Browser + Code):** In Pass 3 at `preTideSand: '9%'`, tapping `Bucket` during tide triggered `oscDelta: 1, bufDelta: 2` while placing no tower; verified at `src/client/toy.tsx:303-318`.
- **Suspected cause:** `src/client/toy.tsx:308-317` does not check whether `sandLeft(g)` is enough to place a bucket before triggering audio/visual feedback (unlike Build mode at lines `291-298`, which gates feedback on `applyTool(...) > 0`).
- **Suggested fix:** Expose a pure `bucketCost(w, x, z)` check (or check `g.run.budget > 0` and affordability) before pushing the action and triggering `bucket()`/`bucketDrop()`/`puffAt()`, and give a soft empty-bucket clack/shake when empty.

---

<a id="qa-005"></a>
### QA-005 — `Watch again` shows a broken empty Dock pill with disabled `Undo` and leaks `Fast-forward` state

- **Severity:** `P1`
- **Area:** Replay UI & State Management
- **Viewport/device:** `390×844` (all viewports)
- **Steps to reproduce:**
  1. Complete any run with `Fast-forward` enabled (button shows `"Normal speed"`).
  2. On `ResultSheet`, tap `Watch again`.
  3. Inspect the bottom Dock and speed button.
- **Expected:** Tool bar is hidden during replay (no stray `Undo` pill), replay starts at `1×` normal speed (with `Fast-forward` available), sea ambience resets to `0.15`, and camera resets cleanly from the result close-up.
- **Actual:**
  1. `Dock` renders a full-width frosted-glass `<nav>` containing only a vertical divider `|` on the left and a disabled `Undo` button floating in empty space (`docs/qa/replay-dock.jpg`).
  2. `g.fast` is NOT reset, so the replay starts in 2× speed with a glowing orange `"Normal speed"` CTA (`midReplayFastLabel: 'Normal speed'`).
  3. `seaLevel(0.15)` is not reset (unlike `retry`/`buildAgain`) and `watchAgain` calls `focus(0)` instead of `resetView()`, keeping the camera parked wherever the end-of-run zoom left it.
- **Evidence (Observed — Browser):** `docs/qa/replay-dock.jpg` + Pass 2A/Pass 3 logs (`navButtons: [{ text: 'Undo', disabled: true }]`, `midReplayFastLabel: 'Normal speed'`).
- **Suspected cause:** `src/client/ui/Dock.tsx:225-268` unconditionally renders `<nav>` + divider + `Undo` even when `tools.length === 0`; `src/client/toy.tsx:652-661` omits `g.fast = false`, `seaLevel(0.15)`, and `beachRef.current?.resetView()`.
- **Suggested fix:** In `Dock.tsx`, omit `<nav>` when `tools.length === 0` (and hide divider+`Undo` when `onUndo` is omitted or in tide phase). In `watchAgain()`, set `g.fast = false`, call `seaLevel(0.15)`, and call `beachRef.current?.resetView()`.

---

<a id="qa-006"></a>
### QA-006 — `TAP_MS = 450` silently drops `Bucket` and `Pip` taps on slow frames or deliberate touches

- **Severity:** `P1`
- **Area:** Input Handling / Low-End Devices
- **Viewport/device:** `390×844` under software WebGL (`1–2 fps`) — also affects slow phones and players who hold a finger `> 0.45 s` before releasing
- **Steps to reproduce:**
  1. Select `Bucket` or `Pip`.
  2. Tap the beach when frame time is `>= 450 ms` (e.g., mid-range/low-end phone under load or CPU throttle) OR press and hold stationary (`0 px` movement) for `500 ms`, then release.
- **Expected:** A stationary tap (`!press.moved`) always triggers `Bucket` or `Pip` regardless of frame latency or a brief 0.5 s pause before lifting.
- **Actual:** `performance.now() - press.at < TAP_MS` (`450 ms`) evaluates to `false`, silently swallowing the tap with zero feedback. Under 1–2 fps SwiftShader, 10 of 12 bucket taps and 4 of 4 bare-beach Pip taps were dropped (`placedAtY: -1`), whereas reducing frame time below 450 ms (1× DPR) made the exact same coordinates succeed on the first try (`placedY: 450`).
- **Evidence (Observed — Browser):** Pass 2A Undo test (`after12Buckets`: only 2 of 12 registered), Pass 2B (`placedAtY: -1`), Pass 3 (`placedY: 450` at 4–5 fps).
- **Suspected cause:** `src/client/toy.tsx:323,354-358` rejects taps with `performance.now() - press.at >= 450` even though neither `Bucket` nor `Pip` has a long-press gesture.
- **Suggested fix:** Remove the `TAP_MS` timeout (or raise it to `1500+ ms`) and rely on `!press.moved` (movement `< TAP_SLOP`) plus `press.fingers === 0` to distinguish taps from camera orbits.

---

<a id="qa-007"></a>
### QA-007 — Hard `100 ms` frame-delta cap makes the 30 s tide run in slow motion below 10 fps

- **Severity:** `P1`
- **Area:** Performance / Real-Time Simulation Loop
- **Viewport/device:** `320×568` & `390×844` under SwiftShader + CDP `4×` / `6×` CPU throttling
- **Steps to reproduce:**
  1. Open `/toy.html?debug`, build a small castle, and start the tide.
  2. Throttle CPU (`4×` or `6×`) or run on a device where WebGL drops below 10 fps.
  3. Measure simulated seconds elapsed over `3.0 s` of wall-clock time.
- **Expected:** Either the 30-second tide stays close to real time (e.g., adaptive quality drops further so fps stays `>= 15–30`, or sim catches up smoothly up to a reasonable ceiling), or the player isn't stuck in a 2.5-minute tide.
- **Actual:** Because `dt` is clamped to `100 ms` per rendered frame, every frame below `10 fps` permanently loses wall-clock time:
  - `1×` SwiftShader (`2 fps`): `0.6 s` sim in `3041 ms` wall (`9 ticks/s`, **0.20× real-time**).
  - `4×` CPU throttle (`1 fps`): `0.5 s` sim in `3259 ms` wall (`7 ticks/s`, **0.15× real-time**).
  - `6×` CPU throttle (`2 fps`): `0.8 s` sim in `3166 ms` wall (`15 ticks/s`, **0.25× real-time**).
  - Even with `Fast-forward` (`2×`) active in `docs/qa/result-zoom.jpg`, `2 fps` yielded only `24 ticks/s` (**0.4× real-time**).
- **Evidence (Observed — Browser):** Pass 4 CPU throttle logs + `docs/qa/result-zoom.jpg` (`2 fps · 24 ticks/s`), `docs/qa/vp-844x390-tide.jpg` (`1 fps · 7 ticks/s`).
- **Suspected cause:** `src/client/toy.tsx:471` (`const dt = Math.min(now - last, 100);`) combined with expensive per-frame `computeVertexNormals()` on two 84×64 grids (`scene.ts:611-612`) and `MIN_RATIO = 0.75` (`scene.ts:458`).
- **Suggested fix:** Lower `MIN_RATIO` to `0.5` (and disable shadows below 25 fps) so low-end phones keep `>= 20 fps`, and raise the sim catch-up clamp slightly (e.g., `200 ms`, while still pausing cleanly on `visibilitychange`) so 5–10 fps devices stay closer to real time.

---

<a id="qa-008"></a>
### QA-008 — `[&>*]:pointer-events-auto` overrides `pointer-events-none`, creating dead touch zones in HUD and Dock

- **Severity:** `P1`
- **Area:** Input Hit-Testing / Camera Orbit
- **Viewport/device:** `390×844` (all viewports inside the `max-w-md` column)
- **Steps to reproduce:**
  1. Open `/toy.html` at `390×844`.
  2. Try tapping or dragging to orbit in the empty sky between the Sand pill and Mute button (`x=275, y=41`), or on the empty sand to the left/right of the hint pill (`x=25, y=661` or `x=365, y=661`).
- **Expected:** Transparent gaps around floating pills pass pointer events straight through to the 3D canvas underneath.
- **Actual:** `document.elementFromPoint` hits `<div class="min-w-0 flex-1">` in `Hud` and the outer `<div class="pointer-events-none ...">` in `Dock` — both with computed `pointer-events: auto` — swallowing taps and camera drags across the full top strip and bottom Dock area.
- **Evidence (Observed — Browser):** Pass 2B `DEAD ZONES (HUD & DOCK)`:
  - `hud-empty-middle (275, 41)` → `DIV`, `pe: "auto"`, `cls: "min-w-0 flex-1"`
  - `dock-left-of-hint (25, 661)` → `DIV`, `pe: "auto"`, `cls: "pointer-events-none flex w-full ..."`
  - `dock-right-of-hint (365, 661)` → `DIV`, `pe: "auto"`, `cls: "pointer-events-none flex w-full ..."`
- **Suspected cause:** `src/client/toy.tsx:715` and `src/client/toy.tsx:738` put `[&>*]:pointer-events-auto` on the wrapper divs, which directly overrides `Hud.tsx:186` (`pointer-events-none`) and `Dock.tsx:210` (`pointer-events-none`).
- **Suggested fix:** Remove `[&>*]:pointer-events-auto` from both wrappers in `toy.tsx:715,738`; `Hud`, `Dock`, and `ResultSheet` already put `pointer-events-auto` selectively on their interactive pills/cards.

---

<a id="qa-009"></a>
### QA-009 — Digging on the sea slope drives `w.ground` negative, causing phantom sand & Build/Tide mismatch

- **Severity:** `P1`
- **Area:** Simulation / Dig Tool
- **Viewport/device:** Headless Node v24.18.0 (also reachable by dragging `Dig` into shallow water in browser)
- **Steps to reproduce:**
  1. Create a fresh beach (`createBeach(SAMPLE_CONDITIONS.startLevel)`).
  2. Apply `dig` along the sea slope (`x = 60..83, z = 32`).
  3. Inspect `w.ground` and call `createRun(buildOf(w), SAMPLE_CONDITIONS)`.
- **Expected:** `w.ground[i]` never goes below `0`, and `createRun` starts with the exact same seabed and remaining sand budget (`30,000`) as the build phase.
- **Actual:** For `x >= 74`, `groundAt(x) < DIG_FLOOR (24)`, so `groundAt(x) - DIG_FLOOR` is negative (`-1` at `x=75` down to `-24` at `x=83`). `dig` writes negative heights into `w.ground`. When `createRun` clamps `Math.max(0, build.ground[i])`, the seabed silently rises and `run.budget` shrinks from `30,000` to `29,886` (`114`-unit mismatch).
- **Evidence (Verified — Headless Sim):** `qa-sim.mjs` output: `minGround = -1` at `x=75` (down to `-24` at `x=83`); digging `x=60..83` gave `build sandSpent = 0` vs `run.budget = 29886`.
- **Suspected cause:** `src/shared/sim/tools.ts:92` computes `const floor = groundAt(x) - DIG_FLOOR;` without clamping to `0`, while `src/shared/sim/run.ts:68` clamps `Math.max(0, build.ground[i])`.
- **Suggested fix:** Clamp `const floor = Math.max(0, groundAt(x) - DIG_FLOOR);` in `src/shared/sim/tools.ts:92`.

---

<a id="qa-010"></a>
### QA-010 — Auto-placing Pip on `BRING THE TIDE` can put Pip at `(0, 0)` or fail into an instant `0.0 s` loss

- **Severity:** `P1`
- **Area:** Auto-Pip Placement (`bringTide`)
- **Viewport/device:** Headless sim + all viewports
- **Steps to reproduce:**
  1. Start a fresh beach without manually tapping `Pip`.
  2. **Case A:** Pour sand only into the shallow sea (`x = 55..65`, height `<= 8 * UNIT`) so `built === true`, then tap `BRING THE TIDE`.
  3. **Case B:** Pour a narrow steep spike in the sea (`x = 75`) taller than `8 * UNIT` with no flat dry neighbours within `FLAG_SNAP = 5`, then tap `BRING THE TIDE`.
- **Expected:** Pip always lands on a valid, visible spot on the player's sand (or the button refuses to start / warns the player if no dry flat spot exists).
- **Actual:**
  - **Case A:** No sand cell is within `max - 2*UNIT` of `max = 8*UNIT`, so the fallback loop starts at `best = 0` and stays at `0`, teleporting Pip to the far back-left corner `(0, 0)`.
  - **Case B:** `plantFlag` returns `false`, leaving `g.world.flag = -1`. On tick 0, `flagFailed` returns `true`, triggering an instant `0.0 s` loss with Pip completely invisible.
- **Evidence (Verified — Headless Sim + Code):** `qa-sim.mjs`: `auto_flag_underwater_pour: best=(0,0), flag=0`; traced at `src/client/toy.tsx:621-643` and `src/shared/sim/run.ts:91`.
- **Suspected cause:** `src/client/toy.tsx:637-642` iterates `top(g.world, i) > top(g.world, best)` starting at `best = 0` (biased to `(0, 0)` on ties) and never checks the boolean return value of `plantFlag`.
- **Suggested fix:** When auto-placing, fall back to the center of the dry beach `(20, 32)` if no sand cell succeeds, and guarantee `g.world.flag >= 0` before calling `createRun`.

---

<a id="qa-011"></a>
### QA-011 — Unsorted or negative-tick defence actions silently corrupt `runTide` results

- **Severity:** `P1`
- **Area:** Simulation / Server Replay Determinism
- **Viewport/device:** Headless Node v24.18.0
- **Steps to reproduce:**
  1. Build a castle and run `runTide(build, C, [{ tick: -5, ... }, { tick: 100, tool: 'bucket', x: 35, z: 32 }, { tick: 10, tool: 'bucket', x: 38, z: 32 }, { tick: 100, ... }])`.
  2. Compare against the same actions sorted by `tick` (excluding `tick: -5`).
- **Expected:** Either `createRun` validates/sorts defence actions by `tick` and rejects `tick < 0 || tick >= TIDE_TICKS`, or throws on invalid input so server replays cannot silently drop or mis-time actions.
- **Actual:** `advance()` stops scanning at `tick: 100` (`a.tick > r.ticks`) and skips `tick: 10` until tick 100 arrives, where `if (a.tick === r.ticks)` silently drops it! Result diverged: `unsorted: 1353 ticks` vs `sorted: 1399 ticks`.
- **Evidence (Verified — Headless Sim):** `qa-sim-extra.mjs`: `Out-of-order defences: { unsorted: { ticks: 1353 }, sorted: { ticks: 1399 }, identical: false }`.
- **Suspected cause:** `src/shared/sim/run.ts:122-128` assumes `actions` is already sorted ascending and drops stale ticks without warning or sorting in `createRun`.
- **Suggested fix:** In `createRun`, validate `actions` are sorted (or sort a copy when not live-mutated) and ignore/reject actions with `tick < 0` or `tick >= TIDE_TICKS`.

---

<a id="qa-012"></a>
### QA-012 — `readyCtx()` ignores `isHidden()`, queueing sounds into a suspended `AudioContext`

- **Severity:** `P1`
- **Area:** Audio / Tab Visibility Lifecycle
- **Viewport/device:** `320×568` Chromium (`/audio-test.html` + `toy.tsx`)
- **Steps to reproduce:**
  1. Unlock audio via any tap.
  2. Switch tabs (`document.visibilityState === 'hidden'`, firing `visibilitychange`). `syncState()` suspends `AudioContext`.
  3. Trigger any sound effect (`pat()`, `wave()`, `crumble()`, `pipNervous()` — e.g., if a late rAF or timer fires while hidden).
  4. Return to the tab (`visibilityState === 'visible'`).
- **Expected:** Sound functions are no-ops while the tab is hidden (`readyCtx()` returns `null`).
- **Actual:** `readyCtx()` returns the suspended `AudioContext`, so `pat()` schedules oscillators and noise buffers at the frozen `ac.currentTime`. On tab return, `ctx.resume()` plays every queued sound simultaneously in a burst.
- **Evidence (Observed — Browser):** Pass 4 `HIDDEN-TAB AUDIO QUEUE TEST`: `btn: 'Pat'`, `before: { osc: 31, buf: 47, states: ['suspended'] }`, `after: { osc: 32, buf: 48, states: ['suspended'] }`, `queuedWhileHidden: { osc: 1, buf: 1 }`.
- **Suspected cause:** `src/client/audio.ts:201-205` checks `!unlocked || muted || !ctx || ctx.state === 'closed'` but omits `isHidden()`.
- **Suggested fix:** Add `|| isHidden()` to the early return in `readyCtx()` (`src/client/audio.ts:202`).

---

<a id="qa-013"></a>
### QA-013 — Holding `Pour` or `Dig` during `Fast-forward` (`2×`) applies at half speed per sim-second

- **Severity:** `P1`
- **Area:** Tide Defence / Fast-Forward
- **Viewport/device:** All viewports (Code-inferred)
- **Steps to reproduce:**
  1. Start the tide and enable `Fast-forward` (`2×`).
  2. Hold `Pour` or `Dig` on the beach to patch a wall or dig a trench.
- **Expected:** Pouring and digging apply at the same rate per simulated second (once per sim tick) regardless of `1×` vs `2×` playback speed, so `Fast-forward` never penalizes defending players.
- **Actual:** `toy.tsx` pushes 1 action per `while (acc >= 1000 / TPS)` iteration, then runs `for (let s = g.fast ? 2 : 1; s > 0 && !r.over; s--) advance(r)`. Thus only every even tick receives a `pour`/`dig` action — 50% slower relative to incoming waves.
- **Evidence (Code-inferred):** Direct inspection of `src/client/toy.tsx:497-504` (`g.actions.push` sits outside the `for (let s = g.fast ? 2 : 1; ...)` loop).
- **Suspected cause:** `src/client/toy.tsx:498-503`.
- **Suggested fix:** Move the `if (holding)` block inside the `for (let s = ...)` loop right before `advance(r)` so held tools log 1 action per simulated tick.

---

<a id="qa-014"></a>
### QA-014 — Ocean `farGeo` clips through `oceanGeo` wave troughs and shows hard grid seams when zoomed out

- **Severity:** `P2`
- **Area:** 3D Visuals / Water Shader
- **Viewport/device:** `1440×900` (especially zoomed out), also visible on right edge at default desktop zoom
- **Steps to reproduce:**
  1. Open `/toy.html` at `1440×900`.
  2. Look at the far-right shoreline and the horizon, then scroll wheel out to max zoom.
- **Expected:** Seamless ocean surface from the shoreline waves out to the horizon without popping patches or hard square edges.
- **Actual:**
  1. When zoomed out, the coarse `farGeo` plane (`y = -0.4`) pokes cleanly through the troughs of `oceanGeo`'s Gerstner waves, creating flat grey-teal blotches across the ocean (`docs/qa/camera-zoom-out.jpg`).
  2. The `900×900` `oceanGeo` patch terminates in a stark rectangular line against the smoother `farGeo` skirt (`docs/qa/vp-1440x900-build.jpg`, `docs/qa/camera-zoom-out.jpg`).
  3. On the right edge of the shoreline, a sharp raised blue ridge/step marks the Z-boundary where the `84×64` `waterGeo` sim mesh ends (`docs/qa/vp-1440x900-build.jpg`).
- **Evidence (Observed — Browser):** `docs/qa/camera-zoom-out.jpg`, `docs/qa/vp-1440x900-build.jpg`.
- **Suspected cause:** `src/client/three/scene.ts:340-361` places `farGeo` at `-0.4` using the same Gerstner shader (`ocean.material`) at a much coarser `64×64` vertex resolution than `oceanGeo` (`180×180`), so their wave heights diverge and intersect.
- **Suggested fix:** Taper Gerstner wave amplitude to `0` near the outer edges of `oceanGeo` (smooth radial fade) and give `farGeo` a flat (non-displaced) matching sea material or place `farGeo` only outside `oceanGeo`'s footprint (ring/hole geometry).

---

<a id="qa-015"></a>
### QA-015 — Mobile `ResultSheet` floats 12 px above the bottom edge with flat square bottom corners

- **Severity:** `P2`
- **Area:** UI Polish / Mobile Layout
- **Viewport/device:** `390×844` (portrait phones `< 640 px`)
- **Steps to reproduce:**
  1. Finish any run on `390×844` portrait phone.
  2. Look at the bottom edge of the `ResultSheet` card.
- **Expected:** Either the bottom-attached sheet sits flush against the bottom edge of the viewport (`bottom-0`, no bottom padding) OR it has full `rounded-[28px]` corners all around when floating.
- **Actual:** `ResultSheet` uses `rounded-t-[28px]` (square bottom corners) expecting to touch the bottom edge, while `toy.tsx:738` wraps it in `p-3`, leaving a 12 px strip of sand visibly peeking under its sharp flat bottom corners.
- **Evidence (Observed — Browser):** `docs/qa/result-fail.jpg`, `docs/qa/result-fail-after-orbit.jpg`.
- **Suspected cause:** `src/client/toy.tsx:738` (`p-3`) conflicts with `src/client/ui/ResultSheet.tsx:175` (`rounded-t-[28px] ... sm:rounded-[28px]`).
- **Suggested fix:** Use `rounded-[28px] border` on all viewports in `ResultSheet.tsx:175` (matching the floating glass aesthetic of `Dock`), or remove `pb-3` on `toy.tsx:738` when rendering `ResultSheet`.

---

<a id="qa-016"></a>
### QA-016 — `Pip` tool button displays a Flag icon instead of Pip

- **Severity:** `P2`
- **Area:** UI / Iconography
- **Viewport/device:** All viewports
- **Steps to reproduce:**
  1. Open `/toy.html` in Build phase and inspect the 4th tool button in the bottom Dock.
- **Expected:** A cute helmet/knight silhouette icon matching the `"Pip"` label and the 3D knight character that appears on the castle.
- **Actual:** The button displays a triangular pennant flag SVG (`FlagIcon`) labeled `"Pip"`, left over from when the game used a flag.
- **Evidence (Observed — Browser):** `docs/qa/vp-390x844-build.jpg`, `docs/qa/build-castle.jpg`.
- **Suspected cause:** `src/client/toy.tsx:130` (`{ id: 'flag', label: 'Pip' }`) paired with `src/client/ui/Dock.tsx:143-173` (renders a flag SVG for `id === 'flag'`).
- **Suggested fix:** Replace the `flag` SVG in `Dock.tsx:143-173` with a simple bucket-helmet + plume icon representing Pip.

---

<a id="qa-017"></a>
### QA-017 — Hints contradict game state and fail quips mention a moat when none was dug

- **Severity:** `P2`
- **Area:** UX Copy / Contextual Feedback
- **Viewport/device:** All viewports
- **Steps to reproduce:**
  1. In Build, pour a low mound (`y < 10.72` — no glowing high-tide line is visible) OR drain sand to `0%` without placing Pip. Observe the hint.
  2. Place Pip at `0%` sand left. Observe the hint.
  3. Start Tide with `0%` sand left. Observe the hint.
  4. Never use `Dig` during a run; fail at a tick where `ticks % 4 === 2`. Observe the `ResultSheet` line.
- **Expected:** Hints reflect actual state (e.g., tell the player when sand is empty, prompt placing Pip once a tower exists, and only mention a moat if the player actually dug one).
- **Actual:**
  - `hintFor` stays stuck on `"The glowing line is high tide. Build above it"` even after building a 3× taller tower (`docs/qa/build-castle.jpg`) or when sand is `0%` — and shows the line even when no glowing line exists on screen (`maxLevel = 11*UNIT` only draws on sand above `y = 10.72`, whereas the flat beach is `y = 8.0`).
  - Once Pip is placed at `0%` sand, it says `"Save some sand to defend, then go!"`.
  - During Tide at `0%` sand, it still says `"Defend! Tap walls to patch them"` (and `"Rogue wave! Patch the front wall!"`).
  - `FAIL_LINES[ui.ticks % 4]` prints `"Your moat was more of a suggestion."` even when the player never dug a single cell.
- **Evidence (Observed — Browser + Code):** `docs/qa/build-castle.jpg` (`38%`, tall tower, hint still says `"The glowing line is high tide. Build above it"`), `src/client/toy.tsx:120-125,191-201,746`.
- **Suspected cause:** `src/client/toy.tsx:191-201` ignores `ui.sand` and castle height; `toy.tsx:746` indexes `FAIL_LINES` blindly by `ticks % 4`.
- **Suggested fix:** Gate sand-dependent hints on `ui.sand > 0.02`, advance the build hint to `"Tap Pip to place your knight on top"` once any cell exceeds `C.maxLevel`, and track a `dug` boolean (or pick fail lines based on `ticks` / actual build traits).

---

<a id="qa-018"></a>
### QA-018 — Effect-closure state (`lastHard`, `lastWave`, `cheerUntil`, `lastMood`) is not reset between runs

- **Severity:** `P2`
- **Area:** State Management / Audio & FX
- **Viewport/device:** All viewports (Code-inferred)
- **Steps to reproduce:**
  1. Complete a run where walls had high packed `hard` sand (`lastHard[i] > 0`) and `lastWave` reached wave `11`.
  2. Tap `New beach` (or `Tweak & retry` / `Watch again`) and start a new tide.
- **Expected:** Each new tide run starts with clean erosion/wave/mood tracking.
- **Actual:** `lastHard` (`Int32Array(N)`), `lastWave`, `nearThisWave`, `cheerUntil`, and `lastMood` live inside `useEffect` and are never reset when `game.current` changes. On tick 6 of the next run, stale `lastHard` values from the previous beach exceed the new run's `w.hard`, triggering false `crumble()` + `splash()` + `fx.shake()` bursts; stale `lastWave` can trigger an immediate spurious cheer on tick 0.
- **Evidence (Code-inferred):** `src/client/toy.tsx:372-393,414-447,652-682`.
- **Suspected cause:** Closure variables in `useEffect` are decoupled from `game.current` lifecycle transitions.
- **Suggested fix:** Store `lastHard`, `lastWave`, `nearThisWave`, `cheerUntil`, and `lastMood` on a resettable ref (or reset them whenever `g.run` identity changes in `frame()`).

---

<a id="qa-019"></a>
### QA-019 — Disabled `Undo` wastes Tide dock space while `Fast-forward` steals primary CTA visual weight

- **Severity:** `P2`
- **Area:** UI Hierarchy / Tide Dock
- **Viewport/device:** All viewports
- **Steps to reproduce:**
  1. Build a castle and tap `BRING THE TIDE`.
  2. Look at the bottom Dock during Tide phase.
- **Expected:** Only usable defence tools (`Bucket`, `Pour`, `Dig`) appear in the dock, and `Fast-forward` is styled as a subtle secondary speed pill (`1× / 2×`) rather than the pulsing primary CTA.
- **Actual:** A permanently disabled `Undo` button + divider occupy ~25% of the tool bar, and `Fast-forward` renders as a massive pulsing orange pill (`tp-cta-pulse`), drawing the player's eye and thumb away from actively defending the castle.
- **Evidence (Observed — Browser):** `docs/qa/tide-live.jpg`, `docs/qa/vp-844x390-tide.jpg`.
- **Suspected cause:** `src/client/toy.tsx:774-784` passes `canUndo={false}` and `primary={fastButton}` into `Dock`; `Dock.tsx:251-280` always renders `Undo` and applies `tp-cta-pulse` to any enabled `primary` button.
- **Suggested fix:** Make `onUndo` optional in `DockProps` (omit divider + `Undo` when `undefined`), and add a `variant?: 'cta' | 'secondary'` prop on `primary` (or move `2×` speed into a small pill in the top HUD).

---

<a id="qa-020"></a>
### QA-020 — `ctx.suspend()` hard-cuts sea ambience fade, and hidden `pourStop()` desyncs `toy.tsx`'s `pouring` flag

- **Severity:** `P2`
- **Area:** Audio / Lifecycle Polish
- **Viewport/device:** All viewports (Code-inferred)
- **Steps to reproduce:**
  1. Unlock audio so sea ambience is playing, then tap Mute (or hide tab).
  2. Alternatively, hold `Pour` on the beach, background the browser tab (`visibilitychange`), then return while still holding.
- **Expected:** Sea ambience fades out smoothly over `0.5 s` without clicking, and `pourStart()` resumes cleanly if the player returns while holding.
- **Actual:**
  1. `syncState()` calls `stopSeaNodes()` (which schedules a `0.5 s` linear ramp to `0`) and immediately calls `ctx.suspend()` on the next line — hard-cutting playback instead of ramping, and leaving the old source unstopped until the next `resume()`.
  2. `audio.ts:300` calls `pourStop()` on `visibilitychange`, clearing `activePour`, while `toy.tsx:395`'s local `pouring` boolean remains `true` — so `pourNow !== pouring` never triggers `pourStart()` again until the user releases and re-presses.
- **Evidence (Code-inferred):** `src/client/audio.ts:82-98,186-192,299-302` and `src/client/toy.tsx:395,481-486`.
- **Suspected cause:** Immediate `ctx.suspend()` in `syncState()` and duplicated pour-active state across `toy.tsx` and `audio.ts`.
- **Suggested fix:** Delay `ctx.suspend()` by `SEA_FADE_S` (cancelling the timer if unmuted/visible again), and clear `pointer.down = false` on `document` `visibilitychange` in `toy.tsx`.

---

<a id="qa-021"></a>
### QA-021 — `?debug` overlay leaks a duplicate StrictMode `<div>`, crowds HUD on `360×740`, and shows negative `ticks/s`

- **Severity:** `P2`
- **Area:** Dev/QA Diagnostics (`?debug`)
- **Viewport/device:** `360×740` (and all viewports in React StrictMode dev builds)
- **Steps to reproduce:**
  1. Open `/toy.html?debug` at `360×740`.
  2. Inspect the top-left corner and then tap `BRING THE TIDE`.
- **Expected:** Single cleanly positioned debug badge that cleans up on unmount and resets its tick baseline on phase changes.
- **Actual:** `debugEl` is appended to `document.body` and never removed in `useEffect` cleanup — React `<StrictMode>` leaves a second orphaned dark sliver peeking out at the top-left corner of the badge (`docs/qa/vp-360x740-build.jpg`), the badge crowds the top edge of the sand pill on `360×740`, and switching from `buildTick` (e.g. `500`) to `run.ticks` (`0`) makes `(t - debugTicks)` briefly negative.
- **Evidence (Observed — Browser + Code):** `docs/qa/vp-360x740-build.jpg` (visible dark sliver at top-left of `23 fps · 64 ticks/s` touching HUD pill shadow) + `src/client/toy.tsx:450-469,594-601`.
- **Suspected cause:** Missing `debugEl?.remove()` in `useEffect` cleanup and unguarded delta `t - debugTicks`.
- **Suggested fix:** Call `debugEl?.remove()` in `useEffect` cleanup, clamp `Math.max(0, t - debugTicks)`, and position `debugEl` at `bottom: 6px; left: 6px` or `top: 2px; right: 60px`.

---

<a id="qa-022"></a>
### QA-022 — `scene.ts` `dispose()` leaks GPU resources, `resize()` lacks a `0`-size guard, and `project()` projects behind-camera points

- **Severity:** `P2`
- **Area:** 3D Renderer & Overlay FX
- **Viewport/device:** All viewports (Code-inferred)
- **Steps to reproduce:**
  1. Mount and unmount `<Toy />` repeatedly (e.g., StrictMode or navigation within Devvit), resize container to `0×0` (collapsed iframe), or orbit camera so an eroding wall cell passes behind the camera plane.
- **Expected:** All Three.js geometries, materials, and textures are disposed on unmount; `resize()` returns early when `w === 0 || h === 0`; behind-camera points (`tmp.z > 1`) do not emit inverted 2D particles.
- **Actual:**
  - `dispose()` (`scene.ts:768-773`) disposes only `controls`, `envTarget`, `pmrem`, and `renderer` — leaving `sandGeo`, `waterGeo`, `oceanGeo`, `farGeo`, `landGeo`, `sandMap`, `sandNormal`, `waterNormal`, sky texture, and knight/bucket geometries/materials undisposed.
  - `resize()` (`scene.ts:468-481`) divides `w / h` without guarding `w === 0 || h === 0`, setting `camera.aspect` to `NaN`/`Infinity`.
  - `project()` (`scene.ts:696-702`) returns inverted coordinates when `tmp.z > 1`, so `puffAt()` spawns phantom particles on the opposite side of the screen if an eroding cell is behind the camera.
- **Evidence (Code-inferred):** `src/client/three/scene.ts:468-481,696-702,768-773`.
- **Suspected cause:** Missing disposal list, zero-dimension guard, and frustum `z` check.
- **Suggested fix:** Guard `if (w === 0 || h === 0) return;` in `resize()`, traverse `scene` to dispose geometries/materials/textures in `dispose()`, and skip `fx.puff` when projected `z > 1`.

---

<a id="qa-023"></a>
### QA-023 — `/knight-test.html` emits a Three.js 0.187 deprecation warning

- **Severity:** `P2`
- **Area:** Test Harness / Console Cleanliness
- **Viewport/device:** `390×844` Chromium
- **Steps to reproduce:**
  1. Open `/knight-test.html` and check the browser console.
- **Expected:** Zero console warnings across all test pages.
- **Actual:** Console logs: `THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`
- **Evidence (Observed — Browser):** Captured via CDP `Runtime.consoleAPICalled` (`type: "warning"`) on `/knight-test.html`; zero errors/warnings on `/toy.html`, `/audio-test.html`, `/fx-test.html`, and `/ui-test.html`.
- **Suspected cause:** `src/client/knight-test.ts:13` sets `renderer.shadowMap.type = THREE.PCFSoftShadowMap;`.
- **Suggested fix:** Change line 13 to `THREE.PCFShadowMap` (matching `src/client/three/scene.ts`).

---

<a id="qa-024"></a>
### QA-024 — Planting Pip on a steep slope or water fails silently with zero feedback

- **Severity:** `UX improvement`
- **Area:** Build Tools / Pip Placement
- **Viewport/device:** `390×844` (all viewports)
- **Steps to reproduce:**
  1. Build a tall stacked tower or poured ridge.
  2. Select `Pip` and tap the sloped side of the mound (`docs/qa/build-castle.jpg`) or anywhere in the water.
- **Expected:** Either Pip snaps cleanly to the nearest flat top of that tower, or a brief shake + soft "nope" blip + micro-hint (`"Tap a flat dry spot for Pip"`) explains why Pip didn't move.
- **Actual:** Nothing happens — no sound, no animation, no hint — making the `Pip` tool feel unresponsive or broken when a finger lands slightly off the flat crown of a tower.
- **Evidence (Observed — Browser):** In Pass 2A (`docs/qa/build-castle.jpg`), selecting `Pip` and tapping `(195, 505)` on the foreground sand ridge produced no Pip and no feedback; tapping water `(195, 220)` also gave zero feedback.
- **Suspected cause:** `src/client/toy.tsx:283-290` only triggers audio/hop when `plantFlag()` returns `true` and does nothing on `false`.
- **Suggested fix:** Increase `FLAG_SNAP` slightly (or prefer the highest flat cell along the ray hit's tower) and trigger a subtle wobble sound + transient hint `"Needs a flat dry spot"` when `plantFlag` returns `false`.

---

<a id="qa-025"></a>
### QA-025 — First 5 seconds: empty beach does not communicate the goal ("keep Pip dry for 30 s") or high-tide height

- **Severity:** `UX improvement`
- **Area:** Onboarding / First-Time Player Experience
- **Viewport/device:** All viewports
- **Steps to reproduce:**
  1. Load `/toy.html` fresh as a first-time player (`docs/qa/vp-390x844-build.jpg`).
  2. Ask: What am I protecting? How long must it last? Where will the tide reach?
- **Expected:** Within 5 seconds, the player sees Pip (the adorable hero!), understands the goal ("Keep Pip dry for 30 s"), and sees a visual cue of how high the tide will climb.
- **Actual:** The opening screen is a bare beige slope with no Pip, no visible high-tide line (because `uMark = 11.0` sits 3 units in mid-air above the `y = 8.0` flat beach until a tower is built!), and a generic hint `"Tap the sand to build a tower"`. Players only discover Pip exists if they press `BRING THE TIDE` or wonder what the flag-icon `"Pip"` button does.
- **Evidence (Observed — Browser):** `docs/qa/vp-390x844-build.jpg`, `docs/qa/vp-1440x900-build.jpg`.
- **Suspected cause:** `freshGame()` starts with `flag = -1` (Pip hidden) and `uMark` only renders on sand geometry above `y = 10.72`.
- **Suggested fix:** Start every beach with Pip already standing excitedly in the center of the dry sand (or hopping onto the first tower you drop!), add a brief subtitle `"Keep Pip dry for 30 s"`, and place a small wooden tide-gauge post in the surf marking the high-tide height even before the first bucket is dropped.

---

<a id="qa-026"></a>
### QA-026 — `ResultSheet` grab handle is non-interactive, and `Watch again` has no exit/skip button

- **Severity:** `UX improvement`
- **Area:** Result & Replay Controls
- **Viewport/device:** All viewports (most acute on `844×390` landscape)
- **Steps to reproduce:**
  1. Finish a run and try dragging/tapping the top pill grab-handle on `ResultSheet` to peek at Pip and your ruined castle (`docs/qa/vp-844x390-result.jpg`).
  2. Tap `Watch again` and try to return to `ResultSheet` or `Tweak & retry` before the full 30 s replay finishes (`docs/qa/replay-dock.jpg`).
- **Expected:** Tapping/dragging the sheet handle minimizes the card so you can admire/orbit the ruins; replays offer a `Skip` / `Done` button alongside `2×`.
- **Actual:** The grab handle is purely decorative (`aria-hidden="true"`), and once `Watch again` starts you are locked in until the replay finishes.
- **Evidence (Observed — Browser):** `docs/qa/vp-844x390-result.jpg`, `docs/qa/replay-dock.jpg`, `src/client/ui/ResultSheet.tsx:182-185`.
- **Suspected cause:** Decorative handle div with no toggle state; `toy.tsx:774-784` offers only `fastButton` during `ui.replay`.
- **Suggested fix:** Make the sheet handle toggle a compact collapsed bar (preserving orbit view of Pip), and show a secondary `"Back to result"` / `"Skip"` button during `ui.replay`.

---

## 4. Test Matrix Summary & Measured Telemetry

| Matrix Area | Status | Key Measurements & Observations |
| --- | --- | --- |
| **1. Viewports** (`360×740`, `390×844`, `844×390`, `768×1024`, `1440×900`) | Tested | Zero buttons `< 44 px` and zero clipped buttons on Build across all 5 viewports (`smallButtons: []`, `clippedButtons: []`). **Failed** on `844×390` Tide/Result occlusion (`QA-002`) and mobile `ResultSheet` bottom gap (`QA-015`). |
| **2. Tools (Build & Tide)** | Tested | Bucket stacking, Pour, Dig, Pip, Undo (exact limit **10/12** verified with Dig) work. Found `QA-003`, `QA-004`, `QA-006`, `QA-008`, `QA-013`, `QA-024`. Drag-off-canvas on touch did not stick (`38% → 36% → 36%`). |
| **3. Result Paths & 10-Run Soak** | Tested | Early fail (`7.3 s`, `8.3 s`), Silver (`21.6 s`, `docs/qa/vp-844x390-result.jpg`), and Tideproof survival (`1800 ticks`, headless sim) verified. `Watch again` replayed identically (`8.3 s === 8.3 s` and `7.3 s` across 9/9 soak loops). **Soak metrics (Runs 1–10):** `jsHeapMB` stayed flat `13.01 → 14.80 MB` (peak `15.23 MB`, GC reclaimed cleanly); DOM `Nodes` `69–361` (GC back to `137`); zero JS crashes or stuck states. |
| **4. Camera** | Tested | Orbit with Bucket (`> 10 px` drag) did not place sand (`100% → 100%`, `docs/qa/camera-orbit.jpg`). Zoom-in (`docs/qa/camera-zoom-in.jpg`) does not clip under sand/sea; zoom-out exposes ocean Z-fighting (`QA-014`). Post-result orbit works (`docs/qa/result-fail-after-orbit.jpg`). |
| **5. Audio** | Tested (DOM/API + Code) | First-tap unlock works (`AudioContext`: `[] → ['running']`). Mute toggles cleanly on Build, Tide, and Result screens and persists across reload (`localStorage['tideproof:muted'] = 'true'`). Rapid-fire (10×) + all 17 buttons on `/audio-test.html` threw 0 errors. Found `QA-012` (hidden-tab queueing) and `QA-020`. |
| **6. Lifecycle & Throttling** | Tested | Mid-tide rotation (`390×844 → 844×390`) resized cleanly (`633×292`) without freezing. Reload mid-run recovered cleanly to Build with mute preserved. Hidden tab did not jump timer (`4.1 s → 4.4 s`). CPU throttle `4×`/`6×` proved `QA-007` slow-motion tide (`7–15 ticks/s`). |
| **7. Console Audit** | Tested | **0 errors/warnings** on `/toy.html?debug`, `/audio-test.html`, `/fx-test.html`, `/ui-test.html`. **1 warning** on `/knight-test.html` (`QA-023`: `PCFSoftShadowMap`). |
| **8. Headless Sim Checks** | Tested | Determinism 100% exact across identical seeds/defences. Full 1800-tick `runTide` averaged **`1451.2 ms`** (max `1710.9 ms` over 5 runs — within `<= 3000 ms` server budget, ~50–57% headroom). Found `QA-001` (P0), `QA-009`, `QA-010`, `QA-011`. |
| **9. Copy & UX** | Audited | Pip's wet flop (`docs/qa/result-fail.jpg`), glowing contour tide line (`docs/qa/build-castle.jpg`), and `"1.7 s from Bronze"` pill are genuine charm wins. Found `QA-016`, `QA-017`, `QA-019`, `QA-024`, `QA-025`, `QA-026`. |

---

## 5. Top 10 UX Improvements (Ranked by Impact on "One More Go" & Returning Tomorrow)

1. **Put Pip on the beach from second 0 — and make him hop onto your first tower (`QA-025`):** Pip is by far the single most charming thing in Tideproof (`docs/qa/tide-live.jpg`, `docs/qa/result-fail.jpg`), yet first-time players start on a completely empty beach without seeing him. Showing Pip waving on the dry sand with a 1-line subtitle (`"Keep Pip dry for 30 s"`) instantly establishes emotional stakes and makes players want to protect him.
2. **Show remaining defence sand in the Tide HUD (`QA-003`) + honest empty-bucket feedback (`QA-004`):** Active defence is what turns watching into playing. When players can see `"35% sand left"` ticking down as they frantically patch breaches before the Rogue Wave, every decision feels tense and earned instead of mysterious.
3. **Add a visible high-tide reference before the first bucket (tide-gauge post in the surf) (`QA-025`):** The cyan contour line on towers (`docs/qa/build-castle.jpg`) is awesome once you build tall enough, but before your first tap the empty beach gives zero clue how high `maxLevel` is. A wooden marker post with a glowing water ring at `11 * UNIT` makes height strategy intuitive immediately.
4. **Fix landscape phone layout (`844×390`) (`QA-002`):** Reddit mobile users who rotate their phone get a nearly unplayable `87 px` slit during tide defence. A compact landscape Dock (single row + side-docked result card) turns an instant bounce into a great two-thumb experience.
5. **Demote `Fast-forward` from pulsing orange CTA to a subtle `2×` HUD toggle and remove disabled `Undo` in Tide (`QA-019`):** Right now the brightest, biggest button during live gameplay is `"Fast-forward"`, subtly telling players "skip watching the waves." Making defence tools the visual hero and `2×` a small toggle keeps players engaged in the wave-by-wave drama.
6. **Add a clean "ghost preview" footprint ring under the finger/cursor for Bucket, Pour, Dig, and Pip (`QA-024`):** Right now players guess how big a Bucket tower is and why Pip didn't snap to a sloped wall. A subtle translucent ring on the sand (green/warm when valid, soft red shake when Pip can't stand there) makes building feel tactile like *Tiny Glade*.
7. **Show a concrete "cause of death" & personal-best delta on `ResultSheet` (`QA-017`):** Replacing random quips like `"Your moat was more of a suggestion."` with contextual feedback (`"Wave 7 undercut the east wall — 1.7 s from Bronze!"` + `"New Best! +4.2 s"`) directly tells the player *what* to change when they hit `Tweak & retry`, driving the "one more go" loop.
8. **Make `Tweak & retry` remember an optional Undo step & highlight where the breach happened:** After failing at `21.6 s`, returning to the castle with a fading foam/wet ring showing the exact spot that broke makes tweaking feel like a real engineering puzzle instead of guesswork.
9. **Fix the `Watch again` Dock (`QA-005`) and add a `Skip` / `Share` action (`QA-026`):** `Watch again` is the clip-worthy moment people show friends (watching Pip survive or flop into the surf). Clearing the broken empty Undo bar, starting at `1×` from the wide establishing angle, and letting players skip early makes replays a joy instead of a trap.
10. **Polish the zoomed-out ocean seam (`QA-014`) and give Pip a proper helmet icon (`QA-016`):** Removing the rectangular horizon ocean seam and `farGeo` Z-fighting elevates the golden-hour postcard aesthetic on desktop/tablet Reddit feeds, and replacing the leftover Flag icon with Pip's helmet ties the whole visual identity together.

---

## 6. Could Not Test

- **Perceptual audio quality (loudness, mix balance, timbre, harshness, repetitiveness):** Headless Chromium in this sandbox has no audio output device; WebAudio lifecycle, unlock state, node counts, mute persistence, and hidden-tab queueing were verified via CDP/WebAudio hooks and code inspection, while subjective sound balance requires listening on real phone speakers/earbuds.
- **Real mobile GPU performance, thermal throttling, and touch ergonomics:** Browser tests ran on Chromium's CPU-backed SwiftShader WebGL renderer (`1–7 fps`), not a physical iOS/Android GPU (`Adreno`/`Apple GPU`). Real-device 60 fps verification, battery/thermals, and `navigator.vibrate` haptics could not be tested here.
- **iOS Safari / Android WebView quirks & physical safe-area notches:** `env(safe-area-inset-top/bottom)` values are `0 px` in headless Chromium; notch/Dynamic Island/home-indicator clearances and Safari WebAudio/WebGL quirks need physical iPhone/Android verification.
- **Real multi-touch pinch-to-zoom ergonomics:** CDP touch emulation verified single-finger orbit vs tool drags and desktop wheel zoom, but physical two-finger pinch-zoom + simultaneous camera rotation on touchscreens should be spot-checked on a phone.
- **Devvit Web Reddit host integration & server endpoints:** `/toy.html` runs standalone without the Reddit iFrame wrapper, daily seed (`day.ts`), leaderboard submission, or `showToast`/`navigateTo` Devvit bridges.
- **Live 30-second Tideproof victory UI (`TIDEPROOF!` Gold medal screen in browser):** Tideproof survival (`ticks: 1800, survived: true`) was verified in headless sim (`qa-sim-extra.mjs`), while browser UI runs focused on Bronze/Silver/early-fail paths (`7.3 s`, `8.3 s`, `21.6 s`) due to SwiftShader rendering speed; the Gold `ResultSheet` state was verified via `ResultSheet.tsx` code and `/ui-test.html`.

---

## 7. Fix status (Claude, 2026-11-23)

| ID | Status | Note |
| --- | --- | --- |
| QA-001 | Fixed | integer cells only, NaN budget rejected; regression test |
| QA-002 | Fixed | short landscape: dock and result sheet move to the right, castle stays in view |
| QA-003 | Fixed | sand pill beside the timer during the tide (hidden in replay) |
| QA-004 | Fixed | bucket only drops if the sand left pays for it; "Not enough sand" notice |
| QA-005 | Fixed | replay: no empty tool bar, 1× speed, sea reset, camera reset |
| QA-006 | Fixed | tap window 450 → 1500 ms |
| QA-007 | Fixed | catch-up cap 100 → 250 ms; render scale floor 0.75 → 0.55 |
| QA-008 | Fixed | wrapper `[&>*]:pointer-events-auto` removed |
| QA-009 | Fixed | dig floor clamped at 0; regression test |
| QA-010 | Fixed | `pipSpot`: castle middle → tallest tower → dry beach; tide won't start without a spot |
| QA-011 | Fixed | `runTide` cleans and sorts the log (server path); regression test |
| QA-012 | Fixed | `readyCtx` returns null while hidden |
| QA-013 | Fixed | held tools log once per sim tick, including at 2× |
| QA-014 | Fixed | waves fade flat at the patch edge; flat far sea in three non-overlapping strips |
| QA-015 | Fixed | sheet rounded all round |
| QA-016 | Fixed | Pip helmet icon |
| QA-017 | Fixed | hints follow sand left and castle height; moat line replaced |
| QA-018 | Fixed | erosion/wave/mood state resets when the run changes |
| QA-019 | Fixed | no Undo in the tide; speed is a small secondary pill |
| QA-020 | Partly | held finger released on tab hide; suspend-after-fade not done (minor) |
| QA-021 | Fixed | badge removed on unmount, moved, delta clamped |
| QA-022 | Fixed | dispose traverses the scene; zero-size resize guard; behind-camera projection culled |
| QA-023 | Fixed | PCFShadowMap |
| QA-024 | Fixed | "Pip needs a flat, dry spot" notice + buzz |
| QA-025 | Fixed | Pip on the beach from second 0, hops onto the castle top as it grows; "Keep Pip dry!" hint. Tide-gauge post: not done |
| QA-026 | Partly | "Skip replay" added; collapsible sheet handle not done |
