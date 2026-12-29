# Contributing to Verba by Hope Theory Labs

Thank you for contributing to **Verba**, built and maintained by **Hope Theory Labs**.

## Branches

`main` is the release branch and must always be deployable. Work happens on short-lived branches that are merged through a pull request with green CI.

### Feature Workflow

1. Create a short-lived branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Keep pure domain logic (state machines, audio math, parsers, gating rules) decoupled under `src/utils/` with companion `*.test.ts` unit tests.
3. Follow the Hope Theory Labs studio design tokens in `src/index.css` (`#EFECE6` Stone Canvas, `#FAFAF7` Studio Deck, `#111110` Carbon Ink, `#D9381E` Broadcast Vermilion) and keep accessibility intact (semantic HTML, ARIA labels, keyboard focus rings, and `prefers-reduced-motion` support).
4. Run the full verification gate locally before pushing:
   ```bash
   npm run check
   ```
   This runs the type check, linters, tests, production build and smoke test, the same as CI.
5. Use npm only. `package-lock.json` is the single lockfile; commit it with any dependency change.
6. Changing the offline matcher? Add the risky phrase to `src/utils/offlineSafety.test.ts` first.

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
- Validate and bound all HTTP request bodies and WebSocket query parameters in `src/server/validation.ts`.
- Keep all external AI SDK calls on the server side (`src/server/`).

## Contact

Questions about roadmap alignment or architecture? Reach the Hope Theory Labs engineering team at [hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com).
