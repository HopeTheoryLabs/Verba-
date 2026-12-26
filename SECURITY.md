# Security Policy — Hope Theory Labs

Hope Theory Labs takes the security and privacy of **Verba** users seriously.

## Supported Versions

| Version | Branch | Security Support |
| --- | --- | --- |
| `2.0.x` | `main` (Stable Core) | Actively maintained |

## Security Architecture

- **Server-Side Secret Isolation**: `GEMINI_API_KEY` is loaded strictly on the Node.js server (`src/server/gemini.ts`) and never bundled into client JavaScript.
- **Zero-Login Abuse & Cost Protection**:
  - `POST /api/session` verifies optional Cloudflare Turnstile challenges (`TURNSTILE_SECRET_KEY`) and mints short-lived (`15m`) HMAC-SHA256 tokens bound to client IP and User-Agent.
  - All translation endpoints (`/api/translate/quick`, `/api/tts`) and live WebSocket sessions (`/ws/translate`) require a valid session token.
  - Pluggable `RateLimitStore` (in-memory single-instance or Redis via `REDIS_URL`) enforces per-IP HTTP rate limits (`RateLimit-*` & `Retry-After` headers).
  - `SessionQuotaGuard` enforces per-IP concurrent WS caps (`MAX_WS_PER_IP`), global concurrent caps (`MAX_CONCURRENT_SESSIONS`), max session duration (`MAX_WS_DURATION_MS`), per-session audio bandwidth ceilings, and daily audio-minute circuit breakers (`DAILY_MAX_AUDIO_MINUTES`).
- **CSWSH & Strict CORS Protection**: WebSocket upgrades and `/api/*` requests strictly validate the `Origin` header against `ALLOWED_ORIGINS` / same-host rules, rejecting untrusted cross-site upgrades with `HTTP 403`.
- **Prompt Injection Defense & Input Validation**: All HTTP bodies and WebSocket `hello` frames are validated with `zod`; language names and BCP-47 locales are resolved strictly server-side from canonical `TRAVEL_LANGUAGES` allowlists.
- **Token Hygiene**: Session tokens and Gemini `resumptionHandle` values are exchanged inside authenticated JSON `hello` frames—never in URL query strings.
- **HTTP Hardening**: Production responses use `helmet` with strict `Content-Security-Policy` (no inline `<script>`), `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, and `Permissions-Policy: microphone=(self), camera=(), geolocation=()`.
- **Local-First Privacy & Zero Transcript Logging**: Structured Pino logs and optional Sentry hooks strictly redact transcripts, audio buffers, session tokens, and auth headers. Users can toggle **Private (Not Saved)** mode at any time so transcripts stay in memory only.
- **Non-Root Minimal Container**: `Dockerfile` runs compiled `dist/server.js` strictly as the unprivileged `node` user with `npm ci --omit=dev`.

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Email **[hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com)** with reproduction steps and impact; we aim to acknowledge reports within **48 hours**.
