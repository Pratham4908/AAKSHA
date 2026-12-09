import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Camera,
  Columns2,
  Compass,
  Crosshair,
  Eye,
  GraduationCap,
  Grid3X3,
  LayoutDashboard,
  Palette,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  STUDIO_EASE,
  getSectionReveal,
  getStaggerContainer,
  getStaggerItem,
} from '../../utils/motion';
import type { AppRoute } from '../../utils/router';
import {
  CURATED_SHOWCASE_SAMPLES,
  generateMeasuredSampleScene,
  type SampleSceneId,
} from '../../utils/samplePhotos';
import { InteractiveLensHero } from './InteractiveLensHero';

interface HomeStudioProps {
  onNavigate: (route: AppRoute) => void;
  onInspectSample: (sampleId: SampleSceneId) => void;
  onReplayOnboarding: () => void;
}

const CORE_PILLAR_CARDS: Array<{
  title: string;
  desc: string;
  metric: string;
  route: AppRoute;
  cta: string;
  icon: typeof Camera;
  accentColor: string;
}> = [
  {
    title: 'Live Framing',
    desc: 'On-device pose geometry, headroom gauge, and horizon tilt cues updated smoothly inside your viewfinder.',
    metric: 'On-Device CV',
    route: '/studio',
    cta: 'Open Camera Studio',
    icon: Crosshair,
    accentColor: 'text-teal-700 dark:text-teal-400',
  },
  {
    title: 'Optical Telemetry',
    desc: '32-bin luminance histogram, highlight & shadow clipping alerts, Kelvin estimate, and 5-swatch palette extraction.',
    metric: 'Pixel Metering',
    route: '/analysis',
    cta: 'Inspect in Analysis Lab',
    icon: Activity,
    accentColor: 'text-amber-700 dark:text-amber-400',
  },
  {
    title: 'AI Coaching',
    desc: 'Explicit user-triggered vision feedback focused on lighting, posture, angle, and cleaner backgrounds.',
    metric: 'Zero Appearance Judgment',
    route: '/analysis',
    cta: 'Try AI Critique',
    icon: Sparkles,
    accentColor: 'text-orange-700 dark:text-orange-400',
  },
  {
    title: 'Composition Guidance',
    desc: 'Switch cleanly between Rule of Thirds, Golden Spiral, Crosshair, and live pose silhouette overlays.',
    metric: 'Studio Overlays',
    route: '/poses',
    cta: 'Browse Pose Library',
    icon: Grid3X3,
    accentColor: 'text-emerald-700 dark:text-emerald-400',
  },
];

const WORKSPACE_LINKS: Array<{
  route: AppRoute;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof Camera;
}> = [
  {
    route: '/studio',
    title: 'Camera Studio',
    subtitle: 'Portrait, Street, Architecture, Landscape & Macro modes with live overlays.',
    badge: 'Live Coach',
    icon: Camera,
  },
  {
    route: '/editor',
    title: 'Enhancer & Color',
    subtitle: 'Non-destructive exposure, tone, crop/rotate, presets & explainable AI tweaks.',
    badge: 'Pixel Lab',
    icon: Sliders,
  },
  {
    route: '/dashboard',
    title: 'AI Dashboard',
    subtitle: 'Real score trends, saved analyses, practice progress & preferred shooting styles.',
    badge: 'Analytics',
    icon: LayoutDashboard,
  },
  {
    route: '/analysis',
    title: 'Analysis Lab',
    subtitle: '32-bin histogram, clipping masks, palette swatches & detailed AI critique.',
    badge: 'Deep Inspect',
    icon: BarChart3,
  },
  {
    route: '/spots',
    title: 'Photo Spot Finder',
    subtitle: 'Explore scenic viewpoints & lighting angles on interactive maps.',
    badge: 'Location',
    icon: Compass,
  },
  {
    route: '/golden-hour',
    title: 'Golden Hour Guide',
    subtitle: 'Sun azimuth compass, soft-light windows & 24h cloud-adjusted ratings.',
    badge: 'Solar',
    icon: Sun,
  },
  {
    route: '/poses',
    title: 'Pose & Group Guide',
    subtitle: 'Step-by-step posture templates & AI custom pose generator.',
    badge: 'Guidance',
    icon: Users,
  },
  {
    route: '/learn',
    title: 'Learning & Compare',
    subtitle: 'Interactive lessons, Before/After slider & Best Shot Picker.',
    badge: 'Practice',
    icon: GraduationCap,
  },
];

export function HomeStudio({
  onNavigate,
  onInspectSample,
  onReplayOnboarding,
}: HomeStudioProps) {
  const { user, localProfileName, preferences } = useAuth();
  const { activeTheme, effectiveReducedMotion } = useTheme();
  const staggerContainer = useMemo(
    () => getStaggerContainer(effectiveReducedMotion),
    [effectiveReducedMotion],
  );
  const staggerItem = useMemo(
    () => getStaggerItem(effectiveReducedMotion),
    [effectiveReducedMotion],
  );
  const revealProps = getSectionReveal(effectiveReducedMotion);

  const firstName = (user?.displayName || localProfileName || '').split(' ')[0];

  const curatedSamplesWithThumbnails = useMemo(
    () =>
      CURATED_SHOWCASE_SAMPLES.map((sample) => {
        const measured = generateMeasuredSampleScene(sample.id);
        const liveScore = measured.telemetry
          ? Math.round(
              (measured.telemetry.lightingScore + measured.telemetry.backgroundClutterScore) / 2,
            )
          : sample.sampleScore;
        return {
          ...sample,
          ...measured,
          liveScore,
        };
      }),
    [],
  );

  const handleExploreFeatures = () => {
    const target = document.getElementById('features-showcase');
    target?.scrollIntoView({
      behavior: effectiveReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Section */}
      <motion.section
        initial={effectiveReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: effectiveReducedMotion ? 0.01 : 0.35, ease: STUDIO_EASE }}
        className="studio-card-highlight studio-viewfinder-frame relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10"
      >
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                {firstName ? `Welcome back, ${firstName}` : `AAKSHA Photography Studio · ${activeTheme.name}`}
              </span>
              <span className="theme-pill-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Craft Coaching Only
              </span>
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl theme-text-primary leading-[1.1]">
              See Your Style.{' '}
              <span className="bg-gradient-to-r from-amber-700 via-orange-600 to-teal-700 dark:from-amber-300 dark:via-orange-300 dark:to-teal-300 bg-clip-text text-transparent">
                Capture Your Story.
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed sm:text-base theme-text-secondary">
              Your calm daylight-to-golden-hour photography companion for natural posing, balanced lighting, horizon
              control, non-destructive color grading, and honest frame analysis — tuned for{' '}
              <span className="font-semibold theme-text-primary capitalize">{preferences.experienceLevel}</span>{' '}
              photographers.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/studio')}
                className="studio-gradient-cta inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold shadow-lg shadow-amber-700/15"
              >
                <Camera className="h-4 w-4" />
                Start Photography
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleExploreFeatures}
                className="theme-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-medium"
              >
                <Compass className="h-4 w-4 theme-text-accent" />
                Explore Features
              </button>

              <button
                type="button"
                onClick={onReplayOnboarding}
                className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-3.5 text-xs font-medium theme-text-muted hover:theme-text-primary"
              >
                <Play className="h-3.5 w-3.5" />
                Guided Tour
              </button>
            </div>

            {/* Direct Quick Studio Jumps */}
            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
              <span className="theme-text-muted">Jump directly to:</span>
              <button
                type="button"
                onClick={() => onNavigate('/editor')}
                className="rounded-lg theme-bg-subtle border theme-border px-2.5 py-1 font-medium theme-text-secondary hover:theme-text-primary"
              >
                Enhancer &amp; Color
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/analysis')}
                className="rounded-lg theme-bg-subtle border theme-border px-2.5 py-1 font-medium theme-text-secondary hover:theme-text-primary"
              >
                Analysis Lab
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="rounded-lg theme-bg-subtle border theme-border px-2.5 py-1 font-medium theme-text-secondary hover:theme-text-primary"
              >
                AI Dashboard
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/settings')}
                className="inline-flex items-center gap-1 rounded-lg theme-bg-subtle border theme-border px-2.5 py-1 font-medium theme-text-secondary hover:theme-text-primary"
              >
                <Palette className="h-3 w-3 theme-text-accent" />
                {activeTheme.name}
              </button>
            </div>
          </div>

          {/* Interactive Optical Lens Hero */}
          <InteractiveLensHero onNavigate={onNavigate} />
        </div>
      </motion.section>

      {/* Four Concise Studio Pillars */}
      <motion.section {...revealProps} id="features-showcase" className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest theme-text-accent">Studio Capabilities</p>
            <h2 className="font-display text-2xl font-bold theme-text-primary">
              Precision telemetry paired with human-friendly coaching
            </h2>
          </div>
          <span className="text-xs theme-text-muted">Private on-device previews · explicit cloud action</span>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.1 }}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {CORE_PILLAR_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                variants={staggerItem}
                whileHover={effectiveReducedMotion ? undefined : { y: -3 }}
                whileTap={effectiveReducedMotion ? undefined : { scale: 0.99 }}
                transition={{ duration: 0.2, ease: STUDIO_EASE }}
                className="studio-card flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl theme-bg-subtle border theme-border"
                      aria-hidden="true"
                    >
                      <Icon className={`h-5 w-5 ${card.accentColor}`} />
                    </div>
                    <span className="rounded-full theme-bg-subtle border theme-border px-2.5 py-0.5 text-[10px] font-semibold theme-text-muted">
                      {card.metric}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold theme-text-primary">{card.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed theme-text-secondary">{card.desc}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(card.route)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold theme-text-accent hover:underline"
                >
                  {card.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </motion.div>
      </motion.section>

      {/* Curated Example Shots with EXIF Metadata, Score Breakdown & Inspect Action */}
      <motion.section {...revealProps} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest theme-text-accent">Curated Sample Roll</p>
            <h2 className="font-display text-2xl font-bold theme-text-primary">
              Inspect lighting, palette, and composition telemetry
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/analysis')}
            className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <BarChart3 className="h-3.5 w-3.5 theme-text-accent" />
            Upload Your Own Photo
          </button>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.1 }}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {curatedSamplesWithThumbnails.map((sample) => {
            const highScore = sample.liveScore >= 80;
            return (
              <motion.article
                key={sample.id}
                variants={staggerItem}
                whileHover={effectiveReducedMotion ? undefined : { y: -3 }}
                className="studio-card flex flex-col justify-between overflow-hidden rounded-2xl"
              >
                <div>
                  <div className="relative aspect-[4/3] overflow-hidden bg-black/60">
                    <img
                      src={sample.dataUrl}
                      alt={`${sample.title} — ${sample.category} photography sample (${sample.exif})`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 py-2.5">
                      <span className="rounded-full bg-black/65 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        {sample.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold border ${
                          highScore
                            ? 'bg-teal-500/20 border-teal-400/45 text-teal-200'
                            : 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                        }`}
                      >
                        Pixel Score {sample.liveScore}/100
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2.5">
                    <div>
                      <h3 className="font-display text-sm font-bold theme-text-primary">{sample.title}</h3>
                      <div className="mt-0.5 font-mono text-[11px] theme-text-accent">
                        {sample.telemetry
                          ? `${sample.telemetry.lightingType} · ~${sample.telemetry.estimatedKelvin}K · Clutter ${sample.telemetry.backgroundClutterScore}%`
                          : sample.exif}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed theme-text-secondary">{sample.note}</p>

                    <div className="rounded-xl theme-bg-subtle border theme-border p-2.5 space-y-1 text-[11px]">
                      <div className="font-semibold theme-text-primary">
                        Live Pixel Telemetry ({sample.liveScore}/100):
                      </div>
                      <div className="theme-text-secondary">
                        • <strong className="theme-text-primary">Light:</strong>{' '}
                        {sample.telemetry?.advice[0] || sample.scoreBreakdown.light}
                      </div>
                      <div className="theme-text-secondary">
                        • <strong className="theme-text-primary">Composition:</strong>{' '}
                        {sample.edges?.subjectBalanceCue || sample.scoreBreakdown.framing}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t theme-border px-4 py-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectSample(sample.id)}
                    className="theme-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect in Analysis Lab
                  </button>
                </div>
              </motion.article>
            );
          })}
        </motion.div>
      </motion.section>

      {/* Full Studio Workspace Grid */}
      <motion.section {...revealProps} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest theme-text-accent">All Studio Workspaces</p>
            <h2 className="font-display text-xl font-bold theme-text-primary">Every AAKSHA tool in one workflow</h2>
          </div>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.1 }}
          className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {WORKSPACE_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <motion.button
                key={item.route}
                variants={staggerItem}
                whileTap={effectiveReducedMotion ? undefined : { scale: 0.985 }}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="studio-card studio-card-interactive group flex flex-col justify-between rounded-2xl p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl theme-bg-subtle border theme-border">
                      <Icon className="h-4 w-4 theme-text-accent" />
                    </div>
                    <span className="rounded-full theme-bg-subtle px-2 py-0.5 text-[10px] font-semibold theme-text-muted">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-sm font-bold theme-text-primary">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed theme-text-secondary">{item.subtitle}</p>
                </div>
                <div className="mt-3 text-xs font-semibold theme-text-accent opacity-85 group-hover:opacity-100">
                  Open {item.title} →
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </motion.section>

      {/* Quick Situation Troubleshooter */}
      <motion.section {...revealProps} className="studio-card rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold theme-text-primary">Quick Situation Troubleshooter</h2>
            <p className="text-xs theme-text-muted">
              Stuck on a tricky shot right now? Pick what looks off and jump straight to the fix.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/before-after')}
            className="inline-flex items-center gap-1 text-xs font-semibold theme-text-accent hover:underline"
          >
            <Columns2 className="h-3.5 w-3.5" />
            Before &amp; After Lab
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            {
              problem: 'Face looks dark / shadowed',
              fix: 'Turn 45° toward window or open sky — check live backlight meter in Camera Studio.',
              target: '/studio' as AppRoute,
            },
            {
              problem: 'Not sure how to stand',
              fix: 'Overlay a natural pose ghost silhouette directly on your viewfinder.',
              target: '/poses' as AppRoute,
            },
            {
              problem: 'Harsh midday sun overhead',
              fix: 'Check today’s Golden Hour window & 45° side-light sun compass.',
              target: '/golden-hour' as AppRoute,
            },
            {
              problem: 'Took 3 shots — which is best?',
              fix: 'Rank lighting, framing & background cleanliness side by side.',
              target: '/best-shot' as AppRoute,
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
      </motion.section>
    </div>
  );
}
