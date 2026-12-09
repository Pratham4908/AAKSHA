import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  Award,
  BarChart3,
  Camera,
  Cloud,
  Columns2,
  Compass,
  GraduationCap,
  HardDrive,
  History,
  LayoutDashboard,
  MapPin,
  Sliders,
  Sparkles,
  Sun,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { listCloudSessions } from '../../services/firestoreService';
import type { CoachingSessionRecord } from '../../types';
import { LEARNING_LESSONS } from '../../utils/learningModules';
import { listLocalSessions } from '../../utils/localHistory';
import { STUDIO_EASE, getStaggerContainer, getStaggerItem } from '../../utils/motion';
import type { AppRoute } from '../../utils/router';
import { SessionHistory } from '../profile/SessionHistory';

interface AIDashboardProps {
  onNavigate: (route: AppRoute) => void;
}

function readLocalCompletedLessonsCount(): number {
  try {
    const raw = localStorage.getItem('aaksha_completed_lessons');
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function readFavoriteSpotsCount(): number {
  try {
    const raw = localStorage.getItem('aaksha_favorite_spots');
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

const MODE_LABELS: Record<CoachingSessionRecord['mode'], string> = {
  live_capture: 'Live Camera',
  photo_analysis: 'Analysis Lab',
  best_shot: 'Best Shot',
  before_after: 'Before & After',
  learning: 'Practice Drill',
};

export function AIDashboard({ onNavigate }: AIDashboardProps) {
  const { user, localProfileName, preferences, firebaseEnabled } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const [viewMode, setViewMode] = useState<'overview' | 'sessions'>('overview');
  const [sessions, setSessions] = useState<CoachingSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [completedLessons, setCompletedLessons] = useState(0);
  const [savedSpotsCount, setSavedSpotsCount] = useState(0);

  useEffect(() => {
    setCompletedLessons(readLocalCompletedLessonsCount());
    setSavedSpotsCount(readFavoriteSpotsCount());
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      setLoading(true);
      try {
        const local = await listLocalSessions();
        let merged = [...local];

        if (user && firebaseEnabled) {
          try {
            const cloud = await listCloudSessions(user.uid);
            const map = new Map<string, CoachingSessionRecord>();
            for (const item of cloud) map.set(item.id, item);
            for (const item of local) {
              const existing = map.get(item.id);
              map.set(item.id, { ...existing, ...item });
            }
            merged = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
          } catch {
            // Fall back cleanly to local browser sessions when cloud read is unavailable
          }
        }
        if (!cancelled) {
          setSessions(merged);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [user, firebaseEnabled]);

  const stats = useMemo(() => {
    if (sessions.length === 0) {
      return {
        avgScore: null as number | null,
        bestScore: null as number | null,
        trendDelta: null as number | null,
        modeCounts: {} as Record<string, number>,
        topCategory: null as string | null,
        recentTrend: [] as CoachingSessionRecord[],
      };
    }

    const total = sessions.reduce((acc, s) => acc + s.technicalScore, 0);
    const avgScore = Math.round(total / sessions.length);
    const bestScore = Math.max(...sessions.map((s) => s.technicalScore));

    // Recent trend from oldest -> newest across latest 10 entries
    const ordered = [...sessions].sort((a, b) => a.createdAt - b.createdAt);
    const recentTrend = ordered.slice(-10);

    // Trend delta only when at least 2 real sessions exist
    const trendDelta =
      ordered.length >= 2
        ? ordered[ordered.length - 1].technicalScore - ordered[ordered.length - 2].technicalScore
        : null;

    const modeCounts: Record<string, number> = {};
    const catCounts: Record<string, number> = {};
    for (const s of sessions) {
      modeCounts[s.mode] = (modeCounts[s.mode] || 0) + 1;
      if (s.category) {
        catCounts[s.category] = (catCounts[s.category] || 0) + 1;
      }
    }

    const topCategoryEntry = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0];

    return {
      avgScore,
      bestScore,
      trendDelta,
      modeCounts,
      topCategory: topCategoryEntry ? topCategoryEntry[0] : null,
      recentTrend,
    };
  }, [sessions]);

  const cloudSyncActive = Boolean(
    user?.provider === 'firebase' && firebaseEnabled && preferences.syncHistoryToCloud,
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Header & View Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <LayoutDashboard className="h-3.5 w-3.5" />
            AI Dashboard · Real Practice Telemetry
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold theme-text-primary sm:text-3xl">
            Photography Studio Dashboard
          </h1>
          <p className="mt-1 text-sm theme-text-secondary flex flex-wrap items-center gap-2">
            {cloudSyncActive ? (
              <span className="inline-flex items-center gap-1.5 text-teal-300 font-medium">
                <Cloud className="h-4 w-4" />
                Firebase Cloud Sync Active ({user?.displayName || user?.email}) + Local IndexedDB
              </span>
            ) : user ? (
              <span className="inline-flex items-center gap-1.5 theme-text-accent font-medium">
                <UserCheck className="h-4 w-4" />
                Signed In via Studio Auth ({user.displayName || user.email}) · Isolated Browser Storage (Cloud Sync Inactive)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 theme-text-muted">
                <HardDrive className="h-4 w-4 theme-text-accent" />
                Local Browser History Only{localProfileName ? ` (${localProfileName})` : ' · Guest Mode'} — Cloud Sync Inactive
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl theme-bg-subtle border theme-border p-1">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'overview' ? 'studio-gradient-cta' : 'theme-text-muted hover:theme-text-primary'
              }`}
            >
              Overview &amp; Trends
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sessions')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'sessions' ? 'studio-gradient-cta' : 'theme-text-muted hover:theme-text-primary'
              }`}
            >
              Saved Sessions ({sessions.length})
            </button>
          </div>

          {!cloudSyncActive && (
            <button
              type="button"
              onClick={() => onNavigate('/signin')}
              className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <UserCheck className="h-3.5 w-3.5 theme-text-accent" />
              Account / Sync
            </button>
          )}
        </div>
      </div>

      {viewMode === 'sessions' ? (
        <SessionHistory />
      ) : (
        <>
          {/* Honest Metric Tiles (Strictly Derived from Real Saved Data) */}
          <motion.div
            variants={getStaggerContainer(effectiveReducedMotion)}
            initial="hidden"
            animate="show"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <motion.div variants={getStaggerItem(effectiveReducedMotion)} className="studio-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs theme-text-muted">
                <span>Saved Sessions</span>
                <History className="h-4 w-4 theme-text-accent" />
              </div>
              <div className="font-mono text-2xl font-extrabold theme-text-primary">
                {loading ? '…' : sessions.length}
              </div>
              <div className="text-[11px] theme-text-secondary">
                {sessions.length === 0
                  ? 'No saved analyses or live shoots yet'
                  : `Latest in ${MODE_LABELS[sessions[0].mode]}`}
              </div>
            </motion.div>

            <motion.div variants={getStaggerItem(effectiveReducedMotion)} className="studio-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs theme-text-muted">
                <span>Average Craft Score</span>
                <Activity className="h-4 w-4 text-teal-400" />
              </div>
              <div className="font-mono text-2xl font-extrabold theme-text-primary">
                {loading ? '…' : stats.avgScore !== null ? `${stats.avgScore}/100` : '—'}
              </div>
              <div className="text-[11px] theme-text-secondary">
                {stats.bestScore !== null
                  ? `Personal best: ${stats.bestScore}/100`
                  : 'Derived once you save your first shot'}
              </div>
            </motion.div>

            <motion.div variants={getStaggerItem(effectiveReducedMotion)} className="studio-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs theme-text-muted">
                <span>Score Delta (Latest)</span>
                <TrendingUp className="h-4 w-4 text-pink-400" />
              </div>
              <div className="font-mono text-2xl font-extrabold theme-text-primary">
                {loading
                  ? '…'
                  : stats.trendDelta !== null
                    ? `${stats.trendDelta > 0 ? '+' : ''}${stats.trendDelta} pts`
                    : '—'}
              </div>
              <div className="text-[11px] theme-text-secondary">
                {stats.trendDelta !== null
                  ? 'Compared to your previous saved session'
                  : 'Save 2+ sessions to measure progression'}
              </div>
            </motion.div>

            <motion.div variants={getStaggerItem(effectiveReducedMotion)} className="studio-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs theme-text-muted">
                <span>Practice &amp; Locations</span>
                <GraduationCap className="h-4 w-4 text-amber-400" />
              </div>
              <div className="font-mono text-2xl font-extrabold theme-text-primary">
                {completedLessons}/{LEARNING_LESSONS.length}
              </div>
              <div className="text-[11px] theme-text-secondary flex items-center gap-1">
                <MapPin className="h-3 w-3 theme-text-accent" />
                {savedSpotsCount} favorited photo {savedSpotsCount === 1 ? 'spot' : 'spots'}
              </div>
            </motion.div>
          </motion.div>

          {/* Empty State OR Real Trend + Preferences Workspace */}
          {!loading && sessions.length === 0 ? (
            <div className="studio-card-highlight rounded-3xl p-8 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl theme-bg-subtle border theme-border">
                <Sparkles className="h-7 w-7 theme-text-accent" />
              </div>
              <div className="max-w-lg mx-auto space-y-2">
                <h2 className="font-display text-xl font-bold theme-text-primary">
                  Your coaching timeline starts with your first frame
                </h2>
                <p className="text-sm theme-text-secondary leading-relaxed">
                  AAKSHA never invents progress numbers. Shoot a frame in Camera Studio or inspect a photo in Analysis Lab to begin tracking real exposure, framing, and composition trends.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/studio')}
                  className="studio-gradient-cta inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold"
                >
                  <Camera className="h-4 w-4" />
                  Launch Camera Studio
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/analysis')}
                  className="theme-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold"
                >
                  <BarChart3 className="h-4 w-4 theme-text-accent" />
                  Try Sample in Analysis Lab
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/learn')}
                  className="theme-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold"
                >
                  <GraduationCap className="h-4 w-4 text-amber-400" />
                  Start First Lesson
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Real Score Progression Bars */}
              <section className="studio-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold theme-text-primary">
                      Recent Technical Craft Trend
                    </h2>
                    <p className="text-xs theme-text-muted">
                      Showing your last {stats.recentTrend.length} saved sessions in chronological order
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode('sessions')}
                    className="text-xs font-semibold theme-text-accent hover:underline"
                  >
                    Inspect All →
                  </button>
                </div>

                <div className="flex h-40 items-end gap-2 rounded-2xl theme-bg-subtle border theme-border px-4 pt-6 pb-3">
                  {stats.recentTrend.map((s, idx) => (
                    <div key={s.id} className="flex flex-1 flex-col items-center gap-1.5 min-w-0 h-full justify-end">
                      <span className="font-mono text-[10px] font-bold theme-text-primary">
                        {s.technicalScore}
                      </span>
                      <motion.div
                        initial={effectiveReducedMotion ? false : { scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{
                          duration: effectiveReducedMotion ? 0.01 : 0.42,
                          delay: effectiveReducedMotion ? 0 : idx * 0.04,
                          ease: STUDIO_EASE,
                        }}
                        className="w-full max-w-[36px] rounded-t-lg"
                        style={{
                          height: `${Math.max(12, s.technicalScore * 0.72)}%`,
                          originY: 1,
                          background:
                            'linear-gradient(180deg, rgba(244,114,182,0.95) 0%, rgba(167,139,250,0.85) 55%, rgba(45,212,191,0.75) 100%)',
                        }}
                        title={`${s.title} (${s.technicalScore}/100)`}
                      />
                      <span className="w-full truncate text-center text-[10px] theme-text-muted">
                        {new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Recent 3 Sessions Cards */}
                <div className="space-y-2">
                  {sessions.slice(0, 3).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 rounded-2xl theme-bg-subtle border theme-border p-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {s.thumbnailDataUrl ? (
                          <img
                            src={s.thumbnailDataUrl}
                            alt={s.title}
                            className="h-11 w-11 shrink-0 rounded-xl object-cover bg-black"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl theme-bg-elevated border theme-border">
                            <Camera className="h-4 w-4 theme-text-accent" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-semibold theme-text-primary">{s.title}</div>
                          <div className="truncate text-[11px] theme-text-muted">
                            {MODE_LABELS[s.mode]} · {new Date(s.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full theme-pill-accent px-2.5 py-1 font-mono text-xs font-bold">
                        {s.technicalScore}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Style Profile & Workspace Mix */}
              <section className="studio-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold theme-text-primary">
                    Creative Profile &amp; Habits
                  </h2>
                  <p className="text-xs theme-text-muted">
                    Derived from your studio preferences and session categories
                  </p>
                </div>

                <div className="rounded-2xl theme-bg-subtle border theme-border p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="theme-text-muted">Experience Track</span>
                    <span className="font-semibold capitalize theme-text-primary">
                      {preferences.experienceLevel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="theme-text-muted">Top Practiced Category</span>
                    <span className="font-semibold capitalize theme-text-accent">
                      {stats.topCategory ? stats.topCategory.replace('_', ' ') : preferences.defaultCategory}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold theme-text-primary">Preferred Photography Styles</div>
                  <div className="flex flex-wrap gap-1.5">
                    {preferences.preferredStyles.map((style) => (
                      <span
                        key={style}
                        className="theme-pill-accent rounded-full px-3 py-1 text-[11px] font-semibold"
                      >
                        {style}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold theme-text-primary">Sessions by Workspace</div>
                  <div className="space-y-1.5 text-xs">
                    {Object.entries(stats.modeCounts).map(([modeKey, count]) => (
                      <div
                        key={modeKey}
                        className="flex items-center justify-between rounded-xl theme-bg-subtle px-3 py-2"
                      >
                        <span className="theme-text-secondary">
                          {MODE_LABELS[modeKey as CoachingSessionRecord['mode']] || modeKey}
                        </span>
                        <span className="font-mono font-bold theme-text-primary">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/settings')}
                  className="theme-btn-secondary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Adjust Studio &amp; Theme Preferences
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </section>
            </div>
          )}

          {/* Secondary Studio Tools Quick Launch */}
          <section className="studio-card rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold theme-text-primary">Studio Toolbelt</h2>
            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              {[
                { route: '/editor' as AppRoute, label: 'Enhancer & Color', icon: Sliders },
                { route: '/poses' as AppRoute, label: 'Pose Library', icon: Users },
                { route: '/best-shot' as AppRoute, label: 'Best Shot Picker', icon: Award },
                { route: '/before-after' as AppRoute, label: 'Before & After', icon: Columns2 },
                { route: '/golden-hour' as AppRoute, label: 'Golden Hour', icon: Sun },
                { route: '/spots' as AppRoute, label: 'Spot Finder', icon: Compass },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.route}
                    type="button"
                    onClick={() => onNavigate(tool.route)}
                    className="studio-card-interactive flex items-center gap-2 rounded-2xl theme-bg-subtle border theme-border p-3 font-medium theme-text-primary"
                  >
                    <Icon className="h-4 w-4 shrink-0 theme-text-accent" />
                    <span className="truncate">{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
