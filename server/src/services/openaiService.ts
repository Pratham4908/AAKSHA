import type { ZodType } from 'zod';
import { env } from '../config/env.js';
import { CORE_ETHICAL_SYSTEM_INSTRUCTION } from '../prompts/photographyPrompts.js';
import type { InlineImagePart } from './geminiService.js';

/**
 * Generates Zod-validated structured photography coaching via OpenAI Chat Completions
 * (text + base64 multimodal vision) when Gemini is unavailable or rate-limited.
 */
export async function generateOpenAIStructuredCoaching<T>(params: {
  prompt: string;
  images?: InlineImagePart[];
  responseSchema: Record<string, unknown>;
  zodSchema: ZodType<T>;
  temperature?: number;
}): Promise<{ data: T; modelUsed: string }> {
  if (!env.OPENAI_API_KEY) {
    throw new Error('Cloud AI backup provider is unavailable.');
  }

  const candidateModels = Array.from(
    new Set([env.OPENAI_MODEL, 'gpt-4o-mini', 'gpt-4.1-mini'].filter(Boolean)),
  );

  const userContent: Array<
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string; detail: 'low' | 'auto' } }
  > = [];

  if (params.images) {
    for (const img of params.images) {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType};base64,${img.data}`,
          detail: 'auto',
        },
      });
    }
  }

  userContent.push({
    type: 'text',
    text: `${params.prompt}\n\nRespond strictly with a single valid JSON object matching this schema:\n${JSON.stringify(params.responseSchema)}`,
  });

  let lastErr: unknown;
  for (const model of candidateModels) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          temperature: params.temperature ?? 0.35,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: CORE_ETHICAL_SYSTEM_INSTRUCTION },
            { role: 'user', content: userContent },
          ],
        }),
        signal: AbortSignal.timeout(22000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 140)}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const rawContent = json.choices?.[0]?.message?.content?.trim();
      if (!rawContent) {
        throw new Error(`Empty response from OpenAI model ${model}`);
      }

      const parsed = JSON.parse(rawContent) as unknown;
      const validated = params.zodSchema.parse(parsed);
      return { data: validated, modelUsed: model };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('OpenAI coaching request failed.');
}
