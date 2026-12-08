import type { PhotoCategory } from '../types';

export interface PoseTemplate {
  id: string;
  name: string;
  category: Exclude<PhotoCategory, 'auto' | 'scenic'>;
  difficulty: 'Easy' | 'Balanced' | 'Editorial';
  idealCrop: 'close_up' | 'half_body' | 'full_body';
  targetHeadroomPct: [number, number]; // min..max %
  targetCameraAngle: string;
  idealShoulderTiltDeg: number; // preferred slight natural tilt
  summary: string;
  steps: string[];
  whyItWorks: string;
  ghostType: 'selfie_angle' | 'portrait_window' | 'full_stride' | 'pro_stance' | 'group_triangle';
}

export const POSE_TEMPLATES: PoseTemplate[] = [
  {
    id: 'selfie-three-quarter',
    name: '3/4 Light Angle Selfie',
    category: 'selfie',
    difficulty: 'Easy',
    idealCrop: 'close_up',
    targetHeadroomPct: [8, 18],
    targetCameraAngle: 'Hold phone 10-15 cm above eye line, tilted gently down 10°',
    idealShoulderTiltDeg: 6,
    summary: 'Turn torso slightly off-axis and angle eyes toward the softest light source.',
    steps: [
      'Rotate shoulders ~25° away from center instead of square-on.',
      'Extend chin slightly forward and relax shoulders down.',
      'Place main light (window or open sky) at a 45° side angle.',
    ],
    whyItWorks: 'Slight shoulder rotation adds depth while gentle elevation prevents lens distortion.',
    ghostType: 'selfie_angle',
  },
  {
    id: 'selfie-hand-anchor',
    name: 'Relaxed Chin / Collarbone Anchor',
    category: 'selfie',
    difficulty: 'Balanced',
    idealCrop: 'close_up',
    targetHeadroomPct: [8, 16],
    targetCameraAngle: 'Eye level or slightly higher, arm extended ~50 cm',
    idealShoulderTiltDeg: 8,
    summary: 'Bring one hand softly near the jawline or collar to frame the face naturally.',
    steps: [
      'Keep fingers loose and lightly curved (never press flat against cheek).',
      'Angle elbow outward so it stays clear of the lens edge.',
      'Soften gaze just above or directly into the camera lens.',
    ],
    whyItWorks: 'Creates natural leading lines and gives hands a relaxed, purposeful anchor.',
    ghostType: 'selfie_angle',
  },
  {
    id: 'portrait-window-turn',
    name: 'Open-Light Shoulder Turn',
    category: 'portrait',
    difficulty: 'Easy',
    idealCrop: 'half_body',
    targetHeadroomPct: [7, 15],
    targetCameraAngle: 'Eye-to-chest height, 1.5-2 m back for clean proportions',
    idealShoulderTiltDeg: 5,
    summary: 'Classic half-body portrait with soft side light and clean upper-third framing.',
    steps: [
      'Shift weight onto your back foot so front shoulder drops naturally.',
      'Turn body 30° from the lens while turning gaze back to camera.',
      'Keep hands busy: lightly holding sleeve, pocket thumb, or strap.',
    ],
    whyItWorks: 'Asymmetrical weight distribution immediately removes stiff "ID photo" posture.',
    ghostType: 'portrait_window',
  },
  {
    id: 'portrait-over-shoulder',
    name: 'Candid Over-the-Shoulder',
    category: 'portrait',
    difficulty: 'Editorial',
    idealCrop: 'half_body',
    targetHeadroomPct: [8, 16],
    targetCameraAngle: 'Slightly above shoulder height, placed on rule-of-thirds vertical line',
    idealShoulderTiltDeg: 10,
    summary: 'Dynamic storytelling look that leads the viewer across the background.',
    steps: [
      'Face torso 60° toward the scenery or window.',
      'Look back smoothly over your nearer shoulder without raising it.',
      'Leave extra open space in the direction you are looking.',
    ],
    whyItWorks: 'Natural neck curve + directional negative space creates instant movement and story.',
    ghostType: 'portrait_window',
  },
  {
    id: 'fullbody-stride',
    name: 'Natural Mid-Stride Walk',
    category: 'full_body',
    difficulty: 'Easy',
    idealCrop: 'full_body',
    targetHeadroomPct: [8, 16],
    targetCameraAngle: 'Waist-to-chest height (lower than eye level) so legs stay proportional',
    idealShoulderTiltDeg: 4,
    summary: 'Take a slow, natural half-step toward the lens instead of standing still.',
    steps: [
      'Place front foot lightly ahead with heel-to-toe weight transfer.',
      'Let arms swing gently with soft bend at elbows.',
      'Leave full margin under shoes (never crop right at ankles).',
    ],
    whyItWorks: 'Lowering camera to waist height elongates posture and subtle walking relaxes expression.',
    ghostType: 'full_stride',
  },
  {
    id: 'fullbody-wall-lean',
    name: 'Diagonal Anchor Lean',
    category: 'full_body',
    difficulty: 'Balanced',
    idealCrop: 'full_body',
    targetHeadroomPct: [8, 16],
    targetCameraAngle: 'Chest height, 3-4 m back, angled parallel to wall/railing',
    idealShoulderTiltDeg: 7,
    summary: 'Rest one shoulder or hip lightly on a wall, railing, or doorway.',
    steps: [
      'Cross outer ankle casually in front of your supporting leg.',
      'Keep torso off-axis from the camera rather than flat against the wall.',
      'Keep the nearest pocket hand relaxed with fingers visible.',
    ],
    whyItWorks: 'Adds geometry and effortless confidence using everyday surroundings.',
    ghostType: 'full_stride',
  },
  {
    id: 'pro-executive-angle',
    name: 'Approachable Executive Headshot',
    category: 'professional',
    difficulty: 'Easy',
    idealCrop: 'half_body',
    targetHeadroomPct: [8, 14],
    targetCameraAngle: 'Exact eye level, clean uncluttered background behind subject',
    idealShoulderTiltDeg: 3,
    summary: 'Warm, trustworthy LinkedIn/portfolio framing with zero distracting clutter.',
    steps: [
      'Turn shoulders ~15° while keeping head level and centered in upper third.',
      'Lean torso ~3 cm subtly toward camera to project engagement.',
      'Rest arms loosely at sides or lightly crossed with visible wrists.',
    ],
    whyItWorks: 'Eye-level perspective conveys equality and confidence; subtle lean sharpens jawline.',
    ghostType: 'pro_stance',
  },
  {
    id: 'group-triangle',
    name: 'Layered Triangle Group Formation',
    category: 'group',
    difficulty: 'Easy',
    idealCrop: 'half_body',
    targetHeadroomPct: [8, 18],
    targetCameraAngle: 'Eye level of middle person, wide enough so edges have breathing room',
    idealShoulderTiltDeg: 2,
    summary: 'Stagger head heights and angle bodies inward instead of a stiff straight line.',
    steps: [
      'Place taller members slightly behind or centered; bring shorter members gently forward.',
      'Angle outer people 20° inward toward the center person.',
      'Make sure every face is unobstructed and equidistant from direct light.',
    ],
    whyItWorks: 'Triangle height geometry creates visual balance and prevents lens distortion at edges.',
    ghostType: 'group_triangle',
  },
];
