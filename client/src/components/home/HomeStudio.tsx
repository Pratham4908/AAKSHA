import { motion } from 'framer-motion';
import {
  Award,
  Camera,
  Columns2,
  Compass,
  GraduationCap,
  History,
  ImagePlus,
  Palette,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { NavTab } from '../layout/SidebarNav';

interface HomeStudioProps {
  onNavigate: (tab: NavTab) => void;
  onReplayOnboarding: () => void;
}

const FEATURE_CARDS: Array<{
  id: NavTab;
  title: string;
  desc: string;
  tag: string;
  icon: typeof Camera;
}> = [
  {
    id: 'live',
    title: 'Live Camera Coach',
    desc: 'Real-time MediaPipe skeleton, ghost pose silhouettes, headroom & backlight cues.',
    tag: 'On-Device CV',
    icon: Camera,
  },
  {
    id: 'analyze',
    title: 'AI Photo Analysis',
    desc: 'Upload any photo for lighting, framing, camera angle, and background feedback.',
    tag: 'Gemini Vision',
    icon: ImagePlus,
  },
  {
    id: 'poses',
    title: 'Pose & Group Guide',
    desc: 'Natural pose templates for selfies, portraits, full-body, and group triangles.',
    tag: 'Smart Poses',
    icon: Users,
  },
  {
    id: 'best_shot',
    title: 'Best Shot Picker',
    desc: 'Compare 2–4 takes side-by-side to crown the sharpest, best-lit photograph.',
    tag: 'Multi-Shot',
    icon: Award,
  },
  {
    id: 'before_after',
    title: 'Before & After Lab',
    desc: 'Scrub interactive split slider and quantify what small posture or light tweaks fixed.',
    tag: 'Progress',
    icon: Columns2,
  },
  {
    id: 'golden_hour',
    title: 'Golden Hour Guide',
    desc: 'Sun azimuth compass, sunrise/sunset windows & 24h cloud-adjusted light scores.',
    tag: 'Solar Planner',
    icon: Sun,
  },
  {
    id: 'spots',
    title: 'Photo Spot Finder',
    desc: 'Explore nearby parks, viewpoints, and scenic streets via Google Maps & Places.',
    tag: 'Maps & Places',
    icon: Compass,
  },
  {
    id: 'learn',
    title: 'Learning Mode',
    desc: 'Bite-sized visual photography lessons with AI practice drill grading.',
    tag: 'Beginner Friendly',
    icon: GraduationCap,
  },
];

const gridContainer = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045 },
  },
};

const gridItem = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function HomeStudio({ onNavigate, onReplayOnboarding }: HomeStudioProps) {
  const { user, localProfileName, preferences } = useAuth();
  const { activeTheme } = useTheme();

  const firstName = (user?.displayName || localProfileName || '').split(' ')[0];

  return (
    <div className="space-y-7">
      {/* Hero Editorial Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        className="studio-card-highlight relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                AAKSHA Studio · {activeTheme.name}
              </span>
              <span className="theme-pill-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero Appearance Judgment
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl theme-text-primary">
              {firstName ? `Ready to shoot, ${firstName}?` : 'See Your Style. Capture Your Story.'}
            </h1>

            <p className="text-sm leading-relaxed theme-text-secondary">
              Your personal AI photography coach for natural posing, balanced lighting, clean backgrounds, and confident camera framing — tailored for{' '}
              <span className="font-semibold theme-text-primary capitalize">
                {preferences.experienceLevel}
              </span>{' '}
              creators.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="theme-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm shadow-lg"
              >
                <Camera className="h-4 w-4" />
                Open Live Camera Coach
              </button>

              <button
                type="button"
                onClick={() => onNavigate('analyze')}
                className="theme-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-medium"
              >
                <ImagePlus className="h-4 w-4 theme-text-accent" />
                Analyze a Photo
              </button>

              <button
                type="button"
                onClick={onReplayOnboarding}
                className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-3 text-xs font-medium theme-text-muted hover:theme-text-primary"
              >
                <Play className="h-3.5 w-3.5" />
                Tour
              </button>
            </div>
          </div>

          {/* Quick Studio Status Card */}
          <div className="grid grid-cols-2 gap-3 lg:w-72 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('preferences')}
              className="studio-card studio-card-interactive rounded-2xl p-4 text-left"
            >
              <Palette className="h-5 w-5 theme-text-accent" />
              <div className="mt-2.5 text-xs font-bold theme-text-primary">Themes & Style</div>
              <div className="mt-0.5 text-[11px] theme-text-muted truncate">
                {activeTheme.name}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="studio-card studio-card-interactive rounded-2xl p-4 text-left"
            >
              <History className="h-5 w-5 theme-text-accent" />
              <div className="mt-2.5 text-xs font-bold theme-text-primary">Session Log</div>
              <div className="mt-0.5 text-[11px] theme-text-muted">
                Saved shots & tips
              </div>
            </button>
          </div>
        </div>
      </motion.section>

      {/* Staggered Feature Cards Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold theme-text-primary">Coaching Workspace</h2>
          <span className="text-xs theme-text-muted">Select any tool to begin</span>
        </div>

        <motion.div
          variants={gridContainer}
          initial="hidden"
          animate="show"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.id}
                type="button"
                variants={gridItem}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onNavigate(card.id)}
                className="studio-card group flex flex-col justify-between rounded-2xl p-5 text-left transition-colors hover:border-[var(--accent-border)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        border: '1px solid var(--accent-border)',
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full theme-bg-subtle px-2.5 py-0.5 text-[10px] font-semibold theme-text-muted">
                      {card.tag}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-base font-bold theme-text-primary">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed theme-text-secondary">
                    {card.desc}
                  </p>
                </div>

                <div className="mt-4 text-xs font-semibold theme-text-accent opacity-80 group-hover:opacity-100">
                  Open tool →
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </section>

      {/* Quick Situation Troubleshooter */}
      <section className="studio-card rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold theme-text-primary">
              Quick Situation Troubleshooter
            </h2>
            <p className="text-xs theme-text-muted">
              Stuck on a tricky shot right now? Pick what looks off and jump straight to the fix.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            {
              problem: 'Face looks dark / shadowed',
              fix: 'Turn 45° toward window or open sky — check live backlight meter.',
              target: 'live' as NavTab,
            },
            {
              problem: 'Not sure how to stand',
              fix: 'Overlay a natural pose ghost silhouette directly on your viewfinder.',
              target: 'poses' as NavTab,
            },
            {
              problem: 'Harsh midday sun overhead',
              fix: 'Check today’s Golden Hour window & 45° side-light sun compass.',
              target: 'golden_hour' as NavTab,
            },
            {
              problem: 'Took 3 shots — which is best?',
              fix: 'Rank lighting, framing & background cleanliness side by side.',
              target: 'best_shot' as NavTab,
            },
          ].map((item) => (
            <button
              key={item.problem}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="studio-card-interactive rounded-2xl theme-bg-subtle border theme-border p-3.5 text-left"
            >
              <div className="font-semibold theme-text-accent">{item.problem}</div>
              <p className="mt-1 theme-text-secondary leading-relaxed">{item.fix}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
