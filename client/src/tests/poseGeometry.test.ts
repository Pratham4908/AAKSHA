import { describe, expect, it } from 'vitest';
import { evaluatePoseGeometry, type NormalizedLandmark } from '../utils/poseGeometry';
import { POSE_TEMPLATES } from '../utils/poseLibrary';

function makePersonLandmarks(opts: {
  headY: number;
  shoulderY: number;
  shoulderTilt?: number;
  hipY?: number;
  kneeY?: number;
  ankleY?: number;
  centerX?: number;
}): NormalizedLandmark[] {
  const lms: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0,
  }));

  const cx = opts.centerX ?? 0.5;
  const tilt = opts.shoulderTilt ?? 0;

  lms[0] = { x: cx, y: opts.headY, visibility: 0.95 }; // nose
  lms[2] = { x: cx - 0.02, y: opts.headY - 0.015, visibility: 0.95 };
  lms[5] = { x: cx + 0.02, y: opts.headY - 0.015, visibility: 0.95 };
  lms[11] = { x: cx - 0.1, y: opts.shoulderY, visibility: 0.95 };
  lms[12] = { x: cx + 0.1, y: opts.shoulderY + tilt, visibility: 0.95 };

  if (opts.hipY !== undefined) {
    lms[23] = { x: cx - 0.08, y: opts.hipY, visibility: 0.9 };
    lms[24] = { x: cx + 0.08, y: opts.hipY, visibility: 0.9 };
  }
  if (opts.kneeY !== undefined) {
    lms[25] = { x: cx - 0.08, y: opts.kneeY, visibility: 0.9 };
    lms[26] = { x: cx + 0.08, y: opts.kneeY, visibility: 0.9 };
  }
  if (opts.ankleY !== undefined) {
    lms[27] = { x: cx - 0.08, y: opts.ankleY, visibility: 0.9 };
    lms[28] = { x: cx + 0.08, y: opts.ankleY, visibility: 0.9 };
  }

  return lms;
}

describe('evaluatePoseGeometry', () => {
  it('detects no_subject cleanly when poses array is empty', () => {
    const res = evaluatePoseGeometry([]);
    expect(res.peopleCount).toBe(0);
    expect(res.cropLevel).toBe('no_subject');
    expect(res.readyToShoot).toBe(false);
  });

  it('flags tight headroom and asks to raise camera', () => {
    const lms = makePersonLandmarks({ headY: 0.03, shoulderY: 0.25, hipY: 0.65 });
    const res = evaluatePoseGeometry([lms]);
    expect(res.headroomPct).toBeLessThan(6);
    expect(res.angleCue).toBe('raise_camera');
    expect(res.liveCues.some((c) => /tight above the head/i.test(c))).toBe(true);
  });

  it('approves balanced half-body portrait framing', () => {
    const portraitPose = POSE_TEMPLATES.find((p) => p.id === 'portrait-window-turn');
    const lms = makePersonLandmarks({
      headY: 0.21,
      shoulderY: 0.36,
      shoulderTilt: 0.015,
      hipY: 0.72,
      centerX: 0.5,
    });
    const res = evaluatePoseGeometry([lms], portraitPose);
    expect(res.cropLevel).toBe('half_body');
    expect(res.readyToShoot).toBe(true);
    expect(res.framingScore).toBeGreaterThanOrEqual(82);
  });

  it('guides user to step back for full_body pose when ankles are missing', () => {
    const fullBodyPose = POSE_TEMPLATES.find((p) => p.id === 'fullbody-stride');
    const lms = makePersonLandmarks({ headY: 0.2, shoulderY: 0.35, hipY: 0.75 });
    const res = evaluatePoseGeometry([lms], fullBodyPose);
    expect(res.distanceCue).toBe('step_back');
    expect(res.liveCues.some((c) => /full-body/i.test(c))).toBe(true);
  });

  it('supports multi-person Group Mode detection', () => {
    const p1 = makePersonLandmarks({ headY: 0.25, shoulderY: 0.4, hipY: 0.75, centerX: 0.32 });
    const p2 = makePersonLandmarks({ headY: 0.25, shoulderY: 0.4, hipY: 0.75, centerX: 0.5 });
    const p3 = makePersonLandmarks({ headY: 0.25, shoulderY: 0.4, hipY: 0.75, centerX: 0.68 });
    const res = evaluatePoseGeometry([p1, p2, p3]);
    expect(res.peopleCount).toBe(3);
    expect(res.liveCues.some((c) => /stagger heights/i.test(c))).toBe(true);
  });
});
