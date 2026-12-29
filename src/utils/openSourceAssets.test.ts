import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_OPEN_SOURCE_PHOTOS,
  EDITORIAL_PHOTOS,
  getLanguageFlagPath,
  getRegionalPackPhoto,
  LANGUAGE_FLAG_COUNTRY,
  OPEN_SOURCE_LIBRARIES,
  REGIONAL_PACK_PHOTOS,
} from '../data/openSourceAssets';
import { TRAVEL_LANGUAGES } from './languages';
import { OFFLINE_LANGUAGE_PACKS } from './offlinePacks';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

test('every supported travel language has a locally bundled MIT SVG flag', () => {
  for (const lang of TRAVEL_LANGUAGES) {
    assert.ok(
      LANGUAGE_FLAG_COUNTRY[lang.code],
      `Missing country flag code mapping for language "${lang.code}"`,
    );
    const relPath = getLanguageFlagPath(lang.code);
    const fullPath = path.join(PUBLIC_ROOT, relPath.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing SVG flag file at ${fullPath}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(content.trim().startsWith('<svg'), `Invalid SVG content in ${fullPath}`);
  }
});

test('every offline language pack has a locally bundled Wikimedia Commons photograph', () => {
  for (const pack of OFFLINE_LANGUAGE_PACKS) {
    const asset = REGIONAL_PACK_PHOTOS[pack.langCode];
    assert.ok(asset, `Missing regional photo asset for offline pack "${pack.langCode}"`);
    assert.equal(getRegionalPackPhoto(pack.langCode).id, asset.id);
    const fullPath = path.join(PUBLIC_ROOT, asset.localPath.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing photo file at ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 15_000, `Photo ${fullPath} looks unexpectedly tiny (${stat.size} bytes)`);
  }
});

test('all open-source photography and library credits include verified attribution metadata', () => {
  assert.ok(Object.keys(EDITORIAL_PHOTOS).length >= 3);
  assert.ok(OPEN_SOURCE_LIBRARIES.length >= 3);

  for (const photo of ALL_OPEN_SOURCE_PHOTOS) {
    assert.ok(photo.title.trim().length > 0);
    assert.ok(photo.alt.trim().length > 10);
    assert.ok(photo.author.trim().length > 0);
    assert.ok(photo.license.trim().length > 0);
    assert.ok(photo.sourceUrl.startsWith('https://commons.wikimedia.org/'));
    assert.ok(photo.licenseUrl.startsWith('https://'));
    const fullPath = path.join(PUBLIC_ROOT, photo.localPath.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing editorial photo file at ${fullPath}`);
  }
});
