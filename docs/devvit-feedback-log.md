# Devvit Feedback Log

For the Feedback Award survey (5 × $200). Log issues *when they happen*: what you tried, what happened, what you expected, and a suggested fix.

## Platform / docs issues
- 2026-11-22: **Node version mismatch in the docs.** The template's AGENTS.md says "Node.js v22 serverless environment", but `.nvmrc` and `package.json` `engines` require Node ≥ 24 (the quickstart says 24.18.0+). Suggestion: make AGENTS.md match the quickstart.
- 2026-11-22: **The template file tree doesn't match AGENTS.md.** AGENTS.md describes `src/server/trpc.ts` and tRPC v11, but the React template ships plain Hono routes (`routes/api.ts`) with no tRPC. This is confusing for AI-assisted developers, who are the audience AGENTS.md is written for.
- 2026-11-22: **`test:unit` can't run multi-file TypeScript tests out of the box.** The template's script uses `node --experimental-strip-types`, which needs explicit `.ts` import paths, but the template tsconfig rejects `.ts` imports (`allowImportingTsExtensions` is off, and it needs `noEmit`/`emitDeclarationOnly`). There's also no tsconfig that gives test files Node types. Suggestion: ship one sample test that imports a shared module, plus the tsconfig settings it needs.

- 2026-12-07: **`devvit playtest` fails with a bare "fetch failed" on a slower network.** The WebView asset PUT to `reddit-service-devvit-webview-assets.s3.us-east-1.amazonaws.com` timed out. Node 24's happy-eyeballs gives each address 250 ms (`autoSelectFamilyAttemptTimeout`); S3 took about 300 ms to connect from India, so every attempt was abandoned, while curl connected fine. It took an hour and patching the CLI to see the real cause, because the CLI hides `error.cause` when its message is empty. Fix: `NODE_OPTIONS=--no-network-family-autoselection`. Suggestions: set that (or a longer attempt timeout) in the CLI, retry failed uploads, and print the AggregateError causes.
- 2026-12-07: **Client source maps are uploaded by default.** They were 5 MB of a 6.5 MB upload, which made the timeout above much more likely. Suggestion: don't upload `*.map` WebView assets, or make that opt-in.
- 2026-12-07: **The "app doesn't exist yet" error after `devvit init`.** A project made from the template already has `devvit.json`, so `devvit init` says "already initialized", but playtest says the app doesn't exist. Only `devvit init --force` (which sounds destructive) registers the name. Suggestion: have playtest offer to register the app.

- 2026-12-08: **The app's own account (u/tideproof) shows "Account suspended".** Seen on the Day 2 post in r/tideproof_dev, which the scheduler created as the app; the post needed a mod approval. The developer gets no notice and has no way to appeal for an app account, and a suspended app account may stop the daily scheduler post on the day judging starts. Suggestions: exempt app accounts from automated spam suspension (or notify the developer), and document how to appeal for one.

## Helped others (Devvit Helpers prize)
| Date | Where | Question | Link |
|---|---|---|---|
