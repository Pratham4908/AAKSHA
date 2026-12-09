import { describe, expect, it } from 'vitest';
import { getRouteTitle, normalizePathname } from '../utils/router';

describe('SPA router utilities', () => {
  it('normalizes known client routes including trailing slashes', () => {
    expect(normalizePathname('/')).toBe('/');
    expect(normalizePathname('/studio')).toBe('/studio');
    expect(normalizePathname('/studio/')).toBe('/studio');
    expect(normalizePathname('/editor')).toBe('/editor');
    expect(normalizePathname('/dashboard/')).toBe('/dashboard');
    expect(normalizePathname('/analysis')).toBe('/analysis');
    expect(normalizePathname('/signin')).toBe('/signin');
    expect(normalizePathname('/poses')).toBe('/poses');
    expect(normalizePathname('/golden-hour')).toBe('/golden-hour');
  });

  it('falls back cleanly to "/" for unknown paths', () => {
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname('/nonexistent/route')).toBe('/');
  });

  it('returns distinct descriptive titles per route', () => {
    expect(getRouteTitle('/')).toContain('AAKSHA');
    expect(getRouteTitle('/studio')).toContain('Camera Studio');
    expect(getRouteTitle('/editor')).toContain('Enhancer');
    expect(getRouteTitle('/dashboard')).toContain('AI Dashboard');
    expect(getRouteTitle('/analysis')).toContain('Analysis Lab');
    expect(getRouteTitle('/signin')).toContain('Sign In');
  });
});
