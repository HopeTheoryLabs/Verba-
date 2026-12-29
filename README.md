<p align="center">
  <img src="public/assets/open-source/photos/business.jpg" alt="Hope Theory Labs — Verba Live Voice Interpreter" width="760" />
</p>

# Verba by Hope Theory Labs

**A precision voice interpreter for real-time conversations between two languages.**

Two people talk. Verba listens, works out which language was spoken, and speaks the translation aloud with live captions, tone control, pronunciation guides, and real-time broadcast audio metering. It runs in the browser and installs as an offline-capable PWA.

---

## What it does

| Feature | How it works |
| --- | --- |
| **Hands-free conversation** | Detects which of the two chosen languages was spoken and translates in the right direction. |
| **Waits for you to finish** | Holds speech until you pause: 1.2 s, 2.2 s, manual, or instant. |
| **No echo loops** | Pauses the microphone while the translated voice is playing. |
| **Studio Audio Diagnostic Monitor** | Live top-console telemetry for Web Audio latency, buffer health, sample rate, link RTT, Mic Check, and silent Test Bus calibration. |
| **32-Band Broadcast Spectrum & Peak dB Meter** | Retina-scaled 60fps FFT spectrum (`60 Hz–8 kHz`) with falling peak-hold caps, `-6 dB` headroom marker, and clip latch. |
| **Polite / Casual tone & phonetic guides** | Switch register, toggle `0.8×` slow replay, star favorite phrases into a personal phrasebook, and toggle full English / Bengali (`EN`/`বাংলা`) UI. |
| **Dual-View** | Turns the top half of the screen 180° for someone sitting opposite. |
| **Typed translation** | For noisy places or exact wording. |
| **Offline phrases** | Nine language packs of 5 to 10 saved phrases (medical, emergency, transit, dining, hotel). |

### What needs what

| | Internet | Google sign-in |
| --- | --- | --- |
| Live voice and typed translation | Yes | Yes |
| Synced history and preferences | Yes | Yes |
| Offline phrases | No | No |

Offline mode is a phrasebook, not a translator. If no saved phrase means what you said, Verba says so instead of guessing. A similar phrase is shown as itself and marked to be checked before use.

---

## Quick Start

### Prerequisites

- **Node.js 22+** (LTS)
- **npm 10+**
- A server-side **Gemini API key**
- A **Firebase project** with Google sign-in and Firestore. `firebase-applet-config.json` points to the Hope Theory Labs project; replace it to use your own.

### 1. Install Dependencies

```bash
npm ci
```

### 2. Configure Environment Variables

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

### 3. Start Local Development Server

```bash
npm run dev
```

Open `http://localhost:3000` in a modern browser with microphone access enabled.

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload on port `3000`. |
| `npm run build` | Builds the client into `dist/` and the server into `dist-server/`. |
| `npm start` | Runs the production build. Run `npm run build` first. |
| `npm run typecheck` | Strict TypeScript check. |
| `npm run lint` | Lints the code (oxlint) and the Firestore rules (ESLint). |
| `npm run check:structure` | Verifies every `src/components/*.tsx` file stays `<= 400` lines. |
| `npm run check:budgets` | Verifies gzipped production JS/CSS chunks stay within bundle budgets. |
| `npm test` | Unit and integration tests, using Node's test runner. No network needed. |
| `npm run test:rules` | Runs 21 Firestore security-rules tests against the local Firestore Emulator. |
| `npm run test:e2e` | Runs Playwright Chromium & WebKit E2E + WCAG 2.2 AA axe-core tests. |
| `npm run export:phrases-csv` | Exports all 67 bundled offline phrases to a UTF-8 CSV for native/medical review. |
| `npm run smoke` | Starts the production build and checks that it really serves the app. |
| `npm run check` | Runs typecheck, lint, structure, unit tests, build, bundle budgets, and smoke test. |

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
├── public/                   # Icons, theme script, microphone worklet
├── scripts/                  # Server bundling, structure/budget guards, phrase CSV export, smoke test
├── tests/                    # Firestore rules emulator tests and Playwright E2E/a11y suite
├── docs/                     # Architecture, runbook, roadmap, work packages, launch checklist
├── firestore.rules           # Who can read and write what (tested in CI)
└── firestore.indexes.json    # Index that loading history needs
```

---

## Deployment

```bash
docker build -t verba .
docker run -p 8080:8080 -e GEMINI_API_KEY="your_key" verba
node scripts/smoke.mjs http://localhost:8080
```

Deploy the Firestore rules and index once, and again whenever they change. Without the index, saved history cannot load:

```bash
npx firebase-tools deploy --only firestore --project YOUR_PROJECT_ID
```

Before launch, in the Firebase and Google Cloud consoles:

1. Add your domain under **Authentication → Settings → Authorized domains**.
2. Restrict the browser API key to your domains.
3. Set a budget alert and quota limits for the Gemini API.

On Cloud Run, deploy with `--timeout=3600`. The default ends every live connection after 5 minutes.

Rate limits, WebSocket tickets and session counts are kept in memory, so run **one instance** until they move to shared storage (see the [roadmap](docs/ROADMAP.md)). `.env.example` lists every setting.

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md) — Deep dive into the audio pipeline, speech pause gating, WebSocket protocol, and PWA caching.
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
