# Stage 1 — Idea & Problem

## One line
**Tideproof: you get one bucket of sand and one tide a day. Is your castle tideproof?**

## The problem we are solving
This hackathon asks for a daily game that "inspires collective joy every day" (Reddit's brief). Here's how the field looks to the judges:

1. **Most daily games are solo logic puzzles.** In our competitor scan (2026-11-22), about 115 public Devvit repos were created since the hackathon opened. They include 8+ light/laser puzzles, plus several folding, shadow, circuit and route puzzles. Judges will see the same kind of game hundreds of times.
2. **The daily-puzzle format has no emotional peak.** You solve a grid, you get a number. Nothing *happens to* you.
3. **Players' creativity is wasted.** The last two grand prizes (BridgeDit, Sketchy Solutions) went to games where players **made** things for each other. Most current entries still give players nothing to express.

## The idea
A daily sandcastle game where **every grain of sand is simulated.**

1. **Build (about 60 s).** Everyone gets the same beach and the same bucket of sand. Pour it, pat it into strong packed sand, dig moats, and place today's special item (a rock, shells, driftwood). Plant your flag on top.
2. **The tide (about 30 s).** Waves roll in and eat your castle grain by grain. You watch it happen. It's a dramatic, funny climax that changes every day.
3. **Score.** Your score is how long your flag stayed dry. You get **one scored attempt per day**; practice mode is unlimited.
4. **The shared beach.** Every castle built in the subreddit that day stands on one beach. Tap any castle to watch its tide replay. The longest survivor earns the 👑 **Tideproof** flair for the next day.

## Why this is worth building
| Judging criterion (equally weighted) | How Tideproof answers it |
|---|---|
| Delightful UX | Touching simulated sand feels good right away, and the tide is a built-in climax every day. |
| Polish | One screen and one core loop. The sand itself is the art, so no asset pipeline is needed. |
| Reddity | Castles are personal creations on a shared community beach, and "mine lasted 4 seconds 💀" belongs in the comments. |
| Daily Content | The tide height, wave rhythm, rogue waves and special item come from the date, so they're endless, fair and the same for everyone. |

## What "winning" looks like for this project
- **Primary goal:** any cash prize (Best Daily Game $15K, or 1 of 10 Honorable Mentions at $1K).
- **Parallel goals, paid to individuals:** Devvit Helpers (6 × $500) and Feedback Award (5 × $200). See `09-task-breakdown.md`.
- **Validation gate:** by **2026-11-24**, the sand + tide toy must make 3 real people watch the tide and immediately want another try. If it doesn't, the fallback is Potluck (a cooking game we evaluated; see `02-research-and-users.md`).

## Out of scope (on purpose)
- Real-time multiplayer
- Accounts or progress outside Reddit
- AI-generated content
- Any theming about Reddit itself (the judges explicitly don't want this)
