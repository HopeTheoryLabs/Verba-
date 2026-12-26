# Verba Technical Architecture

**Product:** Verba (`v2.0.0` · Stable Core)  
**Company:** Hope Theory Labs  
**Contact:** hopetheorylabs@gmail.com

---

## 1. High-Level System Overview

Verba pairs a compiled Express + WebSocket Node 22 backend (`src/server/app.ts` compiled to `dist/server.js`) with a modular Vite/React 19 PWA client (`src/`).

- **Auth & Abuse Shield (`src/server/security.ts`, `src/server/rateLimit.ts`)**: `POST /api/session` (optional Cloudflare Turnstile + HMAC-SHA256 short-lived tokens), strict `Origin` CSWSH enforcement, Zod input validation, canonical server-side language lookup, and pluggable Memory/Redis rate limiting + WebSocket concurrency/duration/bandwidth quotas.
- **Audio Pipeline (`src/lib/audioBridge.ts`, `src/utils/audioPcm.ts`, `src/utils/speechTurnGate.ts`)**:
  - Single gesture-unlocked `AudioContext` shared across capture, 24 kHz Live playback, and `playTravelTts` for iOS Safari reliability.
  - Zero-allocation `Float32Array(2048)` AudioWorklet ring buffer connected to a zero-gain sink.
  - 2nd-order Butterworth anti-aliased `StreamingResampler` (phase-continuous 48kHz/44.1kHz → 16kHz PCM16).
  - Adaptive noise-floor `SpeechTurnGate` with onset/offset hysteresis, `240 ms` minimum speech click rejection, `360 ms` silence tail, `320 ms` post-playback echo hangover cooldown, and optional external neural VAD probability input.
  - Screen Wake Lock (`navigator.wakeLock`) and `devicechange` / `track.onended` resilience.
- **WebSocket Protocol (`/ws/translate`)**:
  1. Server verifies `Origin` before upgrade (`403` on mismatch) and attaches `close`/`error` listeners synchronously before any async work.
  2. Client sends `{ "type": "hello", "token": "...", "sourceLang": "en", "targetLang": "ja", "autoDetect": true, "voicePreset": "mirror", "silenceMs": 450, "resumptionHandle": "..." }` within `5s` (zero secrets in URL query params).
  3. Server enforces `10s` upstream connect timeout, `1 MB` client backpressure guard, `25s` ping/pong heartbeats, and immediate upstream cleanup if a client disconnects mid-handshake.
- **Real Offline Packs (`public/packs/*.v2.json`, `src/lib/offlinePackStore.ts`)**:
  - 18 non-English language packs served as static JSON assets excluded from the main JS bundle and Workbox precache.
  - Downloaded on demand with real HTTP streaming progress into IndexedDB + Cache API, supporting bidirectional search and two-pack pivoting (`src/utils/offlinePacks.ts`).
- **Observability (`src/server/logger.ts`, `src/server/metrics.ts`, `src/server/sentry.ts`, `src/lib/sentryClient.ts`)**:
  - Pino structured JSON logs with strict PII/transcript redaction.
  - `/healthz`, `/readyz`, and `/metrics` (Prometheus text format).
  - Optional PII-scrubbed Sentry client & server error capture.
