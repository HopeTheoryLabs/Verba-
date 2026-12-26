<p align="center">
  <img src="docs/images/verba-hero.jpeg" alt="Hope Theory Labs — Verba Live Voice Interpreter" width="760" />
</p>

# Verba by Hope Theory Labs

**Real-time, hands-free multilingual voice interpreter engineered for business travelers and global teams.**

> *Your data. Connected. Your business. Smarter.*

Verba delivers low-latency speech-to-speech interpretation with automatic bilingual language detection, an adaptive noise-floor speech pause gate so speakers are never cut off mid-sentence, zero-rerender 60fps acoustic visualizers with tactile haptic cues, face-to-face Dual-View split captions with Arabic RTL support, and real lazy-loaded IndexedDB/Cache offline language packs for 18 languages packaged as an installable Progressive Web App (PWA).

---

## Core Capabilities

| Capability | Description |
| --- | --- |
| **Hands-Free Auto-Detect** | Listens continuously across any of 19 supported languages, detects which participant spoke, and interprets automatically without manual speaker switching. |
| **Adaptive Speech Turn Gate** | Buffers audio with anti-aliased 48kHz→16kHz streaming resampling, adaptive background noise-floor tracking, pre-roll syllable retention, and 320ms post-playback echo hangover guard. Supports **Natural Pause (1.2s)**, **Thoughtful (2.2s)**, **Manual (Tap to Send)**, and **Instant (Live)** modes. |
| **iOS & Mobile Audio Parity** | Single gesture-unlocked Web Audio context for both mic capture and TTS playback, zero-allocation AudioWorklet ring buffer, Screen Wake Lock, and active call preservation across tabs. |
| **Zero-Login Abuse Shield** | Cloudflare Turnstile + short-lived HMAC-SHA256 session tokens, strict WebSocket `Origin` CSWSH protection, canonical server-side language allowlists (prompt-injection safe), per-IP/global concurrency & duration caps, and pluggable Memory/Redis rate limiting. |
| **Dual-View & Privacy-First UX** | 180° rotated top speaker pane, Arabic RTL layout, clean empty first-run state, opt-in local history with one-tap **Private (Not Saved)** toggle, Undo Clear, and TXT/Markdown/JSON export. |
| **Real Offline Packs & PWA** | 18 downloadable JSON packs (`public/packs/*.v2.json`) fetched on demand with live progress bars, stored in IndexedDB + Cache API, supporting bidirectional search, two-pack pivoting, and browser Web Speech fallback. |

---

## Quick Start

### Prerequisites

- **Node.js 22.x** (LTS) & **npm 10+**
- A server-side **Gemini API key** (`GEMINI_API_KEY`)

### 1. Install Dependencies

```bash
npm ci
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Set `GEMINI_API_KEY` (and `SESSION_SECRET` / `ALLOWED_ORIGINS` / optional `TURNSTILE_*`, `REDIS_URL`, `SENTRY_DSN` for production).

### 3. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000` in a modern browser with microphone access enabled.

---

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts the Express + Vite middleware development server on port `3000`. |
| `npm run build` | Builds the production Vite PWA (`dist/`) and compiled Node server (`dist/server.js`). |
| `npm start` | Runs the compiled production server (`NODE_ENV=production npm start`). |
| `npm run typecheck` | Runs strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`). |
| `npm run lint` | Runs ESLint across TypeScript, React Hooks, JSX Accessibility, and client/server import boundaries. |
| `npm test` | Executes Vitest unit, server/WebSocket integration, and React component/a11y suites. |
| `npm run test:coverage` | Runs all tests with V8 coverage reporting. |
| `npm run check` | Runs `typecheck`, `lint`, `test`, and `build` sequentially. |

---

## Production Deployment (Docker / Google Cloud Run)

Verba compiles its server into `dist/server.js` and ships a minimal non-root Alpine `Dockerfile`:

```bash
docker build -t hope-theory-labs/verba:2.0.0 .
docker run -p 8080:8080 \
  -e GEMINI_API_KEY="your_key" \
  -e SESSION_SECRET="replace-with-32-plus-char-random-secret" \
  -e ALLOWED_ORIGINS="https://your-domain.example" \
  hope-theory-labs/verba:2.0.0
```

Health & readiness probes:
- `GET /healthz` — process liveness probe (`200 OK`)
- `GET /readyz` — readiness probe verifying `GEMINI_API_KEY`, compiled client bundle, and rate-limit store health (`200` / `503`)
- `GET /metrics` — Prometheus metrics (bearer-token protected via `METRICS_TOKEN` in production)

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [Contributing Guide](CONTRIBUTING.md)

## License

Copyright © 2026 **Hope Theory Labs**. Licensed under the [Apache License 2.0](LICENSE).
