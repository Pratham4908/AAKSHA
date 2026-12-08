import test from 'node:test';
import assert from 'node:assert/strict';
import {
  azimuthToCompass,
  classifyLightCondition,
  computeSolarPosition,
  scoreShootingLight,
} from '../src/services/goldenHourService.js';

test('azimuthToCompass maps cardinal and intercardinal bearings accurately', () => {
  assert.equal(azimuthToCompass(0), 'N');
  assert.equal(azimuthToCompass(90), 'E');
  assert.equal(azimuthToCompass(180), 'S');
  assert.equal(azimuthToCompass(270), 'W');
  assert.equal(azimuthToCompass(355), 'N');
  assert.equal(azimuthToCompass(135), 'SE');
});

test('computeSolarPosition returns high positive elevation around solar noon in Delhi', () => {
  // June 21 06:45 UTC (~12:15 IST in New Delhi)
  const noonUtc = new Date('2026-06-21T06:45:00Z');
  const pos = computeSolarPosition(noonUtc, 28.6139, 77.209);
  assert.ok(pos.elevationDeg > 75 && pos.elevationDeg <= 90, `Expected high elevation, got ${pos.elevationDeg}`);
});

test('computeSolarPosition returns negative elevation around midnight in Delhi', () => {
  const midnightUtc = new Date('2026-06-21T18:45:00Z');
  const pos = computeSolarPosition(midnightUtc, 28.6139, 77.209);
  assert.ok(pos.elevationDeg < -20, `Expected negative elevation at night, got ${pos.elevationDeg}`);
});

test('classifyLightCondition and scoreShootingLight distinguish Golden Hour vs Harsh Midday', () => {
  assert.equal(classifyLightCondition(4, 25), 'Golden Hour');
  assert.equal(classifyLightCondition(-3, 20), 'Blue Hour');
  assert.equal(classifyLightCondition(65, 10), 'Harsh Midday');
  assert.equal(classifyLightCondition(65, 70), 'Soft Daylight');

  const goldenScore = scoreShootingLight(4, 30, 5);
  const harshScore = scoreShootingLight(65, 10, 5);
  assert.ok(goldenScore > harshScore, `Golden hour (${goldenScore}) should score higher than harsh midday (${harshScore})`);
});
