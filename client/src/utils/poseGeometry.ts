import type { PoseGeometryTelemetry } from '../types';
import type { PoseTemplate } from './poseLibrary';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

function isVisible(lm: NormalizedLandmark | undefined, minVis = 0.4): lm is NormalizedLandmark {
  if (!lm) return false;
  if (typeof lm.visibility === 'number' && lm.visibility < minVis) return false;
  return lm.x >= -0.05 && lm.x <= 1.05 && lm.y >= -0.05 && lm.y <= 1.05;
}

/**
 * Evaluates live MediaPipe Pose landmarks (up to N people) for framing, headroom,
 * rule-of-thirds placement, awkward joint crops, tilt, distance, and match to target PoseTemplate.
 */
export function evaluatePoseGeometry(
  poses: NormalizedLandmark[][],
  activePose?: PoseTemplate
): PoseGeometryTelemetry {
  if (!poses || poses.length === 0) {
    return {
      peopleCount: 0,
      cropLevel: 'no_subject',
      headroomPct: 0,
      ruleOfThirdsOffset: 0.5,
      horizonTiltDeg: 0,
      subjectCenterX: 0.5,
      subjectCenterY: 0.5,
      poseMatchScore: 0,
      framingScore: 55,
      distanceCue: 'center_subject',
      angleCue: 'eye_level',
      liveCues: ['No person detected yet — step into the viewfinder or point at your scene.'],
      readyToShoot: false,
    };
  }

  const peopleCount = poses.length;

  // Compute aggregate bounding box across all detected people (supports single & group mode!)
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  let topHeadY = 1;
  let shoulderTiltSum = 0;
  let shoulderTiltCount = 0;
  let hasAnkles = false;
  let hasKnees = false;
  let hasHips = false;
  let hasShoulders = false;
  let feetCroppedNearEdge = false;
  let kneesCroppedNearEdge = false;

  for (const lms of poses) {
    const nose = lms[0];
    const leftEye = lms[2];
    const rightEye = lms[5];
    const lShoulder = lms[11];
    const rShoulder = lms[12];
    const lHip = lms[23];
    const rHip = lms[24];
    const lKnee = lms[25];
    const rKnee = lms[26];
    const lAnkle = lms[27];
    const rAnkle = lms[28];

    // Estimate top of hair/head slightly above nose/eyes (~0.065 of frame or proportional to eye-shoulder distance)
    const eyeY = isVisible(leftEye) && isVisible(rightEye)
      ? (leftEye.y + rightEye.y) / 2
      : isVisible(nose)
        ? nose.y
        : undefined;

    if (eyeY !== undefined) {
      const shoulderY =
        isVisible(lShoulder) && isVisible(rShoulder)
          ? (lShoulder.y + rShoulder.y) / 2
          : eyeY + 0.14;
      const headHeightEst = Math.max(0.04, (shoulderY - eyeY) * 0.55);
      const crownY = Math.max(0, eyeY - headHeightEst);
      topHeadY = Math.min(topHeadY, crownY);
    }

    if (isVisible(lShoulder) && isVisible(rShoulder)) {
      hasShoulders = true;
      const dx = rShoulder.x - lShoulder.x;
      const dy = rShoulder.y - lShoulder.y;
      if (Math.abs(dx) > 0.02) {
        const tilt = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
        shoulderTiltSum += tilt;
        shoulderTiltCount++;
      }
    }

    if (isVisible(lHip) || isVisible(rHip)) hasHips = true;
    if (isVisible(lKnee) || isVisible(rKnee)) {
      hasKnees = true;
      const kneeY = Math.max(lKnee?.y ?? 0, rKnee?.y ?? 0);
      if (kneeY > 0.94 && !isVisible(lAnkle) && !isVisible(rAnkle)) {
        kneesCroppedNearEdge = true;
      }
    }
    if (isVisible(lAnkle) || isVisible(rAnkle)) {
      hasAnkles = true;
      const ankleY = Math.max(lAnkle?.y ?? 0, rAnkle?.y ?? 0);
      if (ankleY > 0.96) {
        feetCroppedNearEdge = true;
      }
    }

    for (const lm of lms) {
      if (isVisible(lm, 0.35)) {
        minX = Math.min(minX, lm.x);
        maxX = Math.max(maxX, lm.x);
        minY = Math.min(minY, lm.y);
        maxY = Math.max(maxY, lm.y);
      }
    }
  }

  const headroomPct = Math.max(0, Math.min(80, Math.round(topHeadY * 100)));
  const subjectCenterX = Number(((minX + maxX) / 2).toFixed(3));
  const subjectCenterY = Number(((minY + maxY) / 2).toFixed(3));
  const spanWidth = maxX - minX;
  const horizonTiltDeg =
    shoulderTiltCount > 0 ? Number((shoulderTiltSum / shoulderTiltCount).toFixed(1)) : 0;

  let cropLevel: PoseGeometryTelemetry['cropLevel'] = 'close_up';
  if (hasAnkles) cropLevel = 'full_body';
  else if (hasKnees) cropLevel = 'three_quarter';
  else if (hasHips) cropLevel = 'half_body';
  else if (hasShoulders) cropLevel = 'close_up';

  // Rule of thirds alignment: closeness to 0.33, 0.50 (for centered portrait/group), or 0.67
  const xTargets = [0.333, 0.5, 0.667];
  const minThirdDist = Math.min(...xTargets.map((t) => Math.abs(subjectCenterX - t)));
  const ruleOfThirdsOffset = Number(Math.min(1, minThirdDist * 3).toFixed(2));

  const liveCues: string[] = [];
  let framingScore = 92;
  let distanceCue: PoseGeometryTelemetry['distanceCue'] = 'perfect';
  let angleCue: PoseGeometryTelemetry['angleCue'] = 'eye_level';

  const [minHead, maxHead] = activePose?.targetHeadroomPct ?? [6, 18];

  // Headroom guidance
  if (headroomPct < Math.max(3, minHead - 2)) {
    framingScore -= 18;
    angleCue = 'raise_camera';
    liveCues.push('Too tight above the head — raise camera slightly or tilt gently up.');
  } else if (headroomPct > maxHead + 8) {
    framingScore -= 16;
    angleCue = 'lower_camera';
    liveCues.push('Extra empty space above head — tilt camera down or step closer.');
  }

  // Edge & crop safety
  if (minX < 0.04 || maxX > 0.96) {
    framingScore -= 15;
    distanceCue = 'step_back';
    liveCues.push(
      peopleCount > 1
        ? 'Group edges are tight — take half a step back or ask outer people to step slightly inward.'
        : 'Subject near frame edge — recenter slightly or step back.'
    );
  }

  if (feetCroppedNearEdge) {
    framingScore -= 12;
    distanceCue = 'step_back';
    liveCues.push('Feet sit right on bottom edge — step back 1 step to keep full shoes inside frame.');
  } else if (kneesCroppedNearEdge) {
    framingScore -= 10;
    liveCues.push('Avoid cropping right at the knee joint — step back for full body or step slightly closer to mid-thigh.');
  }

  // Distance vs requested pose category
  if (activePose?.idealCrop === 'full_body' && cropLevel !== 'full_body') {
    framingScore -= 16;
    distanceCue = 'step_back';
    liveCues.push('Step back 2–3 steps so head-to-toe fits cleanly for full-body framing.');
  } else if (activePose?.idealCrop === 'close_up' && cropLevel === 'full_body') {
    framingScore -= 12;
    distanceCue = 'step_closer';
    liveCues.push('Move closer to chest/shoulders height for an intimate portrait/selfie frame.');
  } else if (spanWidth < 0.16 && peopleCount === 1) {
    framingScore -= 12;
    distanceCue = 'step_closer';
    liveCues.push('Subject appears quite small — take a step closer to fill the frame nicely.');
  }

  // Group formation spacing check
  if (peopleCount >= 2) {
    const headHeights = poses
      .map((lms) => lms[0]?.y)
      .filter((y): y is number => typeof y === 'number');
    const maxHeadDelta =
      headHeights.length >= 2 ? Math.max(...headHeights) - Math.min(...headHeights) : 0;
    if (peopleCount >= 3 && maxHeadDelta < 0.025) {
      liveCues.push('Group tip: stagger heights slightly (triangle levels) instead of one flat line.');
    }
  }

  // Subtle shoulder/camera tilt check
  if (Math.abs(horizonTiltDeg) > 14) {
    framingScore -= 8;
    angleCue = 'level_tilt';
    liveCues.push('Keep shoulders relaxed and camera level (noticeable tilt detected).');
  }

  // Pose match score calculation
  let poseMatchScore = 76;
  if (activePose) {
    const cropMatch =
      activePose.idealCrop === cropLevel ||
      (activePose.idealCrop === 'half_body' && cropLevel === 'three_quarter');
    if (cropMatch) poseMatchScore += 12;
    else poseMatchScore -= 14;

    const headInBand = headroomPct >= minHead && headroomPct <= maxHead;
    if (headInBand) poseMatchScore += 8;
    else poseMatchScore -= 10;

    // Slight natural angle (3-12 deg) scores higher than rigid 0 deg or extreme tilt
    const absTilt = Math.abs(horizonTiltDeg);
    if (absTilt >= 2 && absTilt <= 11) poseMatchScore += 6;
    else if (absTilt > 16) poseMatchScore -= 10;
  }

  framingScore = Math.max(20, Math.min(99, Math.round(framingScore)));
  poseMatchScore = Math.max(25, Math.min(99, Math.round(poseMatchScore)));

  if (liveCues.length === 0) {
    liveCues.push('Great headroom, framing, and relaxed alignment — hold steady and capture!');
  }

  const readyToShoot = framingScore >= 82 && liveCues.length === 1 && distanceCue === 'perfect';

  return {
    peopleCount,
    cropLevel,
    headroomPct,
    ruleOfThirdsOffset,
    horizonTiltDeg,
    subjectCenterX,
    subjectCenterY,
    poseMatchScore,
    framingScore,
    distanceCue,
    angleCue,
    liveCues,
    readyToShoot,
  };
}
