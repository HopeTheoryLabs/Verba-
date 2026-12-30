# Verba Deployment Guide

This guide describes the supported deployment targets for **Verba by Hope Theory Labs**.

## Canonical links

| Resource | Link |
| --- | --- |
| Source repository | [HopeTheoryLabs/Verba-](https://github.com/HopeTheoryLabs/Verba-) |
| Continuous integration | [Verba CI](https://github.com/HopeTheoryLabs/Verba-/actions/workflows/ci.yml) |
| Issues | [GitHub Issues](https://github.com/HopeTheoryLabs/Verba-/issues) |
| Releases | [GitHub Releases](https://github.com/HopeTheoryLabs/Verba-/releases) |
| Operations runbook | [RUNBOOK.md](RUNBOOK.md) |

The application metadata declares `https://verba-htl.vercel.app/` as its production address. At the time of this document, that hostname does not resolve, so it must be verified or replaced before public release. Do not publish the hostname as live until its health endpoint returns `200`.

---

## 1. Deployment prerequisites

- Node.js 22 or newer and npm 10 or newer
- A server-side Gemini API key
- A Firebase project with Google sign-in and Firestore enabled
- The Firebase browser configuration used by `firebase-applet-config.json`
- A production domain with HTTPS and WebSocket support
- Required secrets stored outside source control

Required secret:

```text
GEMINI_API_KEY
```

Optional production settings are documented in [`.env.example`](../.env.example). Never place secrets in `VITE_*` variables.

---

## 2. Verify before deployment

Run the complete verification gate from the repository root:

```bash
npm ci
npm run check
```

The gate runs type checking, linting, structure checks, unit tests, the production build, bundle budgets, and a production smoke test.

For the Docker build:

```bash
docker build -t verba:production .
docker run --rm -d \
  --name verba \
  -p 8080:8080 \
  -e GEMINI_API_KEY="$GEMINI_API_KEY" \
  verba:production

node scripts/smoke.mjs http://127.0.0.1:8080
docker stop verba
```

The container serves both the Vite application and Express/WebSocket server on port `8080`.

---

## 3. Deploy to Vercel

The repository includes [`vercel.json`](../vercel.json), including API routing, security headers, and SPA rewrites.

Install and authenticate the Vercel CLI:

```bash
npm install --global vercel
vercel login
```

Link the repository to a Vercel project:

```bash
vercel link
```

Configure `GEMINI_API_KEY` in the Vercel project environment for Production (and Preview if needed). Use Vercel Project Settings → **Environment Variables**, rather than committing `.env`.

Deploy a preview and production:

```bash
vercel
vercel --prod
```

After deployment:

```bash
node scripts/smoke.mjs https://YOUR_VERCEL_DEPLOYMENT_URL
curl -fsS https://YOUR_VERCEL_DEPLOYMENT_URL/healthz
```

Vercel serverless functions have execution and WebSocket limitations. The runbook's Cloud Run instructions are the supported reference for persistent live audio sessions.

Update `index.html` canonical and social metadata only after the final public domain is working:

```text
https://YOUR_PUBLIC_DOMAIN/
```

---

## 4. Deploy to Google Cloud Run

The Cloud Run deployment must use `--timeout=3600` for live sessions. Store the Gemini key in Secret Manager and do not pass it as plaintext.

```bash
export PROJECT_ID="YOUR_GCP_PROJECT_ID"
export REGION="us-east1"
export SERVICE_NAME="verba"

gcloud services enable \
  run.googleapis.com \
  secretmanager.googleapis.com \
  --project="$PROJECT_ID"

printf '%s' "$GEMINI_API_KEY" | gcloud secrets create verba-gemini-api-key \
  --project="$PROJECT_ID" \
  --replication-policy="automatic" \
  --data-file=-

gcloud run deploy "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --source=. \
  --allow-unauthenticated \
  --timeout=3600 \
  --concurrency=40 \
  --min-instances=0 \
  --max-instances=10 \
  --memory=512Mi \
  --cpu=1 \
  --set-secrets="GEMINI_API_KEY=verba-gemini-api-key:latest" \
  --set-env-vars="NODE_ENV=production,DAILY_LIVE_MINUTES_LIMIT=30,APP_CHECK_ENFORCED=true,FIREBASE_PROJECT_NUMBER=YOUR_FIREBASE_PROJECT_NUMBER"

SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --format="value(status.url)")

node scripts/smoke.mjs "$SERVICE_URL"
```

Map a custom domain with Cloud Run Domain Mappings or a verified HTTPS load balancer, then add that domain to Firebase Authentication and the browser API-key restrictions.

For complete traffic, rollback, secret rotation, monitoring, and pilot procedures, use [RUNBOOK.md](RUNBOOK.md).

---

## 5. Deploy Firestore configuration

Deploy the rules and composite indexes once and after every change:

```bash
npx firebase-tools deploy \
  --only firestore \
  --project YOUR_PROJECT_ID
```

The [`firestore.rules`](../firestore.rules) and [`firestore.indexes.json`](../firestore.indexes.json) files must match the project identified by `firebase-applet-config.json`.

Verify rules locally before deployment:

```bash
npx firebase-tools emulators:exec \
  --only firestore \
  --project verba-rules-test \
  "npm run test:rules"
```

---

## 6. Post-deployment verification

Record the exact commit SHA, deployment URL, environment, and verification result for each release.

Check:

1. `GET /healthz` returns `200` and `{"status":"ok",...}`.
2. The application loads over HTTPS.
3. Google sign-in works on the production domain.
4. Microphone access works in a supported browser.
5. Typed translation succeeds with `GEMINI_API_KEY`.
6. Live translation establishes and maintains a WebSocket connection.
7. Firestore history loads and writes for a signed-in test account.
8. App Check is enforced if enabled.
9. Browser console and server logs contain no API keys or transcript data.
10. Rollback is possible to the previous known-good revision.

Example verification:

```bash
node scripts/smoke.mjs https://YOUR_PUBLIC_DOMAIN
curl -fsS https://YOUR_PUBLIC_DOMAIN/healthz
```

---

## 7. Release checklist

Before merging or tagging:

- [ ] CI is green on the exact commit to deploy.
- [ ] `npm run check` passes locally.
- [ ] Production secrets are configured in Secret Manager or the hosting platform.
- [ ] Firebase authorized domains, API-key restrictions, and App Check are configured.
- [ ] Firestore rules and indexes are deployed.
- [ ] The production smoke test passes.
- [ ] A rollback target or previous revision is known.
- [ ] The public URL and health check are recorded.
- [ ] `CHANGELOG.md` is updated for the release.

Use [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md) for the full pilot and public-launch gates.
