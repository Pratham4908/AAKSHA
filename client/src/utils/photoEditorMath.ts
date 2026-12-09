import type { LightingTelemetry, PhotoAnalysisResult } from '../types';

export type CropAspect = 'original' | '1:1' | '4:5' | '16:9' | '3:2';

export interface EditorAdjustments {
  exposure: number; // -50..+50
  contrast: number; // -50..+50
  highlights: number; // -50..+50
  shadows: number; // -50..+50
  whiteBalance: number; // -50..+50 (negative cool, positive warm)
  saturation: number; // -100..+50
  rotateDeg: 0 | 90 | 180 | 270;
  straightenDeg: number; // -15..+15
  cropRatio: CropAspect;
}

export const DEFAULT_EDITOR_ADJUSTMENTS: EditorAdjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whiteBalance: 0,
  saturation: 0,
  rotateDeg: 0,
  straightenDeg: 0,
  cropRatio: 'original',
};

export interface EditorPreset {
  id: string;
  name: string;
  subtitle: string;
  values: Partial<EditorAdjustments>;
}

export const EDITOR_PRESETS: EditorPreset[] = [
  {
    id: 'original',
    name: 'Original',
    subtitle: 'Neutral sensor baseline',
    values: {
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whiteBalance: 0,
      saturation: 0,
    },
  },
  {
    id: 'golden_warmth',
    name: 'Golden Warmth',
    subtitle: 'Warm skin & lifted shadows',
    values: {
      exposure: 8,
      contrast: 6,
      highlights: -14,
      shadows: 18,
      whiteBalance: 16,
      saturation: 8,
    },
  },
  {
    id: 'crisp_editorial',
    name: 'Crisp Editorial',
    subtitle: 'Clean micro-contrast & punch',
    values: {
      exposure: 4,
      contrast: 18,
      highlights: -10,
      shadows: 10,
      whiteBalance: 2,
      saturation: 10,
    },
  },
  {
    id: 'matte_film',
    name: 'Matte Film',
    subtitle: 'Soft highlights & gentle tone',
    values: {
      exposure: 5,
      contrast: -12,
      highlights: -22,
      shadows: 24,
      whiteBalance: 8,
      saturation: -12,
    },
  },
  {
    id: 'velvet_mono',
    name: 'Velvet Mono',
    subtitle: 'Rich luminance B&W',
    values: {
      exposure: 4,
      contrast: 22,
      highlights: -12,
      shadows: 14,
      whiteBalance: 0,
      saturation: -100,
    },
  },
  {
    id: 'cool_twilight',
    name: 'Cool Twilight',
    subtitle: 'Subtle blue-hour clarity',
    values: {
      exposure: -2,
      contrast: 12,
      highlights: -16,
      shadows: 14,
      whiteBalance: -18,
      saturation: 4,
    },
  },
];

export interface AISuggestionPlan {
  id: string;
  title: string;
  reason: string;
  patch: Partial<EditorAdjustments>;
}

function clamp255(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

function clampRange(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeRotation(deg: number): 0 | 90 | 180 | 270 {
  const m = ((deg % 360) + 360) % 360;
  if (m === 90) return 90;
  if (m === 180) return 180;
  if (m === 270) return 270;
  return 0;
}

/**
 * Pure per-pixel non-destructive color & tone transform.
 */
export function applyEditorAdjustmentsToPixels(
  data: Uint8ClampedArray,
  adj: EditorAdjustments,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);

  const exposureFactor = Math.pow(2, adj.exposure / 38);
  const contrastFactor = Math.pow((100 + adj.contrast * 0.9) / 100, 2);
  const highlightShift = adj.highlights / 100;
  const shadowShift = adj.shadows / 100;
  const wbWarm = adj.whiteBalance / 100; // + warm, - cool
  const satFactor = clampRange(1 + adj.saturation / 100, 0, 1.8);

  const redGain = 1 + wbWarm * 0.18;
  const blueGain = 1 - wbWarm * 0.18;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * exposureFactor * redGain;
    let g = data[i + 1] * exposureFactor;
    let b = data[i + 2] * exposureFactor * blueGain;

    const luma = clampRange((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);

    // Shadow lifting / deepening weighted toward darker tones
    if (shadowShift !== 0) {
      const shadowWeight = Math.pow(1 - luma, 1.7);
      const lift = shadowShift * shadowWeight * 78;
      r += lift;
      g += lift;
      b += lift;
    }

    // Highlight recovery / boost weighted toward brighter tones
    if (highlightShift !== 0) {
      const hiWeight = Math.pow(luma, 1.7);
      const shift = highlightShift * hiWeight * 72;
      r += shift;
      g += shift;
      b += shift;
    }

    // Midtone-centered contrast
    if (adj.contrast !== 0) {
      r = (r - 128) * contrastFactor + 128;
      g = (g - 128) * contrastFactor + 128;
      b = (b - 128) * contrastFactor + 128;
    }

    // Saturation blend around Rec.601 luminance
    if (adj.saturation !== 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    out[i] = clamp255(Math.round(r));
    out[i + 1] = clamp255(Math.round(g));
    out[i + 2] = clamp255(Math.round(b));
    out[i + 3] = data[i + 3];
  }

  return out;
}

export function getAspectNumericRatio(aspect: CropAspect, naturalRatio: number): number {
  switch (aspect) {
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case '16:9':
      return 16 / 9;
    case '3:2':
      return 3 / 2;
    default:
      return naturalRatio;
  }
}

/**
 * Renders original image + geometry (rotate/straighten/crop) + color/tone adjustments into a fresh canvas.
 */
export function renderEditedPhotoToCanvas(
  img: HTMLImageElement,
  adj: EditorAdjustments,
  maxEdge = 1600,
): HTMLCanvasElement {
  const rot90 = adj.rotateDeg === 90 || adj.rotateDeg === 270;
  const baseW = rot90 ? img.naturalHeight : img.naturalWidth;
  const baseH = rot90 ? img.naturalWidth : img.naturalHeight;

  const targetRatio = getAspectNumericRatio(adj.cropRatio, baseW / Math.max(1, baseH));
  let outW = baseW;
  let outH = baseH;

  if (baseW / Math.max(1, baseH) > targetRatio) {
    outW = Math.round(baseH * targetRatio);
  } else {
    outH = Math.round(baseW / targetRatio);
  }

  const longest = Math.max(outW, outH);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const finalW = Math.max(1, Math.round(outW * scale));
  const finalH = Math.max(1, Math.round(outH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = finalW;
  canvas.height = finalH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  const totalRad = ((adj.rotateDeg + adj.straightenDeg) * Math.PI) / 180;
  // Auto-zoom slightly during straighten so rotated edges don't leave dark corners
  const radAbs = Math.abs((adj.straightenDeg * Math.PI) / 180);
  const straightenZoom =
    radAbs > 0.001
      ? Math.cos(radAbs) + (Math.max(finalW, finalH) / Math.min(finalW, finalH)) * Math.sin(radAbs)
      : 1;

  ctx.save();
  ctx.translate(finalW / 2, finalH / 2);
  ctx.rotate(totalRad);
  ctx.scale(scale * straightenZoom, scale * straightenZoom);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  const hasColorWork =
    adj.exposure !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.whiteBalance !== 0 ||
    adj.saturation !== 0;

  if (hasColorWork) {
    const frame = ctx.getImageData(0, 0, finalW, finalH);
    const updated = applyEditorAdjustmentsToPixels(frame.data, adj);
    frame.data.set(updated);
    ctx.putImageData(frame, 0, 0);
  }

  return canvas;
}

/**
 * Generates transparent, grounded adjustment suggestions from real measured pixel telemetry
 * and optional Gemini photo coaching analysis.
 */
export function deriveAISuggestions(
  telemetry: LightingTelemetry | null,
  analysis?: PhotoAnalysisResult | null,
): AISuggestionPlan[] {
  if (!telemetry) return [];
  const plans: AISuggestionPlan[] = [];

  if (telemetry.backlightRisk === 'high' || telemetry.crushedShadowsPct > 16 || telemetry.brightness < 86) {
    const expBoost = telemetry.brightness < 82 ? 14 : 6;
    const shadowBoost = Math.min(34, Math.max(16, Math.round(telemetry.crushedShadowsPct * 1.4)));
    plans.push({
      id: 'shadow_recovery',
      title: 'Lift Underexposed Subject & Shadows',
      reason: `Measured brightness is ${telemetry.brightness}/255 with ${telemetry.crushedShadowsPct}% deep shadows${
        telemetry.backlightRisk === 'high' ? ' and strong backlighting' : ''
      }. Lifting shadows reveals midtone detail without clipping skies.`,
      patch: {
        exposure: expBoost,
        shadows: shadowBoost,
        highlights: -10,
      },
    });
  }

  if (telemetry.clippedHighlightsPct > 7) {
    plans.push({
      id: 'highlight_protect',
      title: 'Recover Bright Highlights',
      reason: `${telemetry.clippedHighlightsPct}% of pixels are near pure white clipping. Pulling highlights back preserves skin and sky texture.`,
      patch: {
        highlights: -26,
        exposure: -4,
        contrast: 4,
      },
    });
  }

  if (telemetry.contrastSpread < 38) {
    plans.push({
      id: 'contrast_clarity',
      title: 'Add Tonal Separation',
      reason: `Measured tonal spread is flat (${telemetry.contrastSpread}). Gentle midtone contrast adds dimensional depth.`,
      patch: {
        contrast: 16,
        highlights: -6,
        shadows: 8,
      },
    });
  }

  if (Math.abs(telemetry.warmthBias) > 12) {
    const neutralize = clampRange(Math.round(-telemetry.warmthBias * 0.45), -24, 24);
    plans.push({
      id: 'wb_balance',
      title: telemetry.warmthBias > 0 ? 'Neutralize Excess Warm Cast' : 'Warm Up Cool Cast',
      reason: `Estimated white balance is ~${telemetry.estimatedKelvin}K (bias ${
        telemetry.warmthBias > 0 ? '+' : ''
      }${telemetry.warmthBias}). Shifting white balance keeps skin tones natural.`,
      patch: {
        whiteBalance: neutralize,
      },
    });
  }

  if (analysis?.lighting) {
    const cond = analysis.lighting.condition;
    if (cond === 'backlit' && !plans.some((p) => p.id === 'shadow_recovery')) {
      plans.push({
        id: 'gemini_backlit',
        title: 'AI Backlight Balance',
        reason: analysis.lighting.summary || 'Gemini detected a backlit subject; soften highlights and open midtone shadows.',
        patch: {
          shadows: 24,
          highlights: -18,
          exposure: 6,
        },
      });
    } else if (cond === 'flat' && !plans.some((p) => p.id === 'contrast_clarity')) {
      plans.push({
        id: 'gemini_flat',
        title: 'AI Flat-Light Lift',
        reason: analysis.lighting.summary || 'Gemini noted flat lighting; subtle contrast and warmth create separation.',
        patch: {
          contrast: 14,
          whiteBalance: 6,
          saturation: 6,
        },
      });
    }
  }

  if (plans.length === 0) {
    plans.push({
      id: 'gentle_polish',
      title: 'Gentle Darkroom Polish',
      reason: `Your exposure (${telemetry.brightness}/255, ${telemetry.estimatedKelvin}K) is already well balanced. This subtle touch refines highlight roll-off.`,
      patch: {
        contrast: 6,
        highlights: -8,
        shadows: 8,
      },
    });
  }

  return plans;
}
