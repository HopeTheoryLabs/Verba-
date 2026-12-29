import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUiLocaleDir,
  sanitizeUiLocale,
  UI_LOCALES,
  UI_STRINGS,
  type UiLocale,
} from './i18n.ts';

test('sanitizeUiLocale accepts all 5 supported locales and defaults unknown values to en', () => {
  assert.equal(sanitizeUiLocale('en'), 'en');
  assert.equal(sanitizeUiLocale('bn'), 'bn');
  assert.equal(sanitizeUiLocale('es'), 'es');
  assert.equal(sanitizeUiLocale('ja'), 'ja');
  assert.equal(sanitizeUiLocale('ar'), 'ar');
  assert.equal(sanitizeUiLocale('fr'), 'en');
  assert.equal(sanitizeUiLocale(null), 'en');
  assert.equal(sanitizeUiLocale(undefined), 'en');
});

test('getUiLocaleDir marks Arabic as RTL and all other UI locales as LTR', () => {
  assert.equal(getUiLocaleDir('ar'), 'rtl');
  assert.equal(getUiLocaleDir('en'), 'ltr');
  assert.equal(getUiLocaleDir('bn'), 'ltr');
  assert.equal(getUiLocaleDir('es'), 'ltr');
  assert.equal(getUiLocaleDir('ja'), 'ltr');
});

test('all 5 UI locale dictionaries define identical key structures with authentic non-empty copy', () => {
  const checkStrings = (
    enObj: Record<string, unknown>,
    otherObj: Record<string, unknown>,
    locale: UiLocale,
    path = '',
  ) => {
    assert.deepEqual(
      Object.keys(otherObj).toSorted(),
      Object.keys(enObj).toSorted(),
      `Key mismatch for ${locale} at ${path}`,
    );
    for (const key of Object.keys(enObj)) {
      const enVal = enObj[key];
      const otherVal = otherObj[key];
      const nextPath = path ? `${path}.${key}` : key;
      if (typeof enVal === 'string') {
        assert.equal(typeof otherVal, 'string', `Expected string for ${locale} at ${nextPath}`);
        assert.ok(enVal.trim().length > 0, `Empty en string at ${nextPath}`);
        assert.ok((otherVal as string).trim().length > 0, `Empty ${locale} string at ${nextPath}`);
      } else if (enVal && typeof enVal === 'object') {
        checkStrings(
          enVal as Record<string, unknown>,
          otherVal as Record<string, unknown>,
          locale,
          nextPath,
        );
      }
    }
  };

  for (const meta of UI_LOCALES) {
    checkStrings(
      UI_STRINGS.en as unknown as Record<string, unknown>,
      UI_STRINGS[meta.code] as unknown as Record<string, unknown>,
      meta.code,
    );
  }

  assert.match(UI_STRINGS.bn.nav.speak, /[\u0980-\u09FF]/);
  assert.match(UI_STRINGS.ja.nav.speak, /[\u3040-\u30FF\u4E00-\u9FFF]/);
  assert.match(UI_STRINGS.ar.nav.speak, /[\u0600-\u06FF]/);
  assert.equal(UI_STRINGS.es.nav.speak, 'Hablar');
});
