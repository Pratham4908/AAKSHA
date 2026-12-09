import type { ThemeId } from '../config/themes';

export type ExperienceLevel = 'beginner' | 'enthusiast' | 'pro';

export type PhotoCategory =
  | 'auto'
  | 'selfie'
  | 'portrait'
  | 'full_body'
  | 'professional'
  | 'group'
  | 'scenic';

export interface UserPreferences {
  experienceLevel: ExperienceLevel;
  preferredStyles: string[];
  defaultCategory: PhotoCategory;
  voiceGuidanceEnabled: boolean;
  voiceTriggerEnabled: boolean;
  showGridOverlay: boolean;
  showPoseGhost: boolean;
  saveLocalThumbnails: boolean;
  syncHistoryToCloud: boolean;
  theme: ThemeId;
  reducedMotion: boolean;
  onboardingCompleted: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  experienceLevel: 'beginner',
  preferredStyles: ['Natural & Candid', 'Golden Hour Warmth'],
  defaultCategory: 'portrait',
  voiceGuidanceEnabled: true,
  voiceTriggerEnabled: false,
  showGridOverlay: true,
  showPoseGhost: true,
  saveLocalThumbnails: true,
  syncHistoryToCloud: true,
  theme: 'midnight-dark',
  reducedMotion: false,
  onboardingCompleted: false,
};

export type CompositionGridMode = 'thirds' | 'golden_spiral' | 'crosshair' | 'center' | 'off';

export type StudioShootMode = 'portrait' | 'street' | 'architecture' | 'landscape' | 'macro' | 'group';

export interface LightingTelemetry {
  brightness: number; // 0..255
  centerBrightness: number;
  borderBrightness: number;
  backlightDiff: number;
  backlightRisk: 'low' | 'medium' | 'high';
  clippedHighlightsPct: number;
  crushedShadowsPct: number;
  contrastSpread: number;
  warmthBias: number; // positive = warm, negative = cool
  estimatedKelvin: number; // ~2800K..8500K
  dominantPalette: string[]; // up to 5 hex swatches
  histogramBins: number[]; // 16 normalized bins 0..100
  histogramBins32: number[]; // 32 normalized bins 0..100 for Analysis Lab
  lightingType:
    | 'Balanced Natural'
    | 'Low Light'
    | 'Harsh Highlights'
    | 'Strong Backlighting'
    | 'High Contrast Shadows';
  backgroundClutterScore: number; // 0..100 (higher = cleaner, lower = busy)
  lightingScore: number; // 0..100
  advice: string[];
}

export interface PoseGeometryTelemetry {
  peopleCount: number;
  cropLevel: 'no_subject' | 'close_up' | 'half_body' | 'three_quarter' | 'full_body';
  headroomPct: number;
  ruleOfThirdsOffset: number; // 0 (dead-on thirds/center) .. 1 (off-edge)
  horizonTiltDeg: number; // shoulder/eye tilt estimate
  subjectCenterX: number; // 0..1 normalized
  subjectCenterY: number; // 0..1 normalized
  poseMatchScore: number; // 0..100 vs active pose template
  framingScore: number; // 0..100
  distanceCue: 'perfect' | 'step_closer' | 'step_back' | 'center_subject';
  angleCue: 'eye_level' | 'raise_camera' | 'lower_camera' | 'level_tilt';
  liveCues: string[];
  readyToShoot: boolean;
}

export interface PhotoAnalysisResult {
  overallTechnicalScore: number;
  sceneSummary: string;
  shotTypeDetected: string;
  lighting: {
    score: number;
    condition: 'balanced' | 'low_light' | 'harsh_sunlight' | 'backlit' | 'mixed_shadows' | 'flat';
    summary: string;
    improvements: string[];
  };
  framingAndComposition: {
    score: number;
    subjectPlacement: string;
    headroomAssessment: string;
    croppingFeedback: string;
    improvements: string[];
  };
  cameraPositioning: {
    currentAngle: string;
    distanceGuidance: string;
    heightAdjustment:
      | 'raise_camera'
      | 'lower_camera'
      | 'keep_eye_level'
      | 'step_closer'
      | 'step_back'
      | 'tilt_level';
    specificAction: string;
  };
  backgroundCheck: {
    score: number;
    distractionsFound: string[];
    suggestions: string[];
  };
  poseGuidance: {
    applicable: boolean;
    currentPoseNotes: string;
    naturalAdjustments: string[];
    recommendedPoses: Array<{
      name: string;
      steps: string;
      whyItWorks: string;
    }>;
  };
  topQuickFixes: string[];
  beginnerTip: string;
  spokenSummary: string;
}

export interface LiveHintResult {
  readiness: 'ready' | 'minor_tweak' | 'needs_adjustment';
  primaryCue: string;
  secondaryCue: string;
  lightingCue: string;
  framingCue: string;
  poseCue: string;
  backgroundCue: string;
}

export interface BestShotResult {
  winnerIndex: number;
  headline: string;
  winnerReason: string;
  comparisons: Array<{
    photoIndex: number;
    technicalScore: number;
    lightingScore: number;
    framingScore: number;
    backgroundScore: number;
    strengths: string[];
    misses: string[];
  }>;
  nextTimeTip: string;
}

export interface BeforeAfterResult {
  scoreBefore: number;
  scoreAfter: number;
  verdict: 'clear_improvement' | 'subtle_improvement' | 'mixed_results' | 'original_stronger';
  headline: string;
  whatImproved: string[];
  deltaBreakdown: {
    lightingChange: string;
    framingChange: string;
    poseAndAngleChange: string;
    backgroundChange: string;
  };
  oneMoreTweak: string;
  lessonTakeaway: string;
}

export interface CustomPoseResult {
  settingSummary: string;
  poses: Array<{
    title: string;
    category: string;
    difficulty: 'easy' | 'medium' | 'editorial';
    stepByStep: string[];
    cameraAngleAndDistance: string;
    lightingTip: string;
    whyItWorks: string;
  }>;
}

export interface LearningFeedbackResult {
  passed: boolean;
  lessonScore: number;
  whatYouNailed: string[];
  nextAttemptTip: string;
  conceptRecap: string;
}

export interface StudioUser {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string | null;
  verifiedVia?: 'firebase' | 'password' | 'email_otp' | 'phone_otp';
  provider: 'firebase' | 'local_studio';
}

export interface CoachingSessionRecord {
  id: string;
  ownerId?: string;
  createdAt: number;
  mode: 'live_capture' | 'photo_analysis' | 'best_shot' | 'before_after' | 'learning';
  title: string;
  category: string;
  technicalScore: number;
  summary: string;
  topTips: string[];
  thumbnailDataUrl?: string;
}

export interface ServiceStatusReport {
  gemini: { configured: boolean; model: string; billingNote: string };
  placesProxy: { configured: boolean; billingNote: string };
  goldenHour: { configured: boolean; provider: string };
  onDeviceCV: { configured: boolean; provider: string };
  auth?: { firebaseConfigured: boolean; studioAuthAvailable: boolean; provider: string };
}
