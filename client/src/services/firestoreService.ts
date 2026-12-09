import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import type { CoachingSessionRecord, UserPreferences } from '../types';
import { DEFAULT_USER_PREFERENCES } from '../types';

function canAccessFirestoreForUid(uid: string): boolean {
  return Boolean(db && auth?.currentUser && auth.currentUser.uid === uid);
}

export async function loadCloudPreferences(uid: string): Promise<UserPreferences | null> {
  if (!db || !canAccessFirestoreForUid(uid)) return null;
  const ref = doc(db, 'users', uid, 'preferences', 'coach');
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { ...DEFAULT_USER_PREFERENCES, ...(snap.data() as Partial<UserPreferences>) };
}

export async function saveCloudPreferences(uid: string, prefs: UserPreferences): Promise<void> {
  if (!db || !canAccessFirestoreForUid(uid)) return;
  const ref = doc(db, 'users', uid, 'preferences', 'coach');
  await setDoc(
    ref,
    {
      ...prefs,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

/**
 * Saves coaching metadata privately to users/{uid}/sessions/{id}.
 * Respects privacy-first design: omits raw photo data URLs from cloud storage
 * unless explicitly requested, keeping only coaching advice and technical scores.
 */
export async function saveCloudSession(
  uid: string,
  record: CoachingSessionRecord,
  includeThumbnail = false
): Promise<void> {
  if (!db || !canAccessFirestoreForUid(uid)) return;
  const ref = doc(db, 'users', uid, 'sessions', record.id);
  const payload: Record<string, unknown> = {
    id: record.id,
    createdAt: record.createdAt,
    mode: record.mode,
    title: record.title,
    category: record.category,
    technicalScore: record.technicalScore,
    summary: record.summary,
    topTips: record.topTips,
  };
  if (includeThumbnail && record.thumbnailDataUrl) {
    payload.thumbnailDataUrl = record.thumbnailDataUrl;
  }
  await setDoc(ref, payload, { merge: true });
}

export async function listCloudSessions(uid: string, maxItems = 40): Promise<CoachingSessionRecord[]> {
  if (!db || !canAccessFirestoreForUid(uid)) return [];
  const colRef = collection(db, 'users', uid, 'sessions');
  const q = query(colRef, orderBy('createdAt', 'desc'), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as CoachingSessionRecord);
}

export async function deleteCloudSession(uid: string, sessionId: string): Promise<void> {
  if (!db || !canAccessFirestoreForUid(uid)) return;
  await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
}
