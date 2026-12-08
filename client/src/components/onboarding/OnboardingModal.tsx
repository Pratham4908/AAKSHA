import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

const SLIDES = [
  {
    badge: '01 · Real-Time Framing & Posing',
    title: 'Your Live Viewfinder Coach',
    description:
      'Turn on the camera for instant on-device MediaPipe pose alignment, Rule-of-Thirds framing guides, headroom checks, and gentle voice cues — zero live frames ever leave your device.',
    illustration: 'viewfinder' as const,
  },
  {
    badge: '02 · Light, Angle & Background Audit',
    title: 'Fix Backlighting Before You Click',
    description:
      'AAKSHA detects harsh overhead sun, shadowed faces, awkward cropping, and cluttered backgrounds, then tells you exactly where to step or tilt in plain everyday language.',
    illustration: 'lighting' as const,
  },
  {
    badge: '03 · Golden Hour & Scenic Spots',
    title: 'Find the Right Light & Location',
    description:
      'Track sunrise, sunset, and sun direction with the built-in Sun Compass, discover nearby parks and viewpoints via Google Maps, and compare your best takes side by side.',
    illustration: 'explore' as const,
  },
];

function SlideIllustration({ kind }: { kind: 'viewfinder' | 'lighting' | 'explore' }) {
  if (kind === 'viewfinder') {
    return (
      <svg viewBox="0 0 280 180" className="h-44 w-full">
        <rect
          x="30"
          y="16"
          width="220"
          height="148"
          rx="16"
          fill="var(--bg-subtle)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        <line x1="103" y1="16" x2="103" y2="164" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="177" y1="16" x2="177" y2="164" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="30" y1="65" x2="250" y2="65" stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1="30" y1="115" x2="250" y2="115" stroke="var(--border-subtle)" strokeWidth="1" />
        <circle cx="103" cy="65" r="4" fill="var(--accent)" />
        {/* Stylized subject aligned on left third */}
        <circle
          cx="103"
          cy="68"
          r="15"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <path
          d="M72 146 C76 112, 88 98, 103 98 C118 98, 130 112, 134 146"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        {/* Focus brackets */}
        <path
          d="M80 46 L80 38 L88 38 M126 46 L126 38 L118 38"
          fill="none"
          stroke="var(--success)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect
          x="148"
          y="42"
          width="86"
          height="24"
          rx="8"
          fill="var(--bg-surface-elevated)"
          stroke="var(--accent-border)"
        />
        <text x="191" y="57" textAnchor="middle" fill="var(--text-primary)" fontSize="9" fontWeight="600">
          Headroom 11% ✓
        </text>
      </svg>
    );
  }

  if (kind === 'lighting') {
    return (
      <svg viewBox="0 0 280 180" className="h-44 w-full">
        {/* Window light source */}
        <rect
          x="28"
          y="26"
          width="36"
          height="112"
          rx="8"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="1.5"
        />
        <line x1="68" y1="44" x2="148" y2="76" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="68" y1="74" x2="148" y2="96" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="68" y1="104" x2="148" y2="116" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 4" />
        {/* Subject turning 45 degrees toward soft window light */}
        <circle cx="176" cy="76" r="20" fill="var(--bg-surface-elevated)" stroke="var(--accent)" strokeWidth="2" />
        <path
          d="M142 152 C146 116, 160 106, 176 106 C192 106, 206 116, 210 152"
          fill="var(--bg-surface-elevated)"
          stroke="var(--border-strong)"
          strokeWidth="2"
        />
        <rect
          x="130"
          y="18"
          width="124"
          height="26"
          rx="9"
          fill="var(--success-soft)"
          stroke="var(--success)"
          strokeWidth="1"
        />
        <text x="192" y="34" textAnchor="middle" fill="var(--success)" fontSize="9.5" fontWeight="700">
          45° Soft Window Light
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 280 180" className="h-44 w-full">
      {/* Horizon & Sun Arc */}
      <path
        d="M36 126 Q140 24 244 126"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeDasharray="5 4"
      />
      <line x1="24" y1="126" x2="256" y2="126" stroke="var(--border-strong)" strokeWidth="1.5" />
      <circle cx="204" cy="84" r="16" fill="var(--accent)" opacity="0.9" />
      <circle cx="204" cy="84" r="24" fill="var(--accent-soft)" />
      {/* Map pin */}
      <path
        d="M92 64 C78 64 68 74 68 88 C68 106 92 126 92 126 C92 126 116 106 116 88 C116 74 106 64 92 64 Z"
        fill="var(--bg-surface-elevated)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <circle cx="92" cy="87" r="7" fill="var(--accent)" />
      <text x="140" y="152" textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontWeight="600">
        Golden Hour · 28° WNW · Viewpoint Nearby
      </text>
    </svg>
  );
}

export function OnboardingModal({ open, onComplete }: OnboardingModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;
  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="studio-card relative w-full max-w-lg overflow-hidden rounded-3xl p-6 sm:p-7"
      >
        <button
          type="button"
          onClick={onComplete}
          className="absolute right-4 top-4 rounded-xl p-2 theme-text-muted hover:theme-bg-subtle hover:theme-text-primary transition"
          aria-label="Skip onboarding"
        >
          <X className="h-4 w-4" />
        </button>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <span className="theme-pill-accent inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold">
              {slide.badge}
            </span>

            <div className="rounded-2xl theme-bg-subtle border theme-border p-3">
              <SlideIllustration kind={slide.illustration} />
            </div>

            <div>
              <h2 className="text-xl font-bold theme-text-primary">{slide.title}</h2>
              <p className="mt-2 text-sm leading-relaxed theme-text-secondary">
                {slide.description}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Progress Dots + Navigation */}
        <div className="mt-6 flex items-center justify-between border-t theme-border pt-4">
          <div className="flex items-center gap-1.5">
            {SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Slide ${idx + 1}`}
                className="h-2 rounded-full transition-all duration-300"
                style={{
                  width: idx === step ? '24px' : '8px',
                  backgroundColor: idx === step ? 'var(--accent)' : 'var(--border-strong)',
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-medium"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onComplete() : setStep((s) => s + 1))}
              className="theme-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
            >
              {isLast ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Enter Studio
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
