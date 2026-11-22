# Stage 10 — Setup

## Done (2026-11-22)
- Project scaffolded from Reddit's official template [`reddit/devvit-template-react`](https://github.com/reddit/devvit-template-react) (Devvit 0.15.4, React 19, Hono, Tailwind 4, Vite 8, TS 6). The template's git history was removed and a fresh repo started on `main`.
- App name set to `tideproof` in `package.json` and `devvit.json`.
- Node **24.18.0** installed with nvm (your default stays 22.14; this folder uses `.nvmrc`).
- Dependencies installed; `npm run build` and `npm run test:types` checked.

## Every time you open a terminal here
```bash
nvm use
```

## Your one-time steps (only you can do these)
1. **Log in to Devvit.** This opens a browser so you can authorise your Reddit account:
   ```bash
   npm run login
   ```
2. **Start playtest** (creates a private dev subreddit and a test post, then prints a URL):
   ```bash
   npm run dev
   ```
3. If the name `tideproof` is already taken on Devvit, the CLI will say so. We'll then rename it to `tideproof-game` in `package.json` and `devvit.json`.

## Useful commands
| Command | What it does |
|---|---|
| `npm run toy` | Local M1 toy (no Reddit). Prints a Network URL; open it + `/toy.html` on a phone on the same Wi-Fi. `/audio-test.html` plays each sound on its own, `/fx-test.html` fires each particle effect |
| `npm run dev` | Playtest on Reddit with live reload |
| `npm run build` | Production build |
| `npm run test:types` | Type-check |
| `npm run lint` | Lint |
| `npm run test:unit` | Unit tests (`src/**/*.test.ts`) |
| `npm run deploy` | Type-check + lint + upload a new version |
| `npm run launch` | Deploy + submit for review / publish |

## Note for this laptop
In Claude Code's sandbox, npm's cache folder (`~/.npm`) is read-only, so installs from Claude use `--cache $TMPDIR/npm-cache`. In your own terminal, plain `npm install` works.
