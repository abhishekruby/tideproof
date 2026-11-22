# Stage 3 — Product Requirements Document (PRD)

| | |
|---|---|
| Product | **Tideproof** |
| Tagline | One bucket of sand. One tide. Is your castle tideproof? |
| Platform | Reddit, Devvit Web (Interactive Posts), mobile-first |
| Deadline | Submit by **2026-12-07** (a one-day buffer before the 12-08 6 pm PT close) |
| Status | Draft v1, 2026-11-22 |

## 1. Goals and success metrics
| Goal | Metric | Target |
|---|---|---|
| Judges understand it instantly | Time from opening the post to first sand poured | ≤ 5 s |
| Bite-sized | Median session length (build + tide + result) | 90–150 s |
| Fun | Playtesters who press "Practice again" or say they'll return tomorrow | ≥ 7 of 10 |
| Polish | Crashes or stuck states in a 20-run test pass | 0 |
| Performance | Expanded-mode sim on a mid-range Android | ≥ 50 fps |
| Performance | Inline load time / Lighthouse (mobile) | < 1 s / > 80 |
| Reddit-native | Players who share or comment (soft launch) | ≥ 20% |

## 2. Core loop
```
Open post (inline splash: today's tide forecast)
   → tap "Build your castle" (expanded mode)
   → BUILD: pour / pat / dig with a sand budget, place today's item, plant the flag
   → tap "Bring the tide"
   → TIDE: ~30 s simulated waves; timer counts while the flag is dry
   → RESULT CARD: survival time, rank today, streak, champion's replay, share
   → BEACH: browse today's castles, tap one to watch its replay
   → come back tomorrow (new tide, new item, maybe you wear the crown)
```

## 3. Functional requirements

### P0: must ship (nothing else matters if these aren't polished)
| ID | Requirement |
|---|---|
| F1 | **Sand simulation (v3, 3D).** A 3D beach stored as a height map: every patch of beach has a sand height, a packed (hard) part and a wetness; the sea is a shallow-water simulation on the same grid that runs up the beach. Waves wear walls away in chunks and loose sand slumps. Deterministic, integer-only. *(v3, 2026-11-22: replaced the 2D falling-sand side view after playtest feedback: "not engaging, looks dull, want 3D".)* |
| F2 | **Build tools.** Bucket (tap: sets down a packed-sand tower with battlements, which stacks on whatever is below; costs budget per cell), Pour (a finger drag drops dry sand), Dig (removes sand and refunds 50%), Undo (last stroke). A sand budget meter. *(v2, 2026-11-22: Bucket replaced Pat. Pat only made blobs; the bucket makes real castles in 3–4 taps.)* |
| F3 | **Flag.** The player must plant exactly one flag before the tide. The flag falls if unsupported; it's "wet" when water touches it (any of its 8 neighbours). A fall of more than 3 cells counts as a collapse. |
| F4 | **Tide + live defence.** A rising sea plus growing waves rolling in from the sea side. Water erodes sand by strength. About 30 s. **During the tide the player defends:** sand kept back from the build can be used to patch breaches (bucket, pour) or dig channels. Every defence action is logged with its tick, and the server replays the log, so the score stays fair. |
| F5 | **Daily conditions** come from the date seed: tide height, wave rhythm (gentle / choppy / rogue wave at time T), special item, sand budget. They're identical for everyone and shown before building. |
| F6 | **Scoring.** The build first gets 1 s of calm sea to settle (untimed). Survival time = ticks until the flag is wet or falls; capped at the full tide ("Tideproof!"). Tie-break: sand left standing. **The server re-simulates every submitted build, plus its defence log, to compute the official score.** |
| F7 | **One scored attempt per user per day.** Practice mode is unlimited and unscored, using the same conditions. |
| F8 | **Result card.** A bottom sheet that leaves the castle visible. Time and medal (🥉 10 s, 🥈 20 s, 🥇 Tideproof), rank / percentile today, streak, buttons: Watch champion, See the beach, Practice, (Share). When the flag gets wet, the view freezes and zooms to the flag before the sheet appears. |
| F9 | **Daily post.** The scheduler creates "🏖️ Tideproof Day N: <tide name>" at 00:00 UTC. The post's day comes from postData, never the client clock. |
| F10 | **Inline splash (tap-only).** Day number, tide forecast, today's best time, your status (played or not), a big "Build your castle" button. No drag gestures inline. |
| F11 | **First-time onboarding.** Contextual hints during your first build ("Tap to set down a bucket tower", "Drag to pour sand", "Plant your flag on top"). No instruction screens. |
| F12 | **Audio.** Soft pour, pat, wave and crumble sounds. Muted until the first tap; a mute toggle; auto-mute on `visibilitychange`. |

### P1: makes it win (start after P0 is polished)
| ID | Requirement |
|---|---|
| F13 | **The beach.** A horizontal gallery of today's castles (thumbnails drawn from their builds). Tap one to watch its tide replay. Sorted by survival time; your castle is pinned. |
| F14 | **Replays.** Any castle's tide can be replayed client-side from its stored build. Deterministic, so it's identical to the official score. |
| F15 | **Champion flair.** At day rollover, the longest survivor gets the "👑 Tideproof" user flair (where flair is enabled) and is named in the next day's post. |
| F16 | **Streaks.** A bitfield per user per year (Syllo pattern), shown on the splash and result card. |
| F17 | **Share to comments** (opt-in user action). Posts a spoiler-free card: `🏰 Tideproof Day 12: 23.4 s 🌊🌊🌊🏳️ (#41 of 230)`. If user actions aren't approved in time, fall back to "Copy result" plus a toast. |
| F18 | **Mod tools.** Menu items: create today's post now, hide a castle from the beach. |

### P2: stretch (only if ahead of schedule)
- Weekly "King Tide Sunday" (hardest tide).
- Stats page (games, best, average, wins).
- Seasonal skins (sunset, night beach).
- A community-voted special item for next week.

## 4. Non-functional requirements
- **Determinism:** the same build + day seed gives the same result on every device and on the server. Integer-only sim, seeded PRNG, fixed scan order, no `Math.random`, `Date` or floats inside the sim.
- **Fairness:** the score is computed server-side from the build, so a modified client can't fake a time.
- **Mobile-first:** portrait layout, tap targets ≥ 44 px, works at 360 px wide.
- **Accessibility:** WCAG AA contrast for UI text; materials told apart by texture and colour; reduced-motion respects `prefers-reduced-motion` (no screen shake).
- **Devvit rules compliant:** no scroll traps inline, user-initiated expanded mode, no gated user actions, a text fallback for old.reddit.
- **Data hygiene:** builds expire after 30 days; leaderboards are capped.

## 5. Daily content system
`daySeed = hash("tideproof:" + YYYY-MM-DD UTC)`, which deterministically produces:
| Variable | Range | Example |
|---|---|---|
| Tide name | from a list | "Lazy Low Tide", "Choppy Tuesday", "King Tide" |
| Max water level | 30–70% of beach height | 52% |
| Wave rhythm | gentle / choppy / sets of 3 | sets of 3 |
| Rogue wave | none, or at tick T | at 0:18 |
| Special item | rock / 3 shells / driftwood / seaweed / none | driftwood |
| Sand budget | 1600–2600 grains | 2100 |

Difficulty follows a weekly curve: Monday is gentle and Sunday is a King Tide. Every day is tested by running a reference "good castle" bot to check it's solvable and not trivial (target: 20–60% of reference builds survive to the end).

## 6. Explicitly out of scope
Real-time multiplayer; in-app purchases; user-uploaded images; AI-generated content; chat; non-Reddit accounts.

## 7. Risks and mitigations
| Risk | Mitigation |
|---|---|
| The sim isn't fun or readable | **Validation gate 2026-11-24** with 3+ real players; fall back to Potluck |
| Mobile performance | Small grid (128×176), typed arrays, dirty-row skipping; profile on a real phone on day 2 |
| Server re-sim too slow | The sim is a pure integer loop (about 40k cells × 1800 ticks); benchmark on day 3. Fallback: a plausibility check plus re-sim of top-10 scores only |
| Empty beach during judging | Seed the demo subreddit with castles built by our own test accounts (labelled honestly) across several days |
| User actions not approved | "Copy result" fallback (F17) |
| Offensive castle shapes | Mod hide menu, Reddit reporting, beach thumbnails are small |
| Scope creep | P0 → P1 → P2 order is strict; P2 only after the polish pass |

## 8. Release checklist (for the submission)
- [ ] App uploaded (`npm run deploy`) and listing link working
- [ ] Public demo subreddit (< 200 members) with today's post and seeded castles
- [ ] `README.md`: what it is, how to play, features, tech, what was built during the hackathon
- [ ] A video under 60 s showing a build → tide → result → beach on a phone
- [ ] Devpost form complete; feedback survey submitted
