<p align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image_3c4b1340.jpeg" alt="Hope Theory Labs — Verba Live Voice Interpreter" width="760" />
</p>

# Verba by Hope Theory Labs

**Real-time, hands-free multilingual voice interpreter engineered for business travelers and global teams.**

> *Your data. Connected. Your business. Smarter.*

Verba delivers low-latency speech-to-speech interpretation with automatic bilingual language detection, intelligent speech pause gating so speakers are never cut off mid-sentence, animated audio wave visualizers with tactile haptic feedback, face-to-face Dual-View split captions, and downloadable offline language packs packaged as an installable Progressive Web App (PWA).

---

## Core Capabilities

| Capability | Description |
| --- | --- |
| **Hands-Free Auto-Detect** | Listens continuously across a chosen language pair, detects which participant spoke, and interprets automatically without manual speaker switching. |
| **Speech Turn Delay Gate** | Buffers audio with pre-roll syllable protection and waits for a natural pause before committing turns—eliminating premature mid-sentence interruptions. Supports **Natural Pause (1.2s)**, **Thoughtful (2.2s)**, **Manual (Tap to Send)**, and **Instant (Live)** modes. |
| **Half-Duplex Echo Guard** | Automatically pauses microphone capture while translated voice output is playing so speakers never trigger feedback loops. |
| **Animated Wave Visualizers & Haptics** | Smooth 60fps acoustic waveforms for recording, pause countdowns, translation, and playback, paired with semantic Web Vibration API haptic cues and visual pulse feedback. |
| **Dual-View Face-to-Face Mode** | Flips the top speaker pane 180° for across-the-table meetings, client visits, and airport or hotel desks. |
| **Offline Language Packs & PWA** | Downloadable travel and business phrase packs stored locally on-device with Web Speech fallback playback, offline network detection, and one-tap PWA installation. |

---

## Branch Architecture

Hope Theory Labs maintains a disciplined two-branch release model so production stability is never compromised by experimental integrations:

- **`main` (`Stable Core` — current branch)**: Lean, zero-external-database production core requiring only `GEMINI_API_KEY`. Fast boot, minimal attack surface, local browser persistence, and full voice + offline interpreter functionality.
- **`dev` (`Full Integrations`)**: Active development branch housing extended enterprise integrations (Firebase Authentication & Firestore cloud sync, Google Workspace Company Brain integration for Drive/Docs/Sheets/Calendar, Voice Concierge, and global/regional billing architecture).

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow for promoting verified features from `dev` to `main`.

---

## Quick Start

### Prerequisites

- **Node.js 22+** (LTS)
- **npm 10+**
- A server-side **Gemini API key**

### 1. Install Dependencies

```bash
npm install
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

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts the Express + Vite middleware development server on port `3000`. |
| `npm run build` | Builds the optimized production client bundle and PWA service worker into `dist/`. |
| `npm start` | Runs the production Express + WebSocket server (`NODE_ENV=production npm start`). |
| `npm run lint` | Runs strict TypeScript typechecking (`tsc --noEmit`). |
| `npm test` | Executes the unit test suite (`src/utils/*.test.ts`) using Node's native test runner via `tsx`. |
| `npm run check` | Runs `lint`, `test`, and `build` sequentially—identical to CI validation. |
| `npm run clean` | Removes generated build artifacts (`dist/`, `dev-dist/`). |

---

## Project Structure

```text
.
├── server.ts                      # Express HTTP + WebSocket server, healthz, security headers, graceful shutdown
├── index.html                     # Entry HTML with OpenGraph, Twitter Cards & Schema.org JSON-LD
├── vite.config.ts                 # Vite + Tailwind v4 + Workbox PWA + vendor chunk splitting
├── Dockerfile                     # Multi-stage non-root Alpine container for Cloud Run / Docker
├── docs/
│   └── ARCHITECTURE.md            # Audio pipeline, turn gate, WebSocket protocol & caching specs
├── public/                        # PWA icons, SVG favicon, and Hope Theory Labs brand assets
└── src/
    ├── App.tsx                    # Root shell with lazy-loaded Offline Packs and ErrorBoundary
    ├── index.css                  # Hope Theory Labs design tokens (Obsidian & Burnished Gold) & animations
    ├── components/
    │   ├── BrandMark.tsx          # Geometric HTL monogram & corporate footer
    │   ├── ErrorBoundary.tsx      # Branded crash recovery boundary
    │   ├── InterpreterView.tsx    # Live voice interpreter, Dual-View mode & transcript timeline
    │   ├── OfflineIndicator.tsx   # Offline status banner
    │   ├── OfflinePacksView.tsx   # Downloadable offline phrase packs & local audio playback
    │   ├── PWAInstallButton.tsx   # Install prompt trigger
    │   ├── SoundWaveVisualizer.tsx# Animated 60fps acoustic waveform & pause countdown bar
    │   └── TopBar.tsx             # Desktop header & mobile bottom navigation
    ├── hooks/                     # Online state and PWA installation hooks
    ├── lib/
    │   └── audioBridge.ts         # Web Audio PCM16 capture, SpeechTurnGate integration & 24kHz playback
    ├── server/
    │   └── gemini.ts              # Server-side Live API, quick text translation & TTS helpers
    └── utils/                     # Pure decoupled logic + unit tests (*.test.ts)
        ├── audioPcm.ts            # Float32 <-> PCM16 base64 encoding/decoding & RMS metering
        ├── bilingualAutoDetect.ts # Script & language pair detection helpers
        ├── haptics.ts             # Semantic Web Vibration API cues & visual fallback trigger
        ├── interpreterState.ts    # Conversation turn management & language pair utilities
        ├── languages.ts           # Supported languages, BCP-47 locales & voice presets
        ├── offlinePacks.ts        # Curated offline phrase packs & fuzzy search
        └── speechTurnGate.ts      # Utterance buffering, pre-roll & silence pause timer engine
```

---

## Production Deployment

### Docker / Google Cloud Run

Verba ships with a hardened, multi-stage, non-root `Dockerfile` and a `/healthz` readiness endpoint:

```bash
# Build container image
docker build -t hope-theory-labs/verba:1.1.0 .

# Run container locally
docker run -p 8080:8080 -e GEMINI_API_KEY="your_key" hope-theory-labs/verba:1.1.0
```

Verify health:

```bash
curl http://localhost:8080/healthz
```

Expected response:

```json
{
  "status": "ok",
  "service": "verba",
  "vendor": "Hope Theory Labs",
  "edition": "stable-core",
  "version": "1.1.0",
  "uptimeSeconds": 12
}
```

### Production Runtime Characteristics

- **Immutable Asset Caching**: Hashed `/assets/*` bundles are served with `Cache-Control: public, max-age=31536000, immutable`, while `index.html`, `sw.js`, and `manifest.webmanifest` use `Cache-Control: no-cache` so PWA updates activate cleanly.
- **WebSocket Resilience**: Connections to `/ws/translate` enforce a 256 KB frame payload cap and 25-second ping/pong heartbeats to clean up abandoned clients and upstream sessions.
- **Graceful Shutdown**: Handles `SIGTERM` and `SIGINT` by closing active WebSocket clients cleanly before exiting.

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md) — Deep dive into the audio pipeline, speech pause gating, WebSocket protocol, and PWA caching.
- [Changelog](CHANGELOG.md) — Version history and release notes.
- [Contributing Guide](CONTRIBUTING.md) — Engineering workflow, testing standards, and PR expectations.
- [Security Policy](SECURITY.md) — Threat model, API key handling, and vulnerability reporting.

---

## License & Attribution

Copyright © 2026 **Hope Theory Labs**. Licensed under the [Apache License 2.0](LICENSE).

For product inquiries, enterprise partnerships, or support, contact **Hope Theory Labs** at [hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com).
