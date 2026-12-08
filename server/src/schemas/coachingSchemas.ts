import { z } from 'zod';

export const userCoachContextSchema = z.object({
  experienceLevel: z.enum(['beginner', 'enthusiast', 'pro']).optional().default('beginner'),
  preferredStyles: z.array(z.string().max(40)).max(6).optional().default(['Natural & Candid']),
  goal: z.string().max(120).optional().default('general'),
  photoCategory: z
    .enum(['auto', 'selfie', 'portrait', 'full_body', 'professional', 'group', 'scenic'])
    .optional()
    .default('auto'),
});

export type UserCoachContext = z.infer<typeof userCoachContextSchema>;

export const telemetryContextSchema = z
  .object({
    brightness: z.number().min(0).max(255).optional(),
    backlightRisk: z.enum(['low', 'medium', 'high']).optional(),
    lightingType: z.string().max(60).optional(),
    horizonTiltDeg: z.number().min(-90).max(90).optional(),
    peopleCount: z.number().int().min(0).max(20).optional(),
    headroomPct: z.number().min(0).max(100).optional(),
    framingNote: z.string().max(140).optional(),
    clutterScore: z.number().min(0).max(100).optional(),
  })
  .optional();

export const photoAnalysisZodSchema = z.object({
  overallTechnicalScore: z.number().min(0).max(100),
  sceneSummary: z.string(),
  shotTypeDetected: z.string(),
  lighting: z.object({
    score: z.number().min(0).max(100),
    condition: z.enum(['balanced', 'low_light', 'harsh_sunlight', 'backlit', 'mixed_shadows', 'flat']),
    summary: z.string(),
    improvements: z.array(z.string()).min(1).max(4),
  }),
  framingAndComposition: z.object({
    score: z.number().min(0).max(100),
    subjectPlacement: z.string(),
    headroomAssessment: z.string(),
    croppingFeedback: z.string(),
    improvements: z.array(z.string()).min(1).max(4),
  }),
  cameraPositioning: z.object({
    currentAngle: z.string(),
    distanceGuidance: z.string(),
    heightAdjustment: z.enum(['raise_camera', 'lower_camera', 'keep_eye_level', 'step_closer', 'step_back', 'tilt_level']),
    specificAction: z.string(),
  }),
  backgroundCheck: z.object({
    score: z.number().min(0).max(100),
    distractionsFound: z.array(z.string()).max(5),
    suggestions: z.array(z.string()).min(1).max(3),
  }),
  poseGuidance: z.object({
    applicable: z.boolean(),
    currentPoseNotes: z.string(),
    naturalAdjustments: z.array(z.string()).max(4),
    recommendedPoses: z
      .array(
        z.object({
          name: z.string(),
          steps: z.string(),
          whyItWorks: z.string(),
        })
      )
      .max(3),
  }),
  topQuickFixes: z.array(z.string()).min(2).max(4),
  beginnerTip: z.string(),
  spokenSummary: z.string(),
});

export const photoAnalysisJsonSchema = {
  type: 'OBJECT',
  properties: {
    overallTechnicalScore: { type: 'NUMBER', description: 'Technical photography quality score 0-100 (lighting, framing, clarity, composition ONLY; never judge appearance).' },
    sceneSummary: { type: 'STRING' },
    shotTypeDetected: { type: 'STRING' },
    lighting: {
      type: 'OBJECT',
      properties: {
        score: { type: 'NUMBER' },
        condition: { type: 'STRING', enum: ['balanced', 'low_light', 'harsh_sunlight', 'backlit', 'mixed_shadows', 'flat'] },
        summary: { type: 'STRING' },
        improvements: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['score', 'condition', 'summary', 'improvements'],
    },
    framingAndComposition: {
      type: 'OBJECT',
      properties: {
        score: { type: 'NUMBER' },
        subjectPlacement: { type: 'STRING' },
        headroomAssessment: { type: 'STRING' },
        croppingFeedback: { type: 'STRING' },
        improvements: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['score', 'subjectPlacement', 'headroomAssessment', 'croppingFeedback', 'improvements'],
    },
    cameraPositioning: {
      type: 'OBJECT',
      properties: {
        currentAngle: { type: 'STRING' },
        distanceGuidance: { type: 'STRING' },
        heightAdjustment: { type: 'STRING', enum: ['raise_camera', 'lower_camera', 'keep_eye_level', 'step_closer', 'step_back', 'tilt_level'] },
        specificAction: { type: 'STRING' },
      },
      required: ['currentAngle', 'distanceGuidance', 'heightAdjustment', 'specificAction'],
    },
    backgroundCheck: {
      type: 'OBJECT',
      properties: {
        score: { type: 'NUMBER' },
        distractionsFound: { type: 'ARRAY', items: { type: 'STRING' } },
        suggestions: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['score', 'distractionsFound', 'suggestions'],
    },
    poseGuidance: {
      type: 'OBJECT',
      properties: {
        applicable: { type: 'BOOLEAN' },
        currentPoseNotes: { type: 'STRING' },
        naturalAdjustments: { type: 'ARRAY', items: { type: 'STRING' } },
        recommendedPoses: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              steps: { type: 'STRING' },
              whyItWorks: { type: 'STRING' },
            },
            required: ['name', 'steps', 'whyItWorks'],
          },
        },
      },
      required: ['applicable', 'currentPoseNotes', 'naturalAdjustments', 'recommendedPoses'],
    },
    topQuickFixes: { type: 'ARRAY', items: { type: 'STRING' } },
    beginnerTip: { type: 'STRING' },
    spokenSummary: { type: 'STRING', description: 'Concise 1-2 sentence natural voice coaching summary.' },
  },
  required: [
    'overallTechnicalScore',
    'sceneSummary',
    'shotTypeDetected',
    'lighting',
    'framingAndComposition',
    'cameraPositioning',
    'backgroundCheck',
    'poseGuidance',
    'topQuickFixes',
    'beginnerTip',
    'spokenSummary',
  ],
};

export const liveHintZodSchema = z.object({
  readiness: z.enum(['ready', 'minor_tweak', 'needs_adjustment']),
  primaryCue: z.string(),
  secondaryCue: z.string(),
  lightingCue: z.string(),
  framingCue: z.string(),
  poseCue: z.string(),
  backgroundCue: z.string(),
});

export const liveHintJsonSchema = {
  type: 'OBJECT',
  properties: {
    readiness: { type: 'STRING', enum: ['ready', 'minor_tweak', 'needs_adjustment'] },
    primaryCue: { type: 'STRING', description: 'Short actionable voice cue <= 14 words.' },
    secondaryCue: { type: 'STRING' },
    lightingCue: { type: 'STRING' },
    framingCue: { type: 'STRING' },
    poseCue: { type: 'STRING' },
    backgroundCue: { type: 'STRING' },
  },
  required: ['readiness', 'primaryCue', 'secondaryCue', 'lightingCue', 'framingCue', 'poseCue', 'backgroundCue'],
};

export const bestShotZodSchema = z.object({
  winnerIndex: z.number().int().min(0).max(3),
  headline: z.string(),
  winnerReason: z.string(),
  comparisons: z
    .array(
      z.object({
        photoIndex: z.number().int().min(0).max(3),
        technicalScore: z.number().min(0).max(100),
        lightingScore: z.number().min(0).max(100),
        framingScore: z.number().min(0).max(100),
        backgroundScore: z.number().min(0).max(100),
        strengths: z.array(z.string()).max(3),
        misses: z.array(z.string()).max(3),
      })
    )
    .min(2)
    .max(4),
  nextTimeTip: z.string(),
});

export const bestShotJsonSchema = {
  type: 'OBJECT',
  properties: {
    winnerIndex: { type: 'INTEGER' },
    headline: { type: 'STRING' },
    winnerReason: { type: 'STRING' },
    comparisons: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          photoIndex: { type: 'INTEGER' },
          technicalScore: { type: 'NUMBER' },
          lightingScore: { type: 'NUMBER' },
          framingScore: { type: 'NUMBER' },
          backgroundScore: { type: 'NUMBER' },
          strengths: { type: 'ARRAY', items: { type: 'STRING' } },
          misses: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['photoIndex', 'technicalScore', 'lightingScore', 'framingScore', 'backgroundScore', 'strengths', 'misses'],
      },
    },
    nextTimeTip: { type: 'STRING' },
  },
  required: ['winnerIndex', 'headline', 'winnerReason', 'comparisons', 'nextTimeTip'],
};

export const beforeAfterZodSchema = z.object({
  scoreBefore: z.number().min(0).max(100),
  scoreAfter: z.number().min(0).max(100),
  verdict: z.enum(['clear_improvement', 'subtle_improvement', 'mixed_results', 'original_stronger']),
  headline: z.string(),
  whatImproved: z.array(z.string()).min(1).max(5),
  deltaBreakdown: z.object({
    lightingChange: z.string(),
    framingChange: z.string(),
    poseAndAngleChange: z.string(),
    backgroundChange: z.string(),
  }),
  oneMoreTweak: z.string(),
  lessonTakeaway: z.string(),
});

export const beforeAfterJsonSchema = {
  type: 'OBJECT',
  properties: {
    scoreBefore: { type: 'NUMBER' },
    scoreAfter: { type: 'NUMBER' },
    verdict: { type: 'STRING', enum: ['clear_improvement', 'subtle_improvement', 'mixed_results', 'original_stronger'] },
    headline: { type: 'STRING' },
    whatImproved: { type: 'ARRAY', items: { type: 'STRING' } },
    deltaBreakdown: {
      type: 'OBJECT',
      properties: {
        lightingChange: { type: 'STRING' },
        framingChange: { type: 'STRING' },
        poseAndAngleChange: { type: 'STRING' },
        backgroundChange: { type: 'STRING' },
      },
      required: ['lightingChange', 'framingChange', 'poseAndAngleChange', 'backgroundChange'],
    },
    oneMoreTweak: { type: 'STRING' },
    lessonTakeaway: { type: 'STRING' },
  },
  required: ['scoreBefore', 'scoreAfter', 'verdict', 'headline', 'whatImproved', 'deltaBreakdown', 'oneMoreTweak', 'lessonTakeaway'],
};

export const customPosesZodSchema = z.object({
  settingSummary: z.string(),
  poses: z
    .array(
      z.object({
        title: z.string(),
        category: z.string(),
        difficulty: z.enum(['easy', 'medium', 'editorial']),
        stepByStep: z.array(z.string()).min(2).max(5),
        cameraAngleAndDistance: z.string(),
        lightingTip: z.string(),
        whyItWorks: z.string(),
      })
    )
    .min(3)
    .max(5),
});

export const customPosesJsonSchema = {
  type: 'OBJECT',
  properties: {
    settingSummary: { type: 'STRING' },
    poses: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          category: { type: 'STRING' },
          difficulty: { type: 'STRING', enum: ['easy', 'medium', 'editorial'] },
          stepByStep: { type: 'ARRAY', items: { type: 'STRING' } },
          cameraAngleAndDistance: { type: 'STRING' },
          lightingTip: { type: 'STRING' },
          whyItWorks: { type: 'STRING' },
        },
        required: ['title', 'category', 'difficulty', 'stepByStep', 'cameraAngleAndDistance', 'lightingTip', 'whyItWorks'],
      },
    },
  },
  required: ['settingSummary', 'poses'],
};

export const learnFeedbackZodSchema = z.object({
  passed: z.boolean(),
  lessonScore: z.number().min(0).max(100),
  whatYouNailed: z.array(z.string()).min(1).max(3),
  nextAttemptTip: z.string(),
  conceptRecap: z.string(),
});

export const learnFeedbackJsonSchema = {
  type: 'OBJECT',
  properties: {
    passed: { type: 'BOOLEAN' },
    lessonScore: { type: 'NUMBER' },
    whatYouNailed: { type: 'ARRAY', items: { type: 'STRING' } },
    nextAttemptTip: { type: 'STRING' },
    conceptRecap: { type: 'STRING' },
  },
  required: ['passed', 'lessonScore', 'whatYouNailed', 'nextAttemptTip', 'conceptRecap'],
};
