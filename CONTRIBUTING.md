# Contributing to Verba by Hope Theory Labs

Thank you for contributing to **Verba**, built and maintained by **Hope Theory Labs**.

## Branch Strategy

We maintain two long-lived branches with clear responsibilities:

| Branch | Purpose | Stability Standard |
| --- | --- | --- |
| `main` | **Verba Stable Core** — lean, zero-database production release requiring only `GEMINI_API_KEY`. | Always deployable; all checks (`npm run check`) must pass. |
| `dev` | **Full Integrations** — extended enterprise integrations (Firebase, Google Workspace Company Brain, billing, concierge, onboarding). | Active integration branch; feature branches branch from and merge into `dev` first. |

### Feature Workflow

1. Create a short-lived branch from `dev` (or from `main` for Stable Core bug fixes):
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Keep pure domain logic (state machines, audio math, parsers, gating rules) decoupled under `src/utils/` with companion `*.test.ts` unit tests.
3. Follow the Hope Theory Labs brand tokens in `src/index.css` (`#0b1220` Obsidian, `#c59633` Burnished Gold, `#f7f8fa` Editorial Canvas) and keep accessibility intact (semantic HTML, ARIA labels, keyboard focus rings, and `prefers-reduced-motion` support).
4. Run the full verification gate locally before pushing:
   ```bash
   npm run check
   ```
   This runs TypeScript checking (`npm run lint`), all unit tests (`npm test`), and a full production build (`npm run build`).

## Commit Message Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` — new user-facing capability
- `fix:` — bug fix
- `perf:` — runtime or bundle performance optimization
- `docs:` — documentation updates
- `chore:` — build, CI, or repository maintenance
- `test:` — unit or integration tests

## Security Checklist

- Never commit `.env` files, API keys, service account JSONs, or private OAuth client secrets.
- Validate and bound all HTTP request bodies and WebSocket query parameters in `server.ts`.
- Keep all external AI SDK calls on the server side (`src/server/`).

## Contact

Questions about roadmap alignment or architecture? Reach the Hope Theory Labs engineering team at [hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com).
