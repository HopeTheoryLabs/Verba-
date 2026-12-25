# Roadmap to 10/10

Version 1.3.0 makes Verba work, stay up and stop giving dangerous offline answers. This page lists what is still missing. Each item has a **done when** test, so nobody has to argue about whether it is finished.

Sizes: **S** small, **M** medium, **L** large.

## Scorecard

| Area | Before 1.3.0 | 1.3.0 | What 10 needs |
| --- | :-: | :-: | --- |
| Installs, builds, deploys | 1 | 8 | 1.1, 2.4 |
| Security | 4 | 8 | 1.2, 1.3, 1.5 |
| Reliability | 3 | 7 | 1.1, 2.1, 2.2 |
| Translation safety | 2 | 7 | 1.4, 3.1 |
| Testing | 4 | 7 | 1.3, 2.1 |
| Code structure | 6 | 7 | 2.3 |
| Visual design and UX | 7 | 8 | 3.2, 3.3 |
| Accessibility | 6 | 8 | 3.3 |
| Performance | 6 | 7 | 3.4 |
| Privacy | 3 | 6 | 1.6 |
| Monitoring and operations | 2 | 4 | 2.2, 2.4 |
| Documentation | 4 | 8 | Keep it true |

The scores are one reviewer's judgment, not a measurement.

## Phase 1: before real users

| # | Item | Size | Done when |
| --- | --- | :-: | --- |
| 1.1 | Test with the real Gemini API and Firebase project | S | On iPhone Safari, Android Chrome and desktop Firefox, a 10-minute Bengali–English conversation works, including one network drop. History loads on a second device. Cloud voice playback is confirmed. |
| 1.2 | Daily usage limit per user, plus a budget alert | M | A user who reaches the limit sees a clear message, the limit survives a restart, and the alert fires in a test. |
| 1.3 | Automated Firestore rules tests | M | All 12 cases in `security_spec.md` run against the emulator in CI. |
| 1.4 | Native speaker review of every offline phrase | M | Each pack names its reviewer. Medical and emergency phrases have two. |
| 1.5 | Firebase App Check and a restricted browser key | S | Requests from an unknown domain are refused. |
| 1.6 | Privacy policy, terms and account deletion | M | Both are linked from the sign-in screen. Deleting an account removes the user, their preferences and all turns. Legal text is reviewed by a lawyer. |

## Phase 2: safe to grow

| # | Item | Size | Done when |
| --- | --- | :-: | --- |
| 2.1 | Browser tests in CI (Playwright) | M | Sign-in, live turn, reconnect, offline use and delete history run on every pull request in Chromium and WebKit. |
| 2.2 | Error tracking and live metrics | M | A dashboard shows errors, session starts, time to first audio and daily cost, and an alert reaches a person. No transcripts are collected. |
| 2.3 | Split `InterpreterView` (about 1,700 lines) and `QuickMicView` (about 1,000) | L | One `useLiveSession` hook serves both screens, no component is longer than 400 lines, and 2.1 still passes. Remove unused exports at the same time. |
| 2.4 | Shared state and automatic deployment | M | Limits, tickets and session counts live in Redis or Firestore, two instances work together, and merging to `main` deploys to staging and then production with one-step rollback. |

Do 2.1 before 2.3, so the split is protected by tests.

## Phase 3: a product people recommend

| # | Item | Size | Done when |
| --- | --- | :-: | --- |
| 3.1 | Measure translation quality | L | At least 200 reviewed sentences per main language pair are scored before every model change. |
| 3.2 | Interface in Bengali and the other main languages | L | A Bengali speaker who reads no English can complete a conversation. |
| 3.3 | Test with real users, including people using a screen reader | M | Five people per group finish their first conversation without help, and the problems they hit are fixed. |
| 3.4 | Host fonts with the app and set size limits | S | No request goes to Google Fonts, and CI fails if the main script grows past 90 KB compressed. |
| 3.5 | Real offline translation on the device | L | Free-form sentences translate in airplane mode for one language pair, and pass 3.1. |
| 3.6 | Social preview and domain | S | Links shared on WhatsApp and Facebook show the title and image. This needs the final domain, because preview images require a full address. |

## Rules that keep it at 10

1. Nothing merges unless CI is green and one other person has reviewed it.
2. Every bug fix starts with a test that fails.
3. Offline mode shows nothing rather than something wrong.
4. The microphone is on only when the screen says so.
5. If a document and the code disagree, fix it in the same pull request.
