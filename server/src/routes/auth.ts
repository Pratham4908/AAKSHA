import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { SESSION_COOKIE_NAME, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  InvalidAuthIdentifierError,
  changeStudioUserPassword,
  deleteStudioUser,
  getStudioUserById,
  loginStudioUser,
  registerStudioUser,
  updateStudioUserName,
  upsertOtpStudioUser,
  verifyFirebaseGoogleIdToken,
} from '../services/localAuthService.js';
import {
  OtpDeliveryUnavailableError,
  getOtpDeliveryCapabilities,
  issueOtpChallenge,
  verifyOtpChallenge,
} from '../services/otpService.js';

export const authRouter = Router();

const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30;

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

const otpSendSchema = z.object({
  channel: z.enum(['email', 'phone']),
  target: z.string().trim().min(4).max(160),
});

const otpVerifySchema = z.object({
  challengeToken: z.string().min(12).max(2048),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  target: z.string().trim().optional(),
  displayName: z.string().trim().max(60).optional(),
});

const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    email: z.string().trim().max(160).optional(),
    identifier: z.string().trim().max(160).optional(),
    password: z.string().min(6).max(128),
  })
  .refine((d) => Boolean((d.identifier || d.email || '').trim()), {
    message: 'Email address or mobile number is required.',
  });

const loginSchema = z
  .object({
    email: z.string().trim().max(160).optional(),
    identifier: z.string().trim().max(160).optional(),
    password: z.string().min(6).max(128),
  })
  .refine((d) => Boolean((d.identifier || d.email || '').trim()), {
    message: 'Email address or mobile number is required.',
  });

const firebaseAuthSchema = z.object({
  idToken: z.string().min(20).max(8192),
});

const renameSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(6).max(128),
  newPassword: z.string().min(6).max(128),
});

authRouter.get('/methods', (_req, res) => {
  const otp = getOtpDeliveryCapabilities();
  res.json({
    password: true,
    emailOtp: otp.emailOtp,
    phoneOtp: otp.phoneOtp,
  });
});

authRouter.post('/otp/send', async (req, res) => {
  const parsed = otpSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email or mobile number required.' });
    return;
  }

  try {
    const result = await issueOtpChallenge(parsed.data);
    res.json(result);
  } catch (err) {
    if (err instanceof OtpDeliveryUnavailableError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unable to send verification code.';
    const status = /wait \d+s/i.test(message) ? 429 : 400;
    res.status(status).json({ error: message });
  }
});

authRouter.post('/otp/verify', (req, res) => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification payload.' });
    return;
  }

  try {
    const verified = verifyOtpChallenge({
      challengeToken: parsed.data.challengeToken,
      code: parsed.data.code,
      target: parsed.data.target,
    });
    const session = upsertOtpStudioUser({
      channel: verified.channel,
      target: verified.target,
      displayName: parsed.data.displayName,
    });
    setSessionCookie(req, res, session.token);
    res.json({ user: session.user });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Verification failed.';
    const status = /too many|locked/i.test(message) ? 429 : 401;
    res.status(status).json({ error: message });
  }
});

authRouter.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Valid name, email or mobile number, and 6+ char password required.',
    });
    return;
  }

  try {
    const session = registerStudioUser(parsed.data);
    setSessionCookie(req, res, session.token);
    res.status(201).json({ user: session.user });
  } catch (err) {
    if (err instanceof InvalidAuthIdentifierError) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to create account.' });
  }
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email or mobile number and password required.' });
    return;
  }

  try {
    const session = loginStudioUser(parsed.data);
    setSessionCookie(req, res, session.token);
    res.json({ user: session.user });
  } catch (err) {
    if (err instanceof InvalidAuthIdentifierError) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid credentials.' });
  }
});

authRouter.post('/firebase', async (req, res) => {
  const parsed = firebaseAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid Google identity token required.' });
    return;
  }

  try {
    const session = await verifyFirebaseGoogleIdToken(parsed.data.idToken);
    setSessionCookie(req, res, session.token);
    res.json({ user: session.user });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Google sign-in verification failed.' });
  }
});

authRouter.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', (req: AuthenticatedRequest, res) => {
  if (!req.userId || !req.verifiedUser) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  const user = getStudioUserById(req.userId) || req.verifiedUser;
  res.json({ user });
});

authRouter.patch('/profile', (req: AuthenticatedRequest, res) => {
  if (!req.userId || !req.verifiedUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const parsed = renameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Display name must be between 1 and 60 characters.' });
    return;
  }
  const updated = updateStudioUserName(req.userId, parsed.data.displayName, req.verifiedUser);
  if (!updated) {
    res.status(404).json({ error: 'Studio account not found.' });
    return;
  }
  setSessionCookie(req, res, updated.token);
  res.json({ user: updated.user });
});

authRouter.post('/change-password', (req: AuthenticatedRequest, res) => {
  if (!req.userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Both current and new 6+ character passwords are required.' });
    return;
  }
  try {
    const ok = changeStudioUserPassword(
      req.userId,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    if (!ok) {
      res.status(404).json({ error: 'Studio account not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Password update failed.' });
  }
});

authRouter.delete('/account', (req: AuthenticatedRequest, res) => {
  if (!req.userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const deleted = deleteStudioUser(req.userId);
  clearSessionCookie(req, res);
  res.json({ deleted });
});
