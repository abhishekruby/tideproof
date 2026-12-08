# Devpost submission: copy and paste

**Submitted 2026-12-08:** https://devpost.com/software/tideproof-lnt6h0 (editable until the deadline). Feedback survey submitted the same day.

Fill each Devpost field with the matching section below. Anything in [brackets] you check or fill yourself.

---

## Project name
Tideproof

## Elevator pitch (≤ 200 characters)
One bucket of sand. One tide. Build a sandcastle on a 3D beach where every grain is simulated, then watch the sea come for it. Same tide for everyone, every day.

---

## About the project (Devpost "Story" field, Markdown)

### Inspiration
Most daily games are solo logic puzzles: you solve a grid and you get a number. Nothing *happens to* you. We wanted a daily game with a real climax, where you make something, the world fights back, and everyone in the subreddit watches the same sea do it. Everyone has built a sandcastle and watched the tide take it. That's the whole game.

### What it does
Every day at 00:00 UTC a new post opens a new tide, the same for everyone.

1. **Build (about a minute).** Tap to slam down packed-sand bucket towers and stack them, pour loose sand, and dig moats. Pip, a tiny knight, stands on top.
2. **The tide (30 seconds).** Waves run up the beach and wear your castle away chunk by chunk. You can still defend: patch breaches with the sand you kept back. The rogue wave arrives at the second the post warned you about.
3. **Score.** Your score is how long Pip stays dry: 🥉 at 10 s, 🥈 at 20 s, 🥇 **TIDEPROOF!** if Pip outlasts the tide.
4. **Try again.** You get 3 scored tides a day, and your best counts. Watch how the sea broke your castle, fix it, and go again.

**Different every day.** The date generates the tide's name, high-tide height, wave size and rhythm, rogue wave time, bucket of sand, and even the light and weather. The week builds from a gentle Monday to Sunday's **King Tide** in a storm. An automated test plays a reference castle and a lazy single tower on every weekday, so every day can be beaten but is never a free win.

**Made for Reddit.**
- A live leaderboard ("#4 of 31 today") and a 🔥 daily streak.
- **Watch any castle:** tap any name on the board, or the 👑 champion, to replay their exact tide and steal their idea.
- **Post my castle:** shares a spoiler-free emoji strip of your tide (`🏰🏰🏰🌊🌊🚩 23.4 s 🥈 · #4 of 31`) in the comments, so the thread becomes the day's beach.
- Yesterday's champion is named in a pinned comment on the new post and gets the 👑 Tideproof flair.
- The feed card is tap-only and light: today's tide name, wave forecast, rogue-wave warning, today's best, and one button.
- New players get a short coach: a glowing ring shows where to tap, then three numbered steps. No tutorial screens.

### How we built it
- **Devvit Web:** React 19, Tailwind 4 and Vite on the client; a Hono server with Redis for scores, castles, tries and streaks; the scheduler creates each day's post and crowns the champion.
- **The simulation:** a 3D height-map beach (sand height, packed sand and wetness per cell) plus a shallow-water sea on the same grid that runs up the beach, erodes walls and lets loose sand slump. It is **integer-only and deterministic**, with a seeded PRNG and no floats, `Math.random` or clocks.
- **Fair by design:** the client never sends a time. It sends the castle and the log of defence moves, and the **server replays the whole tide itself** to compute the official score. A modified client can't fake a result, and every replay matches its score exactly.
- **three.js renderer:** triplanar sand textures, an animated reflective ocean with foam and curved wave crests, and adaptive resolution so it holds 60 fps on a weak laptop GPU.
- **Pip** is built entirely in code, and gets nervous, braces, cheers and yelps as the tide comes in.
- **Sound** (waves, surf hiss, gulls, sand, Pip's voice) is synthesised live with WebAudio, so there are no audio files. It's muted until your first tap and has a mute button.

### Challenges we ran into
- **Fun before tech.** Our first two versions were a 2D falling-sand side view. Playtesters called it dull, so we threw it out and rebuilt it as a 3D height-map beach with bucket towers and live defence during the tide.
- **Determinism across client and server.** The same castle must give the same tide on a phone and in Node, frame for frame. That meant integer maths everywhere, a fixed scan order, and golden tests that pin exact tick counts.
- **Water that feels like water** but stays cheap enough for a phone and replays exactly.
- **Uploading on a slow connection:** we hit and worked around a Devvit CLI upload timeout, and logged it as feedback.

### Accomplishments that we're proud of
- The tide is a real climax: you lean in as the waves hit your wall.
- Scores can't be faked, and any castle on the board can be replayed exactly.
- A brand-new day of content every day with zero hand-made levels and nothing stored.

### What we learned
Playtest the core loop before polishing anything. A deterministic simulation pays for itself many times over: anti-cheat, replays and daily balance tests all came from the same function.

### What's next for Tideproof
A beach gallery that shows every castle built today as a thumbnail, seasonal beaches (sunset, night), weekly King Tide events, and a community-voted item for next week's beach.

---

## Built with
devvit, reddit, typescript, react, three.js, tailwindcss, vite, hono, redis, webaudio

## Try it out (links)
- App listing: https://developers.reddit.com/apps/tideproof
- Demo subreddit: https://www.reddit.com/r/TideproofGame/
- Demo post: [paste the link to today's "🏖️ Tideproof Day N" post]
- Source code: https://github.com/abhishekruby/tideproof

## Video (optional, under 1 minute)
https://youtu.be/fEeHG_oK6dI (public)

File to upload: `scripts/trailer/out/tideproof-trailer.mp4` (49 s, 1080p). Rebuild it with `scripts/trailer/edit.sh`.
YouTube title: **Tideproof: one bucket of sand, one tide (Reddit Game of the Day trailer)**. Set visibility to Unlisted or Public; a Private video won't play for the judges.

---

# Feedback survey: ready-made answers
The survey's exact questions may differ. Use these as the material (from `docs/devvit-feedback-log.md`).

**What worked well**
- Devvit Web felt like normal web development: React, Vite and a Hono server, with Redis and the scheduler a few lines away.
- `devvit playtest` with live re-upload on save made the phone test loop fast.
- `requestExpandedMode` plus a light inline splash is a good pattern for games in the feed.

**Problems we hit (with suggested fixes)**
1. **Bare "fetch failed" on upload over a slower network.** The WebView asset PUT to S3 timed out because of Node 24's 250 ms happy-eyeballs limit. `NODE_OPTIONS=--no-network-family-autoselection` fixed it. *Suggestion:* print the underlying cause (ETIMEDOUT and the host), and retry with a longer connect timeout.
2. **Client source maps are uploaded by default.** They were 5 MB of a 6.5 MB upload, which made the timeout above much more likely. *Suggestion:* skip `*.map` WebView assets by default.
3. **"App doesn't exist yet" after starting from the template.** The template already has `devvit.json`, so `devvit init` says "already initialized", yet playtest says the app doesn't exist; it took `init --force` plus the web flow. *Suggestion:* have one message that says exactly which step is missing.
4. **Docs don't match the template.** AGENTS.md says Node 22 and tRPC, but the template needs Node ≥ 24 and ships plain Hono routes. *Suggestion:* keep AGENTS.md generated from the template.
5. **`test:unit` can't run multi-file TypeScript tests out of the box** (`--experimental-strip-types` needs `.ts` import paths, which the template tsconfig rejects). *Suggestion:* enable `allowImportingTsExtensions` or ship a test runner config.

**What we'd love next**
- A way to read a post's or subreddit's public data from local scripts for testing (the JSON API refuses unauthenticated requests).
- Clear docs on how `userGeneratedContent` and `runAs: 'USER'` comments are reviewed, so games can plan around it.
