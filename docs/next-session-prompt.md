We're building **Tideproof** for Reddit's Game of the Day Hackathon 2026 (Devvit Web). My goal is to win any cash prize. Submit by 2026-12-07; the hard close is 2026-12-08, 6 pm PT.

**What it is:** a daily falling-sand sandcastle game. Everyone gets the same beach, sand bucket and tide. You build in about 60 s (pour, pat, dig, place today's item, plant a flag), then the tide simulates for about 30 s and erodes your castle grain by grain. Your score is how long the flag stays dry. You get one scored attempt per day, and everyone's castles sit on a shared beach with replays. The best survivor gets the 👑 Tideproof flair.

**Already done (2026-11-22):**
- Stages 1–10 are written in `docs/01`–`docs/10` (idea, research, PRD, tech stack, architecture, UX, wireframes, rules, task breakdown, setup).
- The project is scaffolded from `reddit/devvit-template-react` (Devvit 0.15.4, React 19, Hono, Tailwind 4, Vite 8, TS 6).
- Node 24.18 is installed via nvm and listed in `.nvmrc`; `npm run build` and `npm run test:types` pass.
- Nothing is committed to git yet.

**Before you start, read:** `CLAUDE.md` (it loads the PRD, architecture, rules and schedule), then `docs/09-task-breakdown.md`.

**Key rules:**
- The sim in `src/shared/sim` must be deterministic: integer math, a seeded PRNG, no `Math.random`, `Date` or floats, and no browser imports. The server re-simulates every build to compute the official score.
- The inline splash is tap-only, with no scroll traps. Building happens only in expanded mode.
- In the Claude sandbox, run `nvm use` first and pass `--cache $TMPDIR/npm-cache` to npm.

**Start now with M1 (the toy), tasks T1–T8:**
- Build a playable build → tide loop on a local browser page: dry, wet and packed sand, water, tide waves, erosion, flag, survival timer.
- Render with Canvas 2D `ImageData` and per-grain colour noise.
- Add the `sim.test.ts` determinism test.
- Make it runnable on my phone over the local network, so I can run the **validation gate on Tue 11-24** with 3 real people.

Do the first commit before you start coding. Log any Devvit issues in `docs/devvit-feedback-log.md` as they come up.
