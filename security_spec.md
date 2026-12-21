# Firestore Security Specification (`Verba`)

## 1. Data Invariants

1. **Zero Blanket Access**: Every path defaults to deny (`match /{document=**} { allow read, write: if false; }`). No collection allows unauthenticated reads/writes or unscoped `allow list: if isSignedIn()`.
2. **Verified Owner Isolation**: Every user document (`/users/{userId}`), saved phrase (`/phrases/{phraseId}`), conversation session (`/sessions/{sessionId}`), and turn (`/sessions/{sessionId}/turns/{turnId}`) is accessible strictly by its verified owner (`request.auth != null && request.auth.token.email_verified == true && ownerId == request.auth.uid`).
3. **Master Gate Relational Sync**: A `SessionTurn` under `/sessions/{sessionId}/turns/{turnId}` cannot be read or created unless its parent `/sessions/{sessionId}` exists and `parent.data.ownerId == request.auth.uid`, and on create `parent.data.status == 'active'`.
4. **Immutable Fields & Temporal Integrity**: `ownerId`, `sessionId`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.
5. **Terminal State Locking**: Once an `InterpreterSession` transitions to `status: 'archived'`, no subsequent updates are allowed.
6. **Strict Schema & Bounds**: Every string validates `.size()` against `firebase-blueprint.json` limits, every document ID validates `isValidId()` (`<= 128` chars matching `^[a-zA-Z0-9_\-]+$`), and all creates/updates enforce strict `hasOnly()` key allowlists.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Identity Spoofing on Phrase Create**: Authenticated as `userA`, attempt to create `/phrases/p1` with `ownerId: "userB"`.
2. **Shadow Field Injection on Profile Create**: Create `/users/userA` with extra ghost field `isAdmin: true`.
3. **Unverified Email Write**: Authenticated with `email_verified: false`, attempt to create `/phrases/p2`.
4. **Cross-User PII/Profile Get**: Authenticated as `userB`, attempt `get` on `/users/userA`.
5. **Unscoped List Query Scraping**: Attempt `list` on `/phrases` without matching `where('ownerId', '==', uid)`.
6. **Oversized Document ID Poisoning**: Attempt create on `/phrases/${'a'.repeat(200)}`.
7. **Oversized String Denial-of-Wallet**: Create `/phrases/p3` with `sourceText` of 1,200 chars (exceeds 500 max).
8. **Backdated Timestamp Spoofing**: Create `/phrases/p4` with client-supplied `createdAt` instead of `request.time`.
9. **Immutable Owner Transfer on Update**: Update `/phrases/p1` attempting to mutate `ownerId` or `createdAt`.
10. **Value Poisoning on Update**: Update `/phrases/p1` changing `category` to `"invalid_category"` or non-string `123`.
11. **Terminal State Mutation**: Update `/sessions/s_archived` after `status == 'archived'`.
12. **Orphaned / Cross-Owner Turn Injection**: Create `/sessions/nonexistent/turns/t1` or under another user's session.
