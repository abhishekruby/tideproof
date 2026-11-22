# Devvit Feedback Log

For the Feedback Award survey (5 × $200). Log issues *when they happen*: what you tried, what happened, what you expected, and a suggested fix.

## Platform / docs issues
- 2026-11-22: **Node version mismatch in the docs.** The template's AGENTS.md says "Node.js v22 serverless environment", but `.nvmrc` and `package.json` `engines` require Node ≥ 24 (the quickstart says 24.18.0+). Suggestion: make AGENTS.md match the quickstart.
- 2026-11-22: **The template file tree doesn't match AGENTS.md.** AGENTS.md describes `src/server/trpc.ts` and tRPC v11, but the React template ships plain Hono routes (`routes/api.ts`) with no tRPC. This is confusing for AI-assisted developers, who are the audience AGENTS.md is written for.

## Helped others (Devvit Helpers prize)
| Date | Where | Question | Link |
|---|---|---|---|
