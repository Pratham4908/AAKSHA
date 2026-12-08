import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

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
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  GEMINI_API_KEY: parsed.GEMINI_API_KEY.trim(),
  GEMINI_MODEL: parsed.GEMINI_MODEL.trim() || 'gemini-3.8-flash',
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
        'Uses Gemini API Free Tier or Google Developer Program monthly credit ($10/mo). Standard $300 GCP Welcome Credit does not cover Google AI Studio.',
    },
    placesProxy: {
      configured: Boolean(env.GOOGLE_MAPS_SERVER_KEY),
      billingNote:
        'Places API (New) has per-SKU monthly free caps (10k Essentials / 5k Pro / 1k Enterprise). Strict FieldMasks + 10-min server cache enabled.',
    },
    goldenHour: {
      configured: true,
      provider: 'Open-Meteo + Astronomical Solar Math (100% Free, No API Key Required)',
    },
    onDeviceCV: {
      configured: true,
      provider: 'MediaPipe PoseLandmarker + FaceLandmarker + Local Pixel Engine (0 cloud cost, 0 live frames uploaded)',
    },
  };
}
