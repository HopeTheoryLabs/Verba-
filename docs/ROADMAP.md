# Roadmap to 10/10

Verba `1.4.0` ships the full studio console, 5/5 audited Firestore rules, server-enforced session/quota limits, pilot minute packs, self-hosted fonts, Node 24 LTS / JDK 25 CI, and automated Playwright + axe-core coverage. This page defines what 10 means and the remaining path to it.

- [WORK_PACKAGES.md](WORK_PACKAGES.md) explains how to do each item.
- [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md) decides whether Verba may be released.

## The route

| Milestone | Who can use Verba | Items | Expected score |
| --- | --- | --- | :-: |
| Now: 1.4.0 | Pilot-ready code (`main`) | Code gates green; ops/human reviews pending | 8+ |
| **1. Safe pilot** | About 20 invited people | 1.1 to 1.8 | 8 |
| **2. Public launch** | Everyone | 2.1 to 2.8 | 9 |
| **3. Best in class** | Everyone, in their own language | 3.1 to 3.6 | 10 |

A milestone is finished when every item meets its "done when" test. Do not start inviting people because a date has arrived.

## What 10 means

Today's scores are one reviewer's judgment. A 10 is not: it needs the evidence below. The figures are proposed targets. Confirm them after the pilot shows the real starting point.

| Area | Now | 10 is reached when | Items |
| --- | :-: | --- | --- |
| Install and deploy | 8 | Merging to `main` deploys by itself, and a practised rollback takes under 5 minutes | 1.4, 2.3 |
| Security | 9 | All rules cases pass in CI, App Check is enforced, and an outside tester finds no open high-risk issue | 1.2, 1.3, 1.6, 2.6, 3.6 |
| Reliability | 7 | In a month, 99.5% uptime, 98% of live sessions start, and 95% of dropped sessions recover | 1.1, 1.5, 2.3 |
| Translation safety | 7 | Every offline phrase is reviewed, and the quality test shows no dangerous error | 1.8, 3.1, 3.4, 3.5 |
| Testing | 9 | Key journeys run in real browsers on every pull request, and fewer than 1 run in 100 fails by chance | 1.3, 2.1 |
| Code structure | 9 | One live-session implementation, no component over 400 lines, no unused exports | 2.2 |
| Design and usability | 8 | 8 of 10 first-time users finish a conversation without help | 2.7, 2.8, 3.2, 3.3 |
| Accessibility | 8 | WCAG 2.2 AA confirmed by a manual review and by people who use a screen reader | 2.4 |
| Performance | 8 | On a mid-range phone on 4G, the page is ready within 2.5 s, and speech starts within 2 s in 3 of 4 turns | 2.5 |
| Privacy | 7 | Policy and terms are live, users can delete everything, and old data is removed automatically | 1.7 |
| Monitoring | 6 | Every target on this page has a live chart, and an alert reaches a person within 5 minutes | 1.5 |
| Documentation | 9 | A new developer runs Verba in 15 minutes using only the README | Every pull request |

## Milestone 1: safe pilot

Goal: real people can use Verba without risk to them or to the budget.

| # | Item | Size | Owner | Status / Needs |
| --- | --- | :-: | --- | --- |
| 1.1 | Test with real services on real phones | S | Developer | Pending real iPhone/Android/Firefox run (needs live API key & Firebase) |
| 1.2 | Usage limits and budget alert | M | Developer | **Code shipped (PR #4, #25, #28)** — budget alert configured in GCP (1.4) |
| 1.3 | Automatic tests for the database rules | M | Developer | **Done in CI & live (PR #3, #8, #30 — 24 emulator tests, 5/5 audited ruleset released)** |
| 1.4 | Production and staging environments | M | Developer | Live on Vercel (`verba-htl.vercel.app`); Cloud Run staging/prod runbook ready (`docs/RUNBOOK.md`) |
| 1.5 | Error tracking and alerts | M | Developer | **Code & runbook shipped (PR #8, #24)** — wire Cloud Monitoring alerts in GCP (1.4) |
| 1.6 | App Check and a restricted browser key | S | Developer | **Code shipped (PR #8)** — restrict key & enable reCAPTCHA Enterprise in GCP (1.4) |
| 1.7 | Privacy, terms and account deletion | M | Owner and developer | **Draft modals, TTL & data controls shipped (PR #8)** — needs lawyer sign-off |
| 1.8 | Native speaker review of offline phrases | M | Owner | **CSV exporter shipped (PR #8)** — needs two native reviewers per language + medical sign-off |

## Milestone 2: public launch

Goal: strangers can rely on Verba, and the team can change it safely.

| # | Item | Size | Owner | Status / Needs |
| --- | --- | :-: | --- | --- |
| 2.1 | Browser tests in CI | M | Developer | **Done in CI (PR #5, #7, #8, #31 — 26 Chromium & WebKit E2E + axe-core tests)** |
| 2.2 | One live-session hook and smaller screens | L | Developer | **Done (PR #6 — enforced by `check:structure`)** |
| 2.3 | More than one server, automatic deployment | M | Developer | Needs 1.4 (Cloud Run staging/prod) |
| 2.4 | Accessibility review | M | Designer and developer | Automated WCAG 2.2 AA green in CI — needs manual screen-reader pass |
| 2.5 | Speed limits and self-hosted fonts | S | Developer | **Done (PR #7, #24 — `@fontsource` + `check:budgets`)** |
| 2.6 | Supply chain and repository protection | S | Owner | **Done (PR #9, #30 — CODEOWNERS, Dependabot, CodeQL, SHA-pinned Actions, Node 24/JDK 25, 0 `npm audit` vulnerabilities, branch protection)** |
| 2.7 | Domain and link previews | S | Owner | Live on `verba-htl.vercel.app`; custom domain optional before public launch |
| 2.8 | Better conversations | M | Designer and developer | **Code shipped (PR #7, #28 — Wake Lock, Butterworth DSP, iOS AudioContext, RTL, pagination, Flip direction, balance badge)** |

## Milestone 3: best in class

Goal: people choose Verba over the alternatives and recommend it.

| # | Item | Size | Owner | Needs |
| --- | --- | :-: | --- | --- |
| 3.1 | Translation quality test | L | Developer and linguists | 1.8 |
| 3.2 | Interface in Bengali and other main languages | L | Developer and translators | 5 UI locales shipped (EN, BN, ES, JA, AR RTL); expand copy review with native speakers |
| 3.3 | Usability tests with real users | M | Designer | 2.8 |
| 3.4 | Complete offline packs | L | Owner and linguists | 1.8 |
| 3.5 | Free-form offline translation | L | Developer | 3.1 |
| 3.6 | Outside security test | M | Owner | 2.3 |

**Sizes** are planning estimates for one developer: **S** up to 2 days, **M** up to a week, **L** two weeks or more. Reviews by lawyers, linguists and testers add waiting time, so book them early.

## Start here

1. Run **1.1** (10-minute real-device live conversation on iPhone Safari, Android Chrome, and desktop Firefox, including one network drop).
2. Complete lawyer sign-off on Privacy/Terms (**1.7**) and native/medical review of the exported offline phrase CSV (**1.8**).
3. Promote to Cloud Run (`--timeout=3600`) with paid-tier Gemini, Cloud Monitoring alerts (**1.4**, **1.5**), and enforced App Check + restricted browser key (**1.6**).

## Decisions the owner must make

| Decision | Suggested answer | Blocks |
| --- | --- | --- |
| Daily limit per user | 30 minutes of live voice, at most about $1.10 a day per user | 1.2 |
| Monthly budget | Set it before the pilot, with alerts at 50%, 80% and 100% | 1.2 |
| Domain | — | 1.6, 2.7 |
| How long to keep conversations | 12 months, then delete automatically | 1.7 |
| Who reviews Bengali medical phrases | Two native speakers, one with medical training | 1.8 |
| Who may merge to `main` | One reviewer who did not write the change | 2.6 |

The cost uses Google's paid price for Gemini 4 Live Translate in December 2026, about $0.0368 per minute. Check the [current price](https://ai.google.dev/gemini-api/docs/pricing) before deciding.

## Risks

| Risk | What we do about it |
| --- | --- |
| A wrong translation harms someone | Strict offline matching, phrase review (1.8), quality test (3.1), and clear wording that Verba is not for medical or legal decisions (1.7) |
| Costs rise suddenly | Session and daily limits, budget alert (1.2) |
| Google changes or retires a model | Model names live in one place (`MODELS` in `src/server/gemini.ts`); run 3.1 before switching |
| Google's terms rule out part of our audience | [The terms](https://ai.google.dev/gemini-api/terms) exclude under-18s and medical advice. Covered in 1.7 |
| Only one person knows the system | Second reviewer (2.6), documentation kept current |

## Rules that keep it at 10

1. Nothing merges unless CI is green and another person has reviewed it.
2. Every bug fix starts with a test that fails.
3. Offline mode shows nothing rather than something wrong.
4. The microphone is on only when the screen says so.
5. If a document and the code disagree, fix it in the same pull request.
6. Review the scores after each milestone. A score rises only with evidence.
