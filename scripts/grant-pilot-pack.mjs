#!/usr/bin/env node
/**
 * Operator helper to grant or top up a Verba hospitality Starter Pack (e.g. $10 / 120 min / 60 days).
 *
 * Usage:
 *   VERBA_URL=https://verba.example.com ADMIN_PACK_API_KEY=... \
 *     node scripts/grant-pilot-pack.mjs <firebase_uid> [minutes=120] [validDays=60] [planId=starter_pack] [note]
 */

const [, , uid, rawMinutes = '120', rawDays = '60', planId = 'starter_pack', ...noteParts] =
  process.argv;

const baseUrl = (process.env.VERBA_URL ?? '').trim().replace(/\/+$/, '');
const adminKey = (process.env.ADMIN_PACK_API_KEY ?? '').trim();

if (!uid || !baseUrl || !adminKey) {
  console.error(
    'Usage: VERBA_URL=https://<host> ADMIN_PACK_API_KEY=<secret> node scripts/grant-pilot-pack.mjs <firebase_uid> [minutes=120] [validDays=60] [planId=starter_pack] [note]',
  );
  process.exit(1);
}

const minutes = Number(rawMinutes);
const validDays = Number(rawDays);
const note = noteParts.join(' ').trim() || undefined;

const res = await fetch(`${baseUrl}/api/admin/packs/grant`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Admin-Api-Key': adminKey,
  },
  body: JSON.stringify({
    uid,
    minutes,
    validDays,
    planId,
    ...(note ? { note } : {}),
  }),
});

const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Failed (${res.status}):`, JSON.stringify(body, null, 2));
  process.exit(1);
}

console.log('Pilot pack activated:', JSON.stringify(body, null, 2));
