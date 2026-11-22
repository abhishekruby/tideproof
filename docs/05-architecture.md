# Stage 5 — Architecture

## 5.1 System overview
```
┌──────────────────────────── Reddit post (iframe, CSP-locked) ────────────────────────────┐
│                                                                                          │
│  splash.html  (INLINE, tap-only)            game.html  (EXPANDED, gestures allowed)      │
│  ┌──────────────────────────┐   tap   ┌─────────────────────────────────────────────┐   │
│  │ Forecast card            │ ──────► │ Screen state machine                        │   │
│  │ Your status / streak     │ request │  Build → Tide → Result → Beach / Replay     │   │
│  │ [Build your castle]      │ Expanded│                                             │   │
│  └──────────────────────────┘  Mode   │ ┌───────────┐  ┌────────────┐  ┌─────────┐  │   │
│                                       │ │ input.ts  │→ │ shared/sim │→ │render.ts│  │   │
│                                       │ │ (pointer) │  │  (pure TS) │  │(Canvas) │  │   │
│                                       │ └───────────┘  └────────────┘  └─────────┘  │   │
│                                       └──────────────────────┬──────────────────────┘   │
└──────────────────────────────────────────────────────────────┼──────────────────────────┘
                                         fetch('/api/...')     │
┌──────────────────────────── Devvit serverless (Node 24) ────┼──────────────────────────┐
│  Hono app                                                    ▼                          │
│  /api/today  /api/castle  /api/beach  /api/castle/:user  /api/share                    │
│  /internal/scheduler/daily  /internal/menu/*  /internal/triggers/on-app-install        │
│                    │                         │                                          │
│                    ▼                         ▼                                          │
│              shared/sim (same code!)     Redis  ·  Reddit API (posts, flair, comments)  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## 5.2 Folder layout
```
src/
  shared/
    sim/
      materials.ts     # material IDs, strengths, colours (one table)
      grid.ts          # W, H, index helpers, Uint8Array allocation
      prng.ts          # mulberry32 seeded PRNG (integer, deterministic)
      step.ts          # one simulation tick (sand, water, erosion, flag)
      tide.ts          # water level and wave schedule from day conditions
      run.ts           # runTide(build, conditions) → { ticks, survived, sandLeft }
      sim.test.ts      # determinism and regression tests
    day.ts             # dayKey(date), conditionsFor(dayKey): the daily generator
    codec.ts           # build ⇄ RLE string (compact storage and transport)
    api.ts             # request/response types for all endpoints
  client/
    splash.html / splash.tsx      # inline entry (tiny bundle, no sim import)
    game.html   / game.tsx        # expanded entry: screen state machine
    canvas/render.ts              # grid → ImageData, grain colour noise, waves
    canvas/input.ts               # pointer → tool strokes (pour/pat/dig)
    screens/Build.tsx Tide.tsx Result.tsx Beach.tsx
    audio.ts                      # WebAudio, mute, visibility handling
  server/
    index.ts                      # Hono app wiring (template)
    routes/api.ts                 # public /api endpoints
    routes/scheduler.ts           # daily post + champion rollover
    routes/menu.ts  triggers.ts   # mod menu, install trigger (template)
    core/scores.ts  streaks.ts  beach.ts  post.ts
```

## 5.3 The simulation (the heart of the game)
**Grid:** `W = 128`, `H = 176` cells (portrait). Each cell is one `Uint8` material ID; a second `Uint8Array` holds per-cell state (water momentum, wetness timer).

**Materials:**
| ID | Material | Behaviour | Strength |
|---|---|---|---|
| 0 | Empty | — | — |
| 1 | Bedrock (beach floor) | Static | ∞ |
| 2 | Dry sand | Falls; slides diagonally (loose angle) | 1 |
| 3 | Wet sand | Falls straight; diagonal slide only if 2+ cells are unsupported (steeper walls) | 3 |
| 4 | Packed sand | Static unless the cell below is empty; doesn't slide | 6 |
| 5 | Water | Falls, spreads sideways, carries momentum from waves | — |
| 6 | Rock (daily item) | Static block | ∞ |
| 7 | Driftwood (daily item) | Static beam; supports what's above | 8 |
| 8 | Shell (daily item) | Behaves like packed sand | 6 |
| 9 | Flag | One cell plus pole; fails if unsupported or touched by water | — |

**Tick order (deterministic):**
1. Rows are scanned **bottom → top**. The horizontal direction alternates by `tick % 2` (avoids left/right bias without randomness).
2. Each cell's moved flag prevents double moves in one tick.
3. **Erosion:** for each sand cell next to moving water, `if (prng() % 100 < erodeChance[material] * waterEnergy)`, the sand turns into a falling grain carried in the water's direction. Dry sand that touches water becomes wet.
4. **Tide forcing:** each tick, `tide.ts` raises the target sea level and, on wave ticks, injects water on the right edge with leftward momentum (plus a rogue-wave pulse at tick T).
5. **Flag check:** if the cell under the flag is empty, the flag falls. If any water is next to the flag, it's wet, and the run ends at this tick.

**PRNG:** one `mulberry32(daySeed ^ buildHash)` stream, advanced in scan order only. It's the same on client and server.

**Performance plan:**
- Skip rows with no moving material (dirty-row bitmap).
- About 22k cells × 60 ticks per second is well within a mid-range phone's budget.
- Server re-sim: about 1800 ticks × 22k cells ≈ 40M simple operations, roughly 0.3–1 s in Node. **Benchmark on day 3.**

## 5.4 Data flow for a scored run
```
Client: player builds ─► encode(build) RLE ─► POST /api/castle {day, build}
Server: check day == today && user hasn't played ─► decode ─► runTide(build, conditionsFor(day))
        ─► zAdd day:{d}:scores, set day:{d}:castle:{user}, update streak + stats
        ─► respond {ticks, rank, total, streak}
Client: plays the same tide locally (it's already running) and shows the official result card
```
Because the sim is deterministic, the local animation and the server score agree. If they ever differ, **the server wins**, and we log it as a determinism bug.

## 5.5 API contract (`src/shared/api.ts`)
| Endpoint | Method | Request | Response |
|---|---|---|---|
| `/api/today` | GET | — | `{ day, conditions, me: {played, ticks?, rank?, streak}, best: {user, ticks}, total }` |
| `/api/castle` | POST | `{ day, build }` | `{ ticks, survived, rank, total, streak }` (409 if already played) |
| `/api/beach` | GET | `?day&cursor` | `{ castles: [{user, ticks, thumb}], next }` (top 50, plus mine) |
| `/api/castle/:user` | GET | `?day` | `{ build }` (for replays) |
| `/api/share` | POST | `{ day }` | `{ ok }`; posts a comment as the user (opt-in only) |

Internal (`devvit.json`):
- `/internal/scheduler/daily`: cron `0 0 * * *`. Crowns yesterday's champion (flair), then creates today's post.
- `/internal/menu/post-create`: a mod creates today's post manually.
- `/internal/menu/hide-castle`: a mod hides a castle.
- `/internal/triggers/on-app-install`: creates the first post.

## 5.6 Redis data model
| Key | Type | Content | TTL |
|---|---|---|---|
| `day:{d}:scores` | sorted set | member = userId, score = ticks × 10000 + sandLeft | 30 d |
| `day:{d}:castle:{userId}` | string | RLE build | 30 d |
| `day:{d}:names` | hash | userId → username | 30 d |
| `day:{d}:hidden` | sorted set | userIds hidden by mods (score 0) | 30 d |
| `user:{id}:streak:{yyyy}` | bitfield | 1 bit per day of the year | — |
| `user:{id}:stats` | hash | played, best, wins, lastDay | — |
| `champion:{d}` | string | userId of the day's winner | 60 d |
| `post:{postId}` | via postData | `{ day }` | — |

Day conditions are **not stored**; they're recomputed from the date seed.

## 5.7 Security and fairness
- Every score is computed on the server from the build. The client never sends a time.
- Validate the build: correct size, valid material IDs, sand used ≤ budget, exactly one flag, nothing placed below the bedrock line.
- One scored submission per user per day (`zScore` check inside a transaction).
- No secrets in the repo; no external network calls.

## 5.8 Determinism test strategy
- `sim.test.ts` runs 20 fixture builds × 7 day seeds and asserts exact tick counts. These are golden values; any change to the sim must update them on purpose.
- A property test checks that the same input gives identical grid hashes after N ticks, twice in a row.
- In CI (`npm run test:unit`), the same tests also run under Node, which is the server environment.
