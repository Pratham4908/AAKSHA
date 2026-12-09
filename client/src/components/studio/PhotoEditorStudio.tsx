import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Columns2,
  Crop,
  Download,
  ImagePlus,
  Loader2,
  Redo2,
  RotateCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import type { LightingTelemetry, PhotoAnalysisResult } from '../../types';
import { analyzeImagePixels, extractImageDataFromSource } from '../../utils/lightingAnalyzer';
import {
  DEFAULT_EDITOR_ADJUSTMENTS,
  EDITOR_PRESETS,
  deriveAISuggestions,
  normalizeRotation,
  renderEditedPhotoToCanvas,
  type AISuggestionPlan,
  type CropAspect,
  type EditorAdjustments,
} from '../../utils/photoEditorMath';
import { CURATED_SHOWCASE_SAMPLES, generateSampleSceneDataUrl } from '../../utils/samplePhotos';

interface PhotoEditorStudioProps {
  initialImageDataUrl?: string | null;
}

const CROP_RATIOS: Array<{ id: CropAspect; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
  { id: '3:2', label: '3:2' },
];

export function PhotoEditorStudio({ initialImageDataUrl }: PhotoEditorStudioProps) {
  const { preferences } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragBeforeRef = useRef<EditorAdjustments | null>(null);

  const [originalDataUrl, setOriginalDataUrl] = useState<string>(
    () => initialImageDataUrl || generateSampleSceneDataUrl('golden_park_portrait'),
  );
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [telemetry, setTelemetry] = useState<LightingTelemetry | null>(null);

  const [past, setPast] = useState<EditorAdjustments[]>([]);
  const [adjustments, setAdjustments] = useState<EditorAdjustments>(DEFAULT_EDITOR_ADJUSTMENTS);
  const [future, setFuture] = useState<EditorAdjustments[]>([]);

  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [rendering, setRendering] = useState<boolean>(false);
  const [compareSplit, setCompareSplit] = useState<boolean>(true);
  const [splitPct, setSplitPct] = useState<number>(55);
  const [activePresetId, setActivePresetId] = useState<string>('original');

  const [aiAnalysis, setAiAnalysis] = useState<PhotoAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [appliedSuggestionIds, setAppliedSuggestionIds] = useState<string[]>([]);

  useEffect(() => {
    if (initialImageDataUrl) {
      setOriginalDataUrl(initialImageDataUrl);
      setPast([]);
      setFuture([]);
      setAdjustments(DEFAULT_EDITOR_ADJUSTMENTS);
      setActivePresetId('original');
      setAiAnalysis(null);
      setAppliedSuggestionIds([]);
    }
  }, [initialImageDataUrl]);

  // Decode original image cleanly without mutating original source
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setSourceImg(img);
      const sample = extractImageDataFromSource(img, 160, 120);
      if (sample) {
        setTelemetry(analyzeImagePixels(sample));
      }
    };
    img.src = originalDataUrl;
    return () => {
      cancelled = true;
    };
  }, [originalDataUrl]);

  // Non-destructive Canvas render loop whenever adjustments change
  useEffect(() => {
    if (!sourceImg) return;
    setRendering(true);
    const id = window.requestAnimationFrame(() => {
      try {
        const canvas = renderEditedPhotoToCanvas(sourceImg, adjustments, 1080);
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
      } finally {
        setRendering(false);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [sourceImg, adjustments]);

  const commitAdjustment = (next: EditorAdjustments, presetId = 'custom') => {
    dragBeforeRef.current = null;
    setPast((prev) => [...prev.slice(-24), adjustments]);
    setAdjustments(next);
    setFuture([]);
    setActivePresetId(presetId);
  };

  const beginSliderDrag = () => {
    if (!dragBeforeRef.current) {
      dragBeforeRef.current = adjustments;
    }
  };

  const endSliderDrag = () => {
    const startSnap = dragBeforeRef.current;
    dragBeforeRef.current = null;
    if (!startSnap) return;
    if (JSON.stringify(startSnap) !== JSON.stringify(adjustments)) {
      setPast((prev) => [...prev.slice(-24), startSnap]);
      setFuture([]);
    }
  };

  const handleSliderChange = (key: keyof EditorAdjustments, value: number) => {
    if (!dragBeforeRef.current) {
      dragBeforeRef.current = adjustments;
    }
    setAdjustments((prev) => ({ ...prev, [key]: value }));
    setActivePresetId('custom');
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = EDITOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    commitAdjustment({ ...adjustments, ...preset.values }, preset.id);
    showToast(`Applied ${preset.name} look.`, 'info');
  };

  const handleRotate90 = () => {
    const nextRot = normalizeRotation(adjustments.rotateDeg + 90);
    commitAdjustment({ ...adjustments, rotateDeg: nextRot }, activePresetId);
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [adjustments, ...prev]);
    setAdjustments(previous);
    setActivePresetId('custom');
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev, adjustments]);
    setAdjustments(next);
    setActivePresetId('custom');
  };

  const handleReset = () => {
    commitAdjustment(DEFAULT_EDITOR_ADJUSTMENTS, 'original');
    setAppliedSuggestionIds([]);
    showToast('Reset all edits back to original photo.', 'info');
  };

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOriginalDataUrl(reader.result);
        setPast([]);
        setFuture([]);
        setAdjustments(DEFAULT_EDITOR_ADJUSTMENTS);
        setActivePresetId('original');
        setAiAnalysis(null);
        setAiError(null);
        setAppliedSuggestionIds([]);
        showToast('Loaded photo into Enhancer & Color.', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const suggestions = useMemo(
    () => deriveAISuggestions(telemetry, aiAnalysis),
    [telemetry, aiAnalysis],
  );

  const modifiedCount = useMemo(
    () =>
      (Object.keys(DEFAULT_EDITOR_ADJUSTMENTS) as Array<keyof EditorAdjustments>).filter(
        (key) => adjustments[key] !== DEFAULT_EDITOR_ADJUSTMENTS[key],
      ).length,
    [adjustments],
  );

  const handleApplySuggestion = (plan: AISuggestionPlan) => {
    commitAdjustment({ ...adjustments, ...plan.patch }, 'ai_assisted');
    setAppliedSuggestionIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
    showToast(`Applied AI suggestion: ${plan.title}`, 'success');
  };

  const handleRunCloudAdvice = async () => {
    if (!originalDataUrl) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await apiClient.analyzePhoto({
        imageDataUrl: originalDataUrl,
        context: buildUserCoachContext(preferences, 'auto', 'color_grading_and_tone'),
        telemetry: telemetry ? (telemetry as unknown as Record<string, unknown>) : undefined,
      });
      setAiAnalysis(response.analysis);
      showToast('Gemini tonal coaching loaded below.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini advice right now.';
      setAiError(msg);
      showToast('Using on-device pixel suggestions (cloud AI unavailable).', 'info');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExport = (format: 'image/jpeg' | 'image/png') => {
    if (!sourceImg) return;
    setRendering(true);
    window.setTimeout(() => {
      try {
        const fullCanvas = renderEditedPhotoToCanvas(sourceImg, adjustments, 2400);
        const url = fullCanvas.toDataURL(format, 0.94);
        const link = document.createElement('a');
        link.href = url;
        link.download = `aaksha-edited.${format === 'image/png' ? 'png' : 'jpg'}`;
        link.click();
        showToast(`Exported ${format === 'image/png' ? 'PNG' : 'JPEG'} with your non-destructive edits.`, 'success');
      } finally {
        setRendering(false);
      }
    }, 10);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold">
            <Sliders className="h-3.5 w-3.5" />
            Non-Destructive Canvas Darkroom
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold theme-text-primary sm:text-3xl">
            Enhancer &amp; Color
          </h1>
          <p className="text-sm theme-text-secondary">
            Preserve your original upload, balance highlights and shadows, straighten horizons, and apply optional AI tone tweaks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <ImagePlus className="h-4 w-4 theme-text-accent" />
            Upload Photo
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            aria-label="Undo last adjustment"
            className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            aria-label="Redo adjustment"
            className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            Redo
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Main Editor Grid */}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
        {/* Left: Preview Canvas + Before/After Split Comparison */}
        <div className="space-y-4">
          <div className="studio-card overflow-hidden rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold theme-text-primary">Preview Canvas</span>
                {rendering ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Processing pixels…
                  </span>
                ) : (
                  <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-medium text-teal-300">
                    {modifiedCount === 0
                      ? 'Original preserved · No edits'
                      : `${modifiedCount} edit${modifiedCount === 1 ? '' : 's'} active · Non-destructive`}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setCompareSplit((prev) => !prev)}
                aria-pressed={compareSplit}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  compareSplit
                    ? 'studio-gradient-cta'
                    : 'theme-bg-subtle border theme-border theme-text-secondary hover:theme-text-primary'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {compareSplit ? 'Before / After Split: On' : 'Compare Before / After'}
              </button>
            </div>

            <div className="relative flex min-h-[320px] sm:min-h-[420px] items-center justify-center overflow-hidden rounded-2xl bg-black/75 border theme-border">
              {/* After (Edited) Layer */}
              <img
                src={previewDataUrl || originalDataUrl}
                alt="Edited photograph preview"
                className="max-h-[480px] w-full object-contain select-none"
              />

              {/* Before (Original) Clipped Overlay Layer */}
              {compareSplit && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={originalDataUrl}
                    alt="Original unedited photograph"
                    className="max-h-[480px] w-full object-contain select-none"
                  />
                </div>
              )}

              {compareSplit && (
                <>
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/85 shadow-[0_0_12px_rgba(0,0,0,0.9)]"
                    style={{ left: `${splitPct}%` }}
                  />
                  <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Original
                  </span>
                  <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-teal-600/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Enhanced
                  </span>
                </>
              )}
            </div>

            {compareSplit && (
              <div className="flex items-center gap-3 pt-1">
                <label htmlFor="split-slider" className="text-[11px] font-medium theme-text-muted shrink-0">
                  Split Curtain ({splitPct}%)
                </label>
                <input
                  id="split-slider"
                  type="range"
                  min={5}
                  max={95}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  className="w-full accent-pink-400"
                />
              </div>
            )}
          </div>

          {/* Sample Scene Quick Switcher & Export */}
          <div className="studio-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold theme-text-primary">Load Built-In Studio Sample</div>
              <div className="flex flex-wrap gap-1.5">
                {CURATED_SHOWCASE_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setOriginalDataUrl(generateSampleSceneDataUrl(sample.id));
                      setPast([]);
                      setFuture([]);
                      setAdjustments(DEFAULT_EDITOR_ADJUSTMENTS);
                      setActivePresetId('original');
                      setAiAnalysis(null);
                      setAppliedSuggestionIds([]);
                    }}
                    className="theme-btn-secondary rounded-lg px-2.5 py-1 text-[11px] font-medium"
                  >
                    {sample.category}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('image/jpeg')}
                className="studio-gradient-cta inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                Export JPEG
              </button>
              <button
                type="button"
                onClick={() => handleExport('image/png')}
                className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Export PNG
              </button>
            </div>
          </div>
        </div>

        {/* Right: Controls, Presets & Explainable AI Suggestions */}
        <div className="space-y-4">
          {/* Curated Presets */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold theme-text-primary">Color Presets</h2>
              <span className="text-[11px] theme-text-muted">One-click starting looks</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EDITOR_PRESETS.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileTap={effectiveReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={() => handleApplyPreset(preset.id)}
                    aria-pressed={selected}
                    className={`relative rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? 'theme-pill-accent border-[var(--accent-border)]'
                        : 'theme-bg-subtle theme-border hover:border-[var(--accent-border)]'
                    }`}
                  >
                    <div className="text-xs font-bold theme-text-primary">{preset.name}</div>
                    <div className="text-[10px] theme-text-muted leading-tight mt-0.5">{preset.subtitle}</div>
                  </motion.button>
                );
              })}
            </div>
          </section>

          {/* Crop & Rotate Geometry */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold theme-text-primary flex items-center gap-1.5">
                <Crop className="h-4 w-4 theme-text-accent" />
                Crop &amp; Horizon
              </h2>
              <button
                type="button"
                onClick={handleRotate90}
                className="theme-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              >
                <RotateCw className="h-3 w-3" />
                Rotate 90° ({adjustments.rotateDeg}°)
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Crop aspect ratios">
              {CROP_RATIOS.map((ratio) => {
                const active = adjustments.cropRatio === ratio.id;
                return (
                  <button
                    key={ratio.id}
                    type="button"
                    onClick={() =>
                      commitAdjustment({ ...adjustments, cropRatio: ratio.id }, activePresetId)
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      active
                        ? 'studio-gradient-cta'
                        : 'theme-bg-subtle border theme-border theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    {ratio.label}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="straighten-slider" className="theme-text-secondary">
                  Straighten Horizon
                </label>
                <span className="font-mono text-[11px] theme-text-primary">
                  {adjustments.straightenDeg > 0 ? '+' : ''}
                  {adjustments.straightenDeg}°
                </span>
              </div>
              <input
                id="straighten-slider"
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={adjustments.straightenDeg}
                onPointerDown={beginSliderDrag}
                onChange={(e) => handleSliderChange('straightenDeg', Number(e.target.value))}
                onPointerUp={endSliderDrag}
                onTouchEnd={endSliderDrag}
                onBlur={endSliderDrag}
                onKeyUp={endSliderDrag}
                className="w-full accent-teal-400"
              />
            </div>
          </section>

          {/* Tone & Color Sliders */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
            <h2 className="font-display text-sm font-bold theme-text-primary">Tone &amp; Color Sliders</h2>

            {(
              [
                { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
                { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
                { key: 'highlights', label: 'Highlights', min: -50, max: 50 },
                { key: 'shadows', label: 'Shadows', min: -50, max: 50 },
                { key: 'whiteBalance', label: 'White Balance (Cool ↔ Warm)', min: -50, max: 50 },
                { key: 'saturation', label: 'Saturation', min: -100, max: 50 },
              ] as const
            ).map((ctrl) => {
              const val = adjustments[ctrl.key];
              return (
                <div key={ctrl.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor={`slider-${ctrl.key}`} className="theme-text-secondary">
                      {ctrl.label}
                    </label>
                    <span className="font-mono text-[11px] theme-text-primary">
                      {val > 0 ? `+${val}` : val}
                    </span>
                  </div>
                  <input
                    id={`slider-${ctrl.key}`}
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={val}
                    onPointerDown={beginSliderDrag}
                    onChange={(e) => handleSliderChange(ctrl.key, Number(e.target.value))}
                    onPointerUp={endSliderDrag}
                    onTouchEnd={endSliderDrag}
                    onBlur={endSliderDrag}
                    onKeyUp={endSliderDrag}
                    className="w-full accent-pink-400"
                  />
                </div>
              );
            })}
          </section>

          {/* Optional AI Suggestions */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold theme-text-primary flex items-center gap-1.5">
                  <Wand2 className="h-4 w-4 text-pink-400" />
                  Optional AI Suggestions
                </h2>
                <p className="text-[11px] theme-text-muted">
                  Transparent adjustments derived from your pixels (nothing auto-applied).
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunCloudAdvice}
                disabled={aiLoading}
                className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-pink-400" />}
                {aiLoading ? 'Consulting Gemini…' : 'Ask Gemini Why'}
              </button>
            </div>

            {aiError && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {aiError}
              </div>
            )}

            <div className="space-y-2.5">
              {suggestions.map((plan) => {
                const applied = appliedSuggestionIds.includes(plan.id);
                return (
                  <div
                    key={plan.id}
                    className="rounded-2xl theme-bg-subtle border theme-border p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold theme-text-primary">{plan.title}</div>
                        <p className="mt-1 text-[11px] leading-relaxed theme-text-secondary">{plan.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplySuggestion(plan)}
                        className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                          applied ? 'bg-teal-500/20 text-teal-300 border border-teal-400/40' : 'studio-gradient-cta'
                        }`}
                      >
                        {applied && <Check className="h-3 w-3" />}
                        {applied ? 'Applied' : 'Apply'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
