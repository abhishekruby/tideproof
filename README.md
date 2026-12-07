# 🏰 Tideproof

**One bucket of sand. One tide. Is your castle tideproof?**

Tideproof is a daily sandcastle game for Reddit. Everyone in the subreddit gets the same beach, the same bucket of sand and the same tide. You build a castle, put Pip the little knight on top, and then watch the sea come for it, wave by wave. Your score is how long Pip stays dry.

Built for Reddit's Game of the Day Hackathon 2026 on Devvit Web.

## How to play (about 2 minutes)
1. **Open today's post** and tap **Build your castle**.
2. **Build.**
   - **Bucket:** tap the sand to slam down a packed tower. Tap on top of a tower to stack it higher.
   - **Pour:** hold and drag to pour loose sand into walls and slopes.
   - **Dig:** hold and drag to dig moats. Dug sand piles up on the rim.
   - **Pip:** tap where the knight should stand. If you don't choose, Pip picks the top of your castle.
   - Drag with one finger (or two) to look around.
3. **Build higher than the blue mark on the wooden post.** That's today's high tide.
4. **Keep some sand back.** When you tap **Bring the tide**, the waves roll in for 30 seconds. You can still patch breaches with the sand you saved.
5. **Score.** You get 🥉 at 10 s, 🥈 at 20 s, and 🥇 **TIDEPROOF!** if Pip is still dry when the tide turns.

You get **3 scored tides a day, and your best one counts**. Watch how the sea broke your castle, tweak it, try again. After that, practice as much as you like.

## What makes each day different
Every day at 00:00 UTC a new post opens a new tide, generated from the date, so it's the same for everyone:
- its name (*Glassy Morning*, *Choppy Waters*, *King Tide*…);
- the high-tide height, wave size and rhythm;
- a **rogue wave** at a set second (the post warns you);
- the amount of sand in your bucket;
- the light and weather: bright early in the week, grey and stormy by the King Tide.

Difficulty follows the week: Monday is gentle, and Sunday is the **King Tide**. An automated test plays a reference castle and a lazy single tower on every day of the week, so every day can be beaten but is never a free win.

## Community
- **Leaderboard:** your rank today ("#4 of 31"), the top castles, and your 🔥 daily streak.
- **👑 Watch any castle:** tap the champion, or any name on the board, to replay their tide and steal their idea. Replays are exact, because the simulation is deterministic.
- **💬 Post my castle:** share a spoiler-free emoji strip of your tide (`🏰🏰🏰🌊🌊`) with your time and rank. The comment section becomes the day's beach.
- **Yesterday's champion** is named in a pinned comment on the new day's post and gets the 👑 Tideproof flair.

## Fair by design
Every grain of the beach is a deterministic integer simulation (`src/shared/sim`), shared by the game and the server. When your tide ends, the game sends your castle and your defence moves, not a time. The server replays the whole tide itself to compute the official score. So a modified game can't fake a result, and anyone's replay matches their score.

## Tech
- **Devvit Web:** React 19, Tailwind 4, Vite, Hono server, Redis (scores, castles, streaks), and the scheduler for the daily post.
- **three.js 3D beach:**
  - height-map sand with triplanar photo textures;
  - a shallow-water sea that runs up the beach, with foam, curved wave crests and a reflective ocean;
  - Pip, a little knight built in code, who gets nervous, braces, cheers and yelps.
- **Sound:** waves, surf hiss, gulls, sand and Pip's voice, all synthesised with WebAudio (no audio files). Muted until your first tap, with a mute button.
- **Performance:** adaptive resolution and a pixel budget, so it runs at 60 fps on a weak laptop GPU.
- **Accessibility:** respects `prefers-reduced-motion` (no screen shake).

## Built during the hackathon
Everything here was built from scratch during the hackathon (Nov 2026 to Dec 2026), starting from the official Devvit React template:
- the simulation;
- the 3D renderer;
- the character;
- the audio;
- the daily generator;
- the server.

Third-party assets are CC0 or open-licence and listed in [CREDITS.md](CREDITS.md).

## Run it yourself
```bash
nvm use          # Node 24
npm install
npm run login    # once
npm run dev      # playtest on your test subreddit
npm run toy      # offline practice page at /toy.html (no Reddit needed)
npm run test:unit
```

Project docs (idea, PRD, architecture, decisions) are in [`docs/`](docs/).
