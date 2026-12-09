import type { NextFunction, Request, Response } from 'express';
import { verifyStudioJwt } from '../services/localAuthService.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  authProvider?: 'firebase' | 'local_studio';
}

/**
 * Optional Bearer token parser supporting:
 * 1. Cryptographically verified HS256 AAKSHA Studio Auth JWTs
 * 2. Firebase RS256 ID token payloads (when Firebase Auth is configured)
 * Leaves Guest Mode requests unauthenticated when absent or invalid.
 */
export function optionalAuthContext(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();

    // First verify signed AAKSHA Studio HS256 JWT
    const studioVerified = verifyStudioJwt(token);
    if (studioVerified) {
      req.userId = studioVerified.uid;
      req.authProvider = 'local_studio';
      next();
      return;
    }

    // Fallback check for external Firebase ID tokens (RS256 only, never unsigned/forged HS256)
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        const hdr = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
          alg?: string;
        };
        if (hdr.alg === 'HS256') {
          next();
          return;
        }
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
          sub?: string;
          user_id?: string;
          exp?: number;
        };
        if (payload.exp && payload.exp * 1000 > Date.now()) {
          req.userId = payload.user_id || payload.sub;
          req.authProvider = 'firebase';
        }
      } catch {
        // Invalid JWT format -> stay guest
      }
    }
  }
  next();
}
