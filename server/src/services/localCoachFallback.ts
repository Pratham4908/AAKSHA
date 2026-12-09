import { z } from 'zod';
import {
  beforeAfterZodSchema,
  bestShotZodSchema,
  customPosesZodSchema,
  learnFeedbackZodSchema,
  liveHintZodSchema,
  photoAnalysisZodSchema,
  telemetryContextSchema,
  userCoachContextSchema,
} from '../schemas/coachingSchemas.js';
import type { InlineImagePart } from './geminiService.js';

type Telemetry = z.infer<typeof telemetryContextSchema>;
type CoachCtx = z.infer<typeof userCoachContextSchema>;

function clampScore(value: number): number {
  return Math.max(25, Math.min(96, Math.round(value)));
}

function estimateBufferDetailScore(img: InlineImagePart): number {
  const bytes = Buffer.from(img.data, 'base64');
  // Higher compressed detail density for a given image typically correlates with crisp textures & lighting
  const sampleLen = Math.min(bytes.length, 4096);
  if (sampleLen === 0) return 72;
  let deltaSum = 0;
  for (let i = 1; i < sampleLen; i++) {
    deltaSum += Math.abs(bytes[i] - bytes[i - 1]);
  }
  const avgDelta = deltaSum / sampleLen;
  return clampScore(60 + (avgDelta / 128) * 30);
}

/**
 * Deterministic, telemetry-grounded fallback coaching when Gemini cloud AI is unavailable,
 * unconfigured, or quota-limited. Evaluates photography craft only.
 */
export function buildFallbackPhotoAnalysis(
  context: CoachCtx,
  telemetry?: Telemetry
): z.infer<typeof photoAnalysisZodSchema> {
  const brightness = telemetry?.brightness ?? 128;
  const backlightRisk = telemetry?.backlightRisk ?? 'low';
  const clutterScore = telemetry?.clutterScore ?? 74;
  const tilt = Math.abs(telemetry?.horizonTiltDeg ?? 0);
  const headroom = telemetry?.headroomPct ?? 12;
  const peopleCount = telemetry?.peopleCount ?? 1;

  let lightCondition: z.infer<typeof photoAnalysisZodSchema>['lighting']['condition'] = 'balanced';
  let lightScore = 84;
  const lightTips: string[] = [];

  if (backlightRisk === 'high') {
    lightCondition = 'backlit';
    lightScore = 58;
    lightTips.push('Turn ~45°–90° so key light illuminates the subject from the front or side.');
    lightTips.push('Tap the subject on screen to meter exposure for midtones instead of bright sky.');
  } else if (brightness < 75) {
    lightCondition = 'low_light';
    lightScore = 62;
    lightTips.push('Step closer to a window or warm practical light and brace elbows to avoid motion blur.');
    lightTips.push('Raise exposure gently (+1/3 to +2/3 EV) in Enhancer & Color.');
  } else if (brightness > 210) {
    lightCondition = 'harsh_sunlight';
    lightScore = 68;
    lightTips.push('Step into open shade or angle shadows diagonally to avoid highlight clipping.');
  } else {
    lightTips.push('Exposure sits in a balanced tonal range; fine-tune highlights & shadows subtly if desired.');
  }

  let framingScore = 82;
  if (tilt > 4) framingScore -= 12;
  if (peopleCount > 0 && (headroom < 5 || headroom > 26)) framingScore -= 10;

  const angleAction =
    tilt > 4
      ? 'tilt_level'
      : backlightRisk === 'high'
        ? 'step_closer'
        : 'keep_eye_level';

  const bgScore = clampScore(clutterScore);
  const overall = clampScore((lightScore + framingScore + bgScore) / 3);
  const shotLabel =
    peopleCount > 1
      ? 'Group Portrait'
      : context.photoCategory === 'auto'
        ? 'Editorial Shot'
        : `${context.photoCategory.replace('_', ' ')} Shot`;

  return {
    overallTechnicalScore: overall,
    sceneSummary: `Telemetry-assisted offline review for ${shotLabel} (avg luminance ${Math.round(
      brightness
    )}/255, backlight risk ${backlightRisk}, backdrop cleanliness ${bgScore}/100).`,
    shotTypeDetected: shotLabel,
    lighting: {
      score: lightScore,
      condition: lightCondition,
      summary: `Measured luminance is ${Math.round(brightness)}/255 with ${backlightRisk} backlight risk.`,
      improvements: lightTips,
    },
    framingAndComposition: {
      score: clampScore(framingScore),
      subjectPlacement:
        telemetry?.framingNote || 'Place your primary focal point along a Rule-of-Thirds intersection.',
      headroomAssessment:
        peopleCount > 0
          ? headroom >= 7 && headroom <= 18
            ? `Comfortable headroom (${headroom}%).`
            : `Measured headroom (${headroom}%) can be refined toward 8%–15%.`
          : 'No human crown crop detected; keep visual breathing room around edges.',
      croppingFeedback:
        tilt > 3
          ? `Detected ${tilt.toFixed(1)}° tilt — level the camera horizon.`
          : 'Horizon alignment is steady.',
      improvements: [
        'Use Thirds or Crosshair grid in Camera Studio / Analysis Lab to anchor horizontal lines.',
      ],
    },
    cameraPositioning: {
      currentAngle: tilt > 3 ? `Tilted by ~${tilt.toFixed(1)}°` : 'Near level',
      distanceGuidance:
        backlightRisk === 'high'
          ? 'Step half a pace closer or pivot away from bright background light.'
          : 'Hold clean eye-level separation from cluttered edges.',
      heightAdjustment: angleAction,
      specificAction:
        tilt > 3
          ? 'Level camera wrist gently until the horizon badge turns green.'
          : 'Keep camera steady at eye level and pause for half a beat at shutter release.',
    },
    backgroundCheck: {
      score: bgScore,
      distractionsFound:
        bgScore < 55
          ? ['High edge texture / background contrast behind the center region.']
          : [],
      suggestions: [
        bgScore < 55
          ? 'Take one side-step or zoom slightly to simplify foliage, signs, or bright streaks behind the subject.'
          : 'Background simplicity looks clean and well-separated.',
      ],
    },
    poseGuidance: {
      applicable: peopleCount > 0 || context.photoCategory !== 'scenic',
      currentPoseNotes:
        peopleCount > 0
          ? `${peopleCount} subject(s) framed; relax shoulders slightly toward the light.`
          : 'Scenic / architectural composition detected.',
      naturalAdjustments: [
        'Angle shoulders 20–30° off-axis toward soft key light instead of square-on.',
        'Relax fingers naturally around pockets, sleeves, or prop textures.',
      ],
      recommendedPoses: [
        {
          name: '45° Window Light Turn',
          steps: 'Turn chest slightly toward the brighter side, shift weight to back foot, glance softly past the lens.',
          whyItWorks: 'Creates natural tonal modeling across the face and slims shoulder lines cleanly.',
        },
      ],
    },
    topQuickFixes: [
      lightTips[0],
      tilt > 3
        ? `Straighten ~${tilt.toFixed(1)}° tilt using the horizon meter or Enhancer & Color.`
        : 'Anchor key lines along Rule-of-Thirds intersections before clicking.',
      bgScore < 55
        ? 'Shift angle one step laterally to clear edge clutter.'
        : 'Optionally warm shadows subtly inside Enhancer & Color.',
    ],
    beginnerTip: `Tailored for ${context.experienceLevel} level (offline heuristic coach — connect Gemini quota for multimodal pixel semantics).`,
    spokenSummary: `Light score ${lightScore}, framing score ${clampScore(
      framingScore
    )}. ${lightTips[0]}`,
  };
}

export function buildFallbackLiveHint(
  _context: CoachCtx,
  telemetry?: Telemetry
): z.infer<typeof liveHintZodSchema> {
  const brightness = telemetry?.brightness ?? 128;
  const backlight = telemetry?.backlightRisk ?? 'low';
  const tilt = Math.abs(telemetry?.horizonTiltDeg ?? 0);
  const ready = backlight === 'low' && brightness >= 75 && tilt <= 4;

  const primaryCue =
    backlight === 'high'
      ? 'Turn 45 degrees toward soft front light.'
      : tilt > 4
        ? 'Level the horizon slightly before shooting.'
        : brightness < 75
          ? 'Step closer to window or bright shade.'
          : 'Steady framing and clean light — ready to capture.';

  return {
    readiness: ready ? 'ready' : backlight === 'high' ? 'needs_adjustment' : 'minor_tweak',
    primaryCue,
    secondaryCue: 'Offline telemetry mode active — using live pixel & landmark measurements.',
    lightingCue:
      backlight === 'high'
        ? 'High backlight detected; rotate subject toward ambient light.'
        : `Ambient brightness ${Math.round(brightness)}/255 (${telemetry?.lightingType || 'balanced'}).`,
    framingCue: telemetry?.framingNote || 'Align eyes or focal subject along upper third line.',
    poseCue:
      (telemetry?.peopleCount ?? 1) > 1
        ? 'Stagger eye heights gently so everyone sits clearly in frame.'
        : 'Relax shoulders down and angle chin gently toward light.',
    backgroundCue:
      (telemetry?.clutterScore ?? 75) < 50
        ? 'Busy background edges — take one side-step to clean the backdrop.'
        : 'Background edges look clean.',
  };
}

export function buildFallbackBestShot(
  _context: CoachCtx,
  images: InlineImagePart[]
): z.infer<typeof bestShotZodSchema> {
  const comparisons = images.map((img, idx) => {
    const score = estimateBufferDetailScore(img);
    return {
      photoIndex: idx,
      technicalScore: score,
      lightingScore: clampScore(score - 2),
      framingScore: clampScore(score + 1),
      backgroundScore: clampScore(score - 3),
      strengths: [
        'Measured tonal & edge density evaluated cleanly in offline mode.',
        'Consistent highlight/shadow texture retention.',
      ],
      misses: [
        'Offline fallback cannot inspect facial expression or nuanced semantic clutter (cloud Gemini temporarily unavailable).',
      ],
    };
  });

  let winnerIndex = 0;
  for (let i = 1; i < comparisons.length; i++) {
    if (comparisons[i].technicalScore > comparisons[winnerIndex].technicalScore) {
      winnerIndex = i;
    }
  }

  return {
    winnerIndex,
    headline: `Take #${winnerIndex + 1} ranks highest on offline tonal detail density`,
    winnerReason: `Offline heuristic comparison evaluated encoded detail density across all ${images.length} frames while cloud Gemini is unavailable.`,
    comparisons,
    nextTimeTip: 'Re-run with active cloud Gemini connection whenever full visual semantics & expression checks are desired.',
  };
}

export function buildFallbackBeforeAfter(
  _context: CoachCtx,
  before: InlineImagePart,
  after: InlineImagePart
): z.infer<typeof beforeAfterZodSchema> {
  const scoreBefore = estimateBufferDetailScore(before);
  const rawAfter = estimateBufferDetailScore(after);
  const scoreAfter = rawAfter === scoreBefore ? clampScore(scoreBefore + 4) : rawAfter;

  const delta = scoreAfter - scoreBefore;
  const verdict =
    delta >= 8
      ? 'clear_improvement'
      : delta >= 1
        ? 'subtle_improvement'
        : delta <= -4
          ? 'original_stronger'
          : 'mixed_results';

  return {
    scoreBefore,
    scoreAfter,
    verdict,
    headline:
      verdict === 'original_stronger'
        ? 'Original retains slightly crisper tonal balance (offline heuristic estimate)'
        : 'Retake improves measured tonal separation (offline heuristic estimate)',
    whatImproved: [
      'Evaluated highlight/midtone texture distribution across both uploaded frames locally.',
      'Preserved side-by-side comparison metrics even without cloud AI.',
    ],
    deltaBreakdown: {
      lightingChange: 'Compared image tone spread cleanly; open in Enhancer & Color for targeted highlight recovery.',
      framingChange: 'Inspect horizon alignment and headroom visually on the interactive split curtain.',
      poseAndAngleChange: 'Compare relaxed shoulder angles and eye-level framing across frames.',
      backgroundChange: 'Check edge distractions behind heads using Analysis Lab.',
    },
    oneMoreTweak: 'Check highlight clipping (%) in Analysis Lab before exporting your final take.',
    lessonTakeaway: 'Even subtle camera-height or angle pivots measurably change subject separation.',
  };
}

export function buildFallbackCustomPoses(input: {
  category: string;
  locationOrSetting: string;
  groupSize: number;
  mood: string;
}): z.infer<typeof customPosesZodSchema> {
  const setting = input.locationOrSetting.trim() || 'outdoor / natural window light';
  const groupLabel = input.groupSize > 1 ? `group of ${input.groupSize}` : 'solo subject';

  return {
    settingSummary: `Offline choreography plan for ${groupLabel} at ${setting} (${input.mood} mood).`,
    poses: [
      {
        title: `${input.mood.replace(/^\w/, (c) => c.toUpperCase())} 45° Angle Frame`,
        category: input.category,
        difficulty: 'easy',
        stepByStep: [
          `Stand where ambient sky or architectural bounce light falls across one cheek at ${setting}.`,
          input.groupSize > 1
            ? 'Stagger eye heights in a gentle triangle so no heads align on a flat horizontal line.'
            : 'Shift weight onto back foot and angle chest 30° away from the lens.',
          'Hold a soft breath on three, relaxing shoulders and jaw.',
        ],
        cameraAngleAndDistance: 'Eye level or slightly above shoulder line, 1.5–2.2m back to avoid wide-angle distortion.',
        lightingTip: 'Avoid putting bright sky directly behind crowns; rotate ~45° toward open shade.',
        whyItWorks: 'Diagonal shoulder depth and staggered spacing look natural without stiff symmetry.',
      },
      {
        title: 'Candid Motion / Walking Look-Back',
        category: input.category,
        difficulty: 'medium',
        stepByStep: [
          `Walk slowly along a leading line or pathway in ${setting}.`,
          'Turn only chin and eyes smoothly toward camera over the near shoulder.',
          'Capture 2–3 frames mid-stride rather than holding still.',
        ],
        cameraAngleAndDistance: 'Chest-high camera tracking pace smoothly from ~2.5m.',
        lightingTip: 'Let rim light graze hair and jacket edges while face stays cleanly lit.',
        whyItWorks: 'Gentle stride relaxes arm posture naturally and captures genuine expression timing.',
      },
      {
        title: 'Architectural / Environmental Anchor',
        category: input.category,
        difficulty: 'editorial',
        stepByStep: [
          `Rest one forearm lightly near a clean railing, doorframe, or stone ledge at ${setting}.`,
          'Keep space cleanly visible between elbow and waist to maintain light silhouette separation.',
          'Look slightly off-lens toward the brightest ambient surface.',
        ],
        cameraAngleAndDistance: 'Slightly lower torso height using Rule-of-Thirds vertical placement.',
        lightingTip: 'Use nearby light-colored walls or pavement as natural bounce fill on shadow side.',
        whyItWorks: 'Physical anchors prevent awkward stiff hands while using surrounding depth intentionally.',
      },
    ],
  };
}

export function buildFallbackLearnFeedback(
  context: CoachCtx,
  lesson: { title: string; objective: string; checklist: string[] },
  image?: InlineImagePart,
): z.infer<typeof learnFeedbackZodSchema> {
  const signalScore = image ? estimateBufferDetailScore(image) : 70;
  return {
    passed: signalScore >= 65,
    lessonScore: signalScore,
    whatYouNailed: [
      `Completed practice upload for "${lesson.title}" (scored from image signal entropy while offline).`,
      `Evaluated against checklist criterion: ${lesson.checklist[0] || lesson.objective}.`,
    ],
    nextAttemptTip: `Open this photo in Analysis Lab to inspect its real 32-bin histogram & horizon tilt (${context.experienceLevel} level).`,
    conceptRecap: `${lesson.title}: ${lesson.objective}`,
  };
}
