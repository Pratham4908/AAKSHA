import { useMemo, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Aperture, Crosshair, Focus, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { STUDIO_EASE } from '../../utils/motion';
import type { AppRoute } from '../../utils/router';

interface ApertureOption {
  fNumber: number;
  stop: string;
  radius: number;
  dofLabel: string;
  bestFor: string;
}

const APERTURE_OPTIONS: ApertureOption[] = [
  { fNumber: 1.4, stop: 'f/1.4', radius: 52, dofLabel: 'Shallow Bokeh', bestFor: 'Low-light portrait isolation' },
  { fNumber: 2.0, stop: 'f/2.0', radius: 44, dofLabel: 'Soft Background Falloff', bestFor: 'Single-subject street & candid' },
  { fNumber: 2.8, stop: 'f/2.8', radius: 36, dofLabel: 'Crisp Eye & Shoulder Plane', bestFor: 'Two-person portrait & café' },
  { fNumber: 5.6, stop: 'f/5.6', radius: 24, dofLabel: 'Balanced Environment Detail', bestFor: 'Architecture & travel story' },
  { fNumber: 8.0, stop: 'f/8.0', radius: 16, dofLabel: 'Edge-to-Edge Sharpness', bestFor: 'Landscape & golden-hour vista' },
];

const SCENE_EV_PRESETS = [
  { id: 'sun', label: 'Bright Sun (EV 14)', ev: 14, baseIso: 100 },
  { id: 'shade', label: 'Open Shade (EV 11)', ev: 11, baseIso: 100 },
  { id: 'golden', label: 'Golden Hour (EV 9)', ev: 9, baseIso: 200 },
  { id: 'night', label: 'Night Street (EV 6)', ev: 6, baseIso: 800 },
] as const;

function detectLowPowerDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return true;
  if (nav.connection?.saveData) return true;
  return false;
}

function formatShutterSpeed(seconds: number): string {
  if (seconds >= 0.8) {
    return `${seconds.toFixed(1)}s`;
  }
  const denom = Math.max(1, Math.round(1 / seconds));
  return `1/${denom}s`;
}

/**
 * Computes exposure triangle & 50mm hyperfocal distance using real optical formulas:
 * - Shutter t = N^2 / (2^EV * (ISO / 100))
 * - Hyperfocal H = f^2 / (N * CoC) + f  (where f = 50mm, CoC = 0.03mm)
 */
function calculateOpticalPhysics(fNumber: number, ev: number, iso: number) {
  const shutterSeconds = (fNumber * fNumber) / (Math.pow(2, ev) * (iso / 100));
  const focalMm = 50;
  const cocMm = 0.03;
  const hyperfocalMeters = ((focalMm * focalMm) / (fNumber * cocMm) + focalMm) / 1000;
  return {
    shutter: formatShutterSpeed(shutterSeconds),
    hyperfocal: `${hyperfocalMeters.toFixed(1)}m`,
  };
}

interface InteractiveLensHeroProps {
  onNavigate: (route: AppRoute) => void;
}

/**
 * Interactive 50mm prime optical aperture & exposure-equation visualizer.
 * Falls back cleanly to a static optical diagram on reduced-motion or lower-power devices.
 */
export function InteractiveLensHero({ onNavigate }: InteractiveLensHeroProps) {
  const { effectiveReducedMotion } = useTheme();
  const [lowPower] = useState<boolean>(() => detectLowPowerDevice());
  const staticMode = effectiveReducedMotion || lowPower;
  const [presetIndex, setPresetIndex] = useState(1); // f/2.0 default
  const [evIndex, setEvIndex] = useState(2); // Golden Hour EV 9 default
  const [focusLocked, setFocusLocked] = useState(true);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 180, damping: 24 });
  const springY = useSpring(mouseY, { stiffness: 180, damping: 24 });
  const tiltY = useTransform(springX, [-0.5, 0.5], [-4.5, 4.5]);
  const tiltX = useTransform(springY, [-0.5, 0.5], [4.5, -4.5]);

  const activePreset = APERTURE_OPTIONS[presetIndex] ?? APERTURE_OPTIONS[1];
  const activeEv = SCENE_EV_PRESETS[evIndex] ?? SCENE_EV_PRESETS[2];

  const physics = useMemo(
    () => calculateOpticalPhysics(activePreset.fNumber, activeEv.ev, activeEv.baseIso),
    [activePreset.fNumber, activeEv.ev, activeEv.baseIso],
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (staticMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5);
    mouseY.set((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  // Build 9 overlapping aperture blades around center (120, 120)
  const blades = useMemo(() => {
    const count = 9;
    const cx = 120;
    const cy = 120;
    const outerR = 82;
    const innerR = activePreset.radius;
    return Array.from({ length: count }, (_, idx) => {
      const a0 = ((idx * 360) / count) * (Math.PI / 180);
      const a1 = (((idx + 1.35) * 360) / count) * (Math.PI / 180);
      const a2 = (((idx + 0.55) * 360) / count) * (Math.PI / 180);
      const x0 = cx + outerR * Math.cos(a0);
      const y0 = cy + outerR * Math.sin(a0);
      const x1 = cx + outerR * Math.cos(a1);
      const y1 = cy + outerR * Math.sin(a1);
      const x2 = cx + innerR * Math.cos(a2);
      const y2 = cy + innerR * Math.sin(a2);
      const x3 = cx + innerR * Math.cos(a0 + 0.25);
      const y3 = cy + innerR * Math.sin(a0 + 0.25);
      return `M ${x0.toFixed(1)} ${y0.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} Z`;
    });
  }, [activePreset.radius]);

  return (
    <motion.div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      initial={staticMode ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: staticMode ? 0.01 : 0.4, ease: STUDIO_EASE }}
      className="studio-card relative overflow-hidden rounded-3xl p-5 sm:p-6"
      aria-label="Interactive camera lens and exposure calculator"
    >
      {/* Top optical readout header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              focusLocked ? 'bg-teal-400' : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-widest theme-text-secondary">
            50mm OPTICAL MATH · {focusLocked ? 'AF-S' : 'MF'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setFocusLocked((prev) => !prev)}
          className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
          aria-pressed={focusLocked}
        >
          <Focus className="h-3 w-3 theme-text-accent" />
          {focusLocked ? 'Locked' : 'Manual'}
        </button>
      </div>

      {/* Lens SVG barrel */}
      <div className="relative my-3.5 flex items-center justify-center" style={{ perspective: 900 }}>
        <motion.button
          type="button"
          style={staticMode ? undefined : { rotateX: tiltX, rotateY: tiltY }}
          whileTap={staticMode ? undefined : { scale: 0.97 }}
          onClick={() => setPresetIndex((prev) => (prev + 1) % APERTURE_OPTIONS.length)}
          aria-label={`Cycle lens aperture stop, currently ${activePreset.stop}`}
          className="group relative flex h-52 w-52 items-center justify-center rounded-full focus-visible:outline-none"
        >
          <div
            className="pointer-events-none absolute inset-1 rounded-full opacity-70 blur-xl"
            style={{
              background:
                'conic-gradient(from 120deg, rgba(217,119,6,0.24), rgba(15,118,110,0.24), rgba(56,189,248,0.20), rgba(194,65,12,0.18), rgba(217,119,6,0.24))',
            }}
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 240 240"
            className="relative h-48 w-48 drop-shadow-[0_12px_28px_rgba(24,20,14,0.35)]"
            role="img"
            aria-label={`Interactive optical lens barrel at ${activePreset.stop}`}
          >
            <defs>
              <radialGradient id="aakshaLensGlass" cx="42%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#1e293b" stopOpacity="0.96" />
                <stop offset="48%" stopColor="#0f172a" stopOpacity="0.98" />
                <stop offset="86%" stopColor="#090d16" stopOpacity="1" />
                <stop offset="100%" stopColor="#05070c" stopOpacity="1" />
              </radialGradient>
              <linearGradient id="aakshaCoatingRing" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.78" />
                <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.75" />
              </linearGradient>
            </defs>

            <circle cx="120" cy="120" r="114" fill="#12141a" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
            <circle cx="120" cy="120" r="102" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" strokeDasharray="3 3" />
            <circle cx="120" cy="120" r="92" fill="url(#aakshaLensGlass)" stroke="url(#aakshaCoatingRing)" strokeWidth="1.5" />

            {staticMode ? (
              <circle
                cx="120"
                cy="120"
                r="85"
                fill="none"
                stroke="rgba(245,158,11,0.35)"
                strokeWidth="1"
                strokeDasharray="10 6"
              />
            ) : (
              <motion.circle
                cx="120"
                cy="120"
                r="85"
                fill="none"
                stroke="rgba(245,158,11,0.4)"
                strokeWidth="1"
                strokeDasharray="10 6"
                animate={{ rotate: 360 }}
                transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                style={{ originX: '120px', originY: '120px' }}
              />
            )}

            <g>
              {blades.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill="rgba(17, 20, 34, 0.92)"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1"
                  className={staticMode ? '' : 'transition-all duration-300'}
                />
              ))}
            </g>

            <circle
              cx="120"
              cy="120"
              r={activePreset.radius}
              fill="rgba(45, 212, 191, 0.06)"
              stroke="rgba(45, 212, 191, 0.55)"
              strokeWidth="1.5"
              className={staticMode ? '' : 'transition-all duration-300'}
            />
            <circle cx="96" cy="94" r="10" fill="rgba(245, 158, 11, 0.14)" />
            <circle cx="136" cy="138" r="6" fill="rgba(45, 212, 191, 0.16)" />

            <line x1="120" y1="108" x2="120" y2="114" stroke={focusLocked ? '#2dd4bf' : '#fbbf24'} strokeWidth="1.5" />
            <line x1="120" y1="126" x2="120" y2="132" stroke={focusLocked ? '#2dd4bf' : '#fbbf24'} strokeWidth="1.5" />
            <line x1="108" y1="120" x2="114" y2="120" stroke={focusLocked ? '#2dd4bf' : '#fbbf24'} strokeWidth="1.5" />
            <line x1="126" y1="120" x2="132" y2="120" stroke={focusLocked ? '#2dd4bf' : '#fbbf24'} strokeWidth="1.5" />

            <text
              x="120"
              y="224"
              textAnchor="middle"
              fill="rgba(255,255,255,0.58)"
              fontSize="8.5"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.6"
            >
              50MM · {activePreset.stop} · CLICK TO STEP
            </text>
          </svg>
        </motion.button>
      </div>

      {/* Real Exposure Triangle Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 text-[11px] theme-text-muted">
          <span className="inline-flex items-center gap-1">
            <Aperture className="h-3.5 w-3.5 theme-text-accent" />
            Aperture Stop
          </span>
          <span className="font-mono theme-text-primary">{activePreset.dofLabel}</span>
        </div>

        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Select lens aperture stop">
          {APERTURE_OPTIONS.map((preset, idx) => {
            const active = idx === presetIndex;
            return (
              <button
                key={preset.stop}
                type="button"
                onClick={() => setPresetIndex(idx)}
                aria-pressed={active}
                className={`rounded-xl py-1.5 font-mono text-xs font-semibold transition-all ${
                  active
                    ? 'studio-gradient-cta shadow-sm'
                    : 'theme-bg-subtle border theme-border theme-text-secondary hover:theme-text-primary'
                }`}
              >
                {preset.stop}
              </button>
            );
          })}
        </div>

        {/* Light EV Scene Selector */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="hero-ev-select" className="theme-text-muted shrink-0">
            Scene Light
          </label>
          <select
            id="hero-ev-select"
            value={evIndex}
            onChange={(e) => setEvIndex(Number(e.target.value))}
            className="theme-input rounded-xl px-2.5 py-1 text-[11px] font-medium"
          >
            {SCENE_EV_PRESETS.map((scene, idx) => (
              <option key={scene.id} value={idx}>
                {scene.label}
              </option>
            ))}
          </select>
        </div>

        {/* Mathematically computed exposure & hyperfocal readouts */}
        <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
          <div className="rounded-xl theme-bg-subtle border theme-border px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider theme-text-muted">Shutter (Calc)</div>
            <div className="mt-0.5 font-mono text-xs font-bold theme-text-primary">{physics.shutter}</div>
          </div>
          <div className="rounded-xl theme-bg-subtle border theme-border px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider theme-text-muted">Base ISO</div>
            <div className="mt-0.5 font-mono text-xs font-bold theme-text-primary">{activeEv.baseIso}</div>
          </div>
          <div className="rounded-xl theme-bg-subtle border theme-border px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider theme-text-muted">Hyperfocal</div>
            <div className="mt-0.5 font-mono text-xs font-bold theme-text-accent">{physics.hyperfocal}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl theme-bg-subtle border theme-border px-3 py-2 text-[11px]">
          <span className="flex items-center gap-1.5 theme-text-secondary truncate">
            <Crosshair className="h-3.5 w-3.5 shrink-0 theme-text-accent" />
            {activePreset.bestFor}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('/studio')}
            className="shrink-0 inline-flex items-center gap-1 font-semibold theme-text-accent hover:underline"
          >
            <SlidersHorizontal className="h-3 w-3" />
            Try Live
          </button>
        </div>

        {staticMode && (
          <p className="flex items-center gap-1.5 text-[10px] theme-text-muted">
            <Sparkles className="h-3 w-3" />
            Static lens diagram enabled ({effectiveReducedMotion ? 'reduced motion preference' : 'low-power / data-saver device'}).
          </p>
        )}
      </div>
    </motion.div>
  );
}
