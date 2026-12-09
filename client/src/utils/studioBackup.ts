import type { CoachingSessionRecord, UserPreferences } from '../types';
import { DEFAULT_USER_PREFERENCES } from '../types';
import {
  listLocalSessions,
  loadLocalPreferences,
  saveLocalPreferences,
  saveLocalSession,
} from './localHistory';

export interface StudioBackupBundle {
  version: 1;
  exportedAt: string;
  localProfileName: string;
  preferences: UserPreferences;
  sessions: CoachingSessionRecord[];
  completedLessons: string[];
  favoriteSpots: unknown[];
}

function readJsonArray(key: string): unknown[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Exports all local studio settings, saved coaching sessions, lesson progress,
 * and favorite photo spots as a portable JSON file (no Firebase key required).
 */
export async function exportStudioBackup(localProfileName: string): Promise<string> {
  const [preferences, sessions] = await Promise.all([
    loadLocalPreferences(),
    listLocalSessions(),
  ]);

  const bundle: StudioBackupBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    localProfileName,
    preferences,
    sessions,
    completedLessons: readJsonArray('aaksha_completed_lessons').filter(
      (x): x is string => typeof x === 'string',
    ),
    favoriteSpots: readJsonArray('aaksha_favorite_spots'),
  };

  return JSON.stringify(bundle, null, 2);
}

/**
 * Validates and restores a portable studio JSON backup into browser IndexedDB + localStorage.
 */
export async function importStudioBackup(
  rawJson: string,
): Promise<{ sessionCount: number; localProfileName: string }> {
  const parsed = JSON.parse(rawJson) as Partial<StudioBackupBundle>;
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.sessions)) {
    throw new Error('Invalid AAKSHA studio backup file.');
  }

  const nextProfileName =
    typeof parsed.localProfileName === 'string' ? parsed.localProfileName.trim().slice(0, 40) : '';

  if (parsed.preferences && typeof parsed.preferences === 'object') {
    await saveLocalPreferences({ ...DEFAULT_USER_PREFERENCES, ...parsed.preferences });
  }

  let sessionCount = 0;
  for (const s of parsed.sessions) {
    if (s && typeof s.id === 'string' && typeof s.title === 'string') {
      await saveLocalSession(s);
      sessionCount++;
    }
  }

  if (Array.isArray(parsed.completedLessons)) {
    localStorage.setItem(
      'aaksha_completed_lessons',
      JSON.stringify(parsed.completedLessons.filter((x) => typeof x === 'string')),
    );
  }
  if (Array.isArray(parsed.favoriteSpots)) {
    localStorage.setItem('aaksha_favorite_spots', JSON.stringify(parsed.favoriteSpots));
  }

  return { sessionCount, localProfileName: nextProfileName };
}
