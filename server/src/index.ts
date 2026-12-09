import dns from 'node:dns';
import net from 'node:net';
import cors from 'cors';

// Avoid Windows/ISP IPv6 stall & Node Happy-Eyeballs connect timeouts when calling Google APIs
net.setDefaultAutoSelectFamily(false);
dns.setDefaultResultOrder('ipv4first');
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env, getServiceStatus } from './config/env.js';
import { optionalAuthContext } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { coachRouter } from './routes/coach.js';
import { goldenHourRouter } from './routes/goldenHour.js';
import { placesRouter } from './routes/places.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: '16mb' }));
  app.use(optionalAuthContext);

  const coachLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 45,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI coaching requests in a short window. Please pause a moment.' },
  });

  const authOtpLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'AAKSHA Coaching API', timestamp: new Date().toISOString() });
  });

  app.get('/api/status', (_req, res) => {
    res.json(getServiceStatus());
  });

  app.use('/api/auth/otp', authOtpLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/coach', coachLimiter, coachRouter);
  app.use('/api/golden-hour', goldenHourRouter);
  app.use('/api/places', placesRouter);

  return app;
}

const isDirectEntry =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectEntry) {
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[AAKSHA Server] Listening on http://localhost:${env.PORT}`);
  });
}
