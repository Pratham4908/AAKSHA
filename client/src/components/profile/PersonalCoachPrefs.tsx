import { motion } from 'framer-motion';
import { Check, Eye, Monitor, Moon, Palette, Play, Sliders, Sun, Volume2 } from 'lucide-react';
import { THEMES, type ThemeDefinition, type ThemeId } from '../../config/themes';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import type { ExperienceLevel, PhotoCategory } from '../../types';

const STYLE_OPTIONS = [
  'Natural & Candid',
  'Golden Hour Warmth',
  'Clean Editorial',
  'Moody & Cinematic',
  'Minimalist Architecture',
  'Vibrant Travel & Street',
  'Classic Executive',
];

interface PersonalCoachPrefsProps {
  onReplaySplash?: () => void;
  onReplayOnboarding?: () => void;
}

function AnimatedSwitch({
  checked,
  onChange,
  label,
  sublabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  sublabel?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl theme-bg-subtle border theme-border px-3.5 py-2.5 text-left hover:border-[var(--border-strong)] transition"
    >
      <div>
        <div className="text-xs font-medium theme-text-primary">{label}</div>
        {sublabel && <div className="text-[11px] theme-text-muted">{sublabel}</div>}
      </div>
      <div
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm"
          style={{ left: checked ? '22px' : '2px' }}
        />
      </div>
    </button>
  );
}

function ThemeCard({
  theme,
  isSelected,
  isPreviewing,
  onSelect,
  onPreviewStart,
  onPreviewEnd,
}: {
  theme: ThemeDefinition;
  isSelected: boolean;
  isPreviewing: boolean;
  onSelect: () => void;
  onPreviewStart: () => void;
  onPreviewEnd: () => void;
}) {
  const t = theme.tokens;
  return (
    <motion.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      onMouseEnter={onPreviewStart}
      onMouseLeave={onPreviewEnd}
      onClick={onSelect}
      className="relative cursor-pointer rounded-2xl border p-3 transition-all"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: isSelected || isPreviewing ? t.accent : 'var(--border-subtle)',
        boxShadow: isSelected ? `0 0 0 2px ${t.accentSoft}` : undefined,
      }}
    >
      {/* Mini Live UI Swatch Preview */}
      <div
        className="relative h-20 w-full overflow-hidden rounded-xl border p-2.5 flex flex-col justify-between"
        style={{
          backgroundColor: t.bgApp,
          backgroundImage: `radial-gradient(circle at 80% 10%, ${t.bgRadialA}, transparent 65%)`,
          borderColor: t.borderSubtle,
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
            <span className="h-1.5 w-12 rounded-full" style={{ backgroundColor: t.textPrimary }} />
          </div>
          <span
            className="rounded-md px-1.5 py-0.5 text-[8px] font-bold"
            style={{ backgroundColor: t.accent, color: t.accentFg }}
          >
            COACH
          </span>
        </div>

        <div
          className="rounded-lg border p-2 flex items-center justify-between"
          style={{ backgroundColor: t.bgSurfaceElevated, borderColor: t.borderSubtle }}
        >
          <div className="space-y-1">
            <div className="h-1.5 w-16 rounded-full" style={{ backgroundColor: t.textPrimary }} />
            <div className="h-1 w-10 rounded-full" style={{ backgroundColor: t.textMuted }} />
          </div>
          <div className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.success }} />
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold theme-text-primary truncate">{theme.name}</div>
          <div className="text-[10px] theme-text-muted truncate">{theme.tagline}</div>
        </div>
        {isSelected ? (
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Check className="h-3 w-3" />
          </span>
        ) : (
          <span className="text-[10px] font-medium theme-text-muted inline-flex items-center gap-0.5 shrink-0">
            <Eye className="h-3 w-3" /> Preview
          </span>
        )}
      </div>
    </motion.div>
  );
}

export function PersonalCoachPrefs({ onReplaySplash, onReplayOnboarding }: PersonalCoachPrefsProps) {
  const { user, preferences, updatePreferences } = useAuth();
  const {
    selectedTheme,
    previewThemeId,
    reducedMotion,
    setTheme,
    setPreviewTheme,
    setReducedMotion,
  } = useTheme();
  const { showToast } = useToast();

  const lightThemes = THEMES.filter((t) => t.mode === 'light');
  const darkThemes = THEMES.filter((t) => t.mode === 'dark');

  const handleSelectTheme = async (id: ThemeId, label: string) => {
    await setTheme(id);
    showToast(`Theme switched to ${label}.`, 'success');
  };

  const toggleStyle = (style: string) => {
    const exists = preferences.preferredStyles.includes(style);
    const next = exists
      ? preferences.preferredStyles.filter((s) => s !== style)
      : [...preferences.preferredStyles, style].slice(0, 4);
    updatePreferences({ preferredStyles: next.length ? next : ['Natural & Candid'] });
  };

  return (
    <div className="space-y-7 max-w-5xl">
      <div>
        <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <Palette className="h-3.5 w-3.5" />
          Appearance, Themes & Coach Personalization
        </span>
        <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
          Themes & Studio Settings
        </h2>
        <p className="mt-1 text-sm theme-text-secondary">
          Hover any theme card to preview it live across the entire studio, and click to save.
          {user?.provider === 'firebase'
            ? ' Synced privately to your Firebase account.'
            : user
              ? ` Saved privately to your Studio Auth account (${user.displayName || user.email}).`
              : ' Saved locally on this device (sign in to isolate per account).'}
        </p>
      </div>

      {/* Theme Appearance Studio */}
      <section className="studio-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold theme-text-primary">Studio Theme</h3>
            <p className="text-xs theme-text-muted">
              Choose between 5 crafted light themes, 4 rich dark themes, or match your device system appearance.
            </p>
          </div>

          <button
            type="button"
            onMouseEnter={() => setPreviewTheme('system')}
            onMouseLeave={() => setPreviewTheme(null)}
            onClick={() => handleSelectTheme('system', 'System Default')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              selectedTheme === 'system' ? 'theme-pill-accent' : 'theme-btn-secondary'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            System Default {selectedTheme === 'system' && '✓'}
          </button>
        </div>

        {/* Light Themes */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider theme-text-muted">
            <Sun className="h-3.5 w-3.5 theme-text-accent" />
            Light Themes
          </div>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {lightThemes.map((t) => (
              <ThemeCard
                key={t.id}
                theme={t}
                isSelected={selectedTheme === t.id}
                isPreviewing={previewThemeId === t.id}
                onSelect={() => handleSelectTheme(t.id, t.name)}
                onPreviewStart={() => setPreviewTheme(t.id)}
                onPreviewEnd={() => setPreviewTheme(null)}
              />
            ))}
          </div>
        </div>

        {/* Dark Themes */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider theme-text-muted">
            <Moon className="h-3.5 w-3.5 theme-text-accent" />
            Dark Themes
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {darkThemes.map((t) => (
              <ThemeCard
                key={t.id}
                theme={t}
                isSelected={selectedTheme === t.id}
                isPreviewing={previewThemeId === t.id}
                onSelect={() => handleSelectTheme(t.id, t.name)}
                onPreviewStart={() => setPreviewTheme(t.id)}
                onPreviewEnd={() => setPreviewTheme(null)}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Experience Level */}
      <div className="studio-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold theme-text-primary flex items-center gap-2">
          <Sliders className="h-4 w-4 theme-text-accent" />
          Coaching Experience Level
        </h3>
        <p className="text-xs theme-text-muted mb-3 mt-1">
          Controls whether AAKSHA explains concepts in friendly everyday steps or technical photography terms.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { id: 'beginner', title: 'Beginner', desc: 'Plain language, simple step-by-step camera moves.' },
              { id: 'enthusiast', title: 'Enthusiast', desc: 'Balanced framing theory + creative composition tips.' },
              { id: 'pro', title: 'Advanced / Pro', desc: 'Concise lighting ratios, focal balance & geometry.' },
            ] as Array<{ id: ExperienceLevel; title: string; desc: string }>
          ).map((lvl) => {
            const active = preferences.experienceLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => {
                  updatePreferences({ experienceLevel: lvl.id });
                  showToast(`Coach tone set to ${lvl.title}.`, 'success');
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  active ? 'studio-card-highlight' : 'theme-border theme-bg-subtle hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="text-sm font-semibold theme-text-primary">{lvl.title}</div>
                <div className="mt-1 text-xs theme-text-muted">{lvl.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferred Photography Styles */}
      <div className="studio-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold theme-text-primary">Preferred Aesthetics (up to 4)</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {STYLE_OPTIONS.map((style) => {
            const active = preferences.preferredStyles.includes(style);
            return (
              <button
                key={style}
                type="button"
                onClick={() => toggleStyle(style)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  active ? 'theme-pill-accent font-semibold' : 'theme-btn-secondary theme-text-secondary'
                }`}
              >
                {active && <Check className="h-3 w-3" />}
                {style}
              </button>
            );
          })}
        </div>
      </div>

      {/* Motion, Camera Assist & Privacy Switches */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="studio-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold theme-text-primary">Default Camera Mode</h3>
            <select
              value={preferences.defaultCategory}
              onChange={(e) =>
                updatePreferences({ defaultCategory: e.target.value as PhotoCategory })
              }
              className="theme-input mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
            >
              <option value="portrait">Portrait</option>
              <option value="selfie">Selfie</option>
              <option value="full_body">Full Body</option>
              <option value="professional">Professional / Headshot</option>
              <option value="group">Group Photo</option>
              <option value="scenic">Scenic / Landscape</option>
            </select>
          </div>

          <div className="space-y-2 pt-2 border-t theme-border">
            <h4 className="text-xs font-semibold uppercase tracking-wider theme-text-muted">
              Motion & Intro Experience
            </h4>
            <AnimatedSwitch
              checked={reducedMotion}
              onChange={(val) => {
                setReducedMotion(val);
                showToast(val ? 'Reduced motion enabled.' : 'Full smooth animations enabled.', 'info');
              }}
              label="Reduced Motion Mode"
              sublabel="Minimizes page transitions, hover slides & aperture animation"
            />
            {(onReplaySplash || onReplayOnboarding) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {onReplaySplash && (
                  <button
                    type="button"
                    onClick={onReplaySplash}
                    className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    <Play className="h-3 w-3 theme-text-accent" />
                    Replay Aperture Splash
                  </button>
                )}
                {onReplayOnboarding && (
                  <button
                    type="button"
                    onClick={onReplayOnboarding}
                    className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    <Play className="h-3 w-3 theme-text-accent" />
                    Replay Onboarding Tour
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="studio-card rounded-2xl p-5 space-y-2.5">
          <h3 className="text-sm font-semibold theme-text-primary flex items-center gap-2 mb-1">
            <Volume2 className="h-4 w-4 theme-text-accent" />
            Camera Assist & Privacy Toggles
          </h3>

          <AnimatedSwitch
            checked={preferences.voiceGuidanceEnabled}
            onChange={(v) => updatePreferences({ voiceGuidanceEnabled: v })}
            label="Spoken Voice Coaching Cues"
          />
          <AnimatedSwitch
            checked={preferences.showGridOverlay}
            onChange={(v) => updatePreferences({ showGridOverlay: v })}
            label="Rule of Thirds & Headroom Overlay"
          />
          <AnimatedSwitch
            checked={preferences.showPoseGhost}
            onChange={(v) => updatePreferences({ showPoseGhost: v })}
            label="Live Ghost Pose Silhouette Guide"
          />
          <AnimatedSwitch
            checked={preferences.saveLocalThumbnails}
            onChange={(v) => updatePreferences({ saveLocalThumbnails: v })}
            label="Keep Compressed Thumbnails Locally Only"
          />
          <AnimatedSwitch
            checked={preferences.syncHistoryToCloud}
            onChange={(v) => updatePreferences({ syncHistoryToCloud: v })}
            label="Sync Text Insights to Cloud (When Signed In)"
          />
        </div>
      </div>
    </div>
  );
}
