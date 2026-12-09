import { Router } from 'express';
import { z } from 'zod';
import { base64ImageSchema, parseBase64Image } from '../middleware/validate.js';
import {
  beforeAfterJsonSchema,
  beforeAfterZodSchema,
  bestShotJsonSchema,
  bestShotZodSchema,
  customPosesJsonSchema,
  customPosesZodSchema,
  learnFeedbackJsonSchema,
  learnFeedbackZodSchema,
  liveHintJsonSchema,
  liveHintZodSchema,
  photoAnalysisJsonSchema,
  photoAnalysisZodSchema,
  telemetryContextSchema,
  userCoachContextSchema,
} from '../schemas/coachingSchemas.js';
import {
  buildBeforeAfterPrompt,
  buildBestShotPrompt,
  buildCustomPosesPrompt,
  buildLearningFeedbackPrompt,
  buildLiveHintPrompt,
  buildPhotoAnalysisPrompt,
} from '../prompts/photographyPrompts.js';
import { generateStructuredCoaching } from '../services/geminiService.js';
import {
  buildFallbackBeforeAfter,
  buildFallbackBestShot,
  buildFallbackCustomPoses,
  buildFallbackLearnFeedback,
  buildFallbackLiveHint,
  buildFallbackPhotoAnalysis,
} from '../services/localCoachFallback.js';

export const coachRouter = Router();

function formatTelemetry(t: z.infer<typeof telemetryContextSchema>): string | undefined {
  if (!t) return undefined;
  const lines: string[] = [];
  if (t.lightingType) lines.push(`- Lighting estimate: ${t.lightingType} (avg brightness ${t.brightness ?? 'n/a'}/255)`);
  if (t.backlightRisk) lines.push(`- Backlight risk: ${t.backlightRisk}`);
  if (typeof t.clutterScore === 'number') lines.push(`- Background simplicity score: ${t.clutterScore}/100`);
  if (typeof t.peopleCount === 'number') lines.push(`- People detected: ${t.peopleCount}`);
  if (typeof t.headroomPct === 'number') lines.push(`- Headroom: ${t.headroomPct}%`);
  if (typeof t.horizonTiltDeg === 'number') lines.push(`- Camera/shoulder tilt: ${t.horizonTiltDeg} deg`);
  if (t.framingNote) lines.push(`- Framing note: ${t.framingNote}`);
  return lines.length ? lines.join('\n') : undefined;
}

function handleCoachError(err: unknown, res: import('express').Response) {
  const message = err instanceof Error ? err.message : 'AI coaching request failed.';
  const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
  res.status(status).json({ error: message });
}

const analyzeSchema = z.object({
  imageDataUrl: base64ImageSchema,
  context: userCoachContextSchema.optional().default({}),
  telemetry: telemetryContextSchema,
});

coachRouter.post('/analyze-photo', async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request payload.' });
    return;
  }

  try {
    const img = parseBase64Image(parsed.data.imageDataUrl);
    const prompt = buildPhotoAnalysisPrompt(
      parsed.data.context,
      formatTelemetry(parsed.data.telemetry)
    );
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images: [img],
      responseSchema: photoAnalysisJsonSchema,
      zodSchema: photoAnalysisZodSchema,
      fallback: () => buildFallbackPhotoAnalysis(parsed.data.context, parsed.data.telemetry),
    });
    res.json({ analysis: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});

const liveHintSchema = z.object({
  imageDataUrl: base64ImageSchema,
  context: userCoachContextSchema.optional().default({}),
  telemetry: telemetryContextSchema,
});

coachRouter.post('/live-hint', async (req, res) => {
  const parsed = liveHintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid live frame payload.' });
    return;
  }

  try {
    const img = parseBase64Image(parsed.data.imageDataUrl);
    const prompt = buildLiveHintPrompt(
      parsed.data.context,
      formatTelemetry(parsed.data.telemetry) || 'Live camera snapshot'
    );
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images: [img],
      responseSchema: liveHintJsonSchema,
      zodSchema: liveHintZodSchema,
      temperature: 0.25,
      fallback: () => buildFallbackLiveHint(parsed.data.context, parsed.data.telemetry),
    });
    res.json({ hint: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});

const compareShotsSchema = z.object({
  images: z.array(base64ImageSchema).min(2).max(4),
  context: userCoachContextSchema.optional().default({}),
});

coachRouter.post('/compare-shots', async (req, res) => {
  const parsed = compareShotsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload 2 to 4 valid images to compare.' });
    return;
  }

  try {
    const imgs = parsed.data.images.map(parseBase64Image);
    const prompt = buildBestShotPrompt(parsed.data.context, imgs.length);
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images: imgs,
      responseSchema: bestShotJsonSchema,
      zodSchema: bestShotZodSchema,
      fallback: () => buildFallbackBestShot(parsed.data.context, imgs),
    });
    res.json({ result: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});

const beforeAfterSchema = z.object({
  beforeImage: base64ImageSchema,
  afterImage: base64ImageSchema,
  context: userCoachContextSchema.optional().default({}),
});

coachRouter.post('/before-after', async (req, res) => {
  const parsed = beforeAfterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Both valid before and after images are required.' });
    return;
  }

  try {
    const before = parseBase64Image(parsed.data.beforeImage);
    const after = parseBase64Image(parsed.data.afterImage);
    const prompt = buildBeforeAfterPrompt(parsed.data.context);
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images: [before, after],
      responseSchema: beforeAfterJsonSchema,
      zodSchema: beforeAfterZodSchema,
      fallback: () => buildFallbackBeforeAfter(parsed.data.context, before, after),
    });
    res.json({ result: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});

const customPosesSchema = z.object({
  category: z.string().min(2).max(40),
  locationOrSetting: z.string().min(3).max(200),
  groupSize: z.number().int().min(1).max(20).default(1),
  mood: z.string().min(2).max(80).default('natural'),
  sceneImageDataUrl: base64ImageSchema.optional(),
  context: userCoachContextSchema.optional().default({}),
});

coachRouter.post('/poses', async (req, res) => {
  const parsed = customPosesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pose request.' });
    return;
  }

  try {
    const images = parsed.data.sceneImageDataUrl
      ? [parseBase64Image(parsed.data.sceneImageDataUrl)]
      : undefined;
    const prompt = buildCustomPosesPrompt(parsed.data.context, {
      category: parsed.data.category,
      locationOrSetting: parsed.data.locationOrSetting,
      groupSize: parsed.data.groupSize,
      mood: parsed.data.mood,
      hasSceneImage: Boolean(images),
    });
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images,
      responseSchema: customPosesJsonSchema,
      zodSchema: customPosesZodSchema,
      temperature: 0.55,
      fallback: () =>
        buildFallbackCustomPoses({
          category: parsed.data.category,
          locationOrSetting: parsed.data.locationOrSetting,
          groupSize: parsed.data.groupSize,
          mood: parsed.data.mood,
        }),
    });
    res.json({ result: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});

const learnFeedbackSchema = z.object({
  imageDataUrl: base64ImageSchema,
  lesson: z.object({
    title: z.string().min(2).max(120),
    objective: z.string().min(4).max(500),
    checklist: z.array(z.string().min(2).max(200)).min(1).max(6),
  }),
  context: userCoachContextSchema.optional().default({}),
});

coachRouter.post('/learn-feedback', async (req, res) => {
  const parsed = learnFeedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid practice photo and lesson data required.' });
    return;
  }

  try {
    const img = parseBase64Image(parsed.data.imageDataUrl);
    const prompt = buildLearningFeedbackPrompt(parsed.data.context, parsed.data.lesson);
    const { data, modelUsed } = await generateStructuredCoaching({
      prompt,
      images: [img],
      responseSchema: learnFeedbackJsonSchema,
      zodSchema: learnFeedbackZodSchema,
      fallback: () => buildFallbackLearnFeedback(parsed.data.context, parsed.data.lesson, img),
    });
    res.json({ result: data, modelUsed });
  } catch (err) {
    handleCoachError(err, res);
  }
});
