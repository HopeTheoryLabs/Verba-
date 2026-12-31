# Verba Operations Runbook

> Production deployment, monitoring, incident response, rollback, and secret rotation guide for **Verba by Hope Theory Labs**.

---

## 1. Cloud Run Deployment (Staging & Production)

Always deploy with `--timeout=3600` so live WebSocket sessions are not severed at Cloud Run's default 5-minute request timeout, and mount `GEMINI_API_KEY` from Secret Manager (never as a plain env var or checked-in file).

```bash
# 1. Create or rotate the paid-tier Gemini API key in Secret Manager
printf '%s' "$GEMINI_API_KEY" | gcloud secrets create verba-gemini-api-key \
  --project="$PROJECT_ID" \
  --replication-policy="automatic" \
  --data-file=-

# 2. Build & deploy Cloud Run service (replace SERVICE_NAME with verba-staging or verba)
gcloud run deploy "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="us-east1" \
  --source=. \
  --allow-unauthenticated \
  --timeout=3600 \
  --concurrency=40 \
  --min-instances=0 \
  --max-instances=10 \
  --memory=512Mi \
  --cpu=1 \
  --set-secrets="GEMINI_API_KEY=verba-gemini-api-key:latest" \
  --set-env-vars="NODE_ENV=production,DAILY_LIVE_MINUTES_LIMIT=30,LIVE_IDLE_TIMEOUT_MS=90000,MAX_LIVE_SESSION_MS=900000,APP_CHECK_ENFORCED=true,FIREBASE_PROJECT_NUMBER=${PROJECT_NUMBER}"

# 3. Verify deployment with Verba's built-in smoke test
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --project="$PROJECT_ID" --region="us-east1" --format="value(status.url)")
node scripts/smoke.mjs "$SERVICE_URL"
```

---

## 2. Firestore Rules, Composite Index & TTL Policy

Deploy the audited `firestore.rules` (currently 5/5 with 24 CI emulator tests), composite index, and 365-day TTL auto-expiry policy on `expiresAt`:

```bash
# Release firestore.rules via gcloud (works for both Starter Tier and standard projects)
gcloud alpha firebase security-rules release \
  "cloud.firestore/${FIRESTORE_DB_ID}" \
  --source=firestore.rules \
  --project="$PROJECT_ID" \
  --quiet

# Deploy composite index for /users/{uid}/turns (ownerId ASC, createdAt DESC)
gcloud firestore indexes composite create \
  --project="$PROJECT_ID" \
  --database="$FIRESTORE_DB_ID" \
  --collection-group=turns \
  --field-config=field-path=ownerId,order=ascending \
  --field-config=field-path=createdAt,order=descending

# Enable Firestore TTL policy on conversation turns (365-day auto-expiry)
gcloud firestore fields ttls update expiresAt \
  --project="$PROJECT_ID" \
  --database="$FIRESTORE_DB_ID" \
  --collection-group=turns \
  --enable-ttl
```

---

## 3. Monitoring, Structured Log Metrics & 5-Minute Alerts

Verba emits structured JSON logs to stdout (auto-ingested by Cloud Logging) with **zero PII, zero transcripts, and zero secrets**:

| Log event (`jsonPayload.event`) | Fields | Purpose / Alert |
|---|---|---|
| `live.session_ended` | `durationSec`, `reason` (`client_closed`, `idle_timeout`, `max_duration`, `daily_limit`, `upstream_closed`, `connect_failed`) | Track live session minutes, abnormal disconnect rate, and daily-limit hits |
| `live.turn_latency` | `firstAudioMs` | Distribution metric (`p50` / `p95` end-of-speech → first translated audio) |
| `live.connect_failed` / `live.upstream_error` | `error` | Alert if `> 3` errors in 5 minutes |
| `translate.failed` / `tts.failed` | `error` | Alert if `> 5%` of requests fail over 5 minutes |
| `auth.verify_unavailable` / `appcheck.verify_unavailable` | `error` | Alert immediately (upstream Google JWKS/cert outage) |

### Recommended Cloud Monitoring Setup
1. **Uptime Check**: HTTPS `GET https://<verba-domain>/healthz` every **1 minute**, expecting HTTP `200` and body matching `"status":"ok"`. Alert after **2 consecutive failures** (5-minute notification window).
2. **Error-Rate Alert**: Cloud Run `run.googleapis.com/request_count` where `response_code_class="5xx"` exceeds **2% over 5 minutes**.
3. **Latency Dashboard**: Log-based distribution metric on `jsonPayload.event="live.turn_latency"` extracting `jsonPayload.firstAudioMs` (target `p95 < 2500 ms`).
4. **Spend Guardrail**: Set a GCP Billing Budget alert at 50%, 80%, and 100% of monthly Gemini + Cloud Run target spend, paired with `DAILY_LIVE_MINUTES_LIMIT=30`.
5. **Frontend Error Tracking (Optional)**: Set `VITE_ERROR_REPORTING_URL` at build time to receive PII-scrubbed (`src/lib/errorReporting.ts`) `ErrorBoundary` and unhandled-rejection reports.

---

## 4. Instant Rollback Procedure

Cloud Run retains immutable revisions. To roll back immediately to the previous healthy revision:

```bash
# 1. List recent revisions
gcloud run revisions list \
  --service="$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="us-east1" \
  --limit=5

# 2. Shift 100% traffic to the known-good revision
gcloud run services update-traffic "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="us-east1" \
  --to-revisions="<PREVIOUS_REVISION_NAME>=100"

# 3. Verify health
node scripts/smoke.mjs "$SERVICE_URL"
```

---

## 5. Gemini API Key Rotation

```bash
# 1. Add a new version in Secret Manager
printf '%s' "$NEW_GEMINI_API_KEY" | gcloud secrets versions add verba-gemini-api-key \
  --project="$PROJECT_ID" \
  --data-file=-

# 2. Roll out a new Cloud Run revision picking up :latest
gcloud run services update "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="us-east1" \
  --update-secrets="GEMINI_API_KEY=verba-gemini-api-key:latest"

# 3. Smoke test, then disable/destroy the old secret version and revoke the old key in AI Studio
node scripts/smoke.mjs "$SERVICE_URL"
```

---

## 6. Firebase App Check & Browser API Key Restrictions

1. In Google Cloud Console → **APIs & Services → Credentials**, restrict the browser Firebase API key to:
   - **HTTP referrers**: `https://<your-verba-domain>/*`, `https://<your-staging-domain>/*`, `http://localhost:3000/*` (dev only).
   - **API restrictions**: Identity Toolkit API, Token Service API, Cloud Firestore API, Firebase App Check API, Firebase Installations API.
2. Enable **reCAPTCHA Enterprise** in Firebase Console → **App Check** for the Web App, set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` at build time, and set `APP_CHECK_ENFORCED=true` + `FIREBASE_PROJECT_NUMBER=<number>` on Cloud Run.
3. Once verified in monitoring mode, enforce App Check on **Cloud Firestore** in Firebase Console.

---

## 7. Commercial Pilot Packs ($10 Starter Pack · 120 Min / 60 Days)

For paid hospitality & tourism pilots, run Verba on **Cloud Run** (`--timeout=3600`) with a **paid-tier `GEMINI_API_KEY`**, persistent Firestore entitlements (`usage/{uid}/entitlements/active`, client-denied in `firestore.rules`), and a high-entropy `ADMIN_PACK_API_KEY` stored in Secret Manager:

```bash
# 1. Create operator pack-grant secret and WebSocket ticket signing secret
openssl rand -hex 32 | gcloud secrets create verba-admin-pack-key \
  --project="$PROJECT_ID" --replication-policy="automatic" --data-file=-
openssl rand -hex 32 | gcloud secrets create verba-ws-ticket-secret \
  --project="$PROJECT_ID" --replication-policy="automatic" --data-file=-

# 2. Deploy Cloud Run with pilot pack secrets & optional strict pack gate
#    Set REQUIRE_PILOT_PACK=false to allow free daily preview minutes, or true for pack-only workspaces.
gcloud run deploy "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="us-east1" \
  --source=. \
  --allow-unauthenticated \
  --timeout=3600 \
  --concurrency=40 \
  --min-instances=0 \
  --max-instances=10 \
  --memory=512Mi \
  --cpu=1 \
  --set-secrets="GEMINI_API_KEY=verba-gemini-api-key:latest,ADMIN_PACK_API_KEY=verba-admin-pack-key:latest,WS_TICKET_SECRET=verba-ws-ticket-secret:latest" \
  --set-env-vars="NODE_ENV=production,DAILY_LIVE_MINUTES_LIMIT=30,REQUIRE_PILOT_PACK=false,LIVE_IDLE_TIMEOUT_MS=90000,MAX_LIVE_SESSION_MS=900000,APP_CHECK_ENFORCED=true,FIREBASE_PROJECT_NUMBER=${PROJECT_NUMBER}"

# 3. Grant a hotel or tour operator their $10 Starter Pack (120 live minutes, 60-day validity)
VERBA_URL="$SERVICE_URL" \
ADMIN_PACK_API_KEY="$(gcloud secrets versions access latest --secret=verba-admin-pack-key --project="$PROJECT_ID")" \
  node scripts/grant-pilot-pack.mjs "<FIREBASE_UID>" 120 60 starter_pack "Dhaka Boutique Hotel Pilot"
```

- Authenticated clients can read their live quota or pack balance at `GET /api/usage`.
- `POST /api/admin/packs/grant` is **not mounted** unless `ADMIN_PACK_API_KEY` is explicitly configured and verified using constant-time comparison (`timingSafeEqual`).
- Repeated grants for an unexpired pack stack remaining minutes automatically unless `"resetUsed": true` is passed.

---

## 8. Vercel Deployment (`api/server.ts`)

Both `server.ts` (Cloud Run/Docker) and `api/server.ts` (Vercel Fluid Compute) use the shared runtime bootstrap in `src/server/bootstrap.ts`.

### Required Vercel Environment Variables
Set these in **Vercel Project → Settings → Environment Variables** (Production & Preview) before deploying:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Gemini API key (never exposed to browser, never used to sign WS tickets) |
| `WS_TICKET_SECRET` | **Required.** Random secret (`>= 32` chars, e.g. `openssl rand -hex 32`) used to sign WebSocket tickets across instances. Startup fails closed if missing or too short. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` *(or `FIREBASE_SERVICE_ACCOUNT_JSON`)* | Service account JSON (`client_email`, `private_key`) enabling `FirestoreUsageQuotaStore` on Vercel so daily/pack quotas persist across instances and cold starts. |
| `APP_CHECK_ENFORCED` | Set to `true` once Firebase App Check (reCAPTCHA Enterprise) is configured alongside `FIREBASE_PROJECT_NUMBER` and `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. |
| `DAILY_LIVE_MINUTES_LIMIT` | Per-user daily live minutes cap (default `30`). |

### Vercel Rollback
1. Open **Vercel Project → Deployments**.
2. Select the previous known-good Production deployment and click **Promote to Production** (instant edge rollback).
3. Verify health and endpoints with `node scripts/smoke.mjs https://<your-verba-domain>`.

