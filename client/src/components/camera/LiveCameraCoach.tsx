import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Camera,
  CameraOff,
  Download,
  FlipHorizontal2,
  Grid3X3,
  Mic,
  MicOff,
  Sparkles,
  Timer,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { drawPoseSkeletons, getVideoPoseLandmarker } from '../../services/mediapipeService';
import { saveCloudSession } from '../../services/firestoreService';
import type {
  CompositionGridMode,
  LightingTelemetry,
  LiveHintResult,
  PoseGeometryTelemetry,
} from '../../types';
import { captureVideoFrameDataUrl, createSmallThumbnail } from '../../utils/imageHelpers';
import { analyzeImagePixels, extractImageDataFromSource } from '../../utils/lightingAnalyzer';
import { saveLocalSession } from '../../utils/localHistory';
import { evaluatePoseGeometry } from '../../utils/poseGeometry';
import { POSE_TEMPLATES, type PoseTemplate } from '../../utils/poseLibrary';
import {
  isVoiceRecognitionSupported,
  speechCoach,
  startVoiceCommandListener,
} from '../../utils/speechCoach';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { ScoreRing } from '../common/ScoreRing';
import { ViewfinderOverlays } from './ViewfinderOverlays';

interface LiveCameraCoachProps {
  selectedPoseId?: string;
  onSendToDeepAnalysis: (dataUrl: string) => void;
  onSendTakesToBestShot?: (takes: string[]) => void;
  onRequestCameraPermission: (cb: () => void) => void;
  onRequestMicPermission: (cb: () => void) => void;
}

const GRID_CYCLE: CompositionGridMode[] = ['thirds', 'golden_spiral', 'center', 'off'];
const GRID_LABELS: Record<CompositionGridMode, string> = {
  thirds: 'Thirds',
  golden_spiral: 'Golden Ratio',
  center: 'Center',
  off: 'Grid Off',
};

export function LiveCameraCoach({
  selectedPoseId,
  onSendToDeepAnalysis,
  onSendTakesToBestShot,
  onRequestCameraPermission,
  onRequestMicPermission,
}: LiveCameraCoachProps) {
  const { user, preferences, updatePreferences } = useAuth();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastLightScanRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastGeminiHintAtRef = useRef<number>(0);
  const steadyReadySinceRef = useRef<number | null>(null);
  const lastAutoSnapAtRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mediapipeState, setMediapipeState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [activePose, setActivePose] = useState<PoseTemplate>(
    () => POSE_TEMPLATES.find((p) => p.id === selectedPoseId) || POSE_TEMPLATES[2]
  );

  const [gridMode, setGridMode] = useState<CompositionGridMode>(
    preferences.showGridOverlay ? 'thirds' : 'off'
  );
  const [autoSnapEnabled, setAutoSnapEnabled] = useState(false);

  const [lighting, setLighting] = useState<LightingTelemetry | null>(null);
  const [poseTelemetry, setPoseTelemetry] = useState<PoseGeometryTelemetry | null>(null);
  const [geminiHint, setGeminiHint] = useState<LiveHintResult | null>(null);
  const [geminiBusy, setGeminiBusy] = useState(false);

  const [timerSec, setTimerSec] = useState<0 | 3>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [voiceCmdActive, setVoiceCmdActive] = useState(false);
  const [capturedShots, setCapturedShots] = useState<string[]>([]);

  useEffect(() => {
    if (selectedPoseId) {
      const found = POSE_TEMPLATES.find((p) => p.id === selectedPoseId);
      if (found) setActivePose(found);
    }
  }, [selectedPoseId]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setVoiceCmdActive(false);
    setAutoSnapEnabled(false);
    speechCoach.stop();
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCameraStream = useCallback(
    async (mode: 'user' | 'environment') => {
      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        setMediapipeState('loading');

        getVideoPoseLandmarker()
          .then(() => setMediapipeState('ready'))
          .catch(() => {
            setMediapipeState('error');
            showToast(
              'MediaPipe pose model unavailable offline. Pixel lighting CV remains active.',
              'info'
            );
          });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Camera permission denied or device unavailable.';
        showToast(msg, 'error');
        setCameraActive(false);
      }
    },
    [showToast]
  );

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    onRequestCameraPermission(() => {
      startCameraStream(facingMode);
    });
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      startCameraStream(next);
    }
  };

  const cycleGridMode = () => {
    const idx = GRID_CYCLE.indexOf(gridMode);
    const next = GRID_CYCLE[(idx + 1) % GRID_CYCLE.length];
    setGridMode(next);
    updatePreferences({ showGridOverlay: next !== 'off' });
  };

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    let landmarkerRef: Awaited<ReturnType<typeof getVideoPoseLandmarker>> | null = null;

    if (mediapipeState === 'ready') {
      getVideoPoseLandmarker()
        .then((lm) => {
          landmarkerRef = lm;
        })
        .catch(() => {});
    }

    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = skeletonCanvasRef.current;

      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        const now = performance.now();

        if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        if (now - lastLightScanRef.current >= 220) {
          lastLightScanRef.current = now;
          const imgData = extractImageDataFromSource(video, 140, 105);
          if (imgData) {
            const lightStats = analyzeImagePixels(imgData);
            setLighting(lightStats);
          }
        }

        if (landmarkerRef && video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          try {
            const result = landmarkerRef.detectForVideo(video, now);
            const poses = result.landmarks || [];
            const geom = evaluatePoseGeometry(poses, activePose);
            setPoseTelemetry(geom);

            if (canvas) {
              drawPoseSkeletons(canvas, poses, geom.readyToShoot, facingMode === 'user');
            }
          } catch {
            // Skip transient frame decode errors
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, mediapipeState, activePose, facingMode]);

  useEffect(() => {
    if (!cameraActive || !preferences.voiceGuidanceEnabled) return;
    if (lighting?.backlightRisk === 'high') {
      speechCoach.speak('Strong backlight behind you. Turn toward softer front light.', {
        minCooldownMs: 8500,
      });
      return;
    }
    if (poseTelemetry?.liveCues[0]) {
      speechCoach.speak(poseTelemetry.liveCues[0], { minCooldownMs: 7500 });
    }
  }, [cameraActive, preferences.voiceGuidanceEnabled, lighting?.backlightRisk, poseTelemetry?.liveCues]);

  const performCapture = useCallback(async () => {
    if (!videoRef.current) return;

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 180);

    const dataUrl = captureVideoFrameDataUrl(
      videoRef.current,
      1280,
      0.88,
      facingMode === 'user'
    );
    if (!dataUrl) {
      showToast('Camera frame not ready yet.', 'error');
      return;
    }

    setCapturedShots((prev) => [dataUrl, ...prev].slice(0, 6));
    showToast('Photo captured!', 'success');

    try {
      const thumb = preferences.saveLocalThumbnails ? await createSmallThumbnail(dataUrl) : undefined;
      const techScore = Math.round(
        ((lighting?.lightingScore ?? 75) + (poseTelemetry?.framingScore ?? 75)) / 2
      );
      const session = {
        id: `cap-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'live_capture' as const,
        title: `Live Capture · ${activePose.name}`,
        category: activePose.category,
        technicalScore: techScore,
        summary: poseTelemetry?.liveCues[0] || lighting?.advice[0] || 'Captured with Live Camera Coach.',
        topTips: [...(lighting?.advice || []), ...(poseTelemetry?.liveCues || [])].slice(0, 3),
        thumbnailDataUrl: thumb,
      };
      await saveLocalSession(session);
      if (user && preferences.syncHistoryToCloud) {
        await saveCloudSession(user.uid, session, false).catch(() => {});
      }
    } catch {
      // Non-blocking save
    }
  }, [facingMode, lighting, poseTelemetry, activePose, preferences, user, showToast]);

  const triggerTimedCapture = useCallback(
    (seconds: number) => {
      if (!cameraActive || countdown !== null) return;
      if (seconds === 0) {
        performCapture();
        return;
      }

      setCountdown(seconds);
      let rem = seconds;
      const id = window.setInterval(() => {
        rem -= 1;
        if (rem <= 0) {
          window.clearInterval(id);
          setCountdown(null);
          performCapture();
        } else {
          setCountdown(rem);
        }
      }, 1000);
    },
    [cameraActive, countdown, performCapture]
  );

  // Hands-Free Auto-Snap when pose & lighting hold ready for ~1.4 seconds
  useEffect(() => {
    if (!cameraActive || !autoSnapEnabled || countdown !== null) {
      steadyReadySinceRef.current = null;
      return;
    }
    const isSteadyReady =
      Boolean(poseTelemetry?.readyToShoot) && (lighting?.lightingScore ?? 0) >= 74;

    if (!isSteadyReady) {
      steadyReadySinceRef.current = null;
      return;
    }

    const now = Date.now();
    if (now - lastAutoSnapAtRef.current < 12000) return;

    if (!steadyReadySinceRef.current) {
      steadyReadySinceRef.current = now;
      return;
    }

    if (now - steadyReadySinceRef.current >= 1400) {
      steadyReadySinceRef.current = null;
      lastAutoSnapAtRef.current = now;
      speechCoach.speak('Great framing, holding for auto capture.', { force: true });
      triggerTimedCapture(3);
    }
  }, [cameraActive, autoSnapEnabled, countdown, poseTelemetry?.readyToShoot, lighting?.lightingScore, triggerTimedCapture]);

  const handleAskGeminiLiveHint = useCallback(async () => {
    if (!videoRef.current || !cameraActive) return;
    const now = Date.now();
    if (now - lastGeminiHintAtRef.current < 7000) {
      showToast('Please wait a few seconds between cloud AI snapshot checks to save API quota.', 'info');
      return;
    }
    const snap = captureVideoFrameDataUrl(videoRef.current, 768, 0.78, facingMode === 'user');
    if (!snap) return;

    lastGeminiHintAtRef.current = now;
    setGeminiBusy(true);
    try {
      const { hint } = await apiClient.getLiveHint({
        imageDataUrl: snap,
        context: buildUserCoachContext(preferences, activePose.category, activePose.name),
        telemetry: {
          brightness: lighting?.brightness,
          backlightRisk: lighting?.backlightRisk,
          lightingType: lighting?.lightingType,
          clutterScore: lighting?.backgroundClutterScore,
          peopleCount: poseTelemetry?.peopleCount,
          headroomPct: poseTelemetry?.headroomPct,
          horizonTiltDeg: poseTelemetry?.horizonTiltDeg,
          framingNote: poseTelemetry?.liveCues[0],
        },
      });
      setGeminiHint(hint);
      if (preferences.voiceGuidanceEnabled && hint.primaryCue) {
        speechCoach.speak(hint.primaryCue, { force: true });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Live AI hint unavailable.', 'error');
    } finally {
      setGeminiBusy(false);
    }
  }, [cameraActive, facingMode, preferences, activePose, lighting, poseTelemetry, showToast]);

  useEffect(() => {
    if (!voiceCmdActive || !cameraActive) return;
    const stop = startVoiceCommandListener({
      onCapture: () => triggerTimedCapture(timerSec),
      onNextPose: () => {
        setActivePose((curr) => {
          const idx = POSE_TEMPLATES.findIndex((p) => p.id === curr.id);
          return POSE_TEMPLATES[(idx + 1) % POSE_TEMPLATES.length];
        });
      },
      onAnalyze: () => handleAskGeminiLiveHint(),
      onError: (msg) => {
        showToast(msg, 'error');
        setVoiceCmdActive(false);
      },
    });
    return stop;
  }, [voiceCmdActive, cameraActive, triggerTimedCapture, timerSec, handleAskGeminiLiveHint, showToast]);

  const handleToggleVoiceCommands = () => {
    if (!isVoiceRecognitionSupported()) {
      showToast('Voice recognition works in Chrome or Edge browsers.', 'info');
      return;
    }
    if (voiceCmdActive) {
      setVoiceCmdActive(false);
      return;
    }
    onRequestMicPermission(() => setVoiceCmdActive(true));
  };

  const overallLiveScore = Math.round(
    ((lighting?.lightingScore ?? 75) + (poseTelemetry?.framingScore ?? 75)) / 2
  );
  const primaryCueText = poseTelemetry?.liveCues[0] || lighting?.advice[0] || '';

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold theme-text-primary">Live Camera Coach</h2>
            <PrivacyBadge mode="on_device" busy={geminiBusy} />
          </div>
          <p className="mt-1 text-xs theme-text-muted">
            Real-time MediaPipe pose & histogram telemetry runs locally. Tap{' '}
            <strong className="theme-text-accent">Ask AI Coach</strong> anytime for a single-frame Gemini scene check.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updatePreferences({ voiceGuidanceEnabled: !preferences.voiceGuidanceEnabled })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
              preferences.voiceGuidanceEnabled
                ? 'theme-pill-accent'
                : 'theme-btn-secondary theme-text-muted'
            }`}
          >
            {preferences.voiceGuidanceEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            Voice Cue
          </button>

          <button
            type="button"
            onClick={handleToggleVoiceCommands}
            disabled={!cameraActive}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40 transition ${
              voiceCmdActive ? 'theme-pill-success' : 'theme-btn-secondary'
            }`}
          >
            {voiceCmdActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            {voiceCmdActive ? 'Listening ("Capture")' : 'Voice Trigger'}
          </button>

          <button
            type="button"
            onClick={handleToggleCamera}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              cameraActive ? 'theme-pill-danger' : 'theme-btn-primary'
            }`}
          >
            {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {cameraActive ? 'Stop Camera' : 'Start Live Camera'}
          </button>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="space-y-3 lg:col-span-8">
          <div className="studio-card relative overflow-hidden rounded-3xl bg-[#06080d] aspect-[4/3] sm:aspect-video flex items-center justify-center">
            <motion.video
              ref={videoRef}
              playsInline
              muted
              animate={{ opacity: cameraActive ? 1 : 0 }}
              transition={{ duration: 0.35 }}
              className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''} ${
                cameraActive ? 'block' : 'hidden'
              }`}
            />

            <canvas
              ref={skeletonCanvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                cameraActive ? 'block' : 'hidden'
              }`}
            />

            {cameraActive && (
              <ViewfinderOverlays
                gridMode={gridMode}
                showPoseGhost={preferences.showPoseGhost}
                activePose={activePose}
                horizonTiltDeg={poseTelemetry?.horizonTiltDeg}
                headroomPct={poseTelemetry?.headroomPct}
                readyToShoot={poseTelemetry?.readyToShoot}
              />
            )}

            <AnimatePresence>
              {shutterFlash && (
                <motion.div
                  initial={{ opacity: 0.9 }}
                  animate={{ opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="pointer-events-none absolute inset-0 bg-white"
                />
              )}
            </AnimatePresence>

            {cameraActive && (
              <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md transition-colors ${
                    poseTelemetry?.readyToShoot && lighting?.backlightRisk !== 'high'
                      ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100'
                      : 'border-amber-400/40 bg-black/70 text-amber-100'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      poseTelemetry?.readyToShoot ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {poseTelemetry?.peopleCount && poseTelemetry.peopleCount > 1
                    ? `Group Mode (${poseTelemetry.peopleCount} people)`
                    : activePose.name}
                </div>

                <div className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[11px] text-zinc-200 backdrop-blur-md">
                  CV:{' '}
                  {mediapipeState === 'ready'
                    ? 'MediaPipe Active'
                    : mediapipeState === 'loading'
                      ? 'Loading Pose Model...'
                      : 'Pixel Lighting CV'}
                </div>
              </div>
            )}

            <AnimatePresence>
              {countdown !== null && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]"
                >
                  <motion.div
                    key={countdown}
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                    className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-amber-400 bg-black/80 font-display text-5xl font-extrabold text-amber-300"
                  >
                    {countdown}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {!cameraActive && (
              <div
                className="absolute inset-0 flex items-center justify-center p-8 text-center"
                style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
              >
                <div className="space-y-4 max-w-md">
                  <motion.div
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    <Camera className="h-8 w-8" />
                  </motion.div>
                  <div>
                    <h3 className="text-lg font-bold theme-text-primary">Your Real-Time Viewfinder Coach</h3>
                    <p className="mt-1.5 text-xs leading-relaxed theme-text-secondary">
                      AAKSHA overlays a live ghost pose silhouette, Rule-of-Thirds & Golden Spiral grids, live histogram, backlight detector, and group alignment cues before you tap capture.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className="theme-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm"
                  >
                    <Camera className="h-4 w-4" />
                    Enable Camera & Start Coaching
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Camera Control Strip */}
          <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFlipCamera}
                className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 theme-text-accent" />
                {facingMode === 'user' ? 'Front' : 'Rear'}
              </button>

              <button
                type="button"
                onClick={cycleGridMode}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  gridMode !== 'off' ? 'theme-pill-accent' : 'theme-btn-secondary theme-text-muted'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                {GRID_LABELS[gridMode]}
              </button>

              <button
                type="button"
                onClick={() => updatePreferences({ showPoseGhost: !preferences.showPoseGhost })}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  preferences.showPoseGhost
                    ? 'theme-pill-accent'
                    : 'theme-btn-secondary theme-text-muted'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Ghost
              </button>

              <button
                type="button"
                onClick={() => setTimerSec((t) => (t === 0 ? 3 : 0))}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  timerSec === 3 ? 'theme-pill-accent' : 'theme-btn-secondary theme-text-muted'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {timerSec === 3 ? '3s Timer' : 'Instant'}
              </button>

              <button
                type="button"
                disabled={!cameraActive}
                onClick={() => {
                  const next = !autoSnapEnabled;
                  setAutoSnapEnabled(next);
                  showToast(
                    next
                      ? 'Auto-Snap enabled: AAKSHA will trigger a 3s countdown when framing & light hold steady.'
                      : 'Auto-Snap disabled.',
                    'info'
                  );
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40 transition ${
                  autoSnapEnabled ? 'theme-pill-success' : 'theme-btn-secondary theme-text-muted'
                }`}
                title="Automatically captures after holding steady in Ready state"
              >
                <Zap className="h-3.5 w-3.5" />
                Auto-Snap
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!cameraActive || geminiBusy}
                onClick={handleAskGeminiLiveHint}
                className="theme-pill-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {geminiBusy ? 'Checking...' : 'Ask AI Coach'}
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={!cameraActive}
                onClick={() => triggerTimedCapture(timerSec)}
                className="theme-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs shadow-md disabled:opacity-40"
              >
                <span className="h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white/80" />
                Capture
              </motion.button>
            </div>
          </div>

          <div className="studio-card rounded-2xl p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider theme-text-muted">
              Active Pose & Framing Target
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {POSE_TEMPLATES.map((pose) => {
                const active = activePose.id === pose.id;
                return (
                  <button
                    key={pose.id}
                    type="button"
                    onClick={() => setActivePose(pose)}
                    className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'theme-pill-accent font-semibold'
                        : 'theme-btn-secondary theme-text-secondary'
                    }`}
                  >
                    <div className="font-semibold">{pose.name}</div>
                    <div className="text-[10px] theme-text-muted capitalize">
                      {pose.category.replace('_', ' ')} · {pose.idealCrop.replace('_', ' ')}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Live Coaching Telemetry Column */}
        <div className="space-y-4 lg:col-span-4">
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold theme-text-primary">Live Shot Readiness</h3>
              <span className="text-[11px] theme-text-muted">Local CV Telemetry</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <ScoreRing score={overallLiveScore} label="Readiness" size="sm" />
              <ScoreRing score={lighting?.lightingScore ?? 75} label="Lighting" size="sm" />
              <ScoreRing score={poseTelemetry?.framingScore ?? 75} label="Framing" size="sm" />
            </div>

            {/* Live Luminance Exposure Histogram */}
            {cameraActive && lighting?.histogramBins && (
              <div className="rounded-xl theme-bg-subtle border theme-border p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] theme-text-muted">
                  <span className="font-semibold theme-text-primary">Live Exposure Histogram</span>
                  <span>
                    {lighting.lightingType} · Clutter {lighting.backgroundClutterScore}%
                  </span>
                </div>
                <div className="flex h-10 items-end gap-0.5 pt-1">
                  {lighting.histogramBins.map((val, idx) => (
                    <div
                      key={idx}
                      className="flex-1 rounded-t-sm transition-all duration-150"
                      style={{
                        height: `${Math.max(8, val)}%`,
                        backgroundColor:
                          idx <= 2
                            ? 'var(--text-muted)'
                            : idx >= 13 && lighting.clippedHighlightsPct > 12
                              ? 'var(--danger)'
                              : 'var(--accent)',
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[9px] font-mono theme-text-muted">
                  <span>Shadows</span>
                  <span>Midtones</span>
                  <span>Highlights</span>
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-2xl theme-bg-subtle border theme-border p-3.5 text-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider theme-text-accent">
                Real-Time Adjustments
              </div>
              {cameraActive ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={primaryCueText}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-1.5"
                  >
                    {(poseTelemetry?.liveCues || []).map((cue, i) => (
                      <div key={`p-${i}`} className="theme-text-primary leading-snug font-medium">
                        • {cue}
                      </div>
                    ))}
                    {(lighting?.advice || []).map((adv, i) => (
                      <div key={`l-${i}`} className="theme-text-secondary leading-snug">
                        • {adv}
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              ) : (
                <div className="theme-text-muted">
                  Start the camera to see instant lighting histogram, backlight, headroom, and distance guidance.
                </div>
              )}
            </div>

            <div className="rounded-2xl theme-bg-subtle border theme-border p-3.5 text-xs space-y-1.5">
              <div className="font-semibold theme-text-primary">{activePose.name}</div>
              <div className="theme-text-accent text-[11px] font-medium">
                {activePose.targetCameraAngle}
              </div>
              {activePose.steps.map((s, idx) => (
                <div key={idx} className="theme-text-secondary text-[11px]">
                  {idx + 1}. {s}
                </div>
              ))}
            </div>
          </div>

          {geminiHint && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="studio-card-highlight rounded-2xl p-4 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold theme-text-accent flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Gemini Snapshot Coach
                </span>
                <span className="rounded-full theme-bg-subtle px-2 py-0.5 text-[10px] uppercase theme-text-primary font-semibold">
                  {geminiHint.readiness.replace('_', ' ')}
                </span>
              </div>
              <p className="text-sm font-semibold theme-text-primary leading-snug">
                {geminiHint.primaryCue}
              </p>
              <p className="theme-text-secondary">{geminiHint.secondaryCue}</p>
              <div className="grid gap-1.5 pt-1 text-[11px] theme-text-secondary">
                <div><strong>Light:</strong> {geminiHint.lightingCue}</div>
                <div><strong>Framing:</strong> {geminiHint.framingCue}</div>
                <div><strong>Pose:</strong> {geminiHint.poseCue}</div>
                <div><strong>Background:</strong> {geminiHint.backgroundCue}</div>
              </div>
            </motion.div>
          )}

          {capturedShots.length > 0 && (
            <div className="studio-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold theme-text-primary">
                  Captured Takes ({capturedShots.length})
                </span>
                {capturedShots.length >= 2 && onSendTakesToBestShot && (
                  <button
                    type="button"
                    onClick={() => onSendTakesToBestShot(capturedShots.slice(0, 4))}
                    className="theme-pill-accent inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                  >
                    <Award className="h-3 w-3" />
                    Compare Takes
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {capturedShots.map((shot, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="overflow-hidden rounded-xl border theme-border"
                  >
                    <img src={shot} alt={`Capture ${idx + 1}`} className="h-28 w-full object-cover bg-black" />
                    <div className="flex items-center justify-between gap-1 theme-bg-elevated px-2 py-1.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => onSendToDeepAnalysis(shot)}
                        className="font-semibold theme-text-accent hover:underline"
                      >
                        AI Analyze
                      </button>
                      <a
                        href={shot}
                        download={`aaksha-shot-${idx + 1}.jpg`}
                        className="theme-text-secondary hover:theme-text-primary inline-flex items-center gap-0.5"
                      >
                        <Download className="h-3 w-3" /> Save
                      </a>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
