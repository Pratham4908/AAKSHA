import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Columns2,
  Eye,
  Grid3X3,
  ImagePlus,
  Sparkles,
  Sun,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { compressImageFile, loadHtmlImage } from '../../utils/imageHelpers';
import { analyzeImagePixels, extractImageDataFromSource } from '../../utils/lightingAnalyzer';
import { evaluatePoseGeometry } from '../../utils/poseGeometry';
import { generateSampleSceneDataUrl, type SampleSceneId } from '../../utils/samplePhotos';
import { detectPoseOnImageElement } from '../../services/mediapipeService';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { speechCoach } from '../../utils/speechCoach';
import { ScoreRing } from '../common/ScoreRing';
import { ViewfinderOverlays } from '../camera/ViewfinderOverlays';
import { saveLocalSession } from '../../utils/localHistory';
import { saveCloudSession } from '../../services/firestoreService';
import type {
  LightingTelemetry,
  PhotoAnalysisResult,
  PhotoCategory,
  PoseGeometryTelemetry,
} from '../../types';

interface PhotoAnalysisStudioProps {
  initialImageDataUrl?: string | null;
  onSendToBeforeAfter?: (beforeDataUrl: string) => void;
}

const SCAN_STAGES = [
  'Reading exposure & backlight balance...',
  'Checking headroom & rule-of-thirds geometry...',
  'Scanning background edges for distractions...',
  'Crafting actionable camera & pose tips...',
];

const SAMPLE_PILLS: Array<{ id: SampleSceneId; label: string }> = [
  { id: 'backlit_before', label: 'Backlit Portrait' },
  { id: 'golden_park_portrait', label: 'Golden Hour Park' },
  { id: 'cluttered_street_take', label: 'Busy Background' },
];

export function PhotoAnalysisStudio({
  initialImageDataUrl,
  onSendToBeforeAfter,
}: PhotoAnalysisStudioProps) {
  const { user, preferences } = useAuth();
  const { showToast } = useToast();

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(initialImageDataUrl || null);
  const [category, setCategory] = useState<PhotoCategory>(preferences.defaultCategory);
  const [goal, setGoal] = useState('Natural portrait / social media');
  const [showOverlayGrid, setShowOverlayGrid] = useState(true);
  const [previewLightFix, setPreviewLightFix] = useState(false);

  const [localLight, setLocalLight] = useState<LightingTelemetry | null>(null);
  const [localPose, setLocalPose] = useState<PoseGeometryTelemetry | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanStageIdx, setScanStageIdx] = useState(0);
  const [analysis, setAnalysis] = useState<PhotoAnalysisResult | null>(null);
  const [modelUsed, setModelUsed] = useState<string>('');

  useEffect(() => {
    if (!analyzing) return;
    setScanStageIdx(0);
    const id = window.setInterval(() => {
      setScanStageIdx((i) => (i + 1) % SCAN_STAGES.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, [analyzing]);

  const runLocalPreScan = async (dataUrl: string) => {
    try {
      const img = await loadHtmlImage(dataUrl);
      const px = extractImageDataFromSource(img, 160, 120);
      let lightStats: LightingTelemetry | null = null;
      if (px) {
        lightStats = analyzeImagePixels(px);
        setLocalLight(lightStats);
      }

      const poses = await detectPoseOnImageElement(img).catch(() => []);
      const poseStats = evaluatePoseGeometry(poses);
      setLocalPose(poseStats);
      return { lightStats, poseStats };
    } catch {
      return { lightStats: null, poseStats: null };
    }
  };

  const loadSample = async (id: SampleSceneId) => {
    const sampleUrl = generateSampleSceneDataUrl(id);
    if (!sampleUrl) return;
    setImageDataUrl(sampleUrl);
    setAnalysis(null);
    setPreviewLightFix(false);
    await runLocalPreScan(sampleUrl);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1200, 0.85);
      setImageDataUrl(compressed);
      setAnalysis(null);
      setPreviewLightFix(false);
      await runLocalPreScan(compressed);
    } catch {
      showToast('Could not read the selected photo.', 'error');
    }
  };

  const handleRunGeminiAnalysis = async () => {
    if (!imageDataUrl) {
      showToast('Upload or load a sample photo first.', 'info');
      return;
    }

    setAnalyzing(true);
    try {
      let lightStats = localLight;
      let poseStats = localPose;
      if (!lightStats) {
        const scanned = await runLocalPreScan(imageDataUrl);
        lightStats = scanned.lightStats;
        poseStats = scanned.poseStats;
      }

      const telemetry = {
        brightness: lightStats?.brightness,
        backlightRisk: lightStats?.backlightRisk,
        lightingType: lightStats?.lightingType,
        clutterScore: lightStats?.backgroundClutterScore,
        peopleCount: poseStats?.peopleCount,
        headroomPct: poseStats?.headroomPct,
        horizonTiltDeg: poseStats?.horizonTiltDeg,
        framingNote: poseStats?.liveCues[0],
      };

      const res = await apiClient.analyzePhoto({
        imageDataUrl,
        context: buildUserCoachContext(preferences, category, goal),
        telemetry,
      });

      setAnalysis(res.analysis);
      setModelUsed(res.modelUsed);

      if (preferences.voiceGuidanceEnabled && res.analysis.spokenSummary) {
        speechCoach.speak(res.analysis.spokenSummary, { force: true });
      }

      const session = {
        id: `analysis-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'photo_analysis' as const,
        title: `${res.analysis.shotTypeDetected} Analysis`,
        category,
        technicalScore: res.analysis.overallTechnicalScore,
        summary: res.analysis.sceneSummary,
        topTips: res.analysis.topQuickFixes,
        thumbnailDataUrl: preferences.saveLocalThumbnails ? imageDataUrl : undefined,
      };
      await saveLocalSession(session);
      if (user && preferences.syncHistoryToCloud) {
        await saveCloudSession(user.uid, session, false).catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  // Non-destructive photographic exposure preview filter based on detected lighting condition
  const getPreviewFilterStyle = (): string => {
    if (!previewLightFix) return 'none';
    const cond = analysis?.lighting.condition;
    if (cond === 'backlit' || cond === 'low_light' || localLight?.lightingType === 'Low Light' || localLight?.backlightRisk === 'high') {
      return 'brightness(1.22) contrast(1.06) saturate(1.06)';
    }
    if (cond === 'harsh_sunlight' || localLight?.lightingType === 'Harsh Highlights') {
      return 'brightness(0.94) contrast(0.92) saturate(1.05)';
    }
    return 'brightness(1.06) contrast(1.08) saturate(1.05)';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <ImagePlus className="h-3.5 w-3.5" />
            Deep Multimodal Photo Coach
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            AI Photo Analysis
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Upload any photo (or try a built-in sample) for lighting, headroom, camera angle, background clutter, and pose coaching.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="theme-btn-secondary cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium">
            <Upload className="h-4 w-4 theme-text-accent" />
            {imageDataUrl ? 'Choose Another Photo' : 'Upload Photo'}
            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
          </label>
          <button
            type="button"
            disabled={!imageDataUrl || analyzing}
            onClick={handleRunGeminiAnalysis}
            className="theme-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            {analyzing ? 'Scanning Photo...' : 'Analyze with AI Coach'}
          </button>
        </div>
      </div>

      {/* Category, Goal & Sample Quick-Load */}
      <div className="studio-card rounded-2xl p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium theme-text-muted">Shot Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PhotoCategory)}
              className="theme-input w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="auto">Auto-Detect</option>
              <option value="selfie">Selfie</option>
              <option value="portrait">Portrait</option>
              <option value="full_body">Full Body</option>
              <option value="professional">Professional / Headshot</option>
              <option value="group">Group Photo</option>
              <option value="scenic">Scenic / Landscape</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium theme-text-muted">
              Your Goal for This Shot
            </label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., LinkedIn profile, warm travel memory, natural candid..."
              className="theme-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t theme-border text-xs">
          <span className="theme-text-muted">Try instant sample:</span>
          {SAMPLE_PILLS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSample(s.id)}
              className="theme-btn-secondary rounded-full px-3 py-1 text-[11px] font-medium"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="space-y-4 lg:col-span-5">
          <div className="studio-card overflow-hidden rounded-2xl p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs theme-text-muted">
              <span>Preview & Framing Grid</span>
              <div className="flex items-center gap-1.5">
                {imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewLightFix((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                      previewLightFix ? 'theme-pill-success' : 'theme-bg-subtle theme-text-muted'
                    }`}
                  >
                    <Wand2 className="h-3 w-3" />
                    {previewLightFix ? 'Exposure Fix Preview' : 'Preview Light Fix'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowOverlayGrid((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    showOverlayGrid ? 'theme-pill-accent' : 'theme-bg-subtle theme-text-muted'
                  }`}
                >
                  <Grid3X3 className="h-3.5 w-3.5" />
                  Grid
                </button>
              </div>
            </div>

            {imageDataUrl ? (
              <div className="relative overflow-hidden rounded-xl bg-[#07090e]">
                <motion.img
                  key={imageDataUrl}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3 }}
                  src={imageDataUrl}
                  alt="Uploaded for photography analysis"
                  style={{ filter: getPreviewFilterStyle(), transition: 'filter 280ms ease' }}
                  className="max-h-[430px] w-full object-contain mx-auto"
                />
                {showOverlayGrid && !analyzing && (
                  <ViewfinderOverlays
                    showGrid
                    showPoseGhost={false}
                    showFocusBracket={false}
                    horizonTiltDeg={localPose?.horizonTiltDeg}
                    headroomPct={localPose?.headroomPct}
                  />
                )}

                <AnimatePresence>
                  {analyzing && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
                    >
                      <div
                        className="animate-scan-beam absolute inset-x-0 h-1 shadow-[0_0_24px_4px_var(--accent)]"
                        style={{ backgroundColor: 'var(--accent)' }}
                      />
                      <div className="absolute left-4 top-4 h-6 w-6 border-l-2 border-t-2 rounded-tl" style={{ borderColor: 'var(--accent)' }} />
                      <div className="absolute right-4 top-4 h-6 w-6 border-r-2 border-t-2 rounded-tr" style={{ borderColor: 'var(--accent)' }} />
                      <div className="absolute bottom-4 left-4 h-6 w-6 border-b-2 border-l-2 rounded-bl" style={{ borderColor: 'var(--accent)' }} />
                      <div className="absolute bottom-4 right-4 h-6 w-6 border-b-2 border-r-2 rounded-br" style={{ borderColor: 'var(--accent)' }} />
                      <div className="absolute inset-x-4 bottom-5 flex justify-center">
                        <span className="rounded-full bg-black/80 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg">
                          {SCAN_STAGES[scanStageIdx]}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <label className="flex h-80 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed theme-border theme-bg-subtle p-6 text-center hover:border-[var(--accent)] transition">
                <Upload className="h-8 w-8 theme-text-accent mb-3" />
                <span className="text-sm font-semibold theme-text-primary">Drop or Upload a Photo</span>
                <span className="mt-1 text-xs theme-text-muted">
                  Or click one of the built-in sample scenes above to test AI Photo Analysis instantly.
                </span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            )}
          </div>

          {localLight && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="studio-card rounded-2xl p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold theme-text-primary">Instant On-Device CV Pre-Scan</span>
                <span className="theme-pill-success rounded-full px-2 py-0.5 text-[10px] font-semibold">
                  Local · 0 API Cost
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl theme-bg-subtle p-2">
                  <div className="text-[10px] theme-text-muted">Light Type</div>
                  <div className="mt-0.5 font-medium theme-text-accent">{localLight.lightingType}</div>
                </div>
                <div className="rounded-xl theme-bg-subtle p-2">
                  <div className="text-[10px] theme-text-muted">Backlight Risk</div>
                  <div className="mt-0.5 font-medium uppercase theme-text-primary">
                    {localLight.backlightRisk}
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle p-2">
                  <div className="text-[10px] theme-text-muted">People / Crop</div>
                  <div className="mt-0.5 font-medium theme-text-primary">
                    {localPose
                      ? `${localPose.peopleCount} · ${localPose.cropLevel.replace('_', ' ')}`
                      : 'Scanning...'}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          {!analysis ? (
            <div className="studio-card rounded-2xl p-8 text-center space-y-2">
              <Sparkles className="h-8 w-8 theme-text-accent mx-auto" />
              <h3 className="text-base font-semibold theme-text-primary">
                Ready for Personalized Coaching
              </h3>
              <p className="text-xs theme-text-muted max-w-md mx-auto leading-relaxed">
                Click <strong>Analyze with AI Coach</strong> to receive lighting diagnostics, camera height & distance adjustments, background distraction checks, and natural pose ideas tailored to your skill level.
              </p>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="studio-card-highlight rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider theme-text-accent">
                      <span>{analysis.shotTypeDetected}</span>
                      {modelUsed && <span className="theme-text-muted">· {modelUsed}</span>}
                    </div>
                    <p className="mt-1.5 text-sm theme-text-primary leading-relaxed">
                      {analysis.sceneSummary}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => speechCoach.speak(analysis.spokenSummary, { force: true })}
                      className="theme-pill-accent inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium hover:opacity-90"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Read Aloud
                    </button>
                    {imageDataUrl && onSendToBeforeAfter && (
                      <button
                        type="button"
                        onClick={() => onSendToBeforeAfter(imageDataUrl)}
                        className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                      >
                        <Columns2 className="h-3.5 w-3.5 theme-text-accent" />
                        Retake in B/A
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-4 gap-3 border-t theme-border pt-4">
                  <ScoreRing score={analysis.overallTechnicalScore} label="Technical Craft" size="md" />
                  <ScoreRing score={analysis.lighting.score} label="Lighting" size="md" />
                  <ScoreRing score={analysis.framingAndComposition.score} label="Framing" size="md" />
                  <ScoreRing score={analysis.backgroundCheck.score} label="Clean Backdrop" size="md" />
                </div>
              </div>

              <div className="studio-card rounded-2xl p-5">
                <h3 className="text-sm font-bold theme-text-primary flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 theme-text-success" />
                  Top Quick Fixes for Your Next Click
                </h3>
                <ul className="mt-3 space-y-2">
                  {analysis.topQuickFixes.map((fix, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 rounded-xl theme-bg-subtle border theme-border p-3 text-xs theme-text-primary"
                    >
                      <span className="theme-pill-accent flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{fix}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="studio-card rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                    <Sun className="h-4 w-4 theme-text-accent" /> Lighting (
                    {analysis.lighting.condition.replace('_', ' ')})
                  </div>
                  <p className="theme-text-secondary leading-relaxed">{analysis.lighting.summary}</p>
                  {analysis.lighting.improvements.map((tip, i) => (
                    <div key={i} className="theme-text-accent">• {tip}</div>
                  ))}
                </div>

                <div className="studio-card rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                    <Camera className="h-4 w-4 theme-text-accent" /> Camera Angle & Distance
                  </div>
                  <p className="theme-text-secondary">
                    <strong className="theme-text-primary">Current:</strong>{' '}
                    {analysis.cameraPositioning.currentAngle}
                  </p>
                  <p className="theme-text-secondary">
                    <strong className="theme-text-primary">Distance:</strong>{' '}
                    {analysis.cameraPositioning.distanceGuidance}
                  </p>
                  <div className="theme-pill-accent rounded-lg p-2">
                    <strong>Action:</strong> {analysis.cameraPositioning.specificAction}
                  </div>
                </div>

                <div className="studio-card rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                    <Grid3X3 className="h-4 w-4 theme-text-success" /> Composition & Headroom
                  </div>
                  <p className="theme-text-secondary">{analysis.framingAndComposition.subjectPlacement}</p>
                  <p className="theme-text-muted">
                    <strong className="theme-text-primary">Headroom:</strong>{' '}
                    {analysis.framingAndComposition.headroomAssessment}
                  </p>
                  <p className="theme-text-muted">
                    <strong className="theme-text-primary">Crop:</strong>{' '}
                    {analysis.framingAndComposition.croppingFeedback}
                  </p>
                </div>

                <div className="studio-card rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                    <Eye className="h-4 w-4 theme-text-danger" /> Background Check
                  </div>
                  {analysis.backgroundCheck.distractionsFound.length > 0 ? (
                    <div className="space-y-1">
                      {analysis.backgroundCheck.distractionsFound.map((d, i) => (
                        <div key={i} className="flex items-start gap-1.5 theme-text-danger">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{d}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="theme-text-success">Clean backdrop with no major distractions!</div>
                  )}
                  {analysis.backgroundCheck.suggestions.map((s, i) => (
                    <div key={i} className="theme-text-secondary">• {s}</div>
                  ))}
                </div>
              </div>

              {analysis.poseGuidance.applicable && (
                <div className="studio-card rounded-2xl p-5 space-y-3 text-xs">
                  <h4 className="text-sm font-bold theme-text-primary">Natural Pose Guidance</h4>
                  <p className="theme-text-secondary">{analysis.poseGuidance.currentPoseNotes}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {analysis.poseGuidance.recommendedPoses.map((pose, idx) => (
                      <div key={idx} className="rounded-xl theme-bg-subtle border theme-border p-3 space-y-1">
                        <div className="font-semibold theme-text-accent">{pose.name}</div>
                        <p className="theme-text-primary">{pose.steps}</p>
                        <p className="theme-text-success">{pose.whyItWorks}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border theme-border theme-bg-subtle px-4 py-3 text-xs theme-text-secondary">
                <strong className="theme-text-accent">Beginner Note:</strong> {analysis.beginnerTip}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
