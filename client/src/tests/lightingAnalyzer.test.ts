import { describe, expect, it } from 'vitest';
import { analyzeImagePixels } from '../utils/lightingAnalyzer';

function createSyntheticImageData(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

describe('analyzeImagePixels', () => {
  it('detects low light accurately', () => {
    const img = createSyntheticImageData(40, 30, () => [20, 22, 25]);
    const res = analyzeImagePixels(img);
    expect(res.lightingType).toBe('Low Light');
    expect(res.brightness).toBeLessThan(40);
    expect(res.lightingScore).toBeLessThan(70);
  });

  it('detects strong backlighting when border is bright and center is dark', () => {
    const img = createSyntheticImageData(40, 30, (x, y) => {
      const inCenter = x >= 11 && x <= 28 && y >= 6 && y <= 24;
      return inCenter ? [45, 45, 45] : [235, 235, 235];
    });
    const res = analyzeImagePixels(img);
    expect(res.backlightRisk).toBe('high');
    expect(res.lightingType).toBe('Strong Backlighting');
  });

  it('rates balanced lighting with clean background positively', () => {
    const img = createSyntheticImageData(40, 30, (x, y) => {
      const inCenter = x >= 11 && x <= 28 && y >= 6 && y <= 24;
      // Natural tonal variation (~30 stddev) without harsh clipping or backlighting
      if (inCenter) {
        return y < 15 ? [175, 165, 158] : [115, 108, 102];
      }
      return [135, 138, 140];
    });
    const res = analyzeImagePixels(img);
    expect(res.lightingType).toBe('Balanced Natural');
    expect(res.lightingScore).toBeGreaterThanOrEqual(80);
    expect(res.backgroundClutterScore).toBeGreaterThanOrEqual(85);
    expect(res.histogramBins).toHaveLength(16);
    expect(Math.max(...res.histogramBins)).toBe(100);
  });
});
