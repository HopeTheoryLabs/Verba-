# Changelog

All notable changes to **Verba by Hope Theory Labs** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] — 2026-12-26

### Fixed
- **Offline safety**: offline mode no longer offers a phrase with a different meaning. A shellfish allergy could be shown as a peanut allergy, and "I lost my child" as "I lost my passport". Every meaningful word must now match, and similar phrases are clearly marked and never played automatically.
- **Production**: opening `/` returned 404 because the code used Express 5 routes with Express 4 installed. The app now runs on Express 5.
- **Installation**: `npm install`, `npm ci` and the Docker build failed. There is now one lockfile (`package-lock.json`), and the image no longer misses the Firebase configuration.
- **Stability**: malformed connection requests and oversized frames no longer stop the server.
- **Live sessions**: leaving while connecting no longer keeps a session slot and an upstream session open.
- **Microphone**: it is now always released after an error, a failed reconnect, or a stop during the permission prompt.
- **Reconnecting**: a failed reconnect retries and then reports an error instead of waiting forever.
- **History**: clearing deletes everything, not only 50 turns, and says so if it fails. Turns made before signing in are kept.
- **Captions**: Bengali, Japanese and other text is no longer split by extra spaces on the Speak tab, and stopping mid-sentence keeps the caption.
- **Voice playback**: says when the device has no voice for a language instead of staying silent.
- **Firefox**: records at the microphone's own rate when 16 kHz is not supported.

### Added
- Content-Security-Policy, WebSocket origin check, structured logs and optional `ALLOWED_ORIGINS` and `FRAME_ANCESTORS` settings.
- Firestore index and deployment configuration.
- Tests for the HTTP API, live sessions, token verification, microphone lifecycle and offline safety, plus a smoke test of the shipped build.
- CI now lints, smoke-tests the build and builds the container.
- A notice at sign-in explaining what is sent to Google and what is saved, and a confirmation before deleting history.

### Changed
- The Firestore library loads only after sign-in, which makes the main script about 65% smaller.
- New versions wait for the user to choose **Update** instead of reloading during a conversation.
- Accessibility: language and direction on translated text, larger touch targets, better contrast, a skip link, reduced motion, and quieter screen-reader announcements.
- Clearer wording throughout. Pack sizes are now the real sizes, and the technical roadmap moved from the app to `docs/`, with work packages and a launch checklist.

## [1.2.0] — 2026-12-24

### Added
- Google sign-in, synced history and preferences, API rate limits and single-use WebSocket tickets.
- The Speak tab, default languages based on region, dark mode and Docker support.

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
