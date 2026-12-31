# Verba Technical Architecture

- **Product:** Verba (`v1.4.0`)
- **Company:** Hope Theory Labs
- **Contact:** hopetheorylabs@gmail.com

---

## 1. High-Level System Overview

Verba uses a thin, stateful-per-session Express + WebSocket backend paired with a Vite/React 19 PWA client (`src/`). Two deployment entrypoints share a single bootstrap (`src/server/bootstrap.ts`) so security and quota settings cannot drift:

- `server.ts` — Docker / Google Cloud Run runtime (`dist-server/server.js`)
- `api/server.ts` — Vercel Fluid Compute serverless runtime (requires `WS_TICKET_SECRET >= 32` chars and persists quotas via `FirestoreUsageQuotaStore` + `src/server/gcpAuth.ts`)

All AI model credentials remain strictly on the server.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser / PWA Client                            │
│                                                                         │
│  Microphone (16 kHz PCM16, Butterworth anti-aliased resampler)          │
│       │                                                                 │
│       ▼                                                                 │
│  SpeechTurnGate (src/utils/speechTurnGate.ts)                           │
│   ├─ Pre-roll buffer (preserves opening syllables)                      │
│   ├─ RMS voice activity detection & click rejection                     │
│   ├─ Pause countdown timer (1.2s / 2.2s / Manual / Instant)             │
│   └─ Half-duplex playback echo guard                                    │
│       │                                                                 │
│       ▼  JSON frames over WSS (/ws/translate)                           │
├─────────────────────────────────────────────────────────────────────────┤
│                    Express + WS Server (src/server)                     │
│                                                                         │
│  ├─ POST /api/ws-ticket        → Single-use ticket for a live session   │
│  ├─ WS   /ws/translate         → Bidirectional Live audio proxy         │
│  ├─ POST /api/translate/quick  → Fast structured text translation       │
│  ├─ POST /api/pronounce        → On-demand phonetic pronunciation guide │
│  ├─ POST /api/tts              → On-demand speech synthesis             │
│  ├─ GET  /api/usage            → Live minute quota & pilot-pack balance │
│  ├─ POST /api/admin/packs/grant→ Operator pilot-pack grant (opt-in)     │
│  ├─ GET  /hospitality          → Rate-limited draft demo landing page   │
│  └─ GET  /healthz              → Liveness & version probe               │
│       │                                                                 │
│       ▼  Server-side SDK (@google/genai, GEMINI_API_KEY)                │
├─────────────────────────────────────────────────────────────────────────┤
│                   Upstream Speech & Translation Models                  │
│                                                                         │
│  ├─ gemini-4-live             (Hands-Free Auto-Detect voice sessions)   │
│  ├─ gemini-4-live-translate   (Directional voice sessions)              │
│  ├─ gemini-3.5-flash-lite     (Quick text translation + phonetics)      │
│  └─ gemini-3.8-flash-lite-tts (Transcript playback synthesis)           │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Speech Turn Delay Gate (`SpeechTurnGate`)

Real-time streaming models often respond on brief mid-sentence hesitations, which interrupts speakers. Verba prevents premature translations with a deterministic, unit-tested client gate (`src/utils/speechTurnGate.ts`):

1. **Pre-Roll Retention**: While idle/listening, the gate maintains a rolling buffer of the last four PCM16 chunks (~512 ms) so that when voice energy crosses the speech threshold, opening consonants are preserved rather than clipped.
2. **Noise & Click Rejection**: Utterances shorter than `minSpeechMs` (default `240 ms`) are discarded on silence rather than sent upstream.
3. **Configurable Pause Timing**:
   - `natural` (**Default**, `1200 ms`): Waits 1.2 seconds of continuous silence after speech stops before committing the buffered utterance.
   - `thoughtful` (`2200 ms`): Waits 2.2 seconds for deliberate or technical speakers.
   - `manual` (Tap to Send): Buffers continuously until the user taps **Translate Now** or ends recording.
   - `instant` (`300 ms`): Streams frames immediately for lowest-latency simultaneous interpretation.
4. **Cancellable Pause Countdown**: If the speaker resumes speaking during the pause countdown, the timer resets cleanly and buffering continues seamlessly.
5. **Turn Commit Flush**: When a turn commits, `liveAudioBridge.ts` transmits the buffered audio chunks, appends a short PCM16 silence tail (`360 ms`), and sends `{ "type": "endOfTurn" }`, which makes the server signal `session.sendRealtimeInput({ audioStreamEnd: true })`.
6. **Half-Duplex Echo Guard**: While `24 kHz` translated audio is playing through the speaker, incoming microphone frames are ignored and dropped so device speaker output never feeds back into the next turn.

---

## 3. WebSocket Protocol (`/ws/translate`)

### Connection Query Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `ticket` | string | Single-use ticket from `POST /api/ws-ticket`, valid for 30 seconds |
| `sourceLang` | string | Primary language code (e.g. `en`) |
| `targetLang` | string | Secondary language code (e.g. `ja`) |
| `autoDetect` | `1` \| `0` | Selects bilingual auto-detect (`gemini-4-live`) vs directional (`gemini-4-live-translate`) |
| `voicePreset` | string | `mirror`, `Kore`, `Zephyr`, `Puck`, `Charon`, or `Fenrir` |
| `silenceMs` | number | Clamped server-side VAD silence window (`400`–`3000` ms) |
| `resumptionHandle` | string | Optional handle for seamless session resumption after `goAway` |

### Client → Server Frames

```json
{ "audio": "<base64-pcm16-16khz-mono>" }
```

```json
{ "type": "endOfTurn" }
```

### Server → Client Frames

- `{ "type": "ready", "targetLang": "ja" }`
- `{ "type": "inputTranscript", "text": "..." }`
- `{ "type": "outputTranscript", "text": "..." }`
- `{ "type": "audio", "data": "<base64-pcm16-24khz>" }`
- `{ "type": "turnComplete" }`
- `{ "type": "interrupted" }`
- `{ "type": "sessionResumption", "handle": "..." }`
- `{ "type": "goAway", "timeLeft": "30s" }`
- `{ "type": "error", "message": "...", "fatal": true }` (`fatal` means do not reconnect)
- `{ "type": "closed" }`

---

### Session lifecycle

A live session holds a microphone, a paid upstream connection and a slot in the session limit, so both ends have one path that releases everything:

- **Browser** (`src/lib/liveAudioBridge.ts`): every ending goes through `release()`. Each asynchronous step checks `stopped` before it touches a device, and events from a replaced socket are ignored.
- **Server** (`src/server/liveSession.ts`): `end()` runs once however the session ends. Listeners are attached before the upstream connection is awaited, so a client that leaves early is still cleaned up.

| Event | Result |
| --- | --- |
| Connection drops after the session was ready | Up to 3 reconnects with the resumption handle, then an error |
| Connection fails before the session is ready | Error straight away |
| Server refuses (`fatal`) or sign-in expired | Error, no retry |
| `goAway` from Google | Finishes the current sentence, then reconnects |
| 90 seconds of silence | Microphone off, user is told |

---

## 4. Offline phrases and the service worker

Language packs are a phrasebook bundled with the app; adding a pack makes it available offline. `src/utils/offlinePacks.ts` returns a match only when:

1. both texts are negated, or neither is;
2. the text is a whole saved phrase, one of its sentences, or made only of words the phrase covers.

This is strict on purpose. **Showing nothing is safe; showing the wrong allergy is not.** Anything other than a whole-phrase match has `isExact: false`: the app shows the saved phrase as the source, marks it for checking and does not play it automatically. `offlineSafety.test.ts` guards these rules. Add to it before changing the matcher.

The service worker precaches the app shell and self-hosted `@fontsource` fonts (zero external font requests), and excludes `/api`, `/ws`, `/healthz`, `/hospitality`, and `/hospitality.html` from its navigation fallback. New versions wait until the user chooses to update.

---

## 5. Cloud data

`src/lib/historyStore.ts` is loaded only after sign-in.

| Path | Content |
| --- | --- |
| `users/{uid}` | Language, voice, timing, haptics, and `saveHistory` preferences |
| `users/{uid}/turns/{turnId}` | One finished turn with 365-day `expiresAt` TTL; create and idempotent owner delete only, never edited |
| `usage/{uid}/days/{dayId}` | Server-only daily live-minute usage counter (denied to all clients) |
| `usage/{uid}/entitlements/active` | Server-only pilot minute pack balance & expiry (denied to all clients) |

`firestore.rules` (audited 5/5) enforces ownership, verified email claims, field bounds, bounded `turns` list queries (`limit <= 200`), and `/usage/**` isolation. History is loaded newest first, which needs the index in `firestore.indexes.json`.

---

## 6. Testing

| Level | Where | Covers |
| --- | --- | --- |
| Unit | `src/utils/*.test.ts` | Turn gate, language detection, offline safety, Butterworth audio DSP, usage badges |
| Lifecycle | `src/lib/*.test.ts` | Microphone and reconnect behavior with a fake socket and audio |
| Integration | `src/server/*.test.ts` | Real HTTP and WebSocket server with a fake Gemini, token/App Check verification, quotas & pilot packs, bootstrap guards, GCP auth JWT minting/caching |
| Firestore rules | `tests/firestore.rules.test.ts` | 24 automated emulator tests covering all 12 cases in `security_spec.md`, pagination, TTL & quota isolation |
| Browser E2E & a11y | `tests/e2e/*.spec.ts` | 26 Chromium & WebKit Playwright tests covering core journeys, `/hospitality`, and zero-violation WCAG 2.2 AA axe-core scans |
| Guards & Smoke | `scripts/check-*.mjs`, `scripts/smoke.mjs` | Component size (`<= 400` LOC), gzip bundle/PWA budgets, and 9/9 production & container smoke checks |

The Gemini connection sits behind the `TranslationProvider` interface in `src/server/gemini.ts`, so no unit, integration, or E2E test needs a live network or API key. Every level above runs automatically in GitHub Actions (`.github/workflows/ci.yml`) on Node 24 LTS (plus JDK 25 for Firestore emulator tests).
