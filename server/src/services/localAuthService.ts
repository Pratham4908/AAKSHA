import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, getAuthSessionSecret } from '../config/env.js';

export interface StudioAuthPublicUser {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string;
  verifiedVia?: 'password' | 'email_otp' | 'phone_otp' | 'google';
  provider: 'local_studio';
}

interface StoredStudioAccount {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string;
  saltHex: string;
  hashHex: string;
  verifiedVia?: 'password' | 'email_otp' | 'phone_otp' | 'google';
  createdAt: number;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRIMARY_STORE_DIR = path.resolve(__dirname, '../../../.aaksha-local');
const FALLBACK_STORE_DIR = path.join(os.tmpdir(), 'aaksha-local');

function getReadableStoreFiles(): string[] {
  return [
    path.join(PRIMARY_STORE_DIR, 'studio-users.json'),
    path.join(FALLBACK_STORE_DIR, 'studio-users.json'),
  ];
}

const memoryUsers = new Map<string, StoredStudioAccount>();
let hydratedFromDisk = false;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const AUTH_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AUTH_PHONE_RE = /^\+[1-9]\d{7,14}$/;

export class InvalidAuthIdentifierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAuthIdentifierError';
  }
}

export function parseAuthIdentifier(raw: string): { kind: 'email' | 'phone'; value: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new InvalidAuthIdentifierError('Please enter your email address or mobile number.');
  }
  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    if (!AUTH_EMAIL_RE.test(lower)) {
      throw new InvalidAuthIdentifierError('Please enter a valid email address.');
    }
    return { kind: 'email', value: lower };
  }
  const compact = trimmed.replace(/[\s\-().]/g, '');
  const withPlus = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  if (!AUTH_PHONE_RE.test(withPlus)) {
    throw new InvalidAuthIdentifierError(
      'Enter a valid email address or mobile number with country code (e.g., +919876543210).',
    );
  }
  return { kind: 'phone', value: withPlus };
}

function hydrateUsers(): void {
  if (hydratedFromDisk) return;
  hydratedFromDisk = true;
  for (const file of getReadableStoreFiles()) {
    try {
      if (!fs.existsSync(file)) continue;
      const raw = fs.readFileSync(file, 'utf8');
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
}

function persistUsers(): void {
  const payload = JSON.stringify(Array.from(memoryUsers.values()), null, 2);
  for (const dir of [PRIMARY_STORE_DIR, FALLBACK_STORE_DIR]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'studio-users.json'), payload, { mode: 0o600 });
      return;
    } catch {
      // Try writable fallback directory (e.g., os.tmpdir on serverless)
    }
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
      phoneNumber: user.phoneNumber || null,
      displayName: user.displayName,
      verifiedVia: user.verifiedVia || 'password',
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

export function verifyStudioJwt(token: string): StudioAuthPublicUser | null {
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
      email?: string | null;
      phoneNumber?: string | null;
      displayName?: string;
      verifiedVia?: 'password' | 'email_otp' | 'phone_otp' | 'google';
      exp?: number;
    };
    if (!payload.exp || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    const uid = payload.user_id || payload.sub;
    if (!uid) return null;
    return {
      uid,
      email: payload.email ?? null,
      phoneNumber: payload.phoneNumber ?? null,
      displayName: payload.displayName || 'Studio Photographer',
      verifiedVia: payload.verifiedVia || 'password',
      provider: 'local_studio',
    };
  } catch {
    return null;
  }
}

export function registerStudioUser(params: {
  name: string;
  email?: string;
  identifier?: string;
  password: string;
}): { user: StudioAuthPublicUser; token: string } {
  hydrateUsers();
  const rawIdentifier = (params.identifier ?? params.email ?? '').trim();
  const parsed = parseAuthIdentifier(rawIdentifier);

  for (const existing of memoryUsers.values()) {
    if (
      (parsed.kind === 'email' && existing.email === parsed.value) ||
      (parsed.kind === 'phone' && existing.phoneNumber === parsed.value)
    ) {
      throw new Error(
        parsed.kind === 'email'
          ? 'An account with this email already exists. Try signing in instead.'
          : 'An account with this mobile number already exists. Try signing in instead.',
      );
    }
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPassword(params.password, saltHex);
  const uidSource = parsed.kind === 'email' ? parsed.value : `phone:${parsed.value}`;
  const uid = `studio-${crypto.createHash('sha256').update(uidSource).digest('hex').slice(0, 16)}`;
  const fallbackName =
    parsed.kind === 'email' ? parsed.value.split('@')[0] : `Photographer ${parsed.value.slice(-4)}`;

  const account: StoredStudioAccount = {
    uid,
    email: parsed.kind === 'email' ? parsed.value : null,
    phoneNumber: parsed.kind === 'phone' ? parsed.value : null,
    displayName: params.name.trim() || fallbackName,
    saltHex,
    hashHex,
    verifiedVia: 'password',
    createdAt: Date.now(),
  };

  memoryUsers.set(uid, account);
  persistUsers();

  const pub = toPublicUser(account);
  return { user: pub, token: signStudioJwt(pub) };
}

export function loginStudioUser(params: {
  email?: string;
  identifier?: string;
  password: string;
}): { user: StudioAuthPublicUser; token: string } {
  hydrateUsers();
  const rawIdentifier = (params.identifier ?? params.email ?? '').trim();
  const parsed = parseAuthIdentifier(rawIdentifier);

  for (const acc of memoryUsers.values()) {
    const matched =
      (parsed.kind === 'email' && acc.email === parsed.value) ||
      (parsed.kind === 'phone' && acc.phoneNumber === parsed.value);
    if (matched) {
      if (!acc.hashHex || !acc.saltHex) {
        throw new Error('This account uses OTP or Google sign-in and does not have a password.');
      }
      if (!verifyPassword(params.password, acc.saltHex, acc.hashHex)) {
        throw new Error('Incorrect password. Please try again.');
      }
      const pub = toPublicUser(acc);
      return { user: pub, token: signStudioJwt(pub) };
    }
  }
  throw new Error(
    parsed.kind === 'email'
      ? 'No studio account found for that email.'
      : 'No studio account found for that mobile number.',
  );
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
  fallbackUser?: StudioAuthPublicUser,
): { user: StudioAuthPublicUser; token: string } | null {
  hydrateUsers();
  let acc = memoryUsers.get(uid);
  if (!acc && fallbackUser) {
    acc = {
      uid: fallbackUser.uid,
      email: fallbackUser.email,
      phoneNumber: fallbackUser.phoneNumber || null,
      displayName: fallbackUser.displayName,
      saltHex: '',
      hashHex: '',
      verifiedVia: fallbackUser.verifiedVia || 'password',
      createdAt: Date.now(),
    };
  }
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
  if (!acc.hashHex || !acc.saltHex) {
    throw new Error('This account signs in via OTP or Google and does not use a studio password.');
  }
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

const GOOGLE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts: Record<string, string> = {};
let certCacheExpiresAt = 0;

async function getGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && Date.now() < certCacheExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERT_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch public signing certificates to verify Google sign-in.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const body = (await res.json()) as Record<string, string>;
  cachedCerts = body;
  certCacheExpiresAt = Date.now() + Math.max(60, ttlSec) * 1000;
  return cachedCerts;
}

/**
 * Cryptographically verifies a Google/Firebase ID token on the server before
 * minting our unified Studio session cookie.
 */
export async function verifyFirebaseGoogleIdToken(idToken: string): Promise<{
  user: StudioAuthPublicUser;
  token: string;
}> {
  const projectId = env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('Google sign-in verification is not configured on this server.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Google identity token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;

  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    phone_number?: string;
    name?: string;
  };

  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as typeof header;
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as typeof payload;
  } catch {
    throw new Error('Malformed Google identity token.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google identity token algorithm.');
  }

  const nowMs = Date.now();
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    payload.sub.length > 128 ||
    !payload.exp ||
    payload.exp * 1000 <= nowMs ||
    !payload.iat ||
    payload.iat * 1000 > nowMs + 5 * 60 * 1000
  ) {
    throw new Error('Google identity token claims failed verification.');
  }

  let certs = await getGoogleCerts(false);
  if (!certs[header.kid]) {
    certs = await getGoogleCerts(true);
  }
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Google signing certificate not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!sigValid) {
    throw new Error('Google identity token signature verification failed.');
  }

  hydrateUsers();
  const normalizedEmail = payload.email ? normalizeEmail(payload.email) : null;
  const phoneNumber = payload.phone_number?.trim() || null;
  if (normalizedEmail || phoneNumber) {
    for (const acc of memoryUsers.values()) {
      if (
        (normalizedEmail && acc.email === normalizedEmail) ||
        (phoneNumber && acc.phoneNumber === phoneNumber)
      ) {
        if (payload.name?.trim() && !acc.displayName) {
          acc.displayName = payload.name.trim();
        }
        memoryUsers.set(acc.uid, acc);
        persistUsers();
        const pub = toPublicUser(acc);
        return { user: pub, token: signStudioJwt(pub) };
      }
    }
  }

  const uidKey = phoneNumber ? `phone:${phoneNumber}` : `google:${payload.sub}`;
  const uid = `studio-${crypto.createHash('sha256').update(uidKey).digest('hex').slice(0, 16)}`;
  const existingByUid = memoryUsers.get(uid);
  const account: StoredStudioAccount = existingByUid || {
    uid,
    email: normalizedEmail,
    phoneNumber,
    displayName:
      payload.name?.trim() ||
      (normalizedEmail
        ? normalizedEmail.split('@')[0]
        : phoneNumber
          ? `Photographer ${phoneNumber.slice(-4)}`
          : 'Studio Photographer'),
    saltHex: '',
    hashHex: '',
    verifiedVia: phoneNumber ? 'phone_otp' : 'google',
    createdAt: Date.now(),
  };

  memoryUsers.set(uid, account);
  persistUsers();
  const pub = toPublicUser(account);
  return { user: pub, token: signStudioJwt(pub) };
}
