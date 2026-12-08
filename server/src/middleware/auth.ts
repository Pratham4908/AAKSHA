import type { NextFunction, Request, Response } from 'express';

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

/**
 * Optional Firebase Bearer token parser.
 * Allows Guest Mode requests cleanly while attaching verified-format user ID context
 * when Firebase Auth is active on the client.
 */
export function optionalAuthContext(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
          sub?: string;
          user_id?: string;
          exp?: number;
        };
        if (payload.exp && payload.exp * 1000 > Date.now()) {
          req.userId = payload.user_id || payload.sub;
        }
      } catch {
        // Invalid JWT format -> stay guest
      }
    }
  }
  next();
}
