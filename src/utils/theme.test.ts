import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeThemeMode, toggleThemeMode } from './theme';

test('sanitizeThemeMode honors explicit light and dark values over OS preference', () => {
  assert.equal(sanitizeThemeMode('dark', false), 'dark');
  assert.equal(sanitizeThemeMode('light', true), 'light');
});

test('sanitizeThemeMode falls back to OS preference when stored value is missing or invalid', () => {
  assert.equal(sanitizeThemeMode(null, false), 'light');
  assert.equal(sanitizeThemeMode(null, true), 'dark');
  assert.equal(sanitizeThemeMode('sepia', true), 'dark');
  assert.equal(sanitizeThemeMode('', false), 'light');
});

test('toggleThemeMode switches cleanly between light and dark', () => {
  assert.equal(toggleThemeMode('light'), 'dark');
  assert.equal(toggleThemeMode('dark'), 'light');
});
