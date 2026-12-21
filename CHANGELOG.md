# Changelog

All notable changes to **Verba by Hope Theory Labs** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] — 2026-12-21

### Added
- **Speech Turn Delay Gate (`SpeechTurnGate`)**: Utterance buffering with pre-roll syllable retention, brief click/noise rejection, cancellable pause countdown progress, and four selectable timing presets (`Natural Pause 1.2s`, `Thoughtful 2.2s`, `Manual Tap to Send`, and `Instant Live`).
- **Half-Duplex Echo Guard**: Automatically suppresses microphone capture while translated voice output is playing to prevent audio feedback loops.
- **Animated Audio Wave Visualizers**: 60fps acoustic wave visualizers across idle, listening, recording, waiting-for-pause, translating, and playback states in both standard and Dual-View modes, plus inline playback visualizers on transcript cards.
- **Tactile Haptic Feedback**: Semantic Web Vibration API cues with synchronized subtle visual pulse animations and a toolbar toggle (`Haptics On/Off`) persisted in `localStorage`.
- **Production Documentation & CI**: Added `README.md`, `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `LICENSE`, GitHub Actions CI workflow, and PR template.

### Changed
- **Production Server Hardening (`server.ts`)**: Added `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers, disabled `x-powered-by`, added WebSocket payload caps (`256 KB`) and ping/pong heartbeat cleanup, configured immutable production asset caching with `no-cache` for PWA entry files, enriched `/healthz` metadata, and added `SIGTERM`/`SIGINT` graceful shutdown.
- **Bundle & Performance Optimization**: Added vendor chunk splitting (`react-vendor`, `icons-vendor`) in Vite, lazy-loaded `OfflinePacksView` via `React.lazy`, and removed unused CSS rules.
- **SEO & Corporate Branding**: Upgraded `index.html` with full OpenGraph, Twitter Card, and Schema.org `WebApplication` + `Organization` JSON-LD metadata; branded `ErrorBoundary` and corporate footer for Hope Theory Labs.
- **Docker Packaging**: Made `Dockerfile` self-contained without optional Firebase files and pre-installed `tsx` in the production runner image.

## [1.0.0] — 2026-12-21

### Added
- **Verba Stable Core (`main`)**: Lean, production-focused live voice interpreter by Hope Theory Labs.
- **Hands-Free Bilingual Auto-Detect**: Automatic speaker language identification and bidirectional voice translation.
- **Dual-View Face-to-Face Mode**: 180° rotated top caption panel for across-the-table conversations.
- **Offline Language Packs & PWA**: Downloadable offline phrase packs, local speech fallback, offline network banner, and installable PWA manifest/service worker.
- **Hope Theory Labs Brand System**: Obsidian (`#0b1220`) and Burnished Gold (`#c59633`) palette, geometric `HTL` monogram, and responsive mobile navigation.
