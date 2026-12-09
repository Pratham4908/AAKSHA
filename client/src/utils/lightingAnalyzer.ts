import type { LightingTelemetry } from '../types';

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

/**
 * Pure client-side pixel, 16/32-bin luminance histogram, Kelvin temperature,
 * and dominant 5-color palette analysis on a small canvas (e.g., 160x120)
 * so it runs in <5ms with zero cloud upload and zero API cost.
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
      estimatedKelvin: 5500,
      dominantPalette: ['#3f3f46', '#71717a', '#a1a1aa', '#d4d4d8', '#18181b'],
      histogramBins: Array.from({ length: 16 }, () => 20),
      histogramBins32: Array.from({ length: 32 }, () => 20),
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

  const rawBins16 = new Array<number>(16).fill(0);
  const rawBins32 = new Array<number>(32).fill(0);

  // Fast 4-bit-per-channel color bucket accumulator for dominant palette
  const colorBuckets = new Map<number, { count: number; r: number; g: number; b: number }>();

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

      rawBins16[Math.min(15, Math.max(0, Math.floor(lum / 16)))]++;
      rawBins32[Math.min(31, Math.max(0, Math.floor(lum / 8)))]++;

      lumSum += lum;
      lumSqSum += lum * lum;
      warmthSum += r - b;

      if (lum >= 246) clippedCount++;
      if (lum <= 18) crushedCount++;

      // Quantize RGB into 5-levels per channel (125 buckets) for fast palette extraction
      const qr = Math.floor(r / 52);
      const qg = Math.floor(g / 52);
      const qb = Math.floor(b / 52);
      const key = (qr << 6) | (qg << 3) | qb;
      const bucket = colorBuckets.get(key);
      if (bucket) {
        bucket.count++;
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
      } else {
        colorBuckets.set(key, { count: 1, r, g, b });
      }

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

  const maxBin16 = Math.max(1, ...rawBins16);
  const histogramBins = rawBins16.map((count) => Math.round((count / maxBin16) * 100));

  const maxBin32 = Math.max(1, ...rawBins32);
  const histogramBins32 = rawBins32.map((count) => Math.round((count / maxBin32) * 100));

  const sortedBuckets = Array.from(colorBuckets.values()).sort((a, b) => b.count - a.count);
  const dominantPalette: string[] = [];
  for (const b of sortedBuckets) {
    const hex = `#${toHexByte(b.r / b.count)}${toHexByte(b.g / b.count)}${toHexByte(b.b / b.count)}`;
    if (!dominantPalette.includes(hex)) {
      dominantPalette.push(hex);
    }
    if (dominantPalette.length >= 5) break;
  }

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

  // Map warmthBias (~ -60..+75) into intuitive photography color temperature (8200K cool -> 2900K warm)
  const estimatedKelvin = Math.round(
    Math.max(2800, Math.min(8500, 5600 - warmthBias * 38))
  );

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
    estimatedKelvin,
    dominantPalette: dominantPalette.length ? dominantPalette : ['#52525b'],
    histogramBins,
    histogramBins32,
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

/**
 * Renders a transparent overlay mask highlighting clipped highlights (red/rose)
 * and crushed shadows (cyan) for Analysis Lab visual inspection.
 */
export function buildClippingMaskDataUrl(img: HTMLImageElement): string {
  const w = 320;
  const h = Math.max(180, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';

  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const { data } = frame;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (lum >= 246) {
      data[i] = 244;
      data[i + 1] = 63;
      data[i + 2] = 94;
      data[i + 3] = 185;
    } else if (lum <= 18) {
      data[i] = 34;
      data[i + 1] = 211;
      data[i + 2] = 238;
      data[i + 3] = 175;
    } else {
      data[i + 3] = 0;
    }
  }

  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL('image/png');
}

export interface CompositionEdgeDiagnostics {
  estimatedHorizonTiltDeg: number;
  subjectBalanceCue: string;
  edgeDensityPct: number;
}

/**
 * Estimates near-horizontal contour tilt and edge distribution from pixels alone,
 * supporting non-portrait scenes (landscapes, architecture, streets) in Analysis Lab.
 */
export function analyzeCompositionEdges(imageData: ImageData): CompositionEdgeDiagnostics {
  const { data, width, height } = imageData;
  if (width < 4 || height < 4) {
    return {
      estimatedHorizonTiltDeg: 0,
      subjectBalanceCue: 'Balanced composition across frame.',
      edgeDensityPct: 0,
    };
  }

  const lum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    lum[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
  }

  let leftEnergy = 0;
  let rightEnergy = 0;
  let strongEdges = 0;
  let sin2Sum = 0;
  let cos2Sum = 0;
  let totalPixels = 0;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const gx =
        lum[y * width + (x + 1)] -
        lum[y * width + (x - 1)];
      const gy =
        lum[(y + 1) * width + x] -
        lum[(y - 1) * width + x];
      const mag = Math.hypot(gx, gy);
      totalPixels++;

      if (x < width / 2) leftEnergy += mag;
      else rightEnergy += mag;

      if (mag > 22) {
        strongEdges++;
        // Measure tangent orientation relative to horizontal axis
        if (Math.abs(gy) > Math.abs(gx) * 1.35) {
          const lineAngle = Math.atan2(-gx, gy); // near 0 for horizontal contour
          const deg = (lineAngle * 180) / Math.PI;
          if (Math.abs(deg) <= 15) {
            const rad2 = 2 * lineAngle;
            sin2Sum += mag * Math.sin(rad2);
            cos2Sum += mag * Math.cos(rad2);
          }
        }
      }
    }
  }

  const rawTilt =
    Math.hypot(sin2Sum, cos2Sum) > 1
      ? ((0.5 * Math.atan2(sin2Sum, cos2Sum)) * 180) / Math.PI
      : 0;
  const estimatedHorizonTiltDeg = Number(Math.max(-15, Math.min(15, rawTilt)).toFixed(1));
  const edgeDensityPct = Math.round((strongEdges / Math.max(1, totalPixels)) * 100);

  const energyRatio = (leftEnergy - rightEnergy) / Math.max(1, leftEnergy + rightEnergy);
  let subjectBalanceCue = 'Visual detail is evenly anchored near the center and rule-of-thirds lines.';
  if (energyRatio > 0.22) {
    subjectBalanceCue = 'Visual weight leans left — check right-side negative space or align to left vertical third.';
  } else if (energyRatio < -0.22) {
    subjectBalanceCue = 'Visual weight leans right — leave breathing room toward the left or balance with a foreground anchor.';
  } else if (edgeDensityPct > 42) {
    subjectBalanceCue = 'High micro-contrast detail across borders — step closer or open aperture to isolate your hero subject.';
  }

  return {
    estimatedHorizonTiltDeg,
    subjectBalanceCue,
    edgeDensityPct,
  };
}
