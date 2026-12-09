import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  Camera,
  CheckCircle2,
  Columns2,
  Eye,
  Grid3X3,
  ImagePlus,
  Layers,
  Palette,
  Sliders,
  Sparkles,
  Sun,
  Thermometer,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { compressImageFile, loadHtmlImage } from '../../utils/imageHelpers';
import {
  analyzeCompositionEdges,
  analyzeImagePixels,
  buildClippingMaskDataUrl,
  extractImageDataFromSource,
  type CompositionEdgeDiagnostics,
} from '../../utils/lightingAnalyzer';
import { evaluatePoseGeometry } from '../../utils/poseGeometry';
import {
  CURATED_SHOWCASE_SAMPLES,
  generateSampleSceneDataUrl,
  type SampleSceneId,
} from '../../utils/samplePhotos';
import { detectPoseOnImageElement } from '../../services/mediapipeService';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { STUDIO_EASE } from '../../utils/motion';
import { speechCoach } from '../../utils/speechCoach';
import { ScoreRing } from '../common/ScoreRing';
import { ViewfinderOverlays } from '../camera/ViewfinderOverlays';
import { saveLocalSession } from '../../utils/localHistory';
import { saveCloudSession } from '../../services/firestoreService';
import type {
  CompositionGridMode,
  LightingTelemetry,
  PhotoAnalysisResult,
  PhotoCategory,
  PoseGeometryTelemetry,
} from '../../types';

interface PhotoAnalysisStudioProps {
  initialImageDataUrl?: string | null;
  onSendToBeforeAfter?: (beforeDataUrl: string) => void;
  onSendToEditor?: (imageDataUrl: string) => void;
}

const SCAN_STAGES = [
  'Reading 32-bin histogram & exposure balance...',
  'Checking headroom & rule-of-thirds geometry...',
  'Scanning background edges for distractions...',
  'Crafting actionable camera & pose tips...',
];

const LAB_OVERLAY_OPTIONS: Array<{ id: CompositionGridMode; label: string }> = [
  { id: 'thirds', label: 'Thirds' },
  { id: 'golden_spiral', label: 'Golden Spiral' },
  { id: 'crosshair', label: 'Crosshair' },
  { id: 'off', label: 'Off' },
];

export function PhotoAnalysisStudio({
  initialImageDataUrl,
  onSendToBeforeAfter,
  onSendToEditor,
}: PhotoAnalysisStudioProps) {
  const { user, preferences } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const { showToast } = useToast();

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(initialImageDataUrl || null);
  const [category, setCategory] = useState<PhotoCategory>(preferences.defaultCategory);
  const [goal, setGoal] = useState('Natural portrait / clean light & composition');
  const [overlayMode, setOverlayMode] = useState<CompositionGridMode>('thirds');
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [showClippingMask, setShowClippingMask] = useState(false);
  const [clippingMaskUrl, setClippingMaskUrl] = useState<string | null>(null);
  const [previewLightFix, setPreviewLightFix] = useState(false);

  const [localLight, setLocalLight] = useState<LightingTelemetry | null>(null);
  const [localEdges, setLocalEdges] = useState<CompositionEdgeDiagnostics | null>(null);
  const [localPose, setLocalPose] = useState<PoseGeometryTelemetry | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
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
        setLocalEdges(analyzeCompositionEdges(px));
      }
      setClippingMaskUrl(buildClippingMaskDataUrl(img));

      const poses = await detectPoseOnImageElement(img).catch(() => []);
      const poseStats = evaluatePoseGeometry(poses);
      setLocalPose(poseStats);
      return { lightStats, poseStats };
    } catch {
      return { lightStats: null, poseStats: null };
    }
  };

  useEffect(() => {
    if (initialImageDataUrl) {
      setImageDataUrl(initialImageDataUrl);
      setAnalysis(null);
      setAnalysisError(null);
      setShowClippingMask(false);
      setPreviewLightFix(false);
      void runLocalPreScan(initialImageDataUrl);
    }
  }, [initialImageDataUrl]);

  const loadSample = async (id: SampleSceneId) => {
    const sampleUrl = generateSampleSceneDataUrl(id);
    if (!sampleUrl) return;
    setImageDataUrl(sampleUrl);
    setAnalysis(null);
    setAnalysisError(null);
    setShowClippingMask(false);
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
      setAnalysisError(null);
      setShowClippingMask(false);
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
    setAnalysisError(null);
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
      const msg = err instanceof Error ? err.message : 'Photo analysis failed.';
      setAnalysisError(msg);
      showToast(msg, 'error');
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
            Analysis Lab · Optical &amp; AI Critique
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold theme-text-primary sm:text-3xl">
            Analysis Lab
          </h1>
          <p className="mt-1 text-sm theme-text-secondary">
            Inspect 32-bin histogram, highlight/shadow clipping masks, color palette, tilt diagnostics, and optional Gemini vision coaching.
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
          <span className="theme-text-muted">Try curated sample:</span>
          {CURATED_SHOWCASE_SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSample(s.id)}
              className="theme-btn-secondary rounded-full px-3 py-1 text-[11px] font-medium"
            >
              {s.title}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="space-y-4 lg:col-span-6">
          <div className="studio-card overflow-hidden rounded-2xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs theme-text-muted">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Composition overlay selector">
                <Grid3X3 className="h-3.5 w-3.5 theme-text-accent mr-0.5" />
                {LAB_OVERLAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={compareOriginal}
                    onClick={() => setOverlayMode(opt.id)}
                    aria-pressed={!compareOriginal && overlayMode === opt.id}
                    className={`rounded-lg px-2 py-1 text-[11px] font-medium transition disabled:opacity-45 ${
                      !compareOriginal && overlayMode === opt.id
                        ? 'theme-pill-accent'
                        : 'theme-bg-subtle theme-text-muted hover:theme-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {imageDataUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCompareOriginal((v) => !v)}
                      aria-pressed={compareOriginal}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                        compareOriginal ? 'studio-gradient-cta' : 'theme-bg-subtle theme-text-secondary hover:theme-text-primary'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      {compareOriginal ? 'Viewing Original' : 'Original'}
                    </button>

                    <button
                      type="button"
                      disabled={compareOriginal || !clippingMaskUrl}
                      onClick={() => setShowClippingMask((v) => !v)}
                      aria-pressed={!compareOriginal && showClippingMask}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-45 ${
                        !compareOriginal && showClippingMask
                          ? 'theme-pill-danger'
                          : 'theme-bg-subtle theme-text-secondary hover:theme-text-primary'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      Clipping Mask
                    </button>

                    <button
                      type="button"
                      disabled={compareOriginal}
                      onClick={() => setPreviewLightFix((v) => !v)}
                      aria-pressed={!compareOriginal && previewLightFix}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-45 ${
                        !compareOriginal && previewLightFix ? 'theme-pill-success' : 'theme-bg-subtle theme-text-muted'
                      }`}
                    >
                      <Wand2 className="h-3 w-3" />
                      Light Preview
                    </button>
                  </>
                )}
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
                  alt="Uploaded photograph under optical and composition review"
                  style={{ filter: compareOriginal ? 'none' : getPreviewFilterStyle(), transition: 'filter 280ms ease' }}
                  className="max-h-[430px] w-full object-contain mx-auto"
                />

                <AnimatePresence>
                  {!compareOriginal && showClippingMask && clippingMaskUrl && (
                    <motion.img
                      initial={effectiveReducedMotion ? false : { opacity: 0 }}
                      animate={{ opacity: 0.9 }}
                      exit={effectiveReducedMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: effectiveReducedMotion ? 0.01 : 0.22 }}
                      src={clippingMaskUrl}
                      alt="Highlight red and shadow cyan clipping overlay mask"
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />
                  )}
                </AnimatePresence>

                {!compareOriginal && overlayMode !== 'off' && !analyzing && (
                  <ViewfinderOverlays
                    gridMode={overlayMode}
                    showPoseGhost={false}
                    showFocusBracket={false}
                    horizonTiltDeg={
                      localPose && localPose.peopleCount > 0
                        ? localPose.horizonTiltDeg
                        : localEdges?.estimatedHorizonTiltDeg
                    }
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
            {!compareOriginal && showClippingMask && (
              <div className="flex items-center justify-between rounded-xl theme-bg-subtle px-3 py-1.5 text-[11px]">
                <span className="text-rose-300 font-medium">Red = Clipped Highlights (&gt;246)</span>
                <span className="text-cyan-300 font-medium">Cyan = Crushed Shadows (&lt;16)</span>
              </div>
            )}

            {imageDataUrl && onSendToEditor && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t theme-border">
                <span className="text-[11px] theme-text-muted">
                  Ready to adjust exposure, white balance, or crop?
                </span>
                <button
                  type="button"
                  onClick={() => onSendToEditor(imageDataUrl)}
                  className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <Sliders className="h-3.5 w-3.5 theme-text-accent" />
                  Open in Enhancer &amp; Color
                </button>
              </div>
            )}
          </div>

          {localLight && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="studio-card rounded-2xl p-4 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold theme-text-primary flex items-center gap-1.5">
                  <Activity className="h-4 w-4 text-teal-400" />
                  32-Bin Luminance &amp; Optical Telemetry
                </span>
                <span className="theme-pill-success rounded-full px-2 py-0.5 text-[10px] font-semibold">
                  On-Device · Instant
                </span>
              </div>

              {/* 32-Bin Luminance Histogram */}
              <div className="rounded-xl theme-bg-subtle border theme-border p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold theme-text-primary">Luminance Distribution (32 bins)</span>
                  <span className="font-mono theme-text-accent">{localLight.lightingType}</span>
                </div>
                <div className="flex h-16 items-end gap-[2px] pt-1" role="img" aria-label="32-bin luminance histogram">
                  {(localLight.histogramBins32 || localLight.histogramBins).map((val, idx) => (
                    <motion.div
                      key={`${imageDataUrl}-${idx}`}
                      initial={effectiveReducedMotion ? false : { scaleY: 0.08 }}
                      animate={{ scaleY: 1 }}
                      transition={{
                        duration: effectiveReducedMotion ? 0.01 : 0.34,
                        delay: effectiveReducedMotion ? 0 : idx * 0.01,
                        ease: STUDIO_EASE,
                      }}
                      className="flex-1 rounded-t-[2px]"
                      style={{
                        height: `${Math.max(6, val)}%`,
                        originY: 1,
                        backgroundColor:
                          idx <= 4
                            ? '#38bdf8'
                            : idx >= 27 && localLight.clippedHighlightsPct > 7
                              ? '#fb7185'
                              : idx >= 18
                                ? '#f472b6'
                                : '#a78bfa',
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between font-mono text-[10px] theme-text-muted">
                  <span>Shadows ({localLight.crushedShadowsPct}% crush)</span>
                  <span>Midtones ({localLight.brightness}/255)</span>
                  <span>Highlights ({localLight.clippedHighlightsPct}% clip)</span>
                </div>
              </div>

              {/* Optical Metric Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-xl theme-bg-subtle border theme-border p-2.5">
                  <div className="text-[10px] theme-text-muted flex items-center justify-center gap-1">
                    <Thermometer className="h-3 w-3 text-amber-400" />
                    Color Temp
                  </div>
                  <div className="mt-1 font-mono font-bold theme-text-primary">
                    ~{localLight.estimatedKelvin}K
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-2.5">
                  <div className="text-[10px] theme-text-muted">Highlight Clip</div>
                  <div
                    className={`mt-1 font-mono font-bold ${
                      localLight.clippedHighlightsPct > 7 ? 'text-rose-400' : 'text-teal-300'
                    }`}
                  >
                    {localLight.clippedHighlightsPct}%
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-2.5">
                  <div className="text-[10px] theme-text-muted">
                    {localPose && localPose.peopleCount > 0 ? 'Tilt / Headroom' : 'Horizon Tilt'}
                  </div>
                  <div className="mt-1 font-mono font-bold theme-text-primary">
                    {localPose && localPose.peopleCount > 0
                      ? `${localPose.horizonTiltDeg}° / ${localPose.headroomPct}%`
                      : localEdges
                        ? `${localEdges.estimatedHorizonTiltDeg}°`
                        : '—'}
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-2.5">
                  <div className="text-[10px] theme-text-muted">Edge Cleanliness</div>
                  <div className="mt-1 font-mono font-bold theme-text-accent">
                    {localLight.backgroundClutterScore}%
                  </div>
                </div>
              </div>

              {/* Dominant 5-Swatch Palette */}
              {localLight.dominantPalette?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold theme-text-primary">
                    <Palette className="h-3.5 w-3.5 theme-text-accent" />
                    Dominant Color Palette
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {localLight.dominantPalette.map((hex) => (
                      <div key={hex} className="rounded-xl theme-bg-subtle border theme-border p-1.5 text-center">
                        <div
                          className="h-7 w-full rounded-lg border border-white/10"
                          style={{ backgroundColor: hex }}
                          aria-label={`Color swatch ${hex}`}
                        />
                        <div className="mt-1 font-mono text-[10px] theme-text-secondary">{hex}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Practical On-Device Next-Shot Guidance */}
              <div className="rounded-xl theme-bg-subtle border theme-border p-3 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider theme-text-accent">
                  Practical Pixel &amp; Framing Cues
                </div>
                {localLight.advice.map((tip, i) => (
                  <div key={`adv-${i}`} className="theme-text-secondary">• {tip}</div>
                ))}
                {localEdges && (
                  <div className="theme-text-secondary">
                    • <strong className="theme-text-primary">Edge &amp; Composition:</strong> {localEdges.subjectBalanceCue} (Edge density {localEdges.edgeDensityPct}%)
                  </div>
                )}
                {(localPose?.peopleCount ? localPose.liveCues : []).map((cue, i) => (
                  <div key={`pose-${i}`} className="theme-text-primary font-medium">• {cue}</div>
                ))}
              </div>
            </motion.div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-6">
          {analysisError && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Cloud AI Critique Error
              </div>
              <p className="text-rose-200/85">{analysisError}</p>
            </div>
          )}

          {!analysis ? (
            <div className="studio-card rounded-2xl p-8 text-center space-y-3">
              <Sparkles className="h-8 w-8 theme-text-accent mx-auto" />
              <h3 className="text-base font-semibold theme-text-primary">
                Ready for Gemini Multimodal Coaching
              </h3>
              <p className="text-xs theme-text-muted max-w-md mx-auto leading-relaxed">
                On-device telemetry (32-bin histogram, clipping mask, Kelvin estimate, palette &amp; tilt) runs immediately on load. Click{' '}
                <strong>Analyze with AI Coach</strong> whenever you want Gemini to inspect the frame for lighting, background cleanup, and next-shot adjustments.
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
