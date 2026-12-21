# Verba Technical Architecture

**Product:** Verba (`v1.1.0` · Stable Core)  
**Company:** Hope Theory Labs  
**Contact:** hopetheorylabs@gmail.com

---

## 1. High-Level System Overview

Verba uses a thin, stateful-per-session Express + WebSocket backend (`server.ts`) paired with a Vite/React 19 PWA client (`src/`). All AI model credentials remain strictly on the server.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser / PWA Client                            │
│                                                                         │
│  Microphone (16 kHz PCM16)                                              │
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
│                    Express + WS Server (server.ts)                      │
│                                                                         │
│  ├─ WS  /ws/translate         → Bidirectional Live audio proxy          │
│  ├─ POST /api/translate/quick → Fast structured text translation        │
│  ├─ POST /api/tts             → On-demand speech synthesis              │
│  └─ GET  /healthz             → Liveness & version probe                │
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

1. **Pre-Roll Retention**: While idle/listening, the gate maintains a rolling ring buffer of recent PCM16 chunks (~384 ms) so that when voice energy crosses the speech threshold, opening consonants are preserved rather than clipped.
2. **Noise & Click Rejection**: Utterances shorter than `minSpeechMs` (default `280 ms`) are discarded on silence rather than sent upstream.
3. **Configurable Pause Timing**:
   - `natural` (**Default**, `1200 ms`): Waits 1.2 seconds of continuous silence after speech stops before committing the buffered utterance.
   - `thoughtful` (`2200 ms`): Waits 2.2 seconds for deliberate or technical speakers.
   - `manual` (Tap to Send): Buffers continuously until the user taps **Translate Now** or ends recording.
   - `instant` (`300 ms`): Streams frames immediately for lowest-latency simultaneous interpretation.
4. **Cancellable Pause Countdown**: If the speaker resumes speaking during the pause countdown, the timer resets cleanly and buffering continues seamlessly.
5. **Turn Commit Flush**: When a turn commits, `audioBridge.ts` transmits the buffered audio chunks, appends a short PCM16 silence tail (`450 ms`), and sends `{ "type": "endOfTurn" }`, which causes `server.ts` to signal `session.sendRealtimeInput({ audioStreamEnd: true })`.
6. **Half-Duplex Echo Guard**: While `24 kHz` translated audio is playing through the speaker, incoming microphone frames are ignored and dropped so device speaker output never feeds back into the next turn.

---

## 3. WebSocket Protocol (`/ws/translate`)

### Connection Query Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `sourceLang` | string | Primary language code (e.g. `en`) |
| `targetLang` | string | Secondary language code (e.g. `ja`) |
| `sourceLangName` | string | Display name for auto-detect prompts |
| `targetLangName` | string | Display name for auto-detect prompts |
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
- `{ "type": "error", "message": "..." }`
- `{ "type": "closed" }`

---

## 4. Offline Language Packs & PWA Caching

- **Local Persistence**: Preferences (`sourceLang`, `targetLang`, `voicePreset`, `delayPreset`, `hapticsEnabled`, `offlineMode`) and downloaded pack IDs are stored in `localStorage`.
- **Offline Translation**: Curated phrasebooks (`src/utils/offlinePacks.ts`) provide immediate, internet-free search and matching across key business and travel languages, paired with browser Web Speech synthesis fallback (`window.speechSynthesis`).
- **Service Worker (`vite-plugin-pwa`)**:
  - Precaches compiled static JS, CSS, HTML, SVG, and PNG icons.
  - Excludes `/api/*`, `/ws/*`, and `/healthz` from SPA navigation fallback.
  - Uses `CacheFirst` for Google Fonts with a 1-year expiration policy.
  - In production, `server.ts` serves `sw.js`, `manifest.webmanifest`, and `index.html` with `Cache-Control: no-cache` and hashed `/assets/*` with `immutable` 1-year caching.

---

## 5. Testing Strategy

Pure domain logic is decoupled from React components under `src/utils/` and verified with deterministic Node unit tests (`node:test` + `node:assert/strict`):

- `audioPcm.test.ts` — Float32 ↔ PCM16 conversion and RMS amplitude calculations
- `bilingualAutoDetect.test.ts` — Script detection and bilingual direction inference
- `haptics.test.ts` — Vibration pattern mapping, mute suppression, and visual fallback hooks
- `interpreterState.test.ts` — Conversation turn mutation and language pair swapping
- `offlinePacks.test.ts` — Pack search, filtering, and phrase lookup
- `speechTurnGate.test.ts` — Pre-roll retention, noise rejection, pause cancellation, manual flush, and echo guarding

Run all checks locally via:

```bash
npm run check
```
