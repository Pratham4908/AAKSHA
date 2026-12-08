import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBase64Image, base64ImageSchema } from '../src/middleware/validate.js';
import {
  buildPhotoAnalysisPrompt,
  CORE_ETHICAL_SYSTEM_INSTRUCTION,
} from '../src/prompts/photographyPrompts.js';
import { userCoachContextSchema } from '../src/schemas/coachingSchemas.js';

test('CORE_ETHICAL_SYSTEM_INSTRUCTION explicitly forbids attractiveness scoring', () => {
  assert.match(CORE_ETHICAL_SYSTEM_INSTRUCTION, /NEVER score, rate, judge, or comment on a person's physical attractiveness/i);
});

test('buildPhotoAnalysisPrompt incorporates user experience level and styles', () => {
  const ctx = userCoachContextSchema.parse({
    experienceLevel: 'beginner',
    preferredStyles: ['Golden Hour Warmth', 'Natural & Candid'],
    photoCategory: 'portrait',
    goal: 'outdoor portrait',
  });
  const prompt = buildPhotoAnalysisPrompt(ctx, 'Brightness 120, Backlight risk low');
  assert.match(prompt, /beginner/i);
  assert.match(prompt, /Golden Hour Warmth/);
  assert.match(prompt, /Brightness 120/);
});

test('base64ImageSchema rejects invalid strings and accepts valid JPEG data URLs', () => {
  assert.equal(base64ImageSchema.safeParse('not-an-image').success, false);
  const sample = `data:image/jpeg;base64,${'A'.repeat(64)}`;
  assert.equal(base64ImageSchema.safeParse(sample).success, true);

  const parsed = parseBase64Image(sample);
  assert.equal(parsed.mimeType, 'image/jpeg');
  assert.equal(parsed.data, 'A'.repeat(64));
});
