import { describe, expect, it } from 'vitest';
import { sanitizeThemeMode, toggleThemeMode } from './theme.ts';

describe('theme utilities', () => {
  it('honors explicit stored values and falls back to OS preference', () => {
    expect(sanitizeThemeMode('dark', false)).toBe('dark');
    expect(sanitizeThemeMode('light', true)).toBe('light');
    expect(sanitizeThemeMode(null, false)).toBe('light');
    expect(sanitizeThemeMode(null, true)).toBe('dark');
    expect(sanitizeThemeMode('sepia', true)).toBe('dark');
  });

  it('toggles cleanly between light and dark', () => {
    expect(toggleThemeMode('light')).toBe('dark');
    expect(toggleThemeMode('dark')).toBe('light');
  });
});
