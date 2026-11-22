# Decisions Log

| Date | Decision | Why |
|---|---|---|
| 2026-11-22 | Idea: Tideproof (sandcastle vs tide) over Potluck and Prism Crown | Competitor scan: 8+ light puzzles exist; no sandcastle/tide entries; strongest wow and solo-judge fit |
| 2026-11-22 | Name "Tideproof" | Says the goal in one word; no game uses it (web + GitHub check) |
| 2026-11-22 | Official React template, no Phaser/Pixi | Canvas 2D ImageData is enough for a 128×176 grid; fewer dependencies |
| 2026-11-22 | Our own integer cellular automaton in `src/shared/sim` | Must be deterministic on client + server (fair scores, free replays); physics engines use floats |
| 2026-11-22 | Building happens in expanded mode only | Devvit inline rules: tap-only, no scroll traps |
| 2026-11-22 | Look: "2.5D diorama" (2D sim, rendered with sun lighting, cast shadows, see-through water, foam) instead of full 3D | 3D would multiply server re-sim cost ~60× and break one-finger building; the look gives the depth without that cost |
| 2026-11-22 | Beach floor raised to 50 cells, sea 30 → 66 over the tide, waves 6 high / energy 90, budget 1600 | First tuning pass: bare flag ≈ 10 s, small mounds 16–23 s, big or packed builds survive; T26 calibrates properly |
| 2026-11-22 | The build settles for 1 s of calm sea before the tide timer starts | A flag planted on still-falling sand otherwise "collapsed" at 0.1 s, which felt unfair |
| 2026-11-22 | `allowImportingTsExtensions` + `emitDeclarationOnly` in the base tsconfig, plus `tools/tsconfig.test.json` | `node --experimental-strip-types` needs `.ts` import paths in shared code; tests need Node types the sim must not see |
| 2026-11-22 | `vite.toy.config.ts` + `npm run toy` (no new dependencies) | A local page for the M1 phone playtest without the Devvit backend |
| 2026-11-22 | Procedural WebAudio sounds (`src/client/audio.ts`), no audio files | Zero bytes of assets, no licence questions, easy to tune |
| 2026-11-22 | Display font: Fredoka (OFL, 30 KB Latin woff2, credited in `CREDITS.md`) | Rounded and chunky, fits the warm-beach voice; bundled because the CSP blocks font CDNs |
| 2026-11-22 | **v2 after the first self-playtest:** Bucket tool replaces Pat; WebGL renderer replaces Canvas 2D; grid 128×144 with a lower beach; escalating waves; medals and a freeze-zoom finish | Played it: every castle was a 45° pile, a lazy pile survived the full tide, nothing happened during the tide, and it looked pixelated |
| 2026-11-22 | v2 tuning: beach 30 high, sea 26 → 46, waves every 2 s growing to 10 high / energy 120, rogue wave as a finale at 25 s, budget 800 | Self-playtest: the sea now hits the castle from about 3 s; tests pin a skill ladder (lazy pile 12 s < 1 tower 17 s < 2 towers 21 s < 4-bucket castle 26 s < fortress survives) |
| 2026-11-22 | **v3: 3D height-map beach + live defence during the tide** (owner's call after playing v2: "not engaging, dull, not a 2026 game") | 3D gives the visual wow judges reward (last daily-games winner BridgeDit was 3D); defending live turns 30 s of watching into 30 s of play. The height map keeps the sim small, integer and deterministic, so server re-sim still works |
| 2026-11-22 | New production dependency: `three@0.187.0` (pinned) | A full 3D scene (meshes, lights, shadows, picking, sky) is thousands of lines by hand; three.js is the standard, tree-shakes, and bundles locally (no CDN) |
