# Security Policy — Hope Theory Labs

Hope Theory Labs takes the security and privacy of **Verba** users seriously.

## Supported Versions

| Version | Branch | Security Support |
| --- | --- | --- |
| `1.3.x` | `main` | Maintained |
| Older | — | Please upgrade |

## How Verba is protected

- **API key**: `GEMINI_API_KEY` stays on the server and is never part of the browser bundle.
- **Sign-in**: the server checks the signature, audience, issuer and expiry of every Firebase ID token.
- **Live sessions**: each connection needs a single-use ticket that expires after 30 seconds, and browser connections must come from an allowed origin.
- **Limits**: requests are limited per user and per IP address, and live sessions per user and in total. Limits are held in memory for a single instance.
- **Input**: sizes and languages are validated. Language names used in prompts come from the server.
- **Errors**: details are logged on the server; users see a general message.
- **Browser**: a Content-Security-Policy forbids inline scripts, and other sites cannot embed Verba unless configured.
- **Database**: Firestore rules let a user reach only their own documents and validate every field.
- **Container**: runs as a non-root user with production dependencies only.

## What happens to user data

| Data | Where it goes |
| --- | --- |
| Microphone audio | Streamed through the server to Google Gemini. Verba does not store it. |
| Typed text | Sent through the server to Google Gemini. |
| Conversation text | Saved in Firestore for signed-in users until they delete it. |
| Language and voice settings | Saved on the device, and in Firestore when signed in. |
| Offline phrases | Stay on the device. In Chrome, spoken offline input may use the browser's own speech service. |

Server logs contain no transcripts, tokens or email addresses. Google's handling of Gemini API data depends on the plan attached to the API key; check it before launch.

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Email the Hope Theory Labs security contact directly at **[hopetheorylabs@gmail.com](mailto:hopetheorylabs@gmail.com)** with:

1. A clear description of the vulnerability and potential impact.
2. Steps to reproduce or a minimal proof of concept.
3. Any suggested remediation or patch.

We aim to acknowledge reports within **48 hours** and provide a remediation timeline once verified.
