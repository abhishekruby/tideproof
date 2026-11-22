# Stage 8 — Project Rules

These rules apply to every contributor, human or AI. `CLAUDE.md` loads this file automatically.

## 8.1 Scope
1. The **PRD (`docs/03-prd.md`) is the source of truth.** Build in strict order: P0 → P1 → P2. Nothing from P1 starts until every P0 item is polished on a real phone.
2. Any scope change is written into the PRD *first*, with one line in `docs/decisions.md`.
3. When in doubt, cut. A finished small game beats an unfinished big one (Polish is 25% of the score).

## 8.2 Simulation rules (non-negotiable)
1. `src/shared/sim/**` must be **deterministic**:
   - integer math only
   - no `Math.random`, `Date`, `performance.now`, floats, `Map`/`Set` iteration order, or `async`
2. Randomness comes only from `prng.ts`, seeded from the day seed and the build hash.
3. The sim has **no imports** from client, server, React or browser APIs. It must run under plain Node.
4. Any change to sim behaviour must update the golden tests in `sim.test.ts` *on purpose*, with the reason in the commit message.
5. The server's score is final. A mismatch between client and server is a P0 bug.

## 8.3 Devvit platform rules
1. **Inline (`splash.html`) is tap-only:**
   - no drag handlers
   - no `preventDefault` on wheel or touch
   - no `touch-action: none` or `overscroll-behavior: none` on the root or canvas
   - no internal scrolling
2. The inline bundle must **not** import the sim or any heavy code. Target ≤ 60 KB gzip, load < 1 s, Lighthouse (mobile) > 80.
3. Expanded mode opens **only** from a user tap (`requestExpandedMode`).
4. User actions (posting as the user) happen only on an explicit, separate button. They never gate play, and `userGeneratedContent` is set.
5. Use `navigateTo` instead of `window.location`; `showToast` instead of `alert`. There are no inline `<script>` tags.
6. Every server route starts with `/api/` (client) or `/internal/` (menus, triggers, scheduler). Every menu, trigger and scheduler endpoint must also be registered in `devvit.json`.
7. No external network requests from the client. Fonts, sounds and images are bundled.
8. Never use legacy blocks or `@devvit/public-api` code (Devvit Web only).

## 8.4 Code style
- TypeScript strict. Prefer `type` over `interface`; named exports only; **no type casts** (`as`), as in the template's `AGENTS.md`.
- Small files with one responsibility; the folder layout follows `docs/05-architecture.md`.
- Don't add abstractions until there are two real uses. No config for values that never change.
- Comments explain *why*, not *what*. Mark deliberate shortcuts: `// ponytail: <ceiling> — <upgrade path>`.

## 8.5 Quality gates
Before every commit:
```
npm run test:types && npm run lint && npm run test:unit
```
- Before every merge to `main` that changes gameplay: play one full run on a **real phone** (via `npm run dev`).
- Performance budgets:
  - sim + render ≤ 12 ms per frame on a mid-range Android
  - server re-sim ≤ 3 s
  - game bundle ≤ 250 KB gzip

## 8.6 Dependencies
- Production dependencies are limited to what the template ships.
- A new dependency needs a one-line justification in `docs/decisions.md` *and* proof that the platform or stdlib can't do it in a few lines.

## 8.7 UX and content
- Everything important fits in the viewport, with no scrolling inside the inline post.
- No placeholder text, lorem ipsum, or generic AI phrasing ("Unleash your creativity!"). All copy follows the voice in `06-ux-design.md`.
- Every screen has exactly one primary action.
- Sound is muted until the first tap, there's a mute toggle on every expanded screen, and audio pauses on `visibilitychange`.

## 8.8 Assets and licences
- We only use assets we made, or CC0/OFL assets credited in `CREDITS.md`.
- Never use another game's name, characters, art or sounds.

## 8.9 Git
- Branch: `main`, plus short-lived `feat/*` branches. Small commits with clear messages (`sim: wet sand holds 2-cell overhang`).
- Never commit `.devvit/`, tokens, `.env`, or `node_modules/`.

## 8.10 Hackathon hygiene
- **Feedback log:** every Devvit bug, docs gap or rough edge goes into `docs/devvit-feedback-log.md` *when it happens*. This becomes our Feedback Award survey.
- **Helpers:** answers you give in the Devvit Discord or r/Devvit get logged in the same file, under "Helped others".
- **Competitor scan:** re-run the GitHub scan weekly (`docs/02-research-and-users.md` §2.3) and note any new sandcastle or tide entries.
- **Submit by 2026-12-07.** 2026-12-08 is a buffer, not a work day.
