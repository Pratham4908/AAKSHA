import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  applyThemeToDocument,
  resolveConcreteTheme,
  type ThemeDefinition,
  type ThemeId,
} from '../config/themes';
import { useAuth } from './AuthContext';

const THEME_STORAGE_KEY = 'aaksha_theme_id';
const REDUCED_MOTION_STORAGE_KEY = 'aaksha_reduced_motion';

interface ThemeContextValue {
  selectedTheme: ThemeId;
  previewThemeId: ThemeId | null;
  activeTheme: ThemeDefinition;
  reducedMotion: boolean;
  effectiveReducedMotion: boolean;
  setTheme: (id: ThemeId) => Promise<void>;
  setPreviewTheme: (id: ThemeId | null) => void;
  setReducedMotion: (enabled: boolean) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeId {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    return val || 'midnight-dark';
  } catch {
    return 'midnight-dark';
  }
}

function readInitialReducedMotion(): boolean {
  try {
    return localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { preferences, updatePreferences } = useAuth();

  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(readInitialTheme);
  const [previewThemeId, setPreviewThemeId] = useState<ThemeId | null>(null);
  const [reducedMotion, setReducedMotionState] = useState<boolean>(readInitialReducedMotion);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const onDarkChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    const onMotionChange = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);

    darkQuery.addEventListener('change', onDarkChange);
    motionQuery.addEventListener('change', onMotionChange);
    return () => {
      darkQuery.removeEventListener('change', onDarkChange);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  // Sync from loaded cloud/local preferences when user signs in or hydrates
  useEffect(() => {
    if (preferences.theme) {
      setSelectedTheme(preferences.theme);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, preferences.theme);
      } catch {
        // ignore storage quota errors
      }
    }
    if (typeof preferences.reducedMotion === 'boolean') {
      setReducedMotionState(preferences.reducedMotion);
      try {
        localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, String(preferences.reducedMotion));
      } catch {
        // ignore
      }
    }
  }, [preferences.theme, preferences.reducedMotion]);

  const activeTheme = useMemo(
    () => resolveConcreteTheme(previewThemeId ?? selectedTheme, systemPrefersDark),
    [previewThemeId, selectedTheme, systemPrefersDark]
  );

  const effectiveReducedMotion = reducedMotion || systemReducedMotion;

  useEffect(() => {
    applyThemeToDocument(activeTheme);
    document.documentElement.classList.toggle('reduced-motion', effectiveReducedMotion);
  }, [activeTheme, effectiveReducedMotion]);

  const setTheme = useCallback(
    async (id: ThemeId) => {
      setSelectedTheme(id);
      setPreviewThemeId(null);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, id);
      } catch {
        // ignore
      }
      await updatePreferences({ theme: id });
    },
    [updatePreferences]
  );

  const setReducedMotion = useCallback(
    async (enabled: boolean) => {
      setReducedMotionState(enabled);
      try {
        localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, String(enabled));
      } catch {
        // ignore
      }
      await updatePreferences({ reducedMotion: enabled });
    },
    [updatePreferences]
  );

  return (
    <ThemeContext.Provider
      value={{
        selectedTheme,
        previewThemeId,
        activeTheme,
        reducedMotion,
        effectiveReducedMotion,
        setTheme,
        setPreviewTheme: setPreviewThemeId,
        setReducedMotion,
      }}
    >
      <MotionConfig reducedMotion={effectiveReducedMotion ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
