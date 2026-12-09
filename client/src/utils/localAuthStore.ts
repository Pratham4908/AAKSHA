import { openDB } from 'idb';
import type { StudioUser } from '../types';

const AUTH_DB_NAME = 'aaksha_studio_auth';
const AUTH_DB_VERSION = 1;
const SESSION_KEY = 'aaksha_studio_auth_session';

interface StoredLocalCredential {
  uid: string;
  email: string;
  displayName: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
}

interface StoredStudioSession {
  user: StudioUser;
  token: string;
}

async function getAuthDb() {
  return openDB(AUTH_DB_NAME, AUTH_DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('accounts')) {
        db.createObjectStore('accounts', { keyPath: 'email' });
      }
    },
  });
}

function bytesToHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function pbkdf2Hex(password: string, salt: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure Web Crypto API is unavailable in this browser context.');
  }
  const enc = new TextEncoder().encode(password);
  const keyMaterial = await subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveBits']);
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(salt).buffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(derived);
}

async function sha256ShortHex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return String(Date.now());
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToHex(digest).slice(0, 16);
}

function saveSession(session: StoredStudioSession | null): void {
  try {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedStudioSession(): StoredStudioSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredStudioSession>;
    if (!parsed?.user?.uid) return null;
    return {
      user: { ...parsed.user, provider: 'local_studio' },
      token: parsed.token || '',
    };
  } catch {
    return null;
  }
}

export function getActiveStudioAuthToken(): string {
  return loadSavedStudioSession()?.token || '';
}

async function mirrorLocalCredential(
  email: string,
  displayName: string,
  password: string,
  uidOverride?: string,
): Promise<StudioUser> {
  const normalized = email.trim().toLowerCase();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hashHex = await pbkdf2Hex(password, salt);
  const uid = uidOverride || `studio-${await sha256ShortHex(normalized)}`;
  const cred: StoredLocalCredential = {
    uid,
    email: normalized,
    displayName: displayName.trim() || normalized.split('@')[0],
    saltHex: bytesToHex(salt),
    hashHex,
    createdAt: Date.now(),
  };
  const db = await getAuthDb();
  await db.put('accounts', cred);
  return {
    uid: cred.uid,
    email: cred.email,
    displayName: cred.displayName,
    provider: 'local_studio',
  };
}

export async function studioSignUp(
  name: string,
  email: string,
  password: string,
): Promise<StudioUser> {
  const normalized = email.trim().toLowerCase();
  const cleanName = name.trim() || normalized.split('@')[0];

  // Prevent overwriting existing browser vault account silently
  const db = await getAuthDb();
  const localExisting = (await db.get('accounts', normalized)) as StoredLocalCredential | undefined;
  if (localExisting) {
    throw new Error('An account with this email already exists. Try signing in instead.');
  }

  let user: StudioUser | null = null;
  let token = '';

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, email: normalized, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      user?: StudioUser;
      token?: string;
    };
    if (res.ok && data.user) {
      user = { ...data.user, provider: 'local_studio' };
      token = data.token || '';
    } else if (res.status === 400 || res.status === 409) {
      throw new Error(data.error || 'Could not register studio account.');
    }
  } catch (err) {
    if (err instanceof Error && /exists|valid/i.test(err.message)) {
      throw err;
    }
  }

  const finalUser = await mirrorLocalCredential(normalized, cleanName, password, user?.uid);
  saveSession({ user: finalUser, token });
  return finalUser;
}

export async function studioSignIn(email: string, password: string): Promise<StudioUser> {
  const normalized = email.trim().toLowerCase();
  let serverError: string | null = null;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalized, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      user?: StudioUser;
      token?: string;
    };
    if (res.ok && data.user) {
      const mirrored = await mirrorLocalCredential(
        normalized,
        data.user.displayName || normalized.split('@')[0],
        password,
        data.user.uid,
      );
      saveSession({ user: mirrored, token: data.token || '' });
      return mirrored;
    }
    if (res.status === 401) {
      serverError = data.error || 'Incorrect credentials.';
    }
  } catch {
    // Fall back to local PBKDF2 IndexedDB check if offline/serverless cold start
  }

  // Fallback check against browser PBKDF2 credential store (survives serverless restarts!)
  const db = await getAuthDb();
  const localAcc = (await db.get('accounts', normalized)) as StoredLocalCredential | undefined;
  if (localAcc) {
    const checkHex = await pbkdf2Hex(password, hexToBytes(localAcc.saltHex));
    if (checkHex === localAcc.hashHex) {
      // Optionally re-issue server session token seamlessly if server restarted without persistent disk
      let token = '';
      try {
        const syncRes = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: localAcc.displayName, email: normalized, password }),
        });
        if (syncRes.ok) {
          const syncJson = (await syncRes.json()) as { token?: string };
          token = syncJson.token || '';
        }
      } catch {
        // Offline OK
      }
      const user: StudioUser = {
        uid: localAcc.uid,
        email: localAcc.email,
        displayName: localAcc.displayName,
        provider: 'local_studio',
      };
      saveSession({ user, token });
      return user;
    }
    throw new Error('Incorrect password. Please try again.');
  }

  throw new Error(serverError || 'No studio account found for that email.');
}

export async function studioUpdateDisplayName(displayName: string): Promise<StudioUser | null> {
  const session = loadSavedStudioSession();
  if (!session) return null;
  const cleanName = displayName.trim();
  if (!cleanName) return session.user;

  let nextToken = session.token;
  if (session.token) {
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ displayName: cleanName }),
      });
      if (res.ok) {
        const data = (await res.json()) as { token?: string };
        if (data.token) nextToken = data.token;
      }
    } catch {
      // Keep local update resilient
    }
  }

  const nextUser: StudioUser = { ...session.user, displayName: cleanName };
  if (nextUser.email) {
    const db = await getAuthDb();
    const acc = (await db.get('accounts', nextUser.email)) as StoredLocalCredential | undefined;
    if (acc) {
      await db.put('accounts', { ...acc, displayName: cleanName });
    }
  }
  saveSession({ user: nextUser, token: nextToken });
  return nextUser;
}

export async function studioChangePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const session = loadSavedStudioSession();
  if (!session?.user.email) {
    throw new Error('Sign in first to update your password.');
  }

  const db = await getAuthDb();
  const acc = (await db.get('accounts', session.user.email)) as StoredLocalCredential | undefined;
  if (acc) {
    const currentHex = await pbkdf2Hex(currentPassword, hexToBytes(acc.saltHex));
    if (currentHex !== acc.hashHex) {
      throw new Error('Current password does not match.');
    }
  }

  if (session.token) {
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        if (d.error?.includes('match')) throw new Error(d.error);
      }
    } catch (err) {
      if (err instanceof Error && /match/i.test(err.message)) throw err;
    }
  }

  await mirrorLocalCredential(
    session.user.email,
    session.user.displayName || 'AAKSHA Studio',
    newPassword,
    session.user.uid,
  );
}

export async function studioSignOut(): Promise<void> {
  saveSession(null);
}

export async function studioDeleteAccount(): Promise<void> {
  const session = loadSavedStudioSession();
  if (!session) return;

  if (session.token) {
    await fetch('/api/auth/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.token}` },
    }).catch(() => {});
  }

  if (session.user.email) {
    const db = await getAuthDb();
    await db.delete('accounts', session.user.email);
  }
  saveSession(null);
}

export interface ClientOtpChallenge {
  ok: true;
  channel: 'email' | 'phone';
  maskedTarget: string;
  normalizedTarget: string;
  expiresAt: number;
  challengeToken: string;
  deliveryMode: 'live_email' | 'live_sms' | 'sandbox_preview';
  sandboxCode?: string;
}

export async function studioSendOtp(
  channel: 'email' | 'phone',
  target: string,
): Promise<ClientOtpChallenge> {
  const res = await fetch('/api/auth/otp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel, target }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ClientOtpChallenge> & { error?: string };
  if (!res.ok || !data.challengeToken) {
    throw new Error(data.error || 'Could not send verification code.');
  }
  return data as ClientOtpChallenge;
}

export async function studioVerifyOtp(params: {
  challengeToken: string;
  code: string;
  target: string;
  displayName?: string;
}): Promise<StudioUser> {
  const res = await fetch('/api/auth/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    user?: StudioUser;
    token?: string;
  };
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Invalid or expired verification code.');
  }
  const user: StudioUser = {
    ...data.user,
    provider: 'local_studio',
  };
  saveSession({ user, token: data.token });
  return user;
}
