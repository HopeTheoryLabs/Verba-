import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'),
);

test('firestore.rules starts with global default-deny catch-all', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every blueprint collection path has a matching rules block', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length, 4);
  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/phrases\/\{phraseId\}/);
  assert.match(rules, /match \/sessions\/\{sessionId\}/);
  assert.match(rules, /match \/turns\/\{turnId\}/);
});

test('enforces email verification, ID bounds, and no blanket list reads', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.doesNotMatch(rules, /allow list:\s*if\s*isSignedIn\(\)\s*;/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
});

test('enforces blueprint string size limits and terminal state lock', () => {
  const phraseProps = blueprint.entities.SavedPhrase.properties;
  assert.ok(rules.includes(`data.sourceText.size() <= ${phraseProps.sourceText.maxLength}`));
  assert.ok(rules.includes(`data.translatedText.size() <= ${phraseProps.translatedText.maxLength}`));
  assert.ok(rules.includes(`data.culturalNote.size() <= ${phraseProps.culturalNote.maxLength}`));
  assert.match(rules, /existing\(\)\.status == 'active'/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
});

test('enforces Master Gate parent ownership check on turns subcollection', () => {
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/sessions\/\$\(sessionId\)\)/);
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/sessions\/\$\(sessionId\)\)\.data\.ownerId == request\.auth\.uid/);
});
