import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Columns2, Sparkles, TrendingUp, Upload } from 'lucide-react';
import { compressImageFile } from '../../utils/imageHelpers';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { BeforeAfterResult } from '../../types';
import { generateSampleSceneDataUrl } from '../../utils/samplePhotos';
import { saveLocalSession } from '../../utils/localHistory';
import { saveCloudSession } from '../../services/firestoreService';

export function BeforeAfterStudio({ initialBeforeImage }: { initialBeforeImage?: string | null }) {
  const { user, preferences } = useAuth();
  const { showToast } = useToast();

  const [beforeImg, setBeforeImg] = useState<string | null>(initialBeforeImage || null);
  const [afterImg, setAfterImg] = useState<string | null>(null);
  const [sliderPct, setSliderPct] = useState(50);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BeforeAfterResult | null>(null);

  const handleLoadSamplePair = () => {
    setBeforeImg(generateSampleSceneDataUrl('backlit_before'));
    setAfterImg(generateSampleSceneDataUrl('window_after'));
    setResult(null);
  };

  const handleUpload = (slot: 'before' | 'after') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1024, 0.84);
      if (slot === 'before') setBeforeImg(compressed);
      else setAfterImg(compressed);
      setResult(null);
    } catch {
      showToast('Unable to decode image.', 'error');
    }
  };

  const handleAnalyze = async () => {
    if (!beforeImg || !afterImg) {
      showToast('Upload both a Before photo and an After retake first.', 'info');
      return;
    }
    setLoading(true);
    try {
      const { result: res } = await apiClient.compareBeforeAfter({
        beforeImage: beforeImg,
        afterImage: afterImg,
        context: buildUserCoachContext(preferences, preferences.defaultCategory, 'before and after improvement'),
      });
      setResult(res);

      const session = {
        id: `ba-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'before_after' as const,
        title: `Before (${res.scoreBefore}) → After (${res.scoreAfter})`,
        category: preferences.defaultCategory,
        technicalScore: res.scoreAfter,
        summary: res.headline,
        topTips: res.whatImproved,
        thumbnailDataUrl: preferences.saveLocalThumbnails ? afterImg : undefined,
      };
      await saveLocalSession(session);
      if (user && preferences.syncHistoryToCloud) {
        await saveCloudSession(user.uid, session, false).catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Comparison failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const delta = result ? result.scoreAfter - result.scoreBefore : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Columns2 className="h-3.5 w-3.5" />
            Before & After Progress Lab
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Before & After Comparison
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            See exactly how shifting your light, angle, pose, or framing transforms a shot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSamplePair}
            className="theme-btn-secondary rounded-xl px-3.5 py-2.5 text-xs font-medium"
          >
            Load Sample Before & After
          </button>
          <button
            type="button"
            disabled={!beforeImg || !afterImg || loading}
            onClick={handleAnalyze}
            className="theme-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Analyzing Delta...' : 'Analyze Improvements'}
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[
          { slot: 'before' as const, label: 'BEFORE (Original Attempt)', img: beforeImg },
          { slot: 'after' as const, label: 'AFTER (Adjusted Retake)', img: afterImg },
        ].map((item) => (
          <div key={item.slot} className="studio-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider theme-text-muted">
                {item.label}
              </span>
              <label className="theme-btn-secondary cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium">
                <Upload className="h-3.5 w-3.5 theme-text-accent" />
                {item.img ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUpload(item.slot)}
                  className="hidden"
                />
              </label>
            </div>
            {item.img ? (
              <motion.img
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                src={item.img}
                alt={item.label}
                className="h-60 w-full rounded-xl object-contain bg-black/50 border theme-border"
              />
            ) : (
              <div className="flex h-60 items-center justify-center rounded-xl border border-dashed theme-border theme-bg-subtle text-xs theme-text-muted">
                Upload {item.slot} photo
              </div>
            )}
          </div>
        ))}
      </div>

      {beforeImg && afterImg && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="studio-card rounded-2xl p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold theme-text-primary">Interactive Split Preview</span>
            <span className="text-xs theme-text-muted">Drag slider to compare framing & light</span>
          </div>
          <div className="relative mx-auto h-80 max-w-2xl overflow-hidden rounded-xl border theme-border bg-black select-none">
            <img
              src={afterImg}
              alt="After full"
              className="absolute inset-0 h-full w-full object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
            >
              <img
                src={beforeImg}
                alt="Before clipped"
                className="h-full w-full object-contain"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 shadow-[0_0_12px_var(--accent)]"
              style={{ left: `${sliderPct}%`, backgroundColor: 'var(--accent)' }}
            >
              <div
                className="absolute top-1/2 -left-3 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full shadow-md text-[10px] font-bold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                ↔
              </div>
            </div>
            <span className="absolute left-3 top-3 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
              Before
            </span>
            <span
              className="absolute right-3 top-3 rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              After
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={95}
            value={sliderPct}
            onChange={(e) => setSliderPct(Number(e.target.value))}
            className="mx-auto mt-3 block w-full max-w-2xl"
            style={{ accentColor: 'var(--accent)' }}
          />
        </motion.div>
      )}

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="studio-card-highlight rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider theme-text-accent">
                Before vs After Breakdown
              </div>
              <h3 className="mt-1 text-xl font-bold theme-text-primary">{result.headline}</h3>
            </div>
            <div className="flex items-center gap-3 rounded-xl border theme-border theme-bg-subtle px-4 py-2.5">
              <div className="text-center">
                <div className="text-[10px] theme-text-muted">Before</div>
                <div className="font-mono text-lg font-bold theme-text-secondary">{result.scoreBefore}</div>
              </div>
              <ArrowRight className="h-4 w-4 theme-text-accent" />
              <div className="text-center">
                <div className="text-[10px] theme-text-muted">After</div>
                <div className="font-mono text-lg font-bold theme-text-success">{result.scoreAfter}</div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                  delta >= 0 ? 'theme-pill-success' : 'theme-pill-danger'
                }`}
              >
                <TrendingUp className="h-3 w-3" />
                {delta >= 0 ? `+${delta}` : delta}
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: 'Lighting Change', val: result.deltaBreakdown.lightingChange },
              { label: 'Framing Change', val: result.deltaBreakdown.framingChange },
              { label: 'Pose & Camera Angle', val: result.deltaBreakdown.poseAndAngleChange },
              { label: 'Background Cleanliness', val: result.deltaBreakdown.backgroundChange },
            ].map((item) => (
              <div key={item.label} className="rounded-xl theme-bg-subtle border theme-border p-3.5">
                <div className="text-xs font-semibold theme-text-accent">{item.label}</div>
                <p className="mt-1 text-xs theme-text-secondary leading-relaxed">{item.val}</p>
              </div>
            ))}
          </div>

          <div className="theme-pill-success rounded-xl p-4 text-xs space-y-1.5">
            <div className="font-semibold">Key Wins</div>
            {result.whatImproved.map((w, i) => (
              <div key={i}>• {w}</div>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row text-xs">
            <div className="flex-1 rounded-xl theme-bg-subtle border theme-border p-3 theme-text-secondary">
              <strong className="theme-text-accent">One more micro-tweak:</strong> {result.oneMoreTweak}
            </div>
            <div className="flex-1 rounded-xl theme-bg-subtle border theme-border p-3 theme-text-secondary">
              <strong className="theme-text-primary">Takeaway rule:</strong> {result.lessonTakeaway}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
