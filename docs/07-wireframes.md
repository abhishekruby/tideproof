# Stage 7 — Wireframes

Low-fidelity, mobile portrait (about 390 × 844). The inline post is shown at "regular" post height.

## W1 — Inline splash (in the feed, tap-only)
```
┌───────────────────────────────────────┐
│  TIDEPROOF               Day 12 · 🔥5 │
│                                       │
│      ~ ~ ~  animated tiny waves ~ ~   │
│        ▲▲   (static mini castle)      │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  │
│                                       │
│  Today: KING TIDE 🌊🌊🌊               │
│  Rogue wave at 0:18 · Item: driftwood │
│  Best today: u/sandy_k — 27.1 s 👑    │
│                                       │
│      ┌───────────────────────────┐    │
│      │   BUILD YOUR CASTLE  ▶    │    │  ← requestExpandedMode('game')
│      └───────────────────────────┘    │
│        231 builders today             │
└───────────────────────────────────────┘
After playing, the button becomes "YOUR CASTLE: 23.4 s · #41 → See the beach"
```

## W2 — Build (expanded)
```
┌───────────────────────────────────────┐
│ ✕   Day 12 · King Tide        🔊  ↶   │  ← close, mute, undo
│ Sand ███████████░░░░░░  1,320 / 2,100 │  ← budget meter
├───────────────────────────────────────┤
│               sky                      │
│                                       │
│            ▲   ▲                       │
│           ███ ███      (your castle)   │
│          █████████                     │
│  ═══════════════════════  ≈≈≈≈≈≈≈≈≈≈  │  ← sea waits on the right
│  ▓▓▓▓▓▓▓▓▓▓ beach floor ▓▓▓▓▓▓▓▓▓▓▓▓  │
│                                       │
│  💡 "Tap to stack bucket towers 🏰"   │  ← contextual hint (first run)
├───────────────────────────────────────┤
│ [🏰 Bucket] [🪣 Pour] [⛏ Dig] [🪵 Item] [🚩]│  ← tool bar (one active)
│ ┌───────────────────────────────────┐ │
│ │      BRING THE TIDE  🌊           │ │  ← disabled until the flag is planted
│ └───────────────────────────────────┘ │
└───────────────────────────────────────┘
```

## W3 — Tide (expanded)
```
┌───────────────────────────────────────┐
│            ⏱ 18.6 s                    │  ← big timer, counts while the flag is dry
│       🌊 ROGUE WAVE!                   │  ← event banner (only when it happens)
├───────────────────────────────────────┤
│          🚩                            │
│          █▓   ░░                       │
│        ▓▓▓▓▓≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈  │  ← water carving the walls
│  ≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈  │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  │
├───────────────────────────────────────┤
│  Tide ▓▓▓▓▓▓▓▓▓▓▓░░░░░  (progress)    │  ← how long until the full tide
│          [ ⏩ 2× ]                     │  ← speed toggle (cosmetic, same result)
└───────────────────────────────────────┘
```

## W4 — Result card (expanded)
```
┌───────────────────────────────────────┐
│               23.4 s                   │
│     "Your moat was more of a          │
│          suggestion."                  │
│                                       │
│   #41 of 230 · better than 82%        │
│   🔥 5-day streak                      │
│                                       │
│  ┌─────────────────────────────────┐  │
│  │  ▶ WATCH TODAY'S CHAMPION       │  │  ← primary
│  └─────────────────────────────────┘  │
│  [ 🏖 See the beach ] [ ↻ Practice ]   │
│  [ 💬 Share result ]                   │  ← opt-in user action
│                                       │
│  New tide in 7h 12m · Tomorrow: Choppy │
└───────────────────────────────────────┘
```

## W5 — The beach (expanded)
```
┌───────────────────────────────────────┐
│ ←  Today's beach · 230 castles        │
├───────────────────────────────────────┤
│ 👑 #1 u/sandy_k  27.1 s   ┌────────┐  │
│                           │ ▲▲ ███ │  │  ← thumbnail drawn from the build
│                           └────────┘  │
│ #2 u/moatboss   26.0 s    ┌────────┐  │
│                           │  ▲███  │  │
│                           └────────┘  │
│ ... (list, lazy loaded, top 50)       │
│ ─────────────────────────────────────  │
│ YOU #41 u/you   23.4 s    ┌────────┐  │  ← pinned at the bottom
│                           │ ▲ ██   │  │
│                           └────────┘  │
└───────────────────────────────────────┘
Tap any row → W6 Replay
```

## W6 — Replay (expanded)
```
┌───────────────────────────────────────┐
│ ←  u/sandy_k's castle · 27.1 s 👑     │
├───────────────────────────────────────┤
│        (same view as W3, but read-only)│
├───────────────────────────────────────┤
│   [ ⏮ Restart ]  [ ⏩ 2× ]  [ 🏗 Try ] │  ← "Try" = practice with today's tide
└───────────────────────────────────────┘
```

## Screen flow
```
W1 Inline ──tap──► W2 Build ──tide──► W3 Tide ──end──► W4 Result
                     ▲                                  │   │
                     └──────────── Practice ────────────┘   ├──► W5 Beach ──tap──► W6 Replay
                                                             └──► W6 Replay (champion)
```

**Next design step (during development):** a high-fidelity mock built directly in code (the real canvas and palette) on day 2, reviewed on a real phone before any more UI work.
