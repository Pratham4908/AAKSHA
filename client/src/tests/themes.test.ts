import { describe, expect, it } from 'vitest';
import { resolveConcreteTheme, THEMES } from '../config/themes';
import { DEFAULT_USER_PREFERENCES } from '../types';

describe('AAKSHA Theme System', () => {
  it('provides exactly 5 light themes and 4 dark themes', () => {
    const light = THEMES.filter((t) => t.mode === 'light');
    const dark = THEMES.filter((t) => t.mode === 'dark');
    expect(light.map((t) => t.id)).toEqual([
      'ivory-cream',
      'sky-blue',
      'soft-beige',
      'sage-green',
      'rose-mist',
    ]);
    expect(dark.map((t) => t.id)).toEqual([
      'midnight-dark',
      'deep-ocean',
      'mocha-dark',
      'forest-dark',
    ]);
  });

  it('defaults user preferences to system theme (light daylight fallback)', () => {
    expect(DEFAULT_USER_PREFERENCES.theme).toBe('system');
    expect(resolveConcreteTheme('system', false).mode).toBe('light');
    expect(resolveConcreteTheme('system', true).mode).toBe('dark');
  });

  it('resolves system theme dynamically based on OS preference', () => {
    expect(resolveConcreteTheme('system', true).id).toBe('midnight-dark');
    expect(resolveConcreteTheme('system', false).id).toBe('ivory-cream');
  });

  it('ensures dark themes use rich layered tones rather than pure #000000', () => {
    const dark = THEMES.filter((t) => t.mode === 'dark');
    for (const theme of dark) {
      expect(theme.tokens.bgApp.toLowerCase()).not.toBe('#000000');
      expect(theme.tokens.bgSurfaceElevated.toLowerCase()).not.toBe('#000000');
    }
  });
});
