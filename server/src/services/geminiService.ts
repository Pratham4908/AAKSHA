import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import type { ZodType } from 'zod';
import { env } from '../config/env.js';
import { CORE_ETHICAL_SYSTEM_INSTRUCTION } from '../prompts/photographyPrompts.js';
import { generateOpenAIStructuredCoaching } from './openaiService.js';

export interface InlineImagePart {
  mimeType: string;
  data: string;
}

function getCandidateModels(): string[] {
  const candidates = [
    env.GEMINI_MODEL,
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function getClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error('Cloud AI coaching service is currently unavailable.');
  }
  if (!cachedClient || cachedKey !== env.GEMINI_API_KEY) {
    cachedClient = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: { timeout: 22000 },
    });
    cachedKey = env.GEMINI_API_KEY;
  }
  return cachedClient;
}

function isRecoverableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /404|503|504|DEADLINE_EXCEEDED|UNAVAILABLE|high demand|overloaded|timeout|aborted|ETIMEDOUT|fetch failed|not found|not supported for generateContent|model .* unknown/i.test(
    msg
  );
}

export async function generateStructuredCoaching<T>(params: {
  prompt: string;
  images?: InlineImagePart[];
  responseSchema: Record<string, unknown>;
  zodSchema: ZodType<T>;
  temperature?: number;
  fallback?: () => T;
}): Promise<{ data: T; modelUsed: string }> {
  if (!env.GEMINI_API_KEY) {
    if (env.OPENAI_API_KEY) {
      try {
        return await generateOpenAIStructuredCoaching(params);
      } catch {
        // Fall through cleanly to local fallback without exposing provider billing errors
      }
    }
    if (params.fallback) {
      return {
        data: params.zodSchema.parse(params.fallback()),
        modelUsed: 'aaksha-local-telemetry-fallback',
      };
    }
    throw new Error('Cloud AI coaching service is currently unavailable.');
  }

  const ai = getClient();
  const models = getCandidateModels();

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.images) {
    for (const img of params.images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      });
    }
  }
  parts.push({ text: params.prompt });

  let lastError: unknown;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: CORE_ETHICAL_SYSTEM_INSTRUCTION,
          temperature: params.temperature ?? 0.35,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema as Schema,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error(`Empty response from Gemini model ${model}`);
      }

      const parsedJson = JSON.parse(rawText) as unknown;
      const validated = params.zodSchema.parse(parsedJson);
      return { data: validated, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (isRecoverableModelError(err)) {
        continue;
      }
      break;
    }
  }

  if (env.OPENAI_API_KEY) {
    try {
      return await generateOpenAIStructuredCoaching(params);
    } catch {
      // Do not surface upstream billing/quota strings to client UI
    }
  }

  if (params.fallback) {
    return {
      data: params.zodSchema.parse(params.fallback()),
      modelUsed: 'aaksha-local-telemetry-fallback',
    };
  }

  throw new Error(
    lastError instanceof Error && !/quota|credit|billing|401|403|429/i.test(lastError.message)
      ? lastError.message
      : 'Unable to obtain cloud coaching response right now.',
  );
}
