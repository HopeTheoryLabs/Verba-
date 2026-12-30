import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

const PROJECT_ID = 'verba-rules-test';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const RULES = fs.readFileSync(RULES_PATH, 'utf8');

function parseEmulatorHost(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8085';
  const lastColon = raw.lastIndexOf(':');
  if (lastColon === -1) return { host: raw, port: 8085 };
  return {
    host: raw.slice(0, lastColon),
    port: Number(raw.slice(lastColon + 1)) || 8085,
  };
}

function validPrefs(uid: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ownerId: uid,
    defaultSourceLang: 'bn',
    defaultTargetLang: 'en',
    voicePreset: 'mirror',
    delayPreset: 'natural',
    hapticsEnabled: true,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function validTurn(uid: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ownerId: uid,
    speaker: 'a',
    sourceLang: 'bn',
    targetLang: 'en',
    sourceText: 'নমস্কার, কেমন আছেন?',
    translatedText: 'Hello, how are you?',
    timestamp: '10:05 AM',
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

let testEnv: RulesTestEnvironment;

before(async () => {
  const { host, port } = parseEmulatorHost();
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: RULES,
      host,
      port,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv?.cleanup();
});

function verifiedDb(uid: string): Firestore {
  return testEnv
    .authenticatedContext(uid, { email_verified: true, email: `${uid}@example.com` })
    .firestore() as unknown as Firestore;
}

function unverifiedDb(uid: string): Firestore {
  return testEnv
    .authenticatedContext(uid, { email_verified: false, email: `${uid}@example.com` })
    .firestore() as unknown as Firestore;
}

function anonDb(): Firestore {
  return testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
}

describe('firestore.rules — positive owner workflows', () => {
  it('allows a verified owner to create, get, update, and delete their preferences', async () => {
    const db = verifiedDb('uid1');
    const ref = doc(db, 'users', 'uid1');

    await assertSucceeds(setDoc(ref, validPrefs('uid1')));
    const snap = await assertSucceeds(getDoc(ref));
    assert.equal(snap.exists(), true);
    assert.equal(snap.data()?.defaultSourceLang, 'bn');

    await assertSucceeds(
      updateDoc(ref, {
        defaultTargetLang: 'es',
        voicePreset: 'Kore',
        delayPreset: 'thoughtful',
        hapticsEnabled: false,
        updatedAt: serverTimestamp(),
      }),
    );

    await assertSucceeds(deleteDoc(ref));
  });

  it('allows a verified owner to create, get, list via historyStore query, and delete turns', async () => {
    const db = verifiedDb('uid1');
    const turnRef = doc(db, 'users', 'uid1', 'turns', 'turn_1');

    await assertSucceeds(
      setDoc(
        turnRef,
        validTurn('uid1', {
          culturalNote: 'Polite everyday greeting.',
        }),
      ),
    );

    const snap = await assertSucceeds(getDoc(turnRef));
    assert.equal(snap.exists(), true);
    assert.equal(snap.data()?.translatedText, 'Hello, how are you?');

    // Exact query used by src/lib/historyStore.ts loadRecentTurns()
    const historyQuery = query(
      collection(db, 'users', 'uid1', 'turns'),
      where('ownerId', '==', 'uid1'),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const listSnap = await assertSucceeds(getDocs(historyQuery));
    assert.equal(listSnap.size, 1);

    await assertSucceeds(deleteDoc(turnRef));
  });

  it('allows an unverified owner to read existing preferences and turns, but denies writes', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(adminDb, 'users', 'uid1'), validPrefs('uid1'));
      await setDoc(doc(adminDb, 'users', 'uid1', 'turns', 'turn_1'), validTurn('uid1'));
    });

    const db = unverifiedDb('uid1');
    await assertSucceeds(getDoc(doc(db, 'users', 'uid1')));
    await assertSucceeds(getDoc(doc(db, 'users', 'uid1', 'turns', 'turn_1')));
    await assertSucceeds(
      getDocs(
        query(collection(db, 'users', 'uid1', 'turns'), where('ownerId', '==', 'uid1'), limit(10)),
      ),
    );
    await assertFails(setDoc(doc(db, 'users', 'uid1'), validPrefs('uid1')));
    await assertFails(deleteDoc(doc(db, 'users', 'uid1', 'turns', 'turn_1')));
  });

  it('deletes >200 turns in 200-doc batches matching clearConversationHistory()', async () => {
    const TOTAL_TURNS = 225;
    const DELETE_BATCH_SIZE = 200;

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      for (let start = 0; start < TOTAL_TURNS; start += 200) {
        const batch = writeBatch(adminDb);
        const end = Math.min(TOTAL_TURNS, start + 200);
        for (let i = start; i < end; i++) {
          batch.set(doc(adminDb, 'users', 'uid1', 'turns', `turn_${i}`), validTurn('uid1'));
        }
        await batch.commit();
      }
    });

    const db = verifiedDb('uid1');
    const nextBatchQuery = query(
      collection(db, 'users', 'uid1', 'turns'),
      where('ownerId', '==', 'uid1'),
      limit(DELETE_BATCH_SIZE),
    );

    let batchCount = 0;
    let deletedTotal = 0;
    for (;;) {
      const snapshot = await assertSucceeds(getDocs(nextBatchQuery));
      if (snapshot.empty) break;
      const batch = writeBatch(db);
      for (const docSnap of snapshot.docs) batch.delete(docSnap.ref);
      await assertSucceeds(batch.commit());
      batchCount += 1;
      deletedTotal += snapshot.size;
      if (snapshot.size < DELETE_BATCH_SIZE) break;
    }

    assert.equal(batchCount, 2);
    assert.equal(deletedTotal, TOTAL_TURNS);

    const remaining = await assertSucceeds(getDocs(nextBatchQuery));
    assert.equal(remaining.size, 0);
  });
});

describe('firestore.rules — The "Dirty Dozen" denied payloads', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(adminDb, 'users', 'uid1'), validPrefs('uid1'));
      await setDoc(doc(adminDb, 'users', 'uid1', 'turns', 'turn_1'), validTurn('uid1'));
    });
  });

  it('1. denies unauthenticated read on /users/uid1/turns/turn_1', async () => {
    await assertFails(getDoc(doc(anonDb(), 'users', 'uid1', 'turns', 'turn_1')));
  });

  it('2. denies cross-user read by uid2 on /users/uid1/turns/turn_1 and /users/uid1', async () => {
    const db2 = verifiedDb('uid2');
    await assertFails(getDoc(doc(db2, 'users', 'uid1', 'turns', 'turn_1')));
    await assertFails(getDoc(doc(db2, 'users', 'uid1')));
  });

  it('3. denies unverified email write creating /users/uid1/turns/turn_new', async () => {
    const db = unverifiedDb('uid1');
    await assertFails(setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_new'), validTurn('uid1')));
  });

  it('4. denies identity spoofing: uid1 creating turn with ownerId uid2', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_spoof'), validTurn('uid2')),
    );
  });

  it('5. denies shadow/ghost field injection (isAdmin / role) on preferences and turns', async () => {
    const db = verifiedDb('uid2');
    await assertFails(
      setDoc(doc(db, 'users', 'uid2'), validPrefs('uid2', { isAdmin: true })),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid2'), validPrefs('uid2', { role: 'admin' })),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid2', 'turns', 'turn_ghost'), validTurn('uid2', { isAdmin: true })),
    );
  });

  it('6. denies ID poisoning (invalid characters or >128-char IDs)', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', '..etc_passwd'), validTurn('uid1')),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'bad$id'), validTurn('uid1')),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'a'.repeat(200)), validTurn('uid1')),
    );
  });

  it('7. denies denial-of-wallet string overflow (10,000-char sourceText, >1500 translatedText, >600 culturalNote)', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      setDoc(
        doc(db, 'users', 'uid1', 'turns', 'turn_big_src'),
        validTurn('uid1', { sourceText: 'x'.repeat(10_000) }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, 'users', 'uid1', 'turns', 'turn_big_tr'),
        validTurn('uid1', { translatedText: 'y'.repeat(1501) }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, 'users', 'uid1', 'turns', 'turn_big_note'),
        validTurn('uid1', { culturalNote: 'z'.repeat(601) }),
      ),
    );
  });

  it('8. denies invalid enum poisoning (speaker: "system", invalid voicePreset/delayPreset)', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      setDoc(
        doc(db, 'users', 'uid1', 'turns', 'turn_bad_speaker'),
        validTurn('uid1', { speaker: 'system' }),
      ),
    );
    const db2 = verifiedDb('uid2');
    await assertFails(
      setDoc(doc(db2, 'users', 'uid2'), validPrefs('uid2', { voicePreset: 'EvilVoice' })),
    );
    await assertFails(
      setDoc(doc(db2, 'users', 'uid2'), validPrefs('uid2', { delayPreset: 'infinite' })),
    );
  });

  it('9. denies invalid language code ("english; DROP TABLE")', async () => {
    const db2 = verifiedDb('uid2');
    await assertFails(
      setDoc(
        doc(db2, 'users', 'uid2'),
        validPrefs('uid2', { defaultSourceLang: 'english; DROP TABLE' }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db2, 'users', 'uid2', 'turns', 'turn_bad_lang'),
        validTurn('uid2', { targetLang: 'EN_US' }),
      ),
    );
  });

  it('10. denies client-forged timestamp (createdAt != request.time, updatedAt != request.time)', async () => {
    const db = verifiedDb('uid1');
    const forged = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));
    await assertFails(
      setDoc(
        doc(db, 'users', 'uid1', 'turns', 'turn_forged_time'),
        validTurn('uid1', { createdAt: forged }),
      ),
    );
    const db2 = verifiedDb('uid2');
    await assertFails(
      setDoc(doc(db2, 'users', 'uid2'), validPrefs('uid2', { updatedAt: forged })),
    );
  });

  it('11. denies immutable owner tampering on /users/uid1 update', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      updateDoc(doc(db, 'users', 'uid1'), {
        ownerId: 'uid2',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('12. denies turn tampering (update on /users/uid1/turns/turn_1)', async () => {
    const db = verifiedDb('uid1');
    await assertFails(
      updateDoc(doc(db, 'users', 'uid1', 'turns', 'turn_1'), {
        translatedText: 'Tampered text',
      }),
    );
  });
});

describe('firestore.rules — additional collection & quota isolation invariants', () => {
  it('denies listing /users collection and unfiltered listing of /users/uid1/turns', async () => {
    const db = verifiedDb('uid1');
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDocs(collection(db, 'users', 'uid1', 'turns')));
  });

  it('denies cross-user delete of another user turn', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(adminDb, 'users', 'uid1', 'turns', 'turn_1'), validTurn('uid1'));
    });
    await assertFails(deleteDoc(doc(verifiedDb('uid2'), 'users', 'uid1', 'turns', 'turn_1')));
  });

  it('denies client read and write to server-only /usage/{uid}/days/{day}, /usage/{uid}/entitlements/{doc}, and unknown collections', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(adminDb, 'usage', 'uid1', 'days', '2026-12-26'), { secondsUsed: 120 });
      await setDoc(doc(adminDb, 'usage', 'uid1', 'entitlements', 'active'), {
        planId: 'starter_pack',
        totalSeconds: 7200,
        usedSeconds: 60,
        expiresAtMs: Date.now() + 60 * 86_400_000,
      });
    });

    const db = verifiedDb('uid1');
    const usageRef = doc(db, 'usage', 'uid1', 'days', '2026-12-26');
    await assertFails(getDoc(usageRef));
    await assertFails(setDoc(usageRef, { secondsUsed: 0 }));
    await assertFails(deleteDoc(usageRef));

    const packRef = doc(db, 'usage', 'uid1', 'entitlements', 'active');
    await assertFails(getDoc(packRef));
    await assertFails(setDoc(packRef, { planId: 'starter_pack', totalSeconds: 999999, usedSeconds: 0 }));
    await assertFails(deleteDoc(packRef));

    await assertFails(getDoc(doc(db, 'admin', 'config')));
    await assertFails(setDoc(doc(db, 'admin', 'config'), { open: true }));
  });

  it('allows optional boolean saveHistory on preferences and rejects non-boolean values', async () => {
    const db = verifiedDb('uid1');
    await assertSucceeds(setDoc(doc(db, 'users', 'uid1'), validPrefs('uid1', { saveHistory: false })));
    await assertSucceeds(
      updateDoc(doc(db, 'users', 'uid1'), { saveHistory: true, updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(db, 'users', 'uid1'), { saveHistory: 'yes', updatedAt: serverTimestamp() }),
    );
  });

  it('allows bounded future expiresAt TTL timestamp on turns and rejects past or >366d TTL', async () => {
    const db = verifiedDb('uid1');
    const now = Date.now();
    const in365Days = Timestamp.fromMillis(now + 365 * 24 * 60 * 60 * 1000);
    const inThePast = Timestamp.fromMillis(now - 60_000);
    const in400Days = Timestamp.fromMillis(now + 400 * 24 * 60 * 60 * 1000);

    await assertSucceeds(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_ttl_ok'), validTurn('uid1', { expiresAt: in365Days })),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_ttl_past'), validTurn('uid1', { expiresAt: inThePast })),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_ttl_far'), validTurn('uid1', { expiresAt: in400Days })),
    );
    await assertFails(
      setDoc(doc(db, 'users', 'uid1', 'turns', 'turn_ttl_str'), validTurn('uid1', { expiresAt: '2030-01-01' })),
    );
  });

  it('denies writes cleanly when auth token omits email_verified claim', async () => {
    const missingClaimDb = testEnv
      .authenticatedContext('uid1', { email: 'uid1@example.com' })
      .firestore() as unknown as Firestore;
    await assertFails(setDoc(doc(missingClaimDb, 'users', 'uid1'), validPrefs('uid1')));
    await assertFails(
      setDoc(doc(missingClaimDb, 'users', 'uid1', 'turns', 'turn_no_claim'), validTurn('uid1')),
    );
  });

  it('allows idempotent delete of a non-existent turn by its verified owner, while denying cross-user delete', async () => {
    await assertSucceeds(
      deleteDoc(doc(verifiedDb('uid1'), 'users', 'uid1', 'turns', 'turn_already_deleted')),
    );
    await assertFails(
      deleteDoc(doc(verifiedDb('uid2'), 'users', 'uid1', 'turns', 'turn_already_deleted')),
    );
  });

  it('enforces request.query.limit <= 200 on owner turns list queries', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(adminDb, 'users', 'uid1', 'turns', 'turn_1'), validTurn('uid1'));
    });

    const db = verifiedDb('uid1');
    await assertSucceeds(
      getDocs(query(collection(db, 'users', 'uid1', 'turns'), where('ownerId', '==', 'uid1'), limit(200))),
    );
    await assertFails(
      getDocs(query(collection(db, 'users', 'uid1', 'turns'), where('ownerId', '==', 'uid1'), limit(201))),
    );
    await assertFails(
      getDocs(query(collection(db, 'users', 'uid1', 'turns'), where('ownerId', '==', 'uid1'))),
    );
  });
});

