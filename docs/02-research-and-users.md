# Stage 2 — Research & Users

## 2.1 What the judges asked for (official sources)
Sources: [Overview](https://redditgameofday2026.devpost.com/) and [Rules](https://redditgameofday2026.devpost.com/rules), read 2026-11-21.

- **Dates:** submissions close **Tue 2026-12-08, 6:00 pm PT** (that's **Wed 2026-12-09, 7:30 am IST**). Judging runs Dec 9–16, and winners are announced around Dec 17.
- **Stage 1** is pass/fail: the game must fit the theme and run on Devvit Web.
- **Stage 2** scores four criteria with equal weight: **Delightful UX, Polish, Reddity, Daily Content**. Ties are broken by Delightful UX first.
- **What stands out to the judges:**
  - intuitive onboarding with contextual hints instead of a wall of text
  - visual craft
  - calibrated daily content that is "legible, fair, and solvable"
  - focused gameplay
  - a clear result card with a next step (stats, streaks, comment, subscribe)
- **What the judges don't want:**
  - obvious AI slop
  - on-the-nose Reddit theming (karma, Snoo)
  - common ideas: space shooters, clones, simple platformers, collaborative storytelling, trivia
  - games that don't run on Reddit
- **Judges play a demo post in a public subreddit with fewer than 200 members.** Expect them to play **alone**, so the game must be fun solo on day one.
- **Required in the submission:**
  - the app listing link
  - the demo subreddit and post
  - a detailed `README.md` with how to play
  - a description
- **Optional:** a video under 1 minute and a public repo.
- **One prize per project.** Helpers and Feedback prizes go to individuals.

## 2.2 What won before (pattern analysis)
| Hackathon | Grand prize | Key pattern |
|---|---|---|
| Daily Games 2026 (525 entries) | **BridgeDit**: 3D bridge puzzles | Players make levels; daily challenges; leaderboards comparing cost and time; strong visual polish; built in 2 weeks |
| Games with a Hook 2026 (708 entries) | **Sketchy Solutions**: draw silly inventions | Every piece of content is made by players; votes build a board |
| Earlier Reddit hackathon | **Soul Thieves**: tower racing | Players build towers and earn when others fail in them; 5K players on its peak day |
| Category winners | Reddictionary, Sneakle, Hearthvale, Delta-V, Cattack | Community-written content; a familiar mechanic with a twist; shared goals; racing other players' recorded runs; hand-made art |

**Patterns we follow:**
- Players' creations are the content.
- There's a clear daily hook.
- A visible community surface (the beach).
- A 30-second unit of design.
- Finished and polished beats ambitious.

## 2.3 Competitor scan (this hackathon)
Method: GitHub search for `devvit created:>2026-11-08`, plus targeted queries, on 2026-11-22. About 115 public repos turned up; most entrants don't publish code, so treat this as a sample.

- **Crowded lanes:**
  - light, laser and prism puzzles (8+)
  - shadow puzzles (3)
  - circuit puzzles (3)
  - route planning (4+)
  - folding (2)
  - racing other players' recorded runs
  - word games, imposter/deduction games, pets
- **Contraption/physics games already exist:** RIGGED and Chain Reaction (from an earlier hackathon), plus stacking games (Daily Drift, One More Thing).
- **Sandcastle, falling-sand and tide-building games:** no Devvit results on GitHub or the web. The closest is an itch.io jam game ("Castles and the Tide"), which isn't on Reddit.
- **Name check:** "Tideproof" is used by no game. The only GitHub match is an unrelated seafood-tracking repo.

> Re-run the scan weekly (see `08-project-rules.md`). If a sandcastle/tide competitor appears, we lean harder on what sets us apart: the shared beach, replays and the champion flair.

## 2.4 Platform research (official Devvit docs, `reddit/devvit-docs`)
| Fact | Design consequence |
|---|---|
| Node **24.18+** is required (template `.nvmrc`) | Install Node 24 with nvm; the laptop had 22.14 |
| Inline mode is **tap-only**: no scroll traps, no `touch-action: none` on full surfaces; it must load in under 1 s, with Lighthouse above 80 | The inline post is a tap-only splash card. **Building happens in expanded mode.** |
| Expanded mode is user-initiated only (`requestExpandedMode`) | A big "Build your castle" button |
| Server is serverless; max request 30 s; 4 MB payload; no `fs` | The server re-simulates a castle in well under 30 s; builds are sent compressed |
| Client can't make external requests (CSP) | Bundle the font and sounds; no CDN |
| `localStorage` is wiped on app updates | All state goes in Redis |
| Redis has strings, hashes, sorted sets, bitfields; 100 MB unpublished, 5 GB published | Leaderboard = sorted set; streak = bitfield (Syllo's pattern); builds in strings with a TTL |
| Scheduler cron is declared in `devvit.json` | A daily post at 00:00 UTC |
| User actions (posting comments as the user) need admin review, must be opt-in, and must never gate play | "Share my castle" is an optional button, and there's a fallback if it isn't approved |
| Sound must not autoplay; needs a mute button; must mute on `visibilitychange` | Our audio rules |

## 2.5 Users
### Primary persona: "Scroll-break Sam" (the Reddit mobile casual)
- Plays on a phone in 2–5 minute breaks and already does Wordle-style dailies.
- **Wants:** something satisfying *right now*, a reason to come back tomorrow, and something to brag about in comments.
- **Pain:** daily puzzles feel like homework; tutorials are long; games trap the feed scroll.
- **Our promise:** first sand poured within 5 seconds of opening, and the whole session under 2 minutes.

### Secondary persona: "Engineer Ena" (the optimiser)
- Enjoys systems: wet versus dry sand, moats, angles.
- **Wants:** a skill ceiling, fair scoring, leaderboards, and the chance to study the champion's replay.
- **Our promise:** a simulation that's deterministic and readable, the same tide for everyone, and every replay watchable.

### Secondary persona: "Comedian Kai" (the community clown)
- Builds a sand phallus, a sand cat, or a castle that's just one tower.
- **Wants:** laughs and shareable moments.
- **Our promise:** expressive building, funny collapse replays, and a share-to-comments card.
- **Risk:** offensive shapes. Mitigation: castles only appear on the beach in thumbnails and replays; mods get a menu to hide a castle; reporting goes through Reddit.

### The judge (the most important user for this project)
- Opens our demo post alone, on a laptop or phone, and has hundreds of games to get through.
- **Our promise:** understand it in 3 seconds, finish a fun loop in 60 seconds, and see a living beach (seeded by our own test castles, labelled honestly) with clear daily structure.

## 2.6 Fallback idea
**Potluck** (a daily cooking game) also had an empty lane, but scored lower on wow factor: menu-driven cooking, a hidden formula, and plates that look alike. We only switch to it if the playtest gate fails.
