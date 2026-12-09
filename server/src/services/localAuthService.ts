import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAuthSessionSecret } from '../config/env.js';

export interface StudioAuthPublicUser {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string;
  verifiedVia?: 'password' | 'email_otp' | 'phone_otp';
  provider: 'local_studio';
}

interface StoredStudioAccount {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string;
  saltHex: string;
  hashHex: string;
  verifiedVia?: 'password' | 'email_otp' | 'phone_otp';
  createdAt: number;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_DIR = path.resolve(__dirname, '../../../.aaksha-local');
const STORE_FILE = path.join(STORE_DIR, 'studio-users.json');

const memoryUsers = new Map<string, StoredStudioAccount>();
let hydratedFromDisk = false;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hydrateUsers(): void {
  if (hydratedFromDisk) return;
  hydratedFromDisk = true;
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const list = JSON.parse(raw) as StoredStudioAccount[];
    if (Array.isArray(list)) {
      for (const acc of list) {
        if (acc?.uid && (acc?.email || acc?.phoneNumber)) {
          memoryUsers.set(acc.uid, acc);
        }
      }
    }
  } catch {
    // Non-fatal on read-only or fresh environments
  }
}

function persistUsers(): void {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(Array.from(memoryUsers.values()), null, 2), {
      mode: 0o600,
    });
  } catch {
    // Read-only serverless filesystem stays in memory gracefully
  }
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyPassword(password: string, saltHex: string, expectedHashHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, saltHex), 'hex');
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function toPublicUser(acc: StoredStudioAccount): StudioAuthPublicUser {
  return {
    uid: acc.uid,
    email: acc.email,
    phoneNumber: acc.phoneNumber || null,
    displayName: acc.displayName,
    verifiedVia: acc.verifiedVia || 'password',
    provider: 'local_studio',
  };
}

/**
 * Mints a signed HS256 JWT valid for 30 days using the server auth secret.
 */
export function signStudioJwt(user: StudioAuthPublicUser): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT', issuer: 'aaksha-studio-auth' }),
  ).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.uid,
      user_id: user.uid,
      email: user.email,
      displayName: user.displayName,
      provider: 'local_studio',
      iat: nowSec,
      exp: nowSec + 60 * 60 * 24 * 30,
    }),
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

export function verifyStudioJwt(token: string): {
  uid: string;
  email?: string;
  displayName?: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      issuer?: string;
    };
    if (header.alg !== 'HS256' || header.issuer !== 'aaksha-studio-auth') {
      return null;
    }

    const expectedSig = crypto
      .createHmac('sha256', getAuthSessionSecret())
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      user_id?: string;
      email?: string;
      displayName?: string;
      exp?: number;
    };
    if (!payload.exp || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    const uid = payload.user_id || payload.sub;
    if (!uid) return null;
    return { uid, email: payload.email, displayName: payload.displayName };
  } catch {
    return null;
  }
}

export function registerStudioUser(params: {
  name: string;
  email: string;
  password: string;
}): { user: StudioAuthPublicUser; token: string } {
  hydrateUsers();
  const normalized = normalizeEmail(params.email);
  for (const existing of memoryUsers.values()) {
    if (existing.email === normalized) {
      throw new Error('An account with this email already exists. Try signing in instead.');
    }
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPassword(params.password, saltHex);
  const uid = `studio-${crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16)}`;
  const account: StoredStudioAccount = {
    uid,
    email: normalized,
    displayName: params.name.trim() || normalized.split('@')[0],
    saltHex,
    hashHex,
    createdAt: Date.now(),
  };

  memoryUsers.set(uid, account);
  persistUsers();

  const pub = toPublicUser(account);
  return { user: pub, token: signStudioJwt(pub) };
}

export function loginStudioUser(params: {
  email: string;
  password: string;
}): { user: StudioAuthPublicUser; token: string } {
  hydrateUsers();
  const normalized = normalizeEmail(params.email);
  for (const acc of memoryUsers.values()) {
    if (acc.email === normalized) {
      if (!acc.hashHex || !acc.saltHex) {
        throw new Error('This account uses Email/Mobile OTP login. Sign in via OTP instead.');
      }
      if (!verifyPassword(params.password, acc.saltHex, acc.hashHex)) {
        throw new Error('Incorrect password. Please try again.');
      }
      const pub = toPublicUser(acc);
      return { user: pub, token: signStudioJwt(pub) };
    }
  }
  throw new Error('No studio account found for that email.');
}

/**
 * Finds or creates a Studio account authenticated via verified Email OTP or Mobile OTP.
 */
export function upsertOtpStudioUser(params: {
  channel: 'email' | 'phone';
  target: string;
  displayName?: string;
}): { user: StudioAuthPublicUser; token: string } {
  hydrateUsers();

  for (const acc of memoryUsers.values()) {
    if (
      (params.channel === 'email' && acc.email === params.target) ||
      (params.channel === 'phone' && acc.phoneNumber === params.target)
    ) {
      if (params.displayName?.trim()) {
        acc.displayName = params.displayName.trim();
      }
      acc.verifiedVia = params.channel === 'email' ? 'email_otp' : 'phone_otp';
      memoryUsers.set(acc.uid, acc);
      persistUsers();
      const pub = toPublicUser(acc);
      return { user: pub, token: signStudioJwt(pub) };
    }
  }

  const keySource = `${params.channel}:${params.target}`;
  const uid = `studio-${crypto.createHash('sha256').update(keySource).digest('hex').slice(0, 16)}`;
  const fallbackName =
    params.channel === 'email'
      ? params.target.split('@')[0]
      : `Photographer ${params.target.slice(-4)}`;

  const created: StoredStudioAccount = {
    uid,
    email: params.channel === 'email' ? params.target : null,
    phoneNumber: params.channel === 'phone' ? params.target : null,
    displayName: params.displayName?.trim() || fallbackName,
    saltHex: '',
    hashHex: '',
    verifiedVia: params.channel === 'email' ? 'email_otp' : 'phone_otp',
    createdAt: Date.now(),
  };

  memoryUsers.set(uid, created);
  persistUsers();

  const pub = toPublicUser(created);
  return { user: pub, token: signStudioJwt(pub) };
}

export function getStudioUserById(uid: string): StudioAuthPublicUser | null {
  hydrateUsers();
  const acc = memoryUsers.get(uid);
  return acc ? toPublicUser(acc) : null;
}

export function updateStudioUserName(
  uid: string,
  displayName: string,
): { user: StudioAuthPublicUser; token: string } | null {
  hydrateUsers();
  const acc = memoryUsers.get(uid);
  if (!acc) return null;
  acc.displayName = displayName.trim() || acc.displayName;
  memoryUsers.set(uid, acc);
  persistUsers();
  const pub = toPublicUser(acc);
  return { user: pub, token: signStudioJwt(pub) };
}

export function changeStudioUserPassword(
  uid: string,
  currentPassword: string,
  newPassword: string,
): boolean {
  hydrateUsers();
  const acc = memoryUsers.get(uid);
  if (!acc) return false;
  if (!verifyPassword(currentPassword, acc.saltHex, acc.hashHex)) {
    throw new Error('Current password does not match.');
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  acc.saltHex = saltHex;
  acc.hashHex = hashPassword(newPassword, saltHex);
  memoryUsers.set(uid, acc);
  persistUsers();
  return true;
}

export function deleteStudioUser(uid: string): boolean {
  hydrateUsers();
  const existed = memoryUsers.delete(uid);
  if (existed) persistUsers();
  return existed;
}
