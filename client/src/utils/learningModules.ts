export interface LearningLesson {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate';
  durationMin: number;
  tagline: string;
  concept: string;
  whyMistakesHappen: string;
  actionChecklist: string[];
  practicalExample: {
    beforeNote: string;
    afterNote: string;
  };
  practicePrompt: string;
}

export const LEARNING_LESSONS: LearningLesson[] = [
  {
    id: 'rule-of-thirds-headroom',
    title: 'Rule of Thirds & Clean Headroom',
    level: 'Beginner',
    durationMin: 3,
    tagline: 'Stop leaving half the sky empty above your subject.',
    concept:
      'Place eyes along the top horizontal third line and keep only 8–15% breathing space above the hair. For off-center shots, leave extra open space in the direction the subject is looking.',
    whyMistakesHappen:
      'Most phones automatically put the focus box dead center, causing beginners to place heads right in the middle — leaving wasted empty space at the top and chopping legs awkwardly.',
    actionChecklist: [
      'Eyes sit near the upper third horizontal grid line',
      'Clean 8–15% headroom above top of hair (no tight clipping, no huge gap)',
      'Body/limbs not sliced awkwardly right across a knee or ankle joint',
    ],
    practicalExample: {
      beforeNote: 'Head centered in middle of screen, waist-down cut awkwardly, distracting ceiling fans overhead.',
      afterNote: 'Camera lowered slightly, eyes aligned on top third line, clean room wall behind subject.',
    },
    practicePrompt:
      'Take or upload a portrait placing your subject along the left or right vertical third line with balanced headroom.',
  },
  {
    id: 'window-light-direction',
    title: 'Find Soft Directional Light (Fix Backlighting)',
    level: 'Beginner',
    durationMin: 4,
    tagline: 'Turn dark silhouettes into warm, crisp portraits.',
    concept:
      'Facing a window or open shade at a 45° angle creates soft highlights and gentle depth. Putting a bright window or midday sun directly behind the subject silhouettes the face.',
    whyMistakesHappen:
      'Phone auto-exposure meters on the bright sky/window behind a person, plunging the person’s face into muddy shadow.',
    actionChecklist: [
      'Face or angled torso faces soft directional light (window, shaded porch, golden hour sun)',
      'No overpowering bright window or direct sun directly behind the head',
      'Even, natural light across eyes and face without harsh raccoon shadows',
    ],
    practicalExample: {
      beforeNote: 'Standing with back to sunny window — bright white window, dark shadowed face.',
      afterNote: 'Photographer moves 90° to the side so window light sweeps gently across the subject from 45°.',
    },
    practicePrompt:
      'Stand near a window or doorway angled 45° toward the light and snap a clear well-lit portrait.',
  },
  {
    id: 'clean-background-scan',
    title: '5-Second Background Sweep',
    level: 'Beginner',
    durationMin: 3,
    tagline: 'Eliminate poles, clutter, and photobombers before clicking.',
    concept:
      'Before tapping the shutter, scan strictly around the edges of your subject’s head and shoulders. Moving half a step left or crouching 15 cm removes poles, trash bins, and bright hotspots.',
    whyMistakesHappen:
      'Our brains focus completely on our friend’s smile and mentally filter out the lamppost sticking out of their head — until we review the photo later.',
    actionChecklist: [
      'No poles, trees, or wall edges intersecting behind the subject’s head',
      'Minimal distracting bright signs or cluttered bags in edges',
      'Clear separation between subject and backdrop',
    ],
    practicalExample: {
      beforeNote: 'Signpost and parked scooter right behind subject’s shoulders.',
      afterNote: 'Camera shifted two steps right, turning foliage into a clean uniform backdrop.',
    },
    practicePrompt:
      'Capture a shot in a busy room or street where you deliberately step sideways to keep the background behind the head clean.',
  },
  {
    id: 'camera-height-proportions',
    title: 'Camera Height & Natural Proportions',
    level: 'Intermediate',
    durationMin: 4,
    tagline: 'Lower the camera for full-body shots; raise slightly for selfies.',
    concept:
      'Camera elevation dramatically changes proportions: eye-level feels authentic and approachable, slightly above eye level flatters close selfies, and waist-to-chest height keeps full-body legs natural.',
    whyMistakesHappen:
      'Standing tall and tilting a wide-angle phone downward during full-body shots shrinks legs and exaggerates forehead size.',
    actionChecklist: [
      'Camera held vertically level without heavy downward wide-angle distortion',
      'Appropriate height for crop: eye-level for headshots, chest/waist-height for full body',
      'Full shoes/margin included when shooting full body',
    ],
    practicalExample: {
      beforeNote: 'Photographer stands close holding phone high, making legs look compressed.',
      afterNote: 'Photographer takes 2 steps back and drops camera to waist/chest height, keeping body balanced.',
    },
    practicePrompt:
      'Take a full-body or half-body portrait holding the phone at chest/waist level with full feet margin.',
  },
  {
    id: 'portrait-2x-zoom-compression',
    title: 'Use 2× Zoom & Step Back for Portraits',
    level: 'Intermediate',
    durationMin: 3,
    tagline: 'Avoid wide-angle lens distortion on faces and blur clutter naturally.',
    concept:
      'Most phones open on a wide 1× (24mm) lens that stretches nearby edges and keeps messy backgrounds sharp. Switching to 2× (or stepping back and cropping slightly) gives natural facial proportions and softer background blur.',
    whyMistakesHappen:
      'People stand close with the default 1× lens to fill the frame, unintentionally warping foreground noses/hands and expanding background clutter.',
    actionChecklist: [
      'Subject sits at a comfortable 1.5–2.5m distance without wide-angle edge stretching',
      'Clean background separation between subject and scenery',
      'Natural relaxed facial and shoulder proportions',
    ],
    practicalExample: {
      beforeNote: 'Shot from 40 cm away on wide 1× lens — foreground stretched and entire busy room sharp.',
      afterNote: 'Photographer steps back 2 paces and taps 2× lens — balanced face proportions and creamy background.',
    },
    practicePrompt:
      'Take a waist-up portrait using your 2× zoom (or stepping back 2 paces) so background details soften naturally.',
  },
  {
    id: 'tap-exposure-control',
    title: 'Tap-to-Focus & Lower Exposure Slider',
    level: 'Beginner',
    durationMin: 3,
    tagline: 'Save golden skies and glowing highlights from turning pure white.',
    concept:
      'Before shooting in bright sunlight or sunset, tap your subject on screen and slide the little sun/brightness slider slightly downward (-0.3 to -0.7 EV). Keeping highlights rich makes colors glow and is easy to brighten later.',
    whyMistakesHappen:
      'Phone auto-exposure brightens dark clothes/ground and completely blows out golden sunset clouds or bright skin highlights into flat white.',
    actionChecklist: [
      'Bright sky or highlights retain visible color and texture (not pure white patches)',
      'Subject stays clearly visible with rich natural contrast',
      'Sharp focus locked directly on subject’s eyes or main focal point',
    ],
    practicalExample: {
      beforeNote: 'Auto-exposure blows out sunset sky to harsh white while subject still looks muddy.',
      afterNote: 'Tap subject and slide exposure slightly down — golden clouds glow warmly with crisp silhouette/detail.',
    },
    practicePrompt:
      'Capture a bright window or sunset scene where you intentionally keep highlights detailed without blown white patches.',
  },
];
