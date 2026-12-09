import dns from 'node:dns';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

try {
  // Ensure IPv4-first connections across Node CLI, serverless, and Windows networks
  net.setDefaultAutoSelectFamily(false);
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore on runtimes where networking defaults are immutable
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config({ path: serverEnvPath, override: false });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-3.6-flash'),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional().default(''),
  VITE_GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  AUTH_SESSION_SECRET: z.string().optional().default(''),
});

const parsed = envSchema.parse(process.env);

let cachedLocalAuthSecret = '';

/**
 * Returns the HMAC signing secret for built-in Studio Auth sessions.
 * Uses AUTH_SESSION_SECRET when set, or creates/persists a local random secret
 * outside git (.aaksha-local/.auth-secret) with in-memory fallback on read-only FS.
 */
export function getAuthSessionSecret(): string {
  const fromEnv = parsed.AUTH_SESSION_SECRET.trim();
  if (fromEnv.length >= 16) return fromEnv;
  if (cachedLocalAuthSecret) return cachedLocalAuthSecret;

  const secretDir = path.resolve(__dirname, '../../../.aaksha-local');
  const secretPath = path.join(secretDir, '.auth-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) {
        cachedLocalAuthSecret = existing;
        return existing;
      }
    }
    fs.mkdirSync(secretDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    cachedLocalAuthSecret = generated;
    return generated;
  } catch {
    cachedLocalAuthSecret = crypto.randomBytes(32).toString('hex');
    return cachedLocalAuthSecret;
  }
}

export const env = {
  ...parsed,
  GEMINI_API_KEY: parsed.GEMINI_API_KEY.trim(),
  GEMINI_MODEL: parsed.GEMINI_MODEL.trim() || 'gemini-3.6-flash',
  GOOGLE_MAPS_SERVER_KEY:
    parsed.GOOGLE_MAPS_SERVER_KEY.trim() || parsed.VITE_GOOGLE_MAPS_API_KEY.trim(),
  FIREBASE_PROJECT_ID: parsed.FIREBASE_PROJECT_ID.trim(),
};

export function getServiceStatus() {
  return {
    gemini: {
      configured: Boolean(env.GEMINI_API_KEY),
      model: env.GEMINI_MODEL,
      billingNote:
        'Uses Gemini API Free Tier / Google Developer credit with automatic AAKSHA local-telemetry fallback if offline or quota-limited.',
    },
    placesProxy: {
      configured: Boolean(env.GOOGLE_MAPS_SERVER_KEY),
      billingNote:
        'Uses Google Places (New) with automatic free OpenStreetMap + Overpass + Wikimedia Commons fallback.',
    },
    goldenHour: {
      configured: true,
      provider: 'Open-Meteo + Astronomical Solar Math (100% Free, No API Key Required)',
    },
    onDeviceCV: {
      configured: true,
      provider: 'MediaPipe PoseLandmarker + FaceLandmarker + Local Pixel Engine (0 cloud cost, 0 live frames uploaded)',
    },
    auth: {
      firebaseConfigured: Boolean(env.FIREBASE_PROJECT_ID),
      studioAuthAvailable: true,
      provider: Boolean(env.FIREBASE_PROJECT_ID)
        ? 'Firebase Authentication + AAKSHA Studio Fallback'
        : 'AAKSHA Built-In Studio Auth (scrypt + HS256 JWT + Local PBKDF2 Vault)',
    },
  };
}
