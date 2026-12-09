import crypto from 'node:crypto';
import tls from 'node:tls';
import { getAuthSessionSecret } from '../config/env.js';

export type OtpChannel = 'email' | 'phone';

export interface OtpChallengeResponse {
  ok: true;
  channel: OtpChannel;
  maskedTarget: string;
  normalizedTarget: string;
  expiresAt: number;
  challengeToken: string;
  deliveryMode: 'live_email' | 'live_sms';
}

export class OtpDeliveryUnavailableError extends Error {
  readonly status = 503;
  constructor(message: string) {
    super(message);
    this.name = 'OtpDeliveryUnavailableError';
  }
}

type TestOtpTransport = (channel: OtpChannel, target: string, code: string) => boolean | Promise<boolean>;
let testOtpTransport: TestOtpTransport | null = null;

/** Test-only hook for exercising live OTP challenge/verify pipelines without leaking codes in HTTP responses. */
export function setOtpTestTransportForTests(fn: TestOtpTransport | null): void {
  testOtpTransport = fn;
}

export function getOtpDeliveryCapabilities(): { emailOtp: boolean; phoneOtp: boolean } {
  const emailOtp = Boolean(
    process.env.RESEND_API_KEY?.trim() ||
      process.env.BREVO_API_KEY?.trim() ||
      (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()),
  );
  const phoneOtp = Boolean(
    process.env.TEXTBEE_API_KEY?.trim() ||
      process.env.FAST2SMS_API_KEY?.trim() ||
      (process.env.TWILIO_ACCOUNT_SID?.trim() &&
        process.env.TWILIO_AUTH_TOKEN?.trim() &&
        process.env.TWILIO_FROM_NUMBER?.trim()),
  );
  return { emailOtp, phoneOtp };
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

async function sendSmtpTlsEmail(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: params.host, port: params.port, rejectUnauthorized: true },
      () => {},
    );
    socket.setTimeout(7500);
    let buffer = '';
    let step = 0;
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    const sendLine = (line: string) => {
      socket.write(`${line}\r\n`);
    };

    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.length < 4) continue;
        // Wait for final line of multi-line SMTP reply (e.g. "250 " instead of "250-")
        if (line[3] === '-') continue;
        const codeNum = Number(line.slice(0, 3));
        if (Number.isNaN(codeNum) || codeNum >= 400) {
          finish(false);
          return;
        }

        if (step === 0 && codeNum === 220) {
          step = 1;
          sendLine('EHLO aaksha.local');
        } else if (step === 1 && codeNum === 250) {
          step = 2;
          sendLine('AUTH LOGIN');
        } else if (step === 2 && codeNum === 334) {
          step = 3;
          sendLine(Buffer.from(params.user, 'utf8').toString('base64'));
        } else if (step === 3 && codeNum === 334) {
          step = 4;
          sendLine(Buffer.from(params.pass, 'utf8').toString('base64'));
        } else if (step === 4 && codeNum === 235) {
          step = 5;
          sendLine(`MAIL FROM:<${params.user}>`);
        } else if (step === 5 && codeNum === 250) {
          step = 6;
          sendLine(`RCPT TO:<${params.to}>`);
        } else if (step === 6 && (codeNum === 250 || codeNum === 251)) {
          step = 7;
          sendLine('DATA');
        } else if (step === 7 && codeNum === 354) {
          step = 8;
          const mime = [
            `From: ${params.from}`,
            `To: ${params.to}`,
            `Subject: ${params.subject}`,
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=utf-8',
            '',
            params.text,
            '.',
          ].join('\r\n');
          sendLine(mime);
        } else if (step === 8 && codeNum === 250) {
          step = 9;
          sendLine('QUIT');
          finish(true);
        }
      }
    });
  });
}

async function tryDeliverEmailOtp(email: string, code: string): Promise<boolean> {
  const from = process.env.OTP_EMAIL_FROM?.trim() || 'AAKSHA Studio <onboarding@resend.dev>';
  const subject = `Your AAKSHA verification code: ${code}`;
  const text = `Your AAKSHA photography studio verification code is ${code}. It expires in 5 minutes.`;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({ from, to: [email], subject, text }),
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) return true;
    } catch {
      // Fall through to alternative mail provider
    }
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  if (brevoKey) {
    try {
      const senderEmail = smtpUser || 'noreply@aaksha.app';
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': brevoKey,
        },
        body: JSON.stringify({
          sender: { name: 'AAKSHA Studio', email: senderEmail },
          to: [{ email }],
          subject,
          textContent: text,
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) return true;
    } catch {
      // Fall through cleanly
    }
  }

  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT || '465') || 465;
    const sent = await sendSmtpTlsEmail({
      host: smtpHost,
      port: smtpPort,
      user: smtpUser,
      pass: smtpPass,
      from: `AAKSHA Studio <${smtpUser}>`,
      to: email,
      subject,
      text,
    }).catch(() => false);
    if (sent) return true;
  }

  return false;
}

async function tryDeliverSmsOtp(phone: string, code: string): Promise<boolean> {
  const messageText = `Your AAKSHA Studio code is ${code}. Valid for 5 minutes.`;

  // 1) TextBee Android SMS Gateway (free tier using your own phone SIM)
  const textbeeKey = process.env.TEXTBEE_API_KEY?.trim();
  if (textbeeKey) {
    try {
      const deviceId = process.env.TEXTBEE_DEVICE_ID?.trim();
      const res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': textbeeKey,
        },
        body: JSON.stringify({
          recipients: [phone],
          message: messageText,
          ...(deviceId ? { deviceId } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return true;
    } catch {
      // Fall through to alternative SMS gateways
    }
  }

  // 2) Fast2SMS REST API (free trial credits for India +91 numbers)
  const fast2smsKey = process.env.FAST2SMS_API_KEY?.trim();
  if (fast2smsKey) {
    try {
      const numbers = phone.startsWith('+91') ? phone.slice(3) : phone.replace(/^\+/, '');
      const senderId = process.env.FAST2SMS_SENDER_ID?.trim();
      const messageId = process.env.FAST2SMS_MESSAGE_ID?.trim();
      const payload =
        senderId && messageId
          ? {
              route: 'dlt',
              sender_id: senderId,
              message: messageId,
              variables_values: code,
              numbers,
            }
          : {
              route: 'q',
              message: messageText,
              numbers,
            };
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: fast2smsKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return true;
    } catch {
      // Fall through to Twilio
    }
  }

  // 3) Twilio Programmable SMS
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !token || !from) return false;

  try {
    const body = new URLSearchParams({
      To: phone,
      From: from,
      Body: messageText,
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

  let delivered = false;
  if (testOtpTransport) {
    delivered = await testOtpTransport(params.channel, normalizedTarget, code);
  } else if (params.channel === 'email') {
    delivered = await tryDeliverEmailOtp(normalizedTarget, code);
  } else {
    delivered = await tryDeliverSmsOtp(normalizedTarget, code);
  }

  if (!delivered) {
    throw new OtpDeliveryUnavailableError(
      params.channel === 'email'
        ? 'Email verification code delivery is not configured on this server. Please sign in with Email & Password, Google, or Guest Mode.'
        : 'Mobile SMS verification delivery is not configured on this server. Please sign in with Email & Password, Google, or Guest Mode.',
    );
  }

  lastSendAtByTarget.set(cooldownKey, now);

  return {
    ok: true,
    channel: params.channel,
    maskedTarget: maskOtpTarget(params.channel, normalizedTarget),
    normalizedTarget,
    expiresAt,
    challengeToken,
    deliveryMode: params.channel === 'email' ? 'live_email' : 'live_sms',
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
