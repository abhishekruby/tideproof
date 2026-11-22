# Decisions Log

| Date | Decision | Why |
|---|---|---|
| 2026-11-22 | Idea: Tideproof (sandcastle vs tide) over Potluck and Prism Crown | Competitor scan: 8+ light puzzles exist; no sandcastle/tide entries; strongest wow and solo-judge fit |
| 2026-11-22 | Name "Tideproof" | Says the goal in one word; no game uses it (web + GitHub check) |
| 2026-11-22 | Official React template, no Phaser/Pixi | Canvas 2D ImageData is enough for a 128×176 grid; fewer dependencies |
| 2026-11-22 | Our own integer cellular automaton in `src/shared/sim` | Must be deterministic on client + server (fair scores, free replays); physics engines use floats |
| 2026-11-22 | Building happens in expanded mode only | Devvit inline rules: tap-only, no scroll traps |
