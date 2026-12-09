import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAuthSessionSecret } from '../config/env.js';

export type OtpChannel = 'email' | 'phone';

export interface OtpChallengeResponse {
  ok: true;
  channel: OtpChannel;
  maskedTarget: string;
  normalizedTarget: string;
  expiresAt: number;
  challengeToken: string;
  deliveryMode: 'live_email' | 'live_sms' | 'sandbox_preview';
  /** Populated only when external Email/SMS provider credentials are absent (sandbox verification mode). */
  sandboxCode?: string;
}

interface ChallengePayload {
  challengeId: string;
  channel: OtpChannel;
  target: string;
  expiresAt: number;
  otpDigest: string;
}

const RESEND_COOLDOWN_MS = 15_000;
const CHALLENGE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

const lastSendAtByTarget = new Map<string, number>();
const attemptsByChallenge = new Map<string, number>();
const spentChallengeIds = new Map<string, number>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PHONE_RE = /^\+[1-9]\d{7,14}$/;

export function normalizeOtpTarget(channel: OtpChannel, rawTarget: string): string {
  const trimmed = rawTarget.trim();
  if (channel === 'email') {
    const lower = trimmed.toLowerCase();
    if (!EMAIL_RE.test(lower)) {
      throw new Error('Please enter a valid email address.');
    }
    return lower;
  }

  // Normalize phone target to strict E.164 (+countrycode + digits)
  const compact = trimmed.replace(/[\s\-().]/g, '');
  const withPlus = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  if (!E164_PHONE_RE.test(withPlus)) {
    throw new Error('Please enter a valid mobile number with country code (e.g., +919876543210).');
  }
  return withPlus;
}

export function maskOtpTarget(channel: OtpChannel, target: string): string {
  if (channel === 'email') {
    const [local, domain] = target.split('@');
    const vis = local.slice(0, Math.min(2, local.length));
    return `${vis}${'*'.repeat(Math.max(2, local.length - vis.length))}@${domain}`;
  }
  return `${target.slice(0, 3)}******${target.slice(-4)}`;
}

function digestOtpCode(params: {
  challengeId: string;
  channel: OtpChannel;
  target: string;
  code: string;
  expiresAt: number;
}): string {
  return crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(`${params.challengeId}|${params.channel}|${params.target}|${params.code}|${params.expiresAt}`)
    .digest('hex');
}

function signChallengeToken(payload: ChallengePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(`otp:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(token: string): ChallengePayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  try {
    const expected = crypto
      .createHmac('sha256', getAuthSessionSecret())
      .update(`otp:${encoded}`)
      .digest();
    const provided = Buffer.from(providedSig, 'base64url');
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ChallengePayload;
    if (
      !payload.challengeId ||
      (payload.channel !== 'email' && payload.channel !== 'phone') ||
      !payload.target ||
      typeof payload.expiresAt !== 'number' ||
      !payload.otpDigest
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function pruneExpiredTracking(now: number): void {
  for (const [id, exp] of spentChallengeIds.entries()) {
    if (exp <= now) spentChallengeIds.delete(id);
  }
  if (attemptsByChallenge.size > 2000) {
    attemptsByChallenge.clear();
  }
}

async function tryDeliverEmailOtp(email: string, code: string): Promise<boolean> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) return false;
  const from = process.env.OTP_EMAIL_FROM?.trim() || 'AAKSHA Studio <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: `Your AAKSHA verification code: ${code}`,
        text: `Your AAKSHA photography studio verification code is ${code}. It expires in 5 minutes.`,
      }),
      signal: AbortSignal.timeout(7000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function tryDeliverSmsOtp(phone: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !token || !from) return false;

  try {
    const body = new URLSearchParams({
      To: phone,
      From: from,
      Body: `Your AAKSHA Studio code is ${code}. Valid for 5 minutes.`,
    });
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${authHeader}`,
        },
        body: body.toString(),
        signal: AbortSignal.timeout(7000),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function issueOtpChallenge(params: {
  channel: OtpChannel;
  target: string;
}): Promise<OtpChallengeResponse> {
  const now = Date.now();
  pruneExpiredTracking(now);

  const normalizedTarget = normalizeOtpTarget(params.channel, params.target);
  const cooldownKey = `${params.channel}:${normalizedTarget}`;
  const lastSent = lastSendAtByTarget.get(cooldownKey) || 0;
  if (now - lastSent < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
    throw new Error(`Please wait ${waitSec}s before requesting another code.`);
  }

  const code = String(crypto.randomInt(100000, 1_000_000));
  const challengeId = crypto.randomUUID();
  const expiresAt = now + CHALLENGE_TTL_MS;
  const otpDigest = digestOtpCode({
    challengeId,
    channel: params.channel,
    target: normalizedTarget,
    code,
    expiresAt,
  });

  const challengeToken = signChallengeToken({
    challengeId,
    channel: params.channel,
    target: normalizedTarget,
    expiresAt,
    otpDigest,
  });

  lastSendAtByTarget.set(cooldownKey, now);

  let deliveryMode: OtpChallengeResponse['deliveryMode'] = 'sandbox_preview';
  if (params.channel === 'email') {
    const sent = await tryDeliverEmailOtp(normalizedTarget, code);
    if (sent) deliveryMode = 'live_email';
  } else {
    const sent = await tryDeliverSmsOtp(normalizedTarget, code);
    if (sent) deliveryMode = 'live_sms';
  }

  const sandboxAllowed = process.env.OTP_SANDBOX_MODE !== 'false';
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  if (deliveryMode === 'sandbox_preview') {
    try {
      const logDir = path.resolve(__dirname, '../../../.aaksha-local');
      fs.mkdirSync(logDir, { recursive: true });
      fs.writeFileSync(
        path.join(logDir, 'last-otp.txt'),
        `[${new Date(now).toISOString()}] ${params.channel.toUpperCase()} ${normalizedTarget} -> ${code}\n`,
        { mode: 0o600 },
      );
    } catch {
      // Ignore on read-only serverless FS
    }
  }

  return {
    ok: true,
    channel: params.channel,
    maskedTarget: maskOtpTarget(params.channel, normalizedTarget),
    normalizedTarget,
    expiresAt,
    challengeToken,
    deliveryMode,
    sandboxCode: deliveryMode === 'sandbox_preview' && sandboxAllowed ? code : undefined,
  };
}

export function verifyOtpChallenge(params: {
  challengeToken: string;
  code: string;
  target?: string;
}): { channel: OtpChannel; target: string } {
  const now = Date.now();
  pruneExpiredTracking(now);

  const payload = verifyChallengeToken(params.challengeToken.trim());
  if (!payload) {
    throw new Error('Invalid verification challenge. Please request a new code.');
  }

  if (spentChallengeIds.has(payload.challengeId)) {
    throw new Error('This verification code has already been used. Request a fresh code.');
  }

  if (payload.expiresAt <= now) {
    throw new Error('This verification code has expired. Please request a new code.');
  }

  if (params.target) {
    const normalizedInput = normalizeOtpTarget(payload.channel, params.target);
    if (normalizedInput !== payload.target) {
      throw new Error('Recipient does not match the issued verification challenge.');
    }
  }

  const attempts = attemptsByChallenge.get(payload.challengeId) || 0;
  if (attempts >= MAX_ATTEMPTS) {
    spentChallengeIds.set(payload.challengeId, payload.expiresAt);
    throw new Error('Too many failed attempts. Please request a new code.');
  }

  const cleanCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    attemptsByChallenge.set(payload.challengeId, attempts + 1);
    throw new Error('Enter the 6-digit numeric verification code.');
  }

  const candidateDigest = digestOtpCode({
    challengeId: payload.challengeId,
    channel: payload.channel,
    target: payload.target,
    code: cleanCode,
    expiresAt: payload.expiresAt,
  });

  const a = Buffer.from(candidateDigest, 'hex');
  const b = Buffer.from(payload.otpDigest, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const nextAttempts = attempts + 1;
    attemptsByChallenge.set(payload.challengeId, nextAttempts);
    if (nextAttempts >= MAX_ATTEMPTS) {
      spentChallengeIds.set(payload.challengeId, payload.expiresAt);
      throw new Error('Too many incorrect codes. Challenge locked — request a new OTP.');
    }
    const left = MAX_ATTEMPTS - nextAttempts;
    throw new Error(`Incorrect verification code (${left} attempt${left === 1 ? '' : 's'} left).`);
  }

  // Mark challenge single-use
  spentChallengeIds.set(payload.challengeId, payload.expiresAt);
  attemptsByChallenge.delete(payload.challengeId);

  return {
    channel: payload.channel,
    target: payload.target,
  };
}
