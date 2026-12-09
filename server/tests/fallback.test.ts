import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beforeAfterZodSchema,
  bestShotZodSchema,
  customPosesZodSchema,
  learnFeedbackZodSchema,
  liveHintZodSchema,
  photoAnalysisZodSchema,
} from '../src/schemas/coachingSchemas.js';
import {
  buildFallbackBeforeAfter,
  buildFallbackBestShot,
  buildFallbackCustomPoses,
  buildFallbackLearnFeedback,
  buildFallbackLiveHint,
  buildFallbackPhotoAnalysis,
} from '../src/services/localCoachFallback.js';

const baseContext = {
  experienceLevel: 'beginner' as const,
  preferredStyles: ['Natural & Candid'],
  goal: 'portrait practice',
  photoCategory: 'portrait' as const,
};

const samplePart = {
  mimeType: 'image/jpeg',
  data: Buffer.from('synthetic-jpeg-bytes-for-unit-test').toString('base64'),
};

test('localCoachFallback outputs strictly match all Zod coaching schemas', () => {
  const analysis = photoAnalysisZodSchema.parse(
    buildFallbackPhotoAnalysis(baseContext, {
      brightness: 62,
      backlightRisk: 'high',
      lightingType: 'Strong Backlighting',
      horizonTiltDeg: 5,
      peopleCount: 1,
      headroomPct: 12,
      clutterScore: 68,
    })
  );
  assert.equal(analysis.lighting.condition, 'backlit');
  assert.ok(analysis.topQuickFixes.length >= 2);

  const hint = liveHintZodSchema.parse(
    buildFallbackLiveHint(baseContext, {
      brightness: 140,
      backlightRisk: 'low',
      horizonTiltDeg: 1,
      peopleCount: 1,
    })
  );
  assert.equal(hint.readiness, 'ready');

  const best = bestShotZodSchema.parse(
    buildFallbackBestShot(baseContext, [samplePart, samplePart])
  );
  assert.equal(best.comparisons.length, 2);

  const ba = beforeAfterZodSchema.parse(
    buildFallbackBeforeAfter(baseContext, samplePart, samplePart)
  );
  assert.ok(ba.scoreAfter >= 25);

  const poses = customPosesZodSchema.parse(
    buildFallbackCustomPoses({
      category: 'portrait',
      locationOrSetting: 'Lodhi Garden',
      groupSize: 2,
      mood: 'golden hour',
    })
  );
  assert.ok(poses.poses.length >= 3);

  const learn = learnFeedbackZodSchema.parse(
    buildFallbackLearnFeedback(baseContext, {
      title: 'Rule of Thirds',
      objective: 'Place eyes on upper third line',
      checklist: ['Eyes aligned near intersection'],
    })
  );
  assert.equal(learn.passed, true);
});
