import { openDB } from 'idb';
import type { CoachingSessionRecord, UserPreferences } from '../types';
import { DEFAULT_USER_PREFERENCES } from '../types';

const DB_NAME = 'aaksha_local_studio';
const DB_VERSION = 1;

let activeOwnerId = 'guest';

export function setActiveStorageOwner(ownerId: string | null): void {
  activeOwnerId = ownerId?.trim() || 'guest';
}

export function getActiveStorageOwner(): string {
  return activeOwnerId;
}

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
  await db.put('sessions', {
    ...record,
    ownerId: record.ownerId || activeOwnerId,
  });
}

export async function listLocalSessions(ownerId = activeOwnerId): Promise<CoachingSessionRecord[]> {
  const db = await getDb();
  const all = (await db.getAll('sessions')) as CoachingSessionRecord[];
  return all
    .filter((s) => (s.ownerId || 'guest') === ownerId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteLocalSession(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('sessions', id);
}

export async function clearAllLocalSessions(ownerId = activeOwnerId): Promise<void> {
  const db = await getDb();
  const all = (await db.getAll('sessions')) as CoachingSessionRecord[];
  for (const s of all) {
    if ((s.ownerId || 'guest') === ownerId) {
      await db.delete('sessions', s.id);
    }
  }
}

export async function loadLocalPreferences(ownerId = activeOwnerId): Promise<UserPreferences> {
  try {
    const db = await getDb();
    const key = ownerId === 'guest' ? 'preferences' : `preferences:${ownerId}`;
    const stored = (await db.get('settings', key)) as Partial<UserPreferences> | undefined;
    return { ...DEFAULT_USER_PREFERENCES, ...stored };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export async function saveLocalPreferences(
  prefs: UserPreferences,
  ownerId = activeOwnerId,
): Promise<void> {
  const db = await getDb();
  const key = ownerId === 'guest' ? 'preferences' : `preferences:${ownerId}`;
  await db.put('settings', prefs, key);
}
