import { describe, expect, it } from 'vitest';
import { analyzeImagePixels } from '../utils/lightingAnalyzer';
import {
  DEFAULT_EDITOR_ADJUSTMENTS,
  applyEditorAdjustmentsToPixels,
  deriveAISuggestions,
  normalizeRotation,
} from '../utils/photoEditorMath';

describe('photoEditorMath', () => {
  it('preserves input pixels when adjustments are neutral defaults', () => {
    const src = new Uint8ClampedArray([100, 140, 180, 255, 40, 60, 80, 255]);
    const out = applyEditorAdjustmentsToPixels(src, DEFAULT_EDITOR_ADJUSTMENTS);
    expect(Array.from(out)).toEqual(Array.from(src));
  });

  it('converts color pixels cleanly to monochrome when saturation is -100', () => {
    const src = new Uint8ClampedArray([200, 80, 40, 255]);
    const out = applyEditorAdjustmentsToPixels(src, {
      ...DEFAULT_EDITOR_ADJUSTMENTS,
      saturation: -100,
    });
    expect(out[0]).toBe(out[1]);
    expect(out[1]).toBe(out[2]);
    expect(out[3]).toBe(255);
  });

  it('normalizes 90-degree rotation increments correctly', () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(-90)).toBe(270);
  });

  it('derives shadow recovery suggestions for dark telemetry without fabricating counts', () => {
    const data = new Uint8ClampedArray(40 * 30 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 28;
      data[i + 1] = 30;
      data[i + 2] = 34;
      data[i + 3] = 255;
    }
    const telemetry = analyzeImagePixels({ data, width: 40, height: 30, colorSpace: 'srgb' } as ImageData);
    const suggestions = deriveAISuggestions(telemetry);
    expect(suggestions.some((s) => s.id === 'shadow_recovery')).toBe(true);
    expect(suggestions[0].patch.shadows).toBeGreaterThan(0);
  });
});
