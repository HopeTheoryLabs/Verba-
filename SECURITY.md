# Security Policy — Hope Theory Labs

Hope Theory Labs takes the security and privacy of **Verba** users seriously.

## Supported Versions

| Version | Branch | Security Support |
| --- | --- | --- |
| `1.1.x` | `main` (Stable Core) | Actively maintained |
| `dev` | `dev` (Full Integrations) | Pre-release / active development |

## Security Architecture

- **Server-Side Secret Isolation**: `GEMINI_API_KEY` is loaded strictly on the Node.js server (`server.ts` and `src/server/gemini.ts`) and is never exposed in Vite client bundles or `VITE_*` variables.
- **Input Validation & Bounds**: All REST endpoints (`/api/translate/quick`, `/api/tts`) and WebSocket parameters (`/ws/translate`) validate types, enforce character/size limits, and cap WebSocket frame payloads at 256 KB.
- **HTTP Hardening**: Production responses disable `x-powered-by` and emit `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: microphone=(self)`.
- **Non-Root Containers**: The production `Dockerfile` runs exclusively as the unprivileged `node` user.
- **Local-First Privacy (`Stable Core`)**: User language preferences and downloaded offline packs are stored locally in browser `localStorage`; Verba Stable Core does not store audio recordings on disk or in external databases.

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Email the Hope Theory Labs security contact directly at **[hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com)** with:

1. A clear description of the vulnerability and potential impact.
2. Steps to reproduce or a minimal proof of concept.
3. Any suggested remediation or patch.

We aim to acknowledge reports within **48 hours** and provide a remediation timeline once verified.
