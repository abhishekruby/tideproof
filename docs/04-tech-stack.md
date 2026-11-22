# Stage 4 — Tech Stack

Rule for every choice: **use what the platform or template already gives us; add a dependency only when a few lines of code can't do the job.**

| Layer | Choice | Why | Rejected alternatives |
|---|---|---|---|
| Platform | **Devvit Web 0.15.4** (`@devvit/web`, `@devvit/start`) | Required by the hackathon; official template | Blocks / `@devvit/public-api` (legacy, not allowed in Devvit Web projects) |
| Runtime | **Node 24.18** (via nvm, `.nvmrc`) | Required by the template | Node 22 (too old for current Devvit) |
| Language | **TypeScript 6** (strict) | Comes with the template; one language across client, server and sim | — |
| Client UI | **React 19 + Tailwind 4** | From the template; menus, cards and the beach gallery are ordinary UI | Vanilla DOM (more code for the UI screens) |
| Sand rendering | **three.js 0.187** (v3): a full-screen 3D beach, height-map terrain and water meshes, golden-hour light with soft shadows, sky, fog. *(v2 used a hand-written WebGL shader on a 2D grid.)* The low-res sim grid is uploaded as a texture each frame and drawn at screen resolution: smooth contours, fine grain texture, lighting, a see-through sea | v1 used Canvas 2D `ImageData`; playtest verdict: "too pixelated". The GPU does the per-pixel work for free | Phaser / PixiJS / three.js (weight we don't need) |
| Simulation | **Our own cellular automaton in `src/shared/sim`** (pure TS, `Uint8Array` grid, integer math, seeded PRNG) | Must run *identically* on client and server for fair scores and free replays | Matter.js / Box2D (floats break determinism; rigid bodies don't fit granular sand) |
| Server | **Hono** on `@hono/node-server` | Comes with the template | Express |
| Data | **Devvit Redis**: sorted sets (leaderboard), hashes (meta, stats), bitfields (streaks), strings (builds) | Free, built in, enough for this data model | External DB (CSP and review hassle) |
| Scheduling | **Devvit Scheduler** (cron in `devvit.json`) | Daily post at 00:00 UTC | — |
| Reddit features | `reddit.submitCustomPost`, user flair API, `runAs: 'USER'` comments (opt-in) | Reddit-native hooks the judges reward | — |
| Audio | **WebAudio API**, a few short `.ogg`/`.mp3` files we make (or CC0) | Native; respects the autoplay rules | Howler.js (not needed) |
| Font | One bundled display font (OFL licence, self-hosted woff2) + system UI font | The CSP blocks Google Fonts | CDN fonts |
| Tests | **`node --test`** (template script `test:unit`) | Built in; enough for sim determinism and scoring tests | Jest / Vitest (extra dependency) |
| Lint / format | ESLint + Prettier (from the template) | Already configured | — |
| Version control | git (local), optional public GitHub repo for the submission | Devpost accepts a public repo link | — |

## Dependency budget
- **Production dependencies:** only what the template ships. Adding **any** new dependency needs a one-line justification in `docs/decisions.md`.
- **Client bundle target:** inline splash JS ≤ 60 KB gzip; game entry ≤ 250 KB gzip.

## Environment
```
nvm use            # reads .nvmrc → 24.18.0
npm install
npm run login      # YOU run this: opens a browser to authorise your Reddit account
npm run dev        # playtest on r/tideproof_dev (auto-created)
```
