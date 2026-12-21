# Verba Offline Translation Architecture & Roadmap

This document defines the architecture, data format, and phased engineering roadmap for **Verba's Offline Translation Mode** and **Local Phrase Pack Downloader**, ensuring travelers can communicate reliably in subways, flights, rural transit stations, and emergency rooms without active internet connectivity.

---

## 1. Current Implementation (Phase 1 — Shipped)

### Local Phrase Pack Downloader & Storage
- **Curated Core Language Packs**: Eight high-frequency travel language packs (`Japanese`, `Spanish`, `French`, `Mandarin`, `Korean`, `German`, `Italian`, `Arabic`) paired with English.
- **Safety-First Categories**: Every downloadable pack covers **Medical**, **Emergency**, **Transit**, **Dining**, and **Hotel** scenarios—including severe allergies, pharmacy symptoms, platform inquiries, lost passports, and polite local etiquette.
- **Persistent Local Cache**: Downloaded packs are serialized and stored locally per device with deterministic pack metadata (version, phrase count, category breakdown, and exact byte size in KB). Travelers can download individual packs ahead of a trip or remove packs to reclaim storage.

### Offline Translation Engine & Audio Fallback
- **Deterministic Offline Matching (`src/utils/offlinePacks.ts`)**: When Offline Mode is toggled on (or `navigator.onLine === false`), Verba routes typed phrases and quick-tap selections through a zero-network local translation engine supporting:
  1. Exact normalized lookup (case/punctuation-insensitive).
  2. Token-overlap & keyword scoring for medical, emergency, and transit intent matching.
  3. Bidirectional lookup (`English -> Target`, `Target -> English`, and `Lang A -> English -> Lang B` pivoting when both packs are installed).
- **Offline Speech Synthesis Fallback**: When offline or when cloud TTS (`/api/tts`) is unreachable, Verba falls back to the browser's on-device `window.speechSynthesis` engine using each language's BCP-47 locale (`ja-JP`, `es-ES`, `fr-FR`, etc.) while still driving the animated sound wave visualizer.

---

## 2. Roadmap for Future Offline Capabilities

### Phase 2 — Full PWA App Shell & IndexedDB Pack Store (Next)
- **Service Worker Pre-Caching**: Bundle the Vite static shell (HTML, JS, CSS, font subsets) via Workbox / Service Worker so Verba launches cold in airplane mode with zero network requests.
- **IndexedDB Migration**: Upgrade local pack storage from `localStorage` to IndexedDB (`verba_offline_packs_v2`) to support 50+ language packs, regional dialects, and pre-rendered offline audio clips (Opus/WebM) up to 250 MB per device.
- **Delta Pack Updates**: Introduce SHA-256 manifest checksums so travelers only download changed phrases when packs update.

### Phase 3 — On-Device Neural Machine Translation (WebGPU / WASM)
- **Quantized Local NMT Models**: Integrate browser-native quantized seq2seq translation models (e.g., Bergamot / MarianMT WASM or WebGPU-accelerated Gemma/NLLB-200 distilled models ~60–180 MB per pair) for open-ended free-form offline sentence translation beyond core phrase packs.
- **Automatic Hybrid Routing**: Seamlessly fall back from cloud `gemini-4-live-translate` to on-device NMT when packet loss or RTT exceeds 1,500 ms, then smoothly reconnect when signal returns.

### Phase 4 — Offline Speech Recognition & On-Device Neural Voice
- **Local ASR (Speech-to-Text)**: Run quantized streaming Whisper / Moonshine models in Web Workers via WebGPU/WASM for offline live microphone captions during flights and underground transit.
- **Local Neural TTS**: Bundle compact Piper / Kokoro ONNX voice packs per downloaded language so offline spoken playback matches studio clarity without relying on OS-installed system voices.
- **Custom User Pack Export**: Allow signed-in travelers to snapshot their Firestore cloud phrasebook into an offline local bundle automatically before departure.
