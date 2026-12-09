import type { NextFunction, Request, Response } from 'express';
import { verifyStudioJwt, type StudioAuthPublicUser } from '../services/localAuthService.js';

export const SESSION_COOKIE_NAME = 'aaksha_session';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  verifiedUser?: StudioAuthPublicUser;
  authProvider?: 'local_studio';
}

function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const raw = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

/**
 * Verifies the server-signed HttpOnly session cookie (or Authorization Bearer header)
 * using HMAC-SHA256. Never trusts unverified client-crafted tokens or JWT payloads.
 * Leaves Guest Mode requests unauthenticated when absent or invalid.
 */
export function optionalAuthContext(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const cookieToken = extractCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  const token = cookieToken || bearerToken;
  if (token) {
    const studioVerified = verifyStudioJwt(token);
    if (studioVerified) {
      req.userId = studioVerified.uid;
      req.verifiedUser = studioVerified;
      req.authProvider = 'local_studio';
    }
  }
  next();
}
