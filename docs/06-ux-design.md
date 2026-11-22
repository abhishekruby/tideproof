# Stage 6 — UI/UX Design

## 6.1 Design principles
1. **Sand in 5 seconds.** No instruction screens. The first touch pours sand.
2. **The tide is the show.** Every visual and sound choice builds up to the moment the wave hits.
3. **Legible physics.** A player should *see* why their castle fell: wet sand darkens, packed sand looks smoother, and water visibly carves.
4. **One thing per screen.** Build has only tools; Tide has only the show and a timer; Result has one primary button.
5. **Human, not AI slop.** A hand-tuned palette, a single distinctive display font, real copywriting with personality, no generic gradient cards, and nothing spilling outside the viewport.

## 6.2 Visual identity
**Mood:** warm late-afternoon beach, cosy and a little cheeky.

| Token | Hex | Use |
|---|---|---|
| `--sky-top` | `#F6C89F` | Sky gradient top (peach) |
| `--sky-bottom` | `#FBE7C6` | Sky gradient bottom |
| `--sand-dry` | `#E8C27A` (±6% per-grain noise) | Dry sand |
| `--sand-wet` | `#B98B4E` | Wet sand (darker, reads as "stronger") |
| `--sand-packed` | `#CFA35F` + a 1px highlight row | Packed sand (smooth, slight shine) |
| `--water` | `#3E8FB0` (foam `#EAF6F8`) | Sea; foam on wave crests |
| `--ink` | `#3A2A1F` | Text (contrast 11:1 on sky) |
| `--accent` | `#E4572E` | Flag, primary buttons, crown |
| `--ui-card` | `#FFF8EC` | Cards (with a 2px ink border, no blur shadows) |

- **Typography:** one display font for headings and numbers (rounded and chunky, OFL, self-hosted), with the system UI font for body text. Sizes: 32 / 20 / 16 / 14.
- **Grain texture:** each sand cell's colour = base ± a small hash(x, y) offset, so the beach looks *granular*, not flat. This is the single biggest visual-craft win, and it costs nothing.
- **Motion:** small screen shake on wave impact (disabled under `prefers-reduced-motion`), foam particles, a crumble puff when a tower falls, and a flag flutter.

## 6.3 Sound design
| Event | Sound |
|---|---|
| Pour | Soft granular hiss (loops while dragging) |
| Bucket | Hollow "thunk" and a soft sandy slump |
| Wave arrives | Rising whoosh followed by a crash |
| Tower crumble | Short sandy collapse |
| Flag wet / end | Sad slide-whistle (funny) or a triumphant bell if Tideproof |

Everything is muted until the first user tap, with a mute toggle in the corner. Audio pauses on `visibilitychange`.

## 6.4 Key interactions (expanded mode)
| Gesture | Action |
|---|---|
| Drag with **Pour** | Drops dry sand under the finger (the stream width is a brush) |
| Tap with **Bucket** | Sets down a packed-sand tower with battlements; it stacks on what's below (costs budget per cell) |
| Drag with **Dig** | Removes sand and refunds 50% |
| Tap with **Flag** | Plants the flag on the nearest surface below the tap |
| Tap **Undo** | Undoes the last stroke (up to 10) |
| Tap **Bring the tide** | Locks the build and starts the tide (asks for confirmation on a scored run) |

The canvas uses `touch-action: none` **only in expanded mode** (allowed). The inline splash never captures gestures.

## 6.5 Onboarding (first scored run only, contextual)
1. Arrow plus ghost hand: "Drag to pour sand" (disappears after 50 grains are poured).
2. After the first pile: "Wet sand holds steeper walls. The sea makes it wet." (the tooltip points at the waterline).
3. When the budget is 40% used: "Bucket towers are packed sand. They hold up far better 🏰".
4. When the budget is 80% used and there's no flag: a pulsing flag button, "Plant your flag on top".
5. During the first tide: "Your flag must stay dry. Watch!"

Hints are stored per user in Redis (`user:{id}:stats.onboarded`), so they never repeat.

## 6.6 Result card content (the judges explicitly ask for a clear end state)
- A big number: **23.4 s**, or **TIDEPROOF! 🏆** if it survived the full tide.
- "#41 of 230 builders today · better than 82%"
- A streak flame: "🔥 5 days"
- **One primary button:** "Watch today's champion" (their replay)
- Secondary buttons: "See the beach", "Practice", "Share result"
- Footer: "New tide in 7 h 12 m · Tomorrow: Choppy Wednesday 🌊"

## 6.7 Copywriting voice
Playful and a little dramatic, like a beach lifeguard who loves gossip.
- Daily post titles: "🏖️ Day 12: King Tide. Bring a bigger bucket." / "🌊 Day 13: Rogue wave at 0:18. You've been warned."
- Fail lines (random but deterministic per day): "The sea sends its regards." / "Gone. Reduced to atoms." / "Your moat was more of a suggestion."

## 6.8 Accessibility checklist
- [ ] Text contrast ≥ 4.5:1 (ink on sky / card)
- [ ] Materials told apart by texture and brightness, not hue alone
- [ ] All buttons ≥ 44 × 44 px with visible focus states
- [ ] `prefers-reduced-motion`: no shake, softer foam
- [ ] Mute toggle visible on every expanded screen
- [ ] Works from 320 px to desktop widths; portrait-first
