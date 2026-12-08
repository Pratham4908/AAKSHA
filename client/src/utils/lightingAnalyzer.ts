import type { LightingTelemetry } from '../types';

/**
 * Pure client-side pixel & 16-bin luminance histogram analysis on a small canvas (e.g., 160x120)
 * so it runs in <4ms per sampled frame with zero cloud upload and zero API cost.
 */
export function analyzeImagePixels(imageData: ImageData): LightingTelemetry {
  const { data, width, height } = imageData;
  const totalPixels = width * height;
  if (totalPixels === 0) {
    return {
      brightness: 128,
      centerBrightness: 128,
      borderBrightness: 128,
      backlightDiff: 0,
      backlightRisk: 'low',
      clippedHighlightsPct: 0,
      crushedShadowsPct: 0,
      contrastSpread: 50,
      warmthBias: 0,
      histogramBins: Array.from({ length: 16 }, () => 20),
      lightingType: 'Balanced Natural',
      backgroundClutterScore: 80,
      lightingScore: 75,
      advice: ['Hold steady and ensure your main subject faces the primary light source.'],
    };
  }

  let lumSum = 0;
  let lumSqSum = 0;
  let centerLumSum = 0;
  let centerCount = 0;
  let borderLumSum = 0;
  let borderCount = 0;
  let clippedCount = 0;
  let crushedCount = 0;
  let warmthSum = 0;
  let borderEdgeEnergy = 0;

  const rawBins = new Array<number>(16).fill(0);

  const xMin = Math.floor(width * 0.28);
  const xMax = Math.floor(width * 0.72);
  const yMin = Math.floor(height * 0.2);
  const yMax = Math.floor(height * 0.8);

  const lums = new Float32Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const pIdx = y * width + x;
      lums[pIdx] = lum;

      const bin = Math.min(15, Math.max(0, Math.floor(lum / 16)));
      rawBins[bin]++;

      lumSum += lum;
      lumSqSum += lum * lum;
      warmthSum += r - b;

      if (lum >= 246) clippedCount++;
      if (lum <= 18) crushedCount++;

      const inCenter = x >= xMin && x <= xMax && y >= yMin && y <= yMax;
      if (inCenter) {
        centerLumSum += lum;
        centerCount++;
      } else {
        borderLumSum += lum;
        borderCount++;
      }
    }
  }

  const maxBin = Math.max(1, ...rawBins);
  const histogramBins = rawBins.map((count) => Math.round((count / maxBin) * 100));

  let borderGradientSamples = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const inCenter = x >= xMin && x <= xMax && y >= yMin && y <= yMax;
      if (inCenter) continue;
      const pIdx = y * width + x;
      const dx = Math.abs(lums[pIdx + 1] - lums[pIdx - 1]);
      const dy = Math.abs(lums[pIdx + width] - lums[pIdx - width]);
      borderEdgeEnergy += dx + dy;
      borderGradientSamples++;
    }
  }

  const brightness = lumSum / totalPixels;
  const variance = Math.max(0, lumSqSum / totalPixels - brightness * brightness);
  const contrastSpread = Math.sqrt(variance);
  const centerBrightness = centerCount > 0 ? centerLumSum / centerCount : brightness;
  const borderBrightness = borderCount > 0 ? borderLumSum / borderCount : brightness;
  const backlightDiff = borderBrightness - centerBrightness;

  const clippedHighlightsPct = (clippedCount / totalPixels) * 100;
  const crushedShadowsPct = (crushedCount / totalPixels) * 100;
  const warmthBias = warmthSum / totalPixels;
  const avgBorderGradient = borderGradientSamples > 0 ? borderEdgeEnergy / borderGradientSamples : 12;

  const backgroundClutterScore = Math.max(
    20,
    Math.min(98, Math.round(108 - avgBorderGradient * 1.45))
  );

  let backlightRisk: LightingTelemetry['backlightRisk'] = 'low';
  if (backlightDiff > 42 || (borderBrightness > 185 && centerBrightness < 120)) {
    backlightRisk = 'high';
  } else if (backlightDiff > 24) {
    backlightRisk = 'medium';
  }

  let lightingType: LightingTelemetry['lightingType'] = 'Balanced Natural';
  const advice: string[] = [];

  if (backlightRisk === 'high') {
    lightingType = 'Strong Backlighting';
    advice.push(
      'Strong light behind subject — turn 45° to 90° so window/sky lights the face instead of silhouettes.'
    );
  } else if (brightness < 65 || crushedShadowsPct > 38) {
    lightingType = 'Low Light';
    advice.push('Scene is dark — step toward a window, warm lamp, or open doorway and hold steady.');
  } else if (clippedHighlightsPct > 16 || (contrastSpread > 74 && brightness > 160)) {
    lightingType = 'Harsh Highlights';
    advice.push('Harsh bright spots detected — move to open shade or lower camera exposure slightly.');
  } else if (contrastSpread > 70) {
    lightingType = 'High Contrast Shadows';
    advice.push('Uneven shadows across frame — angle slightly toward softer diffused ambient light.');
  }

  if (backgroundClutterScore < 48) {
    advice.push('Busy background edges — take one step sideways or zoom slightly to simplify behind the subject.');
  }

  if (advice.length === 0) {
    advice.push('Clean balanced lighting — great conditions for crisp detail and natural skin tones.');
  }

  let lightingScore = 88;
  if (backlightRisk === 'high') lightingScore -= 28;
  else if (backlightRisk === 'medium') lightingScore -= 12;
  if (brightness < 55) lightingScore -= 26;
  else if (brightness < 80) lightingScore -= 12;
  if (clippedHighlightsPct > 18) lightingScore -= 18;
  if (crushedShadowsPct > 40) lightingScore -= 16;
  if (contrastSpread < 10) lightingScore -= 10;

  return {
    brightness: Math.round(brightness),
    centerBrightness: Math.round(centerBrightness),
    borderBrightness: Math.round(borderBrightness),
    backlightDiff: Math.round(backlightDiff),
    backlightRisk,
    clippedHighlightsPct: Number(clippedHighlightsPct.toFixed(1)),
    crushedShadowsPct: Number(crushedShadowsPct.toFixed(1)),
    contrastSpread: Math.round(contrastSpread),
    warmthBias: Math.round(warmthBias),
    histogramBins,
    lightingType,
    backgroundClutterScore,
    lightingScore: Math.max(15, Math.min(98, Math.round(lightingScore))),
    advice,
  };
}

export function extractImageDataFromSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  sampleWidth = 160,
  sampleHeight = 120
): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, sampleWidth, sampleHeight);
  return ctx.getImageData(0, 0, sampleWidth, sampleHeight);
}
