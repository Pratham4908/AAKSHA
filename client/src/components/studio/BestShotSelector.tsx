import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Award, Plus, Sparkles, Trash2 } from 'lucide-react';
import { compressImageFile } from '../../utils/imageHelpers';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { BestShotResult } from '../../types';
import { generateSampleSceneDataUrl } from '../../utils/samplePhotos';
import { saveLocalSession } from '../../utils/localHistory';
import { saveCloudSession } from '../../services/firestoreService';

export function BestShotSelector({ initialPhotos }: { initialPhotos?: string[] }) {
  const { user, preferences } = useAuth();
  const { showToast } = useToast();

  const [photos, setPhotos] = useState<string[]>(initialPhotos || []);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BestShotResult | null>(null);

  const handleLoadSamples = () => {
    setPhotos([
      generateSampleSceneDataUrl('backlit_before'),
      generateSampleSceneDataUrl('window_after'),
      generateSampleSceneDataUrl('cluttered_street_take'),
    ]);
    setResult(null);
  };

  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - photos.length);
    if (files.length === 0) return;

    try {
      const compressed = await Promise.all(files.map((f) => compressImageFile(f, 960, 0.82)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 4));
      setResult(null);
    } catch {
      showToast('Failed to read one or more selected images.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const removeAt = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
    setResult(null);
  };

  const handleCompare = async () => {
    if (photos.length < 2) {
      showToast('Add at least 2 photos to compare.', 'info');
      return;
    }
    setLoading(true);
    try {
      const { result: res } = await apiClient.compareBestShots({
        images: photos,
        context: buildUserCoachContext(preferences, preferences.defaultCategory, 'best shot selection'),
      });
      setResult(res);

      const winnerThumb = photos[res.winnerIndex];
      const session = {
        id: `best-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'best_shot' as const,
        title: `Best Shot Picker (${photos.length} candidates)`,
        category: preferences.defaultCategory,
        technicalScore:
          res.comparisons.find((c) => c.photoIndex === res.winnerIndex)?.technicalScore ?? 85,
        summary: res.winnerReason,
        topTips: [res.nextTimeTip],
        thumbnailDataUrl: preferences.saveLocalThumbnails ? winnerThumb : undefined,
      };
      await saveLocalSession(session);
      if (user && preferences.syncHistoryToCloud) {
        await saveCloudSession(user.uid, session, false).catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Best shot comparison failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Award className="h-3.5 w-3.5" />
            Multi-Photo Technical Ranking
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">Best Shot Selection</h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Upload 2 to 4 takes from the same shoot. AAKSHA compares lighting, framing, background clutter, and sharpness — never physical appearance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSamples}
            className="theme-btn-secondary rounded-xl px-3.5 py-2.5 text-xs font-medium"
          >
            Load 3 Sample Takes
          </button>
          <button
            type="button"
            disabled={loading || photos.length < 2}
            onClick={handleCompare}
            className="theme-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Comparing Shots...' : `Compare ${photos.length} Photos`}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {photos.map((src, idx) => {
          const isWinner = result?.winnerIndex === idx;
          const stats = result?.comparisons.find((c) => c.photoIndex === idx);
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`studio-card relative overflow-hidden rounded-2xl ${
                isWinner ? 'ring-2' : ''
              }`}
              style={
                isWinner
                  ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 2px var(--accent-soft)' }
                  : undefined
              }
            >
              {isWinner && (
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-lg"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Award className="h-3 w-3" />
                  Best Shot #{idx + 1}
                </motion.div>
              )}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="absolute right-2.5 top-2.5 z-10 rounded-lg bg-black/70 p-1.5 text-white hover:bg-rose-600 transition"
                aria-label={`Remove shot ${idx + 1}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              <img
                src={src}
                alt={`Candidate ${idx + 1}`}
                className="h-56 w-full object-cover bg-black/60"
              />

              <div className="p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold theme-text-primary">Take #{idx + 1}</span>
                  {stats && (
                    <span className="font-mono font-bold theme-text-accent">
                      {stats.technicalScore}/100
                    </span>
                  )}
                </div>

                {stats && (
                  <>
                    <div className="grid grid-cols-3 gap-1 text-[10px] theme-text-muted">
                      <div className="rounded theme-bg-subtle px-1.5 py-1 text-center">
                        Light <strong className="theme-text-primary">{stats.lightingScore}</strong>
                      </div>
                      <div className="rounded theme-bg-subtle px-1.5 py-1 text-center">
                        Frame <strong className="theme-text-primary">{stats.framingScore}</strong>
                      </div>
                      <div className="rounded theme-bg-subtle px-1.5 py-1 text-center">
                        Bg <strong className="theme-text-primary">{stats.backgroundScore}</strong>
                      </div>
                    </div>
                    {stats.strengths.length > 0 && (
                      <p className="theme-text-success">+ {stats.strengths[0]}</p>
                    )}
                    {stats.misses.length > 0 && (
                      <p className="theme-text-muted">• {stats.misses[0]}</p>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          );
        })}

        {photos.length < 4 && (
          <label className="studio-card studio-card-interactive flex h-72 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed theme-border p-6 text-center">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Plus className="h-6 w-6" />
            </div>
            <span className="mt-3 text-sm font-semibold theme-text-primary">Add Candidate Photo</span>
            <span className="mt-1 text-xs theme-text-muted">
              {photos.length === 0 ? 'Select 2–4 photos' : `${4 - photos.length} slot(s) remaining`}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleAddFiles}
              className="hidden"
            />
          </label>
        )}
      </div>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="studio-card-highlight rounded-2xl p-6 space-y-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wider theme-text-accent">
            Coach Verdict · Shot #{result.winnerIndex + 1} Wins
          </div>
          <h3 className="text-xl font-bold theme-text-primary">{result.headline}</h3>
          <p className="text-sm theme-text-secondary leading-relaxed">{result.winnerReason}</p>
          <div className="theme-pill-accent rounded-xl p-3.5 text-xs">
            <strong>Next shoot tip:</strong> {result.nextTimeTip}
          </div>
        </motion.div>
      )}
    </div>
  );
}
