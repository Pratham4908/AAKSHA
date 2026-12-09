/**
 * Procedural sample photography scenes rendered on HTML5 Canvas as real JPEG data URLs
 * so Showcase cards, AI Analysis Lab, Enhancer, Best Shot Picker, and Before/After
 * measure live pixel telemetry rather than showing static fake numbers.
 */
import {
  analyzeCompositionEdges,
  analyzeImagePixels,
  extractImageDataFromSource,
  type CompositionEdgeDiagnostics,
} from './lightingAnalyzer';
import type { LightingTelemetry } from '../types';

export type SampleSceneId =
  | 'backlit_before'
  | 'window_after'
  | 'golden_park_portrait'
  | 'cluttered_street_take';

export interface CuratedShowcaseSample {
  id: SampleSceneId;
  title: string;
  category: 'Portrait' | 'Street' | 'Landscape' | 'Lighting Study';
  exif: string;
  sampleScore: number;
  note: string;
  scoreBreakdown: {
    light: string;
    framing: string;
    backdrop: string;
  };
}

export const CURATED_SHOWCASE_SAMPLES: CuratedShowcaseSample[] = [
  {
    id: 'golden_park_portrait',
    title: 'Golden Hour Park Bokeh',
    category: 'Portrait',
    exif: 'f/1.8 · 50mm · 1/400s · ISO 100',
    sampleScore: 91,
    note: 'Clean left-third subject balance, warm sky rim glow, and 12% headroom.',
    scoreBreakdown: {
      light: 'Warm side-rim separation without clipped skin highlights',
      framing: 'Eyes sit cleanly near upper-third intersection (12% headroom)',
      backdrop: 'Soft bokeh spheres eliminate foliage distraction',
    },
  },
  {
    id: 'window_after',
    title: '45° Soft Window Studio',
    category: 'Lighting Study',
    exif: 'f/2.0 · 35mm · 1/160s · ISO 200',
    sampleScore: 88,
    note: 'Side-lit facial depth with clean wall backdrop after turning 45° away from glare.',
    scoreBreakdown: {
      light: 'Graduated window wrap models natural shadow roll-off',
      framing: 'Balanced 3/4 placement leaves breathing space on look side',
      backdrop: 'Clean tonal gradient wall removes window blind clutter',
    },
  },
  {
    id: 'backlit_before',
    title: 'Backlit Window Silhouette',
    category: 'Lighting Study',
    exif: 'f/2.2 · 26mm · 1/640s · ISO 125',
    sampleScore: 54,
    note: 'Bright window behind subject pulls exposure down and flattens foreground detail.',
    scoreBreakdown: {
      light: 'Strong backlighting crushes subject midtones below ideal exposure',
      framing: 'Level shoulder line, slightly centered composition',
      backdrop: 'High-key window slats pull viewer eye away from subject',
    },
  },
  {
    id: 'cluttered_street_take',
    title: 'Distracting Pole & Signage',
    category: 'Street',
    exif: 'f/2.8 · 24mm · 1/500s · ISO 100',
    sampleScore: 59,
    note: 'Center placement aligns directly in front of dark pole and bright street sign.',
    scoreBreakdown: {
      light: 'Even daylight balance across face and clothing',
      framing: 'Static center crop places pole vertically behind head',
      backdrop: 'High-contrast signboard near upper corner adds edge distraction',
    },
  },
];

function buildSampleCanvas(sceneId: SampleSceneId): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (sceneId === 'backlit_before') {
    ctx.fillStyle = '#1b1b22';
    ctx.fillRect(0, 0, 720, 540);

    const winGrad = ctx.createLinearGradient(170, 30, 550, 390);
    winGrad.addColorStop(0, '#ffffff');
    winGrad.addColorStop(1, '#dbeafe');
    ctx.fillStyle = winGrad;
    ctx.fillRect(190, 20, 340, 340);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    for (let y = 50; y < 340; y += 28) {
      ctx.beginPath();
      ctx.moveTo(190, y);
      ctx.lineTo(530, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#272429';
    ctx.beginPath();
    ctx.ellipse(360, 128, 56, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(235, 540);
    ctx.quadraticCurveTo(255, 240, 360, 232);
    ctx.quadraticCurveTo(465, 240, 485, 540);
    ctx.closePath();
    ctx.fill();
    return canvas;
  }

  if (sceneId === 'window_after') {
    const bg = ctx.createLinearGradient(0, 0, 720, 540);
    bg.addColorStop(0, '#473e37');
    bg.addColorStop(1, '#26211e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 720, 540);

    const keyGlow = ctx.createRadialGradient(110, 190, 20, 230, 220, 380);
    keyGlow.addColorStop(0, 'rgba(253, 224, 171, 0.35)');
    keyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyGlow;
    ctx.fillRect(0, 0, 720, 540);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(52, 85, 110, 145);

    const faceGrad = ctx.createLinearGradient(420, 140, 520, 220);
    faceGrad.addColorStop(0, '#f3c6a5');
    faceGrad.addColorStop(1, '#c99372');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(468, 154, 48, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    const coatGrad = ctx.createLinearGradient(350, 260, 570, 520);
    coatGrad.addColorStop(0, '#d97706');
    coatGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(335, 540);
    ctx.quadraticCurveTo(360, 252, 468, 242);
    ctx.quadraticCurveTo(575, 252, 605, 540);
    ctx.closePath();
    ctx.fill();
    return canvas;
  }

  if (sceneId === 'golden_park_portrait') {
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#fb923c');
    sky.addColorStop(0.6, '#fde68a');
    sky.addColorStop(1, '#84cc16');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 720, 540);

    const bokeh = [
      [120, 140, 44, 'rgba(255,247,205,0.35)'],
      [580, 110, 58, 'rgba(254,215,170,0.4)'],
      [620, 280, 38, 'rgba(217,249,157,0.3)'],
      [90, 340, 52, 'rgba(134,239,172,0.28)'],
    ] as const;
    for (const [x, y, r, color] of bokeh) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const lawn = ctx.createLinearGradient(0, 300, 0, 540);
    lawn.addColorStop(0, '#3f6212');
    lawn.addColorStop(1, '#1a2e05');
    ctx.fillStyle = lawn;
    ctx.fillRect(0, 300, 720, 240);

    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(255, 165, 48, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(135, 540);
    ctx.quadraticCurveTo(160, 255, 255, 248);
    ctx.quadraticCurveTo(350, 255, 378, 540);
    ctx.closePath();
    ctx.fill();
    return canvas;
  }

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 720, 540);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 720, 180);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(352, 0, 16, 420);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(322, 32, 76, 36);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(540, 140, 140, 220);

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(360, 220, 44, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(255, 540);
  ctx.quadraticCurveTo(270, 300, 360, 294);
  ctx.quadraticCurveTo(450, 300, 465, 540);
  ctx.closePath();
  ctx.fill();
  return canvas;
}

export function generateSampleSceneDataUrl(sceneId: SampleSceneId): string {
  const canvas = buildSampleCanvas(sceneId);
  return canvas ? canvas.toDataURL('image/jpeg', 0.88) : '';
}

export interface MeasuredSampleScene {
  dataUrl: string;
  telemetry: LightingTelemetry | null;
  edges: CompositionEdgeDiagnostics | null;
}

/**
 * Generates a curated scene canvas and immediately extracts real on-device pixel
 * and composition-edge diagnostics matching Analysis Lab.
 */
export function generateMeasuredSampleScene(sceneId: SampleSceneId): MeasuredSampleScene {
  const canvas = buildSampleCanvas(sceneId);
  if (!canvas) {
    return { dataUrl: '', telemetry: null, edges: null };
  }
  const px = extractImageDataFromSource(canvas, 160, 120);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    telemetry: px ? analyzeImagePixels(px) : null,
    edges: px ? analyzeCompositionEdges(px) : null,
  };
}
