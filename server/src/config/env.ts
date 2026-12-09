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
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().optional().default('gpt-4o-mini'),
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
  OPENAI_API_KEY: parsed.OPENAI_API_KEY.trim(),
  OPENAI_MODEL: parsed.OPENAI_MODEL.trim() || 'gpt-4o-mini',
  GOOGLE_MAPS_SERVER_KEY:
    parsed.GOOGLE_MAPS_SERVER_KEY.trim() || parsed.VITE_GOOGLE_MAPS_API_KEY.trim(),
  FIREBASE_PROJECT_ID: parsed.FIREBASE_PROJECT_ID.trim(),
};

export function getServiceStatus() {
  return {
    gemini: {
      configured: Boolean(env.GEMINI_API_KEY || env.OPENAI_API_KEY),
      model: env.GEMINI_API_KEY ? env.GEMINI_MODEL : env.OPENAI_MODEL,
      billingNote:
        'Cloud AI photography coaching active with automatic on-device telemetry fallback.',
    },
    placesProxy: {
      configured: Boolean(env.GOOGLE_MAPS_SERVER_KEY),
      billingNote:
        'Location scouting powered with automatic OpenStreetMap & Wikimedia photo fallback.',
    },
    goldenHour: {
      configured: true,
      provider: 'Open-Meteo + Astronomical Solar Math',
    },
    onDeviceCV: {
      configured: true,
      provider: 'On-Device Computer Vision & Local Optical Telemetry',
    },
    auth: {
      firebaseConfigured: Boolean(env.FIREBASE_PROJECT_ID),
      studioAuthAvailable: true,
      provider: Boolean(env.FIREBASE_PROJECT_ID)
        ? 'Cloud Auth + OTP Studio Auth'
        : 'AAKSHA Studio Auth',
    },
  };
}
