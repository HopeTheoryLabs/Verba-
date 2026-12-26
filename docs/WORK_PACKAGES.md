# Work packages

How to do each item in the [roadmap](ROADMAP.md). Use one pull request per item, or several small ones for the larger items.

Each item has the same parts: **why** it matters, the **steps**, and **done when**, which is the test it must pass.

## Milestone 1: safe pilot

### 1.1 Test with real services on real phones

**Why:** version 1.3.0 was tested with a fake microphone, sign-in and Gemini. Nothing proves yet that the real services behave the same way.

**Steps**

1. Run Verba with a real API key on iPhone Safari, Android Chrome and desktop Firefox.
2. Hold a 10-minute Bengali–English conversation on each. Google closes a connection after about 10 minutes, so this also tests the planned reconnect. Turn the network off once.
3. Check the points most likely to differ from the tests:
   - iPhone: sound may stay paused, because the audio starts after the permission prompt. If so, resume both audio contexts in `src/lib/liveAudioBridge.ts`.
   - Cloud voices: the browser must be able to play the audio format Gemini returns.
   - Firefox: recording at the microphone's own rate.
4. Sign in on a second device and check that history appears.
5. Write a failing test for every problem before fixing it.

**Done when:** all three devices complete the conversation, the results are written in the pull request, and every problem found has a test.

### 1.2 Usage limits and budget alert

**Why:** live voice costs money for every minute, and today's limits count requests, not minutes.

**Steps**

1. In `src/server/liveSession.ts`, end a session after 90 seconds without speech and after a fixed maximum length. The browser already has an idle limit; the server must not depend on it.
2. Count live minutes per user and day in Firestore, for example `usage/{uid}/days/{date}`. Only the server may write there, so add a rule that denies clients.
3. Check the remaining minutes when issuing a ticket, and save the count every minute during a session.
4. At the limit, send a `fatal` error that says when the user can continue. Offline phrases keep working.
5. Show the remaining minutes when fewer than 5 are left.
6. In Google Cloud, set budget alerts at 50%, 80% and 100%, and a quota on the Gemini API. An alert only informs; the quota is what stops spending.

**Done when:** tests prove that both session limits and the daily limit work, the count survives a server restart, and a test alert reaches a person.

### 1.3 Automatic tests for the database rules

**Why:** the rules are the only thing between one user's conversations and another's.

**Steps**

1. Add `@firebase/rules-unit-testing` and the Firestore emulator.
2. Turn the 12 cases in `security_spec.md` into tests. Add the allowed cases too, so the rules cannot pass by refusing everything.
3. Test the history query with the filter and order that `src/lib/historyStore.ts` uses.
4. Test deleting more than 200 turns, which takes more than one batch.
5. Run them in a separate CI job.

**Done when:** all cases run on every pull request, and removing any single check from `firestore.rules` makes a test fail.

### 1.4 Production and staging environments

**Why:** releases need a safe place to be tried first and a quick way back.

**Steps**

1. Create separate Google Cloud and Firebase projects for staging and production.
2. Turn on billing for the Gemini API. On the unpaid tier Google may use conversations to improve its products, and users in the EEA, Switzerland and the UK may only be served from the paid tier.
3. Keep `GEMINI_API_KEY` in Secret Manager.
4. Deploy to Cloud Run with these settings:

   ```bash
   gcloud run deploy verba --source . --region REGION \
     --timeout=3600 --min-instances=1 --max-instances=1 \
     --set-secrets=GEMINI_API_KEY=gemini-api-key:latest
   ```

   Cloud Run ends connections after 5 minutes unless `--timeout` is raised. Keep one instance until 2.3 is done.
5. Deploy `firestore.rules` and `firestore.indexes.json` to both projects.
6. Run `node scripts/smoke.mjs https://…` after each deployment.
7. Practise a rollback to the previous revision and write the command in the README.

**Done when:** staging and production both pass the smoke test, a conversation lasts longer than 5 minutes, and a rollback has been practised.

### 1.5 Error tracking and alerts

**Why:** without this, users find problems before the team does.

**Steps**

1. Create charts from the server's structured logs: sessions started, sessions refused, `live.connect_failed`, `live.upstream_error`, `translate.failed` and `tts.failed`.
2. Log when a session ends, with its length and reason.
3. Measure the time from the end of speech to the first translated sound.
4. Report browser errors to an error tracker. Remove transcripts, email addresses and tokens before sending, and add its address to the Content-Security-Policy.
5. Add an uptime check on `/healthz` and alerts for downtime, failed sessions and daily cost.
6. Write a short runbook: what each alert means and what to do first.

**Done when:** every target in the roadmap has a chart, a test failure alerts a person within 5 minutes, and a check of the collected data finds no conversation text.

### 1.6 App Check and a restricted browser key

**Why:** the browser key is public by design, so other sites must not be able to use it.

**Steps**

1. Limit the browser key to Verba's domains and the Firebase APIs it needs.
2. Turn on Firebase App Check for the web with reCAPTCHA Enterprise.
3. Send the App Check token with each `/api` request, and verify it in `src/server/app.ts` next to the sign-in check.
4. Allow the reCAPTCHA addresses in `src/server/securityHeaders.ts`.
5. Watch the results for a few days, then enforce App Check on Firestore and the API.

**Done when:** requests from another domain, or without a valid App Check token, are refused, and real users notice nothing.

### 1.7 Privacy, terms and account deletion

**Why:** Verba handles the words of two people, and only one of them signed in.

**Steps**

1. Publish a privacy policy and terms, reviewed by a lawyer for the countries where Verba is offered. Link both at sign-in and in the footer.
2. State that users must be 18 or older. Google's terms require this for the Gemini API, including for apps that younger people are likely to use.
3. State that Verba is not for medical or legal decisions. Google's terms do not allow the API to be used for medical advice.
4. Tell the other person. Add a one-tap message in their language saying that speech is translated by Google, and that the text is saved when the user is signed in.
5. Add **Delete my account**: it removes all turns, preferences, usage records and the sign-in itself.
6. Add **Delete this turn**, and a switch to stop saving conversations.
7. Delete old conversations automatically. Add an expiry field to each turn, allow it in `firestore.rules`, and set a Firestore TTL policy.

**Done when:** a test confirms that nothing remains after an account is deleted, expired turns disappear, and the lawyer has approved the texts.

### 1.8 Native speaker review of offline phrases

**Why:** the 67 offline phrases include medical and emergency ones, and nobody has confirmed them.

**Steps**

1. Export each pack to a sheet: English, translation, pronunciation, note.
2. Two native speakers check each phrase separately: is it correct, polite and natural, and would a stranger understand it?
3. For medical phrases, one of the two should have medical training.
4. Check the emergency numbers in the notes against official sources.
5. Add `reviewedBy` and `reviewedOn` to each pack, and make a test fail if they are missing.

**Done when:** every pack has two named reviewers and all corrections are merged.

## Milestone 2: public launch

### 2.1 Browser tests in CI

**Why:** the screens have no automatic tests in the repository, so 2.2 would be a gamble without them.

**Steps**

1. Add Playwright with Chromium and WebKit.
2. Start the real server with a fake `TranslationProvider` and token check; `createVerbaServer` already accepts both. In the browser, replace `src/lib/firebase.ts` with a test sign-in.
3. Cover eight journeys: sign in, live turn, reconnect, stop during the permission prompt, typed translation, delete history, offline phrase, and opening the app with no network.
4. Run an accessibility check (axe) on every screen, in light and dark mode.

**Done when:** all eight run on every pull request, and 100 runs in a row have no more than one chance failure.

### 2.2 One live-session hook and smaller screens

**Why:** `InterpreterView` (about 1,700 lines) and `QuickMicView` (about 1,000) each manage a live session in their own way, so every fix must be made twice.

**Steps**

1. Move the shared behavior into `src/hooks/useLiveSession.ts`: start, stop, mute, captions, reconnect and errors.
2. Switch `QuickMicView` to it, then `InterpreterView`, in separate pull requests.
3. Split `InterpreterView` into controls, Dual-View, transcript and composer.
4. Remove unused code: the brand-context helpers in `bilingualAutoDetect.ts`, and the seed phrases and unused `sanitize…` functions in `interpreterState.ts`.
5. Move repeated colors into the theme in `src/index.css`, then add size and unused-export checks to CI.

**Done when:** both screens use the hook, no component is longer than 400 lines, and all 2.1 tests pass without changes.

### 2.3 More than one server, automatic deployment

**Why:** limits, tickets and session counts are in one server's memory. A second server would not know about them.

**Steps**

1. Put the limiter, ticket store and session tracker behind interfaces. Keep the current versions for tests.
2. Add shared versions in Redis or Firestore. A ticket must still work only once when two servers receive it together.
3. Give session slots an expiry time, so a crashed server cannot block a user.
4. Deploy each merge to staging, run the smoke and browser tests there, then ask for approval to release to production.

**Done when:** tests pass with two servers running, stopping one during a conversation leads to a reconnect, and a merge reaches staging with no manual step.

### 2.4 Accessibility review

**Why:** automatic checks find only part of the problems.

**Steps**

1. Test every journey with VoiceOver on iPhone, TalkBack on Android, and the keyboard alone.
2. Test at 200% text size, in landscape and with reduced motion.
3. Make sure live captions are announced without talking over the translated voice.
4. Ask at least three people who use a screen reader to hold a conversation.

**Done when:** a written WCAG 2.2 AA review has no open failures, and all three people succeed.

### 2.5 Speed limits and self-hosted fonts

**Why:** travellers often have slow phones and connections, and fonts from Google add a delay and a privacy question.

**Steps**

1. Serve the fonts from Verba, with only the characters needed. Remove the Google Fonts addresses from `index.html`, the service worker and the Content-Security-Policy.
2. Make CI fail if the main script is larger than 90 KB compressed (now about 76 KB) or the Firestore part is larger than 150 KB (now about 142 KB).
3. Measure page speed on a mid-range Android phone on 4G.
4. Use the timing from 1.5 to shorten the wait before translated speech.

**Done when:** no request goes to Google Fonts, the limits run in CI, and the speed targets in the roadmap are met.

### 2.6 Supply chain and repository protection

**Why:** most of the code that ships is written by others.

**Steps**

1. Protect `main`: pull requests only, green CI and one review.
2. Turn on Dependabot, CodeQL and secret scanning with push protection.
3. Pin GitHub Actions to exact commits.
4. Clear the remaining warnings in development packages, or write down why they are safe.
5. Add a `CODEOWNERS` file for the rules, server and offline phrases.

**Done when:** a direct push to `main` is refused, and a test pull request with a fake secret is blocked.

### 2.7 Domain and link previews

**Why:** most people will first see Verba as a link in a chat.

**Steps**

1. Connect the domain and add it to Firebase's authorized domains.
2. Use the full address for the preview image, and add a canonical link.
3. Create a 1200 × 630 preview image. The current one has a different shape.

**Done when:** a link shared on WhatsApp, Facebook and LinkedIn shows the right title, text and image.

### 2.8 Better conversations

**Why:** small interruptions make people give up on an interpreter.

**Steps**

1. Keep the screen awake during a live session, where the browser supports it.
2. Be honest about "Mirror Speaker": hands-free mode uses a fixed voice, so say so or hide the option there.
3. Show the other person, in their language, when to speak and when to wait.
4. Let users correct a wrongly detected language with one tap.
5. Let users open older conversations. Today only the last 40 turns load.
6. Shorten the first screen: there are three sign-in buttons on it.

**Done when:** five people who have never seen Verba complete a conversation, and none of these six points causes a problem.

## Milestone 3: best in class

### 3.1 Translation quality test

**Why:** without a score, a model change is a guess.

**Steps**

1. Collect at least 200 sentences for each main language pair: everyday, travel, numbers, names, negation and emergencies.
2. Record some with accents and background noise.
3. Have native speakers write the correct translations and mark which mistakes would be dangerous.
4. Score every model change with the same set, and have people check the dangerous cases.

**Done when:** scores are published for each language pair, and a model with a dangerous mistake cannot be released.

### 3.2 Interface in Bengali and other main languages

**Why:** the people who need an interpreter most may not read English.

**Steps**

1. Move all interface text, including error messages from the server, into translation files.
2. Start with Bengali, then add languages by demand from the pilot.
3. Test Arabic from right to left.
4. Use the correct digits, dates and plural forms for each language.

**Done when:** a Bengali speaker who reads no English signs in and completes a conversation, and CI fails on a missing translation.

### 3.3 Usability tests with real users

**Why:** the team knows the app too well to see its problems.

**Steps**

1. Test with 10 people in real places: a hotel desk, a shop, a taxi.
2. Include older people and people who rarely use apps.
3. Give a goal, not instructions, and do not help.
4. Fix the three biggest problems, then test again with new people.

**Done when:** 8 of 10 new users finish without help.

### 3.4 Complete offline packs

**Why:** nine of the supported languages have no pack: Portuguese, Hindi, Thai, Vietnamese, Turkish, Dutch, Greek, Indonesian and Polish. Others have only 5 to 10 phrases, and some have none for hotels.

**Steps**

1. Agree on 40 core phrases: what goes wrong most often when travelling, plus numbers and polite replies.
2. Cover common allergies separately. One phrase for all nuts is not enough.
3. Translate and review each pack as in 1.8.
4. Move packs into data files that load only when needed.

**Done when:** every supported language has all 40 reviewed phrases, and a test confirms it.

### 3.5 Free-form offline translation

**Why:** a phrasebook cannot answer an unexpected question.

**Steps**

1. Compare small on-device models for one language pair on quality (3.1), size, speed and license.
2. Stop here if none is good enough. A bad translation is worse than none.
3. Download the model only when the user agrees, and show its size.
4. Mark offline results clearly, and keep using reviewed phrases for medical and emergency topics.

**Done when:** one pair works in airplane mode on a mid-range phone and passes the 3.1 test, or the reasons for stopping are written down.

### 3.6 Outside security test

**Why:** the people who built it should not be the only ones who test it.

**Steps**

1. Hire an independent tester for the API, live sessions, sign-in and database rules.
2. Fix every high-risk finding and test it again.
3. Repeat once a year and after large changes.

**Done when:** no high-risk finding is open, and the summary is saved with the date.
