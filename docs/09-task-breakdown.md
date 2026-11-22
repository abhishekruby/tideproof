# Stage 9 — Task Breakdown & Schedule

Today is **Sun 2026-11-22**. Target submission: **Mon 2026-12-07**. Hard close: Tue 2026-12-08, 6 pm PT (Wed 7:30 am IST).
Each task should be done and tested before the next one starts. ☐ = to do.

## M0 — Foundations (Sun 11-22) ✅ docs and setup
- [x] Stages 1–10 docs
- [x] Scaffold from the official React template, Node 24, build passes
- [x] **YOU:** `npm run login` (done 11-22, logged in as abhishekruby)
- [ ] **YOU:** `npm run dev` once (creates r/tideproof_dev)

## M1 — The toy (Mon 11-23 → Tue 11-24) 🎯 VALIDATION GATE
Goal: a playable build → tide loop **in a local browser page** (no Devvit backend yet).
- [x] T1 `sim/materials.ts`, `grid.ts`, `prng.ts`, the grid allocation
- [x] T2 `sim/step.ts`: dry sand falls and slides; bedrock
- [x] T3 Canvas renderer: ImageData, grain colour noise, pixelated scaling, sky gradient
- [x] T4 Input: Pour brush with a sand budget; Dig; Undo
- [x] T5 Water: falling, spreading, momentum; `tide.ts` rising level plus wave pulses
- [x] T6 Wet sand (from water contact), packed sand (Pat tool), erosion by strength
- [x] T7 Flag: plant, fall if unsupported, end on wet; survival timer
- [x] T8 `run.ts` headless runner + `sim.test.ts` determinism test
- Toy: `npm run toy`, then open `http://<laptop-ip>:<port>/toy.html` on a phone on the same Wi-Fi
- [x] **v3 (11-22, after owner playtests of v1/v2):** 3D height-map beach (three.js, low-poly golden hour), bucket towers, live defence during the tide with a replayable action log, medals, freeze-zoom finish. Sim tests pin determinism, input replay and the skill ladder. Toy bundle ≈ 210 KB gzip.
- [ ] Open from v3 play: sea-edge seam at the far right, sun/sky warmth, phone frame rate (T27 early), server re-sim ≈ 1.5–2 s on a laptop (watch on Devvit)
- [ ] **GATE (Tue evening): 3+ people play on their phones.** Pass = they watch the tide and immediately want another try. Fail = tune it for one day; still failing → switch to Potluck.

## M2 — On Reddit (Wed 11-25 → Fri 11-27)
- [ ] T9 `shared/day.ts`: date seed → conditions (tide name, level, rhythm, rogue wave, item, budget)
- [x] T10 `shared/codec.ts`: build ⇄ RLE, plus a size test (a messy castle ≈ 1.6 KB)
- [ ] T11 Move the toy into `game.html` (expanded); screen state machine Build → Tide → Result
- [ ] T12 `/api/today` and `/api/castle` (validate, **server re-sim**, sorted set, one attempt per day). **Benchmark the re-sim.**
- [ ] T13 Inline `splash.html`: forecast card, status, button (tap-only, tiny bundle)
- [ ] T14 Scheduler: daily post at 00:00 UTC; postData `{day}`; install trigger creates the first post
- [ ] T15 Result card with rank, percentile and a countdown to the next tide

## M3 — Community (Sat 11-28 → Tue 12-01)
- [ ] T16 `/api/beach` + Beach screen with build thumbnails
- [ ] T17 Replay screen (client re-sim from a stored build); "Watch today's champion"
- [ ] T18 Streaks (bitfield) on the splash and result card
- [ ] T19 Champion rollover: flair + a name in the next post
- [ ] T20 Share result (user action comment, opt-in) + "Copy result" fallback
- [ ] T21 Mod menu: create post now, hide castle
- [ ] T22 Contextual onboarding hints (first run only)
- [ ] **Mon 11-30: deploy to the public demo subreddit (< 200 members)** so the beach collects *real* days of history before judging

## M4 — Polish (Wed 12-02 → Fri 12-04)
- [ ] T23 Audio: pour, pat, wave, crumble, end stings; mute; visibility pause
- [ ] T24 Juice: wave screen shake, foam, crumble puffs, flag flutter, Tideproof celebration
- [ ] T25 Copy pass (titles, fail lines, hints) in the brand voice
- [ ] T26 Daily calibration bot: reference castles across 14 future seeds; tune so 20–60% survive
- [ ] T27 Performance on a real mid-range Android; inline Lighthouse > 80
- [ ] T28 Accessibility checklist (`06-ux-design.md` §6.8)
- [ ] T29 Bug bash: 20 full runs on phone + desktop, zero stuck states

## M5 — Ship (Sat 12-05 → Mon 12-07)
- [ ] T30 Seed the beach with honest test-account castles across days (labelled as the dev team)
- [ ] T31 `README.md` for judges: what it is, how to play, features, tech, what was built during the hackathon
- [ ] T32 Under-60 s video: build → tide → result → beach, on a phone
- [ ] T33 `npm run deploy`; app listing link; demo post link; public repo
- [ ] T34 Fill in the Devpost form; submit the feedback survey from `devvit-feedback-log.md`
- [ ] **SUBMIT 12-07.** 12-08 is a buffer.

## Parallel tracks (every day, about 30 min)
| Track | Owner | What |
|---|---|---|
| Devvit Helpers ($500 × 6) | **You** | Answer questions in the Devvit Discord / r/Devvit; Claude helps draft answers |
| Feedback Award ($200 × 5) | Both | Log every Devvit bug or docs gap in `docs/devvit-feedback-log.md` |
| Playtesting | You | Show the latest build to 1–2 people per day; note reactions in `docs/playtest-notes.md` |
