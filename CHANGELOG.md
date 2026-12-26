# Changelog

All notable changes to **Verba by Hope Theory Labs** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] — 2026-12-25

### Fixed (Stop-Ship Production & Packaging)
- **Production SPA Routing**: Fixed Express 4 root & deep-link `404 Cannot GET /` by replacing Express 5 `/{*splat}` syntax with Express 4 catch-all routing and dynamic `resolveDistDir()` for compiled `dist/server.js`.
- **Deterministic Packaging & Docker**: Standardized on Node.js 22 + `npm` (`package-lock.json`), removed conflicting `esbuild` & stale `bun.lock`, purged unused `firebase` deps and `firebase-applet-config.json`, fixed `.dockerignore` stripping PWA `.png` icons, and compiled `server.ts` → `dist/server.js` (zero runtime `tsx` in Docker).
- **PWA Precache Hygiene**: Eliminated duplicate manifest icon precaching and moved the 352 KB README hero image out of `public/` (`docs/images/verba-hero.jpeg`), replacing it with a 24 KB `/og-verba.jpg` excluded from Workbox precache.

### Added (Security, Audio, Offline, UX, Testing & Observability)
- **Zero-Login Abuse & Cost Shield**: Added `POST /api/session` (optional Cloudflare Turnstile + short-lived HMAC-SHA256 tokens), strict `Origin` CSWSH/CORS checks, `zod` input validation with server-side canonical language allowlists, pluggable Memory/Redis rate limiting, per-IP/global WebSocket concurrency & duration caps, audio bandwidth ceilings, `helmet` strict CSP (external `/theme-init.js`), and HSTS.
- **Hardened Real-Time Audio & WS**: Eliminated mid-handshake orphaned Gemini session leaks, added `10s` upstream connect timeout & `1 MB` backpressure guard, switched `LiveAudioBridge` + `playTravelTts` to a single gesture-unlocked `AudioContext` for iOS Safari, upgraded `AudioWorklet` to a zero-allocation ring buffer, added Butterworth anti-aliased `StreamingResampler`, adaptive noise-floor + `320ms` echo-hangover VAD, and Screen Wake Lock.
- **Modular Architecture & Zero-Rerender 60fps UI**: Decomposed the 1,613-line `InterpreterView` monolith into focused hooks (`useLiveInterpreter`, `useTranscriptHistory`, `useOfflinePacks`) and `<250 LOC` components; rewrote `SoundWaveVisualizer` with imperative ref animations (0 React renders/sec); enabled strict TypeScript (`strict`, `noUncheckedIndexedAccess`) and full ESLint (TypeScript, React Hooks, JSX A11y, client/server boundaries).
- **Real Offline Language Packs**: Shipped 18 lazy-loaded JSON packs (`public/packs/*.v2.json` + `manifest.json`) stored in IndexedDB + Cache API with real streaming progress and dynamic language-pair One-Tap phrases.
- **Privacy, RTL & WCAG 2.2 AA**: Clean empty initial state with optional sample button, **Private (Not Saved)** ephemeral toggle, 6-second Undo Clear, TXT/MD/JSON export, Arabic `dir="rtl"` support, safe-area insets for iOS standalone PWA, safe `registerType: 'prompt'` SW updates, Escape/focus-trapped install modal, and ARIA tablist keyboard navigation.
- **Full Test Pyramid & Observability**: Added Vitest unit, server/WebSocket integration, and React component/a11y suites; multi-job CI with compiled server & Docker smoke tests; Pino structured JSON logging with PII redaction, `/readyz`, `/metrics` (Prometheus), and optional PII-scrubbed Sentry.

## [1.1.0] — 2026-12-21

### Added
- Initial `SpeechTurnGate`, Half-Duplex Echo Guard, animated audio wave visualizers, haptics, and initial CI/docs.
