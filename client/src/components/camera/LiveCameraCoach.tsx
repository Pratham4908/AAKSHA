import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  FlipHorizontal2,
  Grid3X3,
  ImagePlus,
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
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { STUDIO_EASE } from '../../utils/motion';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { drawPoseSkeletons, getVideoPoseLandmarker } from '../../services/mediapipeService';
import { saveCloudSession } from '../../services/firestoreService';
import type {
  CompositionGridMode,
  LightingTelemetry,
  LiveHintResult,
  PoseGeometryTelemetry,
  StudioShootMode,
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

const GRID_OPTIONS: CompositionGridMode[] = ['thirds', 'golden_spiral', 'crosshair', 'off'];
const GRID_LABELS: Record<CompositionGridMode, string> = {
  thirds: 'Thirds',
  golden_spiral: 'Golden Spiral',
  crosshair: 'Crosshair',
  center: 'Center',
  off: 'No Grid',
};

const STUDIO_MODES: Array<{
  id: StudioShootMode;
  label: string;
  tip: string;
  defaultGrid: CompositionGridMode;
  poseFilter?: PoseTemplate['category'];
}> = [
  {
    id: 'portrait',
    label: 'Portrait',
    tip: 'Place near eye line on upper third; keep 8–15% headroom and turn 45° toward soft window light.',
    defaultGrid: 'thirds',
    poseFilter: 'portrait',
  },
  {
    id: 'street',
    label: 'Street',
    tip: 'Watch background edges for clutter and poles behind heads; anchor moving subjects along leading lines.',
    defaultGrid: 'thirds',
    poseFilter: 'full_body',
  },
  {
    id: 'architecture',
    label: 'Architecture',
    tip: 'Use crosshair + tilt meter to hold horizon within ±2° so vertical facades stay plumb and symmetrical.',
    defaultGrid: 'crosshair',
  },
  {
    id: 'landscape',
    label: 'Landscape',
    tip: 'Anchor foreground and horizon along Golden Spiral intersections; watch highlight clipping in bright skies.',
    defaultGrid: 'golden_spiral',
  },
  {
    id: 'macro',
    label: 'Macro',
    tip: 'Click to lock focus near textures, steady elbows close to ribs, and watch harsh specular highlights.',
    defaultGrid: 'crosshair',
  },
  {
    id: 'group',
    label: 'Group',
    tip: 'Arrange eye heights in gentle triangles at balanced distance so edge faces do not stretch.',
    defaultGrid: 'thirds',
    poseFilter: 'group',
  },
];

export function LiveCameraCoach({
  selectedPoseId,
  onSendToDeepAnalysis,
  onSendTakesToBestShot,
  onRequestCameraPermission,
  onRequestMicPermission,
}: LiveCameraCoachProps) {
  const { user, preferences, updatePreferences } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastLightScanRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastGeminiHintAtRef = useRef<number>(0);
  const steadyReadySinceRef = useRef<number | null>(null);
  const lastAutoSnapAtRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [studioMode, setStudioMode] = useState<StudioShootMode>('portrait');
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
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number; modeLabel?: string } | null>(null);
  const [posePanelOpen, setPosePanelOpen] = useState(true);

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
    setFocusPoint(null);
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
        setCameraError(null);
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('This browser or insecure context does not expose camera capture APIs.');
        }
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
        setCameraError(msg);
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

  const selectGridMode = (next: CompositionGridMode) => {
    setGridMode(next);
    updatePreferences({ showGridOverlay: next !== 'off' });
  };

  const handleSelectStudioMode = (modeId: StudioShootMode) => {
    setStudioMode(modeId);
    const meta = STUDIO_MODES.find((m) => m.id === modeId);
    if (meta) {
      selectGridMode(meta.defaultGrid);
      if (meta.poseFilter) {
        const match = POSE_TEMPLATES.find((p) => p.category === meta.poseFilter);
        if (match) setActivePose(match);
      }
    }
  };

  const handleViewfinderClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cameraActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / Math.max(1, rect.height)));

    let modeLabel = 'AF Reference';
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        const caps = (track.getCapabilities ? track.getCapabilities() : {}) as Record<string, unknown>;
        if ('focusMode' in caps || 'pointsOfInterest' in caps) {
          await track.applyConstraints({
            advanced: [{ pointsOfInterest: [{ x: nx, y: ny }] } as MediaTrackConstraintSet],
          });
          modeLabel = 'AF Locked';
        } else {
          modeLabel = 'Meter Ref';
        }
      } catch {
        modeLabel = 'Meter Ref';
      }
    }

    setFocusPoint({ x: nx, y: ny, modeLabel });
    if (focusTimerRef.current) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      setFocusPoint(null);
    }, 3000);
  };

  const handleUploadFallbackPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSendToDeepAnalysis(reader.result);
      }
    };
    reader.readAsDataURL(file);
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
      let activeLight = lighting;
      if (!activeLight && videoRef.current) {
        const px = extractImageDataFromSource(videoRef.current, 160, 120);
        if (px) activeLight = analyzeImagePixels(px);
      }
      const lightMetric = activeLight?.lightingScore ?? null;
      const frameMetric = poseTelemetry?.framingScore ?? activeLight?.backgroundClutterScore ?? null;
      const techScore =
        lightMetric !== null && frameMetric !== null
          ? Math.round((lightMetric + frameMetric) / 2)
          : lightMetric ?? frameMetric ?? 0;
      const session = {
        id: `cap-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'live_capture' as const,
        title: `Live Capture · ${activePose.name}`,
        category: activePose.category,
        technicalScore: techScore,
        summary: poseTelemetry?.liveCues[0] || activeLight?.advice[0] || 'Captured with Live Camera Coach.',
        topTips: [...(activeLight?.advice || []), ...(poseTelemetry?.liveCues || [])].slice(0, 3),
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
    setGeminiError(null);
    setGeminiBusy(true);
    try {
      const { hint } = await apiClient.getLiveHint({
        imageDataUrl: snap,
        context: buildUserCoachContext(preferences, studioMode, activePose.name),
        telemetry: {
          studioMode,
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
      const message = err instanceof Error ? err.message : 'Live AI hint unavailable.';
      setGeminiError(message);
      showToast(message, 'error');
    } finally {
      setGeminiBusy(false);
    }
  }, [cameraActive, facingMode, preferences, studioMode, activePose, lighting, poseTelemetry, showToast]);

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

  const lightingScoreLive = cameraActive && lighting ? lighting.lightingScore : null;
  const framingScoreLive = cameraActive
    ? poseTelemetry
      ? poseTelemetry.framingScore
      : lighting?.backgroundClutterScore ?? null
    : null;
  const overallLiveScore =
    lightingScoreLive !== null && framingScoreLive !== null
      ? Math.round((lightingScoreLive + framingScoreLive) / 2)
      : lightingScoreLive ?? framingScoreLive ?? null;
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

      {/* Shooting Mode Selector Strip */}
      <div className="studio-card rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera shooting mode">
          {STUDIO_MODES.map((mode) => {
            const active = studioMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleSelectStudioMode(mode.id)}
                aria-pressed={active}
                className={`relative rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'text-white'
                    : 'theme-bg-subtle border theme-border theme-text-secondary hover:theme-text-primary'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={effectiveReducedMotion ? undefined : 'camera-shoot-mode'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="studio-gradient-cta absolute inset-0 rounded-xl shadow-sm"
                  />
                )}
                <span className="relative z-10">{mode.label}</span>
              </button>
            );
          })}
        </div>
        <div className="text-[11px] theme-text-secondary max-w-md">
          <span className="font-semibold theme-text-accent">Mode cue:</span>{' '}
          {STUDIO_MODES.find((m) => m.id === studioMode)?.tip}
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="space-y-3 lg:col-span-8">
          <div
            onClick={handleViewfinderClick}
            role={cameraActive ? 'region' : undefined}
            aria-label={cameraActive ? 'Live viewfinder canvas, click to place focus reticle' : undefined}
            className={`studio-card relative overflow-hidden rounded-3xl bg-[#06080d] aspect-[4/3] sm:aspect-video flex items-center justify-center ${
              cameraActive ? 'cursor-crosshair' : ''
            }`}
          >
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
                focusPoint={focusPoint}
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
                className="absolute inset-0 flex items-center justify-center p-6 sm:p-8 text-center"
                style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
              >
                <div className="space-y-4 max-w-lg">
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
                    {cameraError ? <CameraOff className="h-8 w-8 text-rose-400" /> : <Camera className="h-8 w-8" />}
                  </motion.div>

                  <div>
                    <h3 className="text-lg font-bold theme-text-primary">
                      {cameraError ? 'Camera Access Unavailable' : 'Your Real-Time Viewfinder Coach'}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed theme-text-secondary">
                      {cameraError
                        ? 'Your camera permission was blocked or no webcam was detected. Video preview stays strictly on your device until you explicitly ask AI Coach to inspect a single snapshot.'
                        : 'Camera stream starts only after you press Enable Camera. AAKSHA overlays MediaPipe pose skeletons, Thirds/Golden Spiral/Crosshair grids, horizon tilt, and click-to-focus telemetry on-device.'}
                    </p>
                  </div>

                  {cameraError && (
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-left text-[11px] text-rose-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {cameraError}
                      </div>
                      <p className="text-rose-200/85">
                        Fix: Click the camera lock icon in your browser address bar to Allow Camera, verify another app isn&apos;t holding the webcam, or upload an image directly below.
                      </p>
                    </div>
                  )}

                  <input
                    ref={uploadFallbackInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadFallbackPhoto(f);
                    }}
                  />

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleToggleCamera}
                      className="studio-gradient-cta inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold shadow-md"
                    >
                      <Camera className="h-4 w-4" />
                      {cameraError ? 'Retry Camera Access' : 'Enable Camera & Start Coaching'}
                    </button>

                    <button
                      type="button"
                      onClick={() => uploadFallbackInputRef.current?.click()}
                      className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-3 text-xs font-semibold"
                    >
                      <ImagePlus className="h-4 w-4 theme-text-accent" />
                      Upload Photo Instead
                    </button>
                  </div>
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

              <div className="inline-flex items-center gap-1 rounded-xl theme-bg-subtle border theme-border p-1" role="group" aria-label="Viewfinder grid overlay">
                <Grid3X3 className="ml-1.5 mr-0.5 h-3.5 w-3.5 theme-text-accent" />
                {GRID_OPTIONS.map((opt) => {
                  const selected = gridMode === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => selectGridMode(opt)}
                      aria-pressed={selected}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        selected ? 'theme-pill-accent' : 'theme-text-muted hover:theme-text-primary'
                      }`}
                    >
                      {GRID_LABELS[opt]}
                    </button>
                  );
                })}
              </div>

              {focusPoint && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-teal-500/15 border border-teal-400/30 px-2.5 py-1.5 text-[11px] font-mono text-teal-200">
                  <Crosshair className="h-3 w-3" />
                  {focusPoint.modeLabel}
                </span>
              )}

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
              <ScoreRing score={lightingScoreLive} label="Lighting" size="sm" />
              <ScoreRing score={framingScoreLive} label="Framing" size="sm" />
            </div>

            {cameraActive && lighting && (
              <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                <div className="rounded-lg theme-bg-subtle border theme-border px-2 py-1">
                  <span className="theme-text-muted block">Temp</span>
                  <span className="font-mono font-bold theme-text-primary">~{lighting.estimatedKelvin}K</span>
                </div>
                <div className="rounded-lg theme-bg-subtle border theme-border px-2 py-1">
                  <span className="theme-text-muted block">Hi Clip</span>
                  <span className={`font-mono font-bold ${lighting.clippedHighlightsPct > 7 ? 'text-rose-400' : 'text-teal-300'}`}>
                    {lighting.clippedHighlightsPct}%
                  </span>
                </div>
                <div className="rounded-lg theme-bg-subtle border theme-border px-2 py-1">
                  <span className="theme-text-muted block">Sh Crush</span>
                  <span className="font-mono font-bold theme-text-primary">{lighting.crushedShadowsPct}%</span>
                </div>
              </div>
            )}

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

            <div className="rounded-2xl theme-bg-subtle border theme-border p-3.5 text-xs space-y-2">
              <button
                type="button"
                onClick={() => setPosePanelOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-2 text-left"
                aria-expanded={posePanelOpen}
              >
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider theme-text-accent">
                    Practical Pose-Cue Panel
                  </div>
                  <div className="font-semibold theme-text-primary">{activePose.name}</div>
                </div>
                {posePanelOpen ? (
                  <ChevronUp className="h-4 w-4 theme-text-muted" />
                ) : (
                  <ChevronDown className="h-4 w-4 theme-text-muted" />
                )}
              </button>

              <AnimatePresence initial={false}>
                {posePanelOpen && (
                  <motion.div
                    initial={effectiveReducedMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={effectiveReducedMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: effectiveReducedMotion ? 0.01 : 0.2, ease: STUDIO_EASE }}
                    className="overflow-hidden space-y-1.5 pt-1 border-t theme-border"
                  >
                    <div className="theme-text-accent text-[11px] font-medium">
                      {activePose.targetCameraAngle}
                    </div>
                    {activePose.steps.map((s, idx) => (
                      <div key={idx} className="theme-text-secondary text-[11px]">
                        {idx + 1}. {s}
                      </div>
                    ))}
                    {activePose.whyItWorks && (
                      <div className="rounded-lg bg-teal-500/10 px-2.5 py-1.5 text-[11px] text-teal-200">
                        Why it works: {activePose.whyItWorks}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {geminiError && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Cloud AI Snapshot Check Failed
              </div>
              <p className="text-rose-200/85">{geminiError}</p>
            </div>
          )}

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
