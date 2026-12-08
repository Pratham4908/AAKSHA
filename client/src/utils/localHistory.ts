import { openDB } from 'idb';
import type { CoachingSessionRecord, UserPreferences } from '../types';
import { DEFAULT_USER_PREFERENCES } from '../types';

const DB_NAME = 'aaksha_local_studio';
const DB_VERSION = 1;

async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('sessions')) {
        const store = db.createObjectStore('sessions', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings');
      }
    },
  });
}

export async function saveLocalSession(record: CoachingSessionRecord): Promise<void> {
  const db = await getDb();
  await db.put('sessions', record);
}

export async function listLocalSessions(): Promise<CoachingSessionRecord[]> {
  const db = await getDb();
  const all = (await db.getAll('sessions')) as CoachingSessionRecord[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteLocalSession(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('sessions', id);
}

export async function clearAllLocalSessions(): Promise<void> {
  const db = await getDb();
  await db.clear('sessions');
}

export async function loadLocalPreferences(): Promise<UserPreferences> {
  try {
    const db = await getDb();
    const stored = (await db.get('settings', 'preferences')) as Partial<UserPreferences> | undefined;
    return { ...DEFAULT_USER_PREFERENCES, ...stored };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export async function saveLocalPreferences(prefs: UserPreferences): Promise<void> {
  const db = await getDb();
  await db.put('settings', prefs, 'preferences');
}
