import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark } from '../utils/poseGeometry';

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const CDN_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';

let videoLandmarkerPromise: Promise<PoseLandmarker> | null = null;
let imageLandmarkerPromise: Promise<PoseLandmarker> | null = null;

async function resolveVisionFileset() {
  try {
    // Prefer local copied WASM assets in /wasm for zero-CDN-latency startup
    const probe = await fetch('/wasm/vision_wasm_internal.wasm', { method: 'HEAD' });
    if (probe.ok) {
      return await FilesetResolver.forVisionTasks('/wasm');
    }
  } catch {
    // Fall back to CDN below
  }
  return await FilesetResolver.forVisionTasks(CDN_WASM_URL);
}

async function createLandmarker(runningMode: 'VIDEO' | 'IMAGE'): Promise<PoseLandmarker> {
  const vision = await resolveVisionFileset();
  const base = {
    modelAssetPath: POSE_MODEL_URL,
  };

  try {
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { ...base, delegate: 'GPU' },
      runningMode,
      numPoses: 5,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch {
    // Graceful CPU fallback when WebGL GPU delegate isn't available
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { ...base, delegate: 'CPU' },
      runningMode,
      numPoses: 5,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }
}

export function getVideoPoseLandmarker(): Promise<PoseLandmarker> {
  if (!videoLandmarkerPromise) {
    videoLandmarkerPromise = createLandmarker('VIDEO').catch((err) => {
      videoLandmarkerPromise = null;
      throw err;
    });
  }
  return videoLandmarkerPromise;
}

export function getImagePoseLandmarker(): Promise<PoseLandmarker> {
  if (!imageLandmarkerPromise) {
    imageLandmarkerPromise = createLandmarker('IMAGE').catch((err) => {
      imageLandmarkerPromise = null;
      throw err;
    });
  }
  return imageLandmarkerPromise;
}

export async function detectPoseOnImageElement(
  img: HTMLImageElement
): Promise<NormalizedLandmark[][]> {
  const landmarker = await getImagePoseLandmarker();
  const res = landmarker.detect(img);
  return res.landmarks || [];
}

/**
 * Draws clean minimal skeletal guides over the live camera canvas.
 */
export function drawPoseSkeletons(
  canvas: HTMLCanvasElement,
  poses: NormalizedLandmark[][],
  readyToShoot: boolean,
  mirror = false
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!poses || poses.length === 0) return;

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  const lineColor = readyToShoot ? 'rgba(52, 211, 153, 0.78)' : 'rgba(251, 191, 36, 0.72)';
  const jointColor = readyToShoot ? '#34d399' : '#fbbf24';

  const connections = PoseLandmarker.POSE_CONNECTIONS;
  for (const landmarks of poses) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';

    for (const conn of connections) {
      const a = landmarks[conn.start];
      const b = landmarks[conn.end];
      if (!a || !b) continue;
      if ((a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;

      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }

    // Highlight key posture landmarks (nose, shoulders, elbows, wrists, hips)
    const keyIndices = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
    ctx.fillStyle = jointColor;
    for (const idx of keyIndices) {
      const lm = landmarks[idx];
      if (!lm || (lm.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.arc(lm.x * w, lm.y * h, idx === 0 ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
