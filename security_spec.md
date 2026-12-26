# Verba Firestore Rules Specification

These invariants and negative payloads are enforced by [`firestore.rules`](firestore.rules) and verified automatically against the Firebase Firestore Emulator in [`tests/firestore.rules.test.ts`](tests/firestore.rules.test.ts) (`npm run test:rules` and the `firestore-rules` CI job).

## 1. Data Invariants
1. Every document under `/users/{userId}` and `/users/{userId}/turns/{turnId}` belongs strictly to `userId == request.auth.uid`, and writes require `request.auth.token.email_verified == true`.
2. `ownerId` inside every document must equal both `request.auth.uid` and the parent `{userId}` path wildcard, and is immutable on update.
3. No shadow/ghost fields may be injected into preferences or turns (`keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update).
4. All string fields enforce explicit max length bounds (`sourceText <= 1000`, `translatedText <= 1500`, `culturalNote <= 600`, `timestamp <= 16`) and IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).
5. Server timestamps are enforced on create (`createdAt == request.time`) and update (`updatedAt == request.time`).
6. No blanket reads or client-delegated list queries: `allow list` on `/users/{userId}/turns/{turnId}` verifies `isOwner(userId) && resource.data.ownerId == request.auth.uid`, and `/users` cannot be listed.
7. Conversation turns are immutable records (create and delete only; no client update tampering).
8. Server-only usage quota records under `/usage/{userId}/days/{dayId}` deny all client reads and writes.

## 2. The "Dirty Dozen" Payloads (Must All Be Denied)
1. **Unauthenticated read** on `/users/uid1/turns/turn_1` -> `PERMISSION_DENIED`.
2. **Cross-user read** by `uid2` on `/users/uid1/turns/turn_1` -> `PERMISSION_DENIED`.
3. **Unverified email write** (`email_verified: false`) creating `/users/uid1/turns/turn_1` -> `PERMISSION_DENIED`.
4. **Identity spoofing**: `uid1` creating `/users/uid1/turns/turn_1` with `{ "ownerId": "uid2" }` -> `PERMISSION_DENIED`.
5. **Shadow/ghost field injection**: creating `/users/uid1` with extra `{ "isAdmin": true }` or `{ "role": "admin" }` -> `PERMISSION_DENIED`.
6. **ID poisoning**: creating `/users/uid1/turns/../../etc/passwd` or 200-char ID -> `PERMISSION_DENIED`.
7. **Denial-of-wallet string overflow**: creating turn with 10,000-char `sourceText` -> `PERMISSION_DENIED`.
8. **Invalid enum poisoning**: creating turn with `{ "speaker": "system" }` -> `PERMISSION_DENIED`.
9. **Invalid language code**: creating preferences with `{ "defaultSourceLang": "english; DROP TABLE" }` -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: creating turn with client-supplied `createdAt != request.time` -> `PERMISSION_DENIED`.
11. **Immutable owner tampering**: updating `/users/uid1` attempting to mutate `ownerId` -> `PERMISSION_DENIED`.
12. **Turn tampering**: attempting `update` on `/users/uid1/turns/turn_1` -> `PERMISSION_DENIED`.
