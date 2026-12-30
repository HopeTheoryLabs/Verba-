# Changelog

All notable changes to **Verba by Hope Theory Labs** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Hospitality demo enquiry landing page (`/hospitality`)**: Standalone responsive draft page (`public/hospitality.html`, `public/hospitality.css`, `public/hospitality.js`, `docs/HOSPITALITY_LANDING.md`) with client-side validation, keyboard focus rings, no-JavaScript `mailto:` fallback, `noindex, nofollow` draft safeguard, Express & Vercel routing with `Cache-Control: no-cache`, service-worker denylist exclusion, and Chromium + WebKit E2E coverage (`tests/e2e/hospitality.spec.ts`).

### Changed
- **5/5 Firestore security rules & emulator coverage**: Hardened `firestore.rules` with claim-safe `request.auth.token.get('email_verified', false) == true`, bounded `turns` list queries (`isValidId(userId) && request.query.limit <= 200`), and idempotent owner deletes (`resource == null || existing().ownerId == request.auth.uid`); expanded `tests/firestore.rules.test.ts` to 24 passing emulator tests and released ruleset `0311bf3d-35ca-41de-bf12-742bd2792934`.
- **Runtime & supply-chain hardening**: Upgraded CI workflows (`.github/workflows/ci.yml`) and multi-stage `Dockerfile` to **Node 24 LTS** (plus Temurin **JDK 25** for Firestore emulator tests), upgraded `firebase-tools` to `^16.0.1`, updated `glob` / `minimatch` overrides to reach **0 `npm audit` vulnerabilities**, and added `express-rate-limit` middleware (`120 req/min`) to `/hospitality` and SPA fallback page routes.
- **Accessibility polish**: Removed color transition on the `TopBar` sign-out button to eliminate transient contrast failures during automated WCAG checks.

## [1.4.0] — 2026-12-30

This pilot release expands Verba's conversation workspace, audio diagnostics, deployment options, and usage controls.

### Added
- **Industrial Broadcast Studio Console overhaul**: Redesigned light (`#EFECE6` / `#FAFAF7` / `#111110` / `#D9381E`) and dark (`#0B0B0A` / `#141413` / `#F3F2EE` / `#F04E32`) hardware aesthetic with engraved 48-tick acoustic transducer dial, hairline-divided console panels, bundled Wikimedia Commons photography, and local MIT SVG flags.
- **Studio Audio Diagnostic Monitor (`AudioDiagnosticMonitor`)**: Real-time top console readout for Web Audio latency, buffer health percentage + status tier (`OK`/`STB`/`ADV`/`DEG`), and capture sample rate, plus an inspector popover with DSP engine stats, `/healthz` link RTT, peak-hold reset, live `getUserMedia` Mic Check, and silent Web Audio Test Bus calibration.
- **High-Resolution 32-Band Broadcast Spectrum Analyzer & Peak dB Meter (`BroadcastSpectrumAnalyzer`)**: DPR-scaled 60fps Canvas2D logarithmic FFT (`60 Hz–8 kHz`) with falling peak-hold caps, calibrated `0` to `-48 dBFS` RMS/peak-hold meter, `-6 dB` amber headroom tick, and latched `CLIP` indicator.
- **Conversation quality & localization**: Polite vs. Casual tone selector, phonetic pronunciation guides, `0.8×` slow replay toggle, 2-tab Starred Phrasebook, and full English / Bengali (`EN`/`বাংলা`) UI localization.
- **Firestore rules emulator suite (WP 1.3)**: 21 automated `@firebase/rules-unit-testing` tests in `tests/firestore.rules.test.ts` wired into CI covering all 12 cases in `security_spec.md`, owner CRUD, history pagination query, >200-turn batched delete, `/usage` isolation, `saveHistory` toggle, and bounded 365-day `expiresAt` TTL.
- **Server session caps & daily quotas (WP 1.2)**: 90s server-enforced idle timeout, 15-minute maximum session duration, periodic 60s usage billing, and per-user daily live-minute allowance (`DAILY_LIVE_MINUTES_LIMIT=30`) backed by Firestore REST with in-memory fallback.
- **Browser E2E & WCAG 2.2 AA CI (WP 2.1)**: 22 Playwright tests across Chromium & WebKit covering core user journeys plus zero-violation `@axe-core/playwright` scans in light & dark mode.
- **Shared `useLiveSession` hook & decomposed views (WP 2.2)**: Unified live-session logic across Speak and Interpret, split `InterpreterView` and `QuickMicView` into focused `<400`-line components enforced by `npm run check:structure`, and pruned dead exports.
- **Self-hosted fonts, bundle budgets & audio/UX polish (WP 2.5, 2.8)**: Self-hosted `@fontsource` fonts (zero external Google Fonts requests/CSP), `npm run check:budgets` gzip ceilings, split audio diagnostics contexts (eliminating 24Hz full-tree re-renders), lazy-loaded secondary modals, hover-prefetched tab chunks, Screen Wake Lock (`useWakeLock`), Butterworth anti-aliased `StreamingResampler`, synchronous iOS Safari `AudioContext` unlock, Arabic RTL polish, cursor-based history pagination, and one-tap **Flip direction** correction.
- **Observability, Firebase App Check, Privacy & Data Controls (WP 1.5–1.8)**: Turn-latency structured logging (`live.turn_latency`), opt-in PII-scrubbed frontend error reporting (`src/lib/errorReporting.ts`), `docs/RUNBOOK.md`, optional Firebase App Check JWKS enforcement (`src/server/appCheck.ts`), draft Privacy Policy & Terms modals (18+ & non-medical/legal disclaimers), one-tap localized **Notify speaker** consent card, per-turn **Delete**, **Save history** toggle, **Delete my account** flow, 365-day turn TTL, and `npm run export:phrases-csv` for native/medical offline phrase review.
- **Supply-chain hardening (WP 2.6)**: Added `.github/CODEOWNERS`, `.github/dependabot.yml`, `.github/workflows/codeql.yml`, and pinned all GitHub Actions in `.github/workflows/*.yml` to full 40-character commit SHAs.
- **Vercel deployment support**: Added a serverless Express entry point with API and WebSocket routing, plus deployment configuration and smoke coverage. The app can also be packaged as a production Docker image for Cloud Run.
- **Pilot usage packs & in-app balance badge**: Added persistent Firestore-backed pilot entitlements, an operator grant flow (`POST /api/admin/packs/grant` & `scripts/grant-pilot-pack.mjs`), `GET /api/usage`, and an accessible WCAG 2.2 AA `UsageBalanceBadge` pill and popover in `TopBar` across all 5 UI locales (`EN`, `BN`, `ES`, `JA`, `AR` RTL) showing remaining minutes, low/exhausted states, and pack expiry.
- **Production safeguards**: Added request rate limits (with isolated `/api/usage` read quota), additional security headers, request IDs, latency telemetry, and a production operations runbook.

### Changed
- Upgraded `@google/genai` to `3.12.0` and updated SHA-pinned `actions/setup-node` to `v7.2.0` in CI.
- Refined the product, privacy, and deployment documentation, aligned the sign-out button accessible name for WCAG 2.5.3 compliance, and standardized user-facing interface copy.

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
