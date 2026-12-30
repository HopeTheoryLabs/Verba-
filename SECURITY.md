# Security Policy — Hope Theory Labs

Hope Theory Labs takes the security and privacy of **Verba** users seriously.

## Supported Versions

| Version | Branch | Security Support |
| --- | --- | --- |
| `1.4.x` | `main` | Maintained |
| Older | — | Please upgrade |

## How Verba is protected

- **API key**: `GEMINI_API_KEY` stays on the server and is never part of the browser bundle.
- **Sign-in & App Check**: the server checks the signature, audience, issuer and expiry of every Firebase ID token, and supports optional Firebase App Check (reCAPTCHA Enterprise) JWKS enforcement on `/api/*`.
- **Live sessions & spend caps**: each connection needs a single-use ticket that expires after 30 seconds, browser connections must come from an allowed origin, and the server enforces idle (`90s`), max-session (`15m`), daily minute, and pilot-pack limits.
- **Limits**: API endpoints, admin pack grants, and static page routes (`/hospitality`, SPA fallback) are rate-limited per IP and/or per user, and live sessions are capped per user and globally.
- **Input**: sizes and languages are validated. Language names used in prompts come from the server.
- **Errors**: details are logged as structured JSON on the server with request IDs (`X-Request-Id`); users see a general message and optional frontend error reports are PII-scrubbed.
- **Browser**: a strict Content-Security-Policy forbids inline scripts, self-hosted fonts avoid third-party font calls, and `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` headers are enforced.
- **Database**: `firestore.rules` (audited 5/5 and verified by 24 CI emulator tests) restricts every user to their own documents, requires verified email claims on writes, bounds `turns` list queries (`limit <= 200`), validates field schemas/sizes and 365-day `expiresAt` TTLs, and denies all client access to `/usage/**`.
- **Container**: runs on `node:24-alpine` as a non-root user with production dependencies only.

## What happens to user data

| Data | Where it goes |
| --- | --- |
| Microphone audio | Streamed through the server to Google Gemini. Verba does not store it. |
| Typed text | Sent through the server to Google Gemini. |
| Conversation text | Saved in Firestore for signed-in users (when `saveHistory` is enabled) with a 365-day `expiresAt` TTL, or until deleted per turn, cleared, or removed via **Delete my account**. |
| Language and voice settings | Saved on the device, and in Firestore when signed in. |
| Offline phrases | Stay on the device. In Chrome, spoken offline input may use the browser's own speech service. |
| Hospitality demo enquiry (`/hospitality`) | Validated locally in the browser to prepare a `mailto:` draft; Verba does not store or submit enquiry data. |

Server logs contain no transcripts, tokens or email addresses. Google's handling of Gemini API data depends on the plan attached to the API key; check it before launch.

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Email the Hope Theory Labs security contact directly at **[hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com)** with:

1. A clear description of the vulnerability and potential impact.
2. Steps to reproduce or a minimal proof of concept.
3. Any suggested remediation or patch.

We aim to acknowledge reports within **48 hours** and provide a remediation timeline once verified.
