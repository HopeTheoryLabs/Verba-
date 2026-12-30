<p align="center">
  <img src="public/assets/open-source/photos/business.jpg" alt="Hope Theory Labs — Verba Live Voice Interpreter" width="760" />
</p>

# Verba by Hope Theory Labs

**Real-time, browser-based voice interpretation for multilingual conversations.**

[![Verba CI](https://github.com/HopeTheoryLabs/Verba-/actions/workflows/ci.yml/badge.svg)](https://github.com/HopeTheoryLabs/Verba-/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933.svg)](https://nodejs.org/)

- **Source:** [HopeTheoryLabs/Verba-](https://github.com/HopeTheoryLabs/Verba-)
- **Issues:** [Report an issue](https://github.com/HopeTheoryLabs/Verba-/issues)
- **CI:** [Build and test status](https://github.com/HopeTheoryLabs/Verba-/actions/workflows/ci.yml)
- **Deployment:** [Deployment guide](docs/DEPLOYMENT.md)

Verba is a focused interpretation workspace for two-person conversations. It identifies the active language, translates speech in the appropriate direction, and provides audible translations, live captions, pronunciation support, configurable tone, and a face-to-face display mode.

The application is delivered as an installable, offline-capable PWA. It combines a React interface with a Node.js and WebSocket server, Firebase authentication and storage, and Google Gemini for online voice and text translation.

---

## About Verba

**Live app:** [Launch Verba](https://verba-htl.vercel.app/)

**Deployment guide:** [Deploy Verba](docs/DEPLOYMENT.md) · [Source code](https://github.com/HopeTheoryLabs/Verba-)

| Capability | Details |
| --- | --- |
| **Hands-free interpretation** | Automatically detects the selected source or target language and routes speech to the appropriate translation direction. |
| **Natural turn handling** | Defers translation until the speaker pauses, with natural (`1.2 s`), thoughtful (`2.2 s`), manual, and instant presets. |
| **Echo prevention** | Temporarily suspends microphone capture while translated audio is playing. |
| **Audio diagnostics** | Displays Web Audio latency, capture health, sample rate, network round-trip time, microphone status, and test-bus calibration. |
| **Broadcast-level monitoring** | Provides a 32-band spectrum analyzer and peak meter with peak hold, headroom indication, and clip status. |
| **Communication controls** | Supports polite and casual tone, phonetic guides, slow replay, saved phrases, live balance badge, and 5 UI locales (EN, BN, ES, JA, AR RTL). |
| **Dual-View mode** | Rotates the upper conversation panel 180° so two people seated opposite each other can read comfortably. |
| **Typed translation** | Supports text-based interpretation for noisy environments or language that needs precise wording. |
| **Offline phrase packs** | Includes regional medical, emergency, transit, dining, and hotel phrases for use without network access. |

### Service requirements

| Capability | Internet connection | Google sign-in |
| --- | :---: | :---: |
| Live voice and typed translation | Required | Required |
| Synced history and preferences | Required | Required |
| Saved offline phrase packs | Not required | Not required |

Offline mode provides a local phrasebook rather than unrestricted machine translation. It does not infer or fabricate a response when no saved phrase matches. When a phrase is only a close match, Verba presents the exact matched wording and prompts the user to verify it before use.

---

## Getting Started

### Prerequisites

- **Node.js 24 LTS** recommended (`>=22` supported; CI and Docker run Node 24 LTS)
- **npm 10+**
- **JDK 25+** (only required to run `npm run test:rules` locally with `firebase-tools@16`)
- A server-side **Gemini API key**
- A **Firebase project** with Google sign-in and Firestore. `firebase-applet-config.json` points to the Hope Theory Labs project; replace it to use your own.

### 1. Install dependencies

```bash
npm ci
```

### 2. Configure environment variables

Copy the example environment file and add your server-side API key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_server_side_api_key_here
PORT=3000
NODE_ENV=development
```

> **Security Note:** `GEMINI_API_KEY` is read exclusively by the Node.js server (`server.ts` / `src/server/gemini.ts`) and is never bundled into client-side JavaScript.

### 3. Start the local development server

```bash
npm run dev
```

Open `http://localhost:3000` in a modern browser with microphone access enabled.

---

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts the development server with hot reload on port `3000`. |
| `npm run build` | Builds the client to `dist/` and the server to `dist-server/`. |
| `npm start` | Runs a completed production build. |
| `npm run typecheck` | Runs strict TypeScript validation. |
| `npm run lint` | Runs oxlint and validates Firestore rules with ESLint. |
| `npm run check:structure` | Ensures component files in `src/components/` remain within 400 lines. |
| `npm run check:budgets` | Checks gzipped JavaScript and CSS against bundle budgets. |
| `npm test` | Runs unit and integration tests with Node's test runner. |
| `npm run test:rules` | Runs Firestore security-rules tests through the local emulator. |
| `npm run test:e2e` | Runs Chromium and WebKit Playwright journeys and WCAG 2.2 AA checks. |
| `npm run export:phrases-csv` | Exports bundled offline phrases to CSV for review. |
| `npm run smoke` | Starts the production build and verifies that the application is served correctly. |
| `npm run check` | Runs the complete local verification gate. |

---

## Project Structure

```text
.
├── server.ts                 # Entry point: reads config, starts HTTP and WebSocket, shuts down cleanly
├── src/
│   ├── App.tsx               # App shell, privacy/legal modals, and settings
│   ├── components/           # Modular screens and UI (all <= 400 lines)
│   ├── hooks/                # Shared live session, cloud account, Wake Lock, online status
│   ├── lib/                  # Browser side effects: live audio, speech, Firebase/App Check, error scrubbing
│   ├── server/               # HTTP API, live sessions, auth, App Check, quotas, rate limits, Gemini
│   └── utils/                # Pure logic: turn gate, Butterworth PCM DSP, language detection, offline phrases
├── public/                   # Icons, theme script, microphone worklet, /hospitality draft landing page
├── scripts/                  # Server bundling, structure/budget guards, phrase CSV export, smoke test
├── tests/                    # Firestore rules emulator tests and Playwright E2E/a11y suite
├── docs/                     # Architecture, deployment, hospitality review, runbook, roadmap, checklists
├── firestore.rules           # Who can read and write what (audited 5/5, 24 emulator tests in CI)
└── firestore.indexes.json    # Index that loading history needs
```

---

## Deployment

The maintained deployment guide is [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). It covers Docker, Vercel, Google Cloud Run, Firebase configuration, post-deployment checks, and rollback.

Supported operations links:

- [Runbook](docs/RUNBOOK.md) — production monitoring, incident response, secret rotation, and rollback
- [Launch checklist](docs/LAUNCH_CHECKLIST.md) — release and launch gates
- [CI workflow](.github/workflows/ci.yml) — automated verification and container smoke tests
- [Vercel configuration](vercel.json) — hosting routes and security headers
- [Dockerfile](Dockerfile) — production container build (`node:24-alpine`)

### Quick container deployment

```bash
docker build -t verba:production .
docker run --rm -d --name verba -p 8080:8080 \
  -e GEMINI_API_KEY="your_key" verba:production
node scripts/smoke.mjs http://127.0.0.1:8080
```

Deploy the Firestore rules and index once and after every change:

```bash
npx firebase-tools deploy --only firestore --project YOUR_PROJECT_ID
```

Before launch:

1. Add the final domain under **Firebase Authentication → Settings → Authorized domains**.
2. Restrict the browser API key to your production and staging domains.
3. Enable App Check for production where applicable.
4. Set Gemini quotas and GCP billing budgets.
5. Run the production smoke test and record the exact deployed URL and commit SHA.

On Cloud Run, deploy with `--timeout=3600`. The default five-minute timeout ends live WebSocket sessions. `.env.example` lists every supported setting.

Rate limits, WebSocket tickets, and session counts are currently held in memory. Run **one instance** until shared storage is implemented (see the [roadmap](docs/ROADMAP.md)).

---

## Documentation

- [Deployment Guide](docs/DEPLOYMENT.md) — Docker, Vercel, Cloud Run, Firebase, verification, and rollback.
- [Architecture Guide](docs/ARCHITECTURE.md) — Deep dive into the audio pipeline, speech pause gating, WebSocket protocol, and PWA caching.
- [Hospitality Landing Page Review](docs/HOSPITALITY_LANDING.md) — Release checklist and contact handling for the `/hospitality` draft route.
- [Roadmap](docs/ROADMAP.md) — What 10/10 means for Verba and the route to it.
- [Work packages](docs/WORK_PACKAGES.md) — Steps and a pass/fail test for every roadmap item.
- [Launch checklist](docs/LAUNCH_CHECKLIST.md) — What must be true before a release.
- [Changelog](CHANGELOG.md) — Version history and release notes.
- [Contributing Guide](CONTRIBUTING.md) — Engineering workflow, testing standards, and PR expectations.
- [Security Policy](SECURITY.md) — Threat model, API key handling, and vulnerability reporting.

---

## License & Attribution

Copyright © 2026 **Hope Theory Labs**. Licensed under the [Apache License 2.0](LICENSE).

For product inquiries, enterprise partnerships, or support, contact **Hope Theory Labs** at [hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com).
