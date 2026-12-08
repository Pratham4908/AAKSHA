import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';

interface SplashScreenProps {
  visible: boolean;
  onComplete: () => void;
}

const BLADE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function SplashScreen({ visible, onComplete }: SplashScreenProps) {
  const { effectiveReducedMotion } = useTheme();
  const [irisOpen, setIrisOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setIrisOpen(false);
    const openTimer = window.setTimeout(() => setIrisOpen(true), effectiveReducedMotion ? 50 : 220);
    const doneTimer = window.setTimeout(
      () => onComplete(),
      effectiveReducedMotion ? 450 : 1650
    );
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible, effectiveReducedMotion, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="aaksha-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          onClick={onComplete}
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden"
          style={{ backgroundColor: 'var(--bg-app)' }}
        >
          {/* Ambient optical lens light bloom */}
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: irisOpen ? 0.9 : 0.35, scale: irisOpen ? 1.25 : 0.8 }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute h-96 w-96 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, color-mix(in srgb, var(--accent) 28%, transparent) 0%, transparent 70%)',
            }}
          />

          {/* Camera Aperture Iris SVG */}
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg viewBox="0 0 160 160" className="h-36 w-36 overflow-visible">
              {/* Outer lens barrel ring */}
              <motion.circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1.5"
                initial={{ pathLength: 0, opacity: 0.2 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
              <circle
                cx="80"
                cy="80"
                r="60"
                fill="none"
                stroke="var(--accent-border)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              {/* 8 Mechanical Aperture Blades opening smoothly */}
              <g clipPath="url(#lens-clip)">
                <defs>
                  <clipPath id="lens-clip">
                    <circle cx="80" cy="80" r="56" />
                  </clipPath>
                </defs>

                {BLADE_ANGLES.map((angle, idx) => (
                  <motion.path
                    key={angle}
                    d="M80 20 L144 46 L108 98 Z"
                    fill="var(--bg-surface-elevated)"
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                    style={{ originX: '80px', originY: '80px' }}
                    initial={{ rotate: angle, scale: 1, opacity: 0.96 }}
                    animate={
                      irisOpen
                        ? {
                            rotate: angle + 36,
                            x: Math.cos(((angle + 30) * Math.PI) / 180) * 38,
                            y: Math.sin(((angle + 30) * Math.PI) / 180) * 38,
                            opacity: 0.14,
                          }
                        : { rotate: angle, x: 0, y: 0, opacity: 0.96 }
                    }
                    transition={{
                      duration: 0.85,
                      delay: idx * 0.02,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                ))}
              </g>

              {/* Center AAKSHA optical core */}
              <motion.circle
                cx="80"
                cy="80"
                r="24"
                fill="var(--accent)"
                initial={{ scale: 0.35, opacity: 0 }}
                animate={{ scale: irisOpen ? 1 : 0.55, opacity: irisOpen ? 1 : 0.4 }}
                transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.text
                x="80"
                y="88"
                textAnchor="middle"
                fill="var(--accent-fg)"
                fontSize="24"
                fontWeight="800"
                className="font-display"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: irisOpen ? 1 : 0, scale: irisOpen ? 1 : 0.7 }}
                transition={{ duration: 0.5, delay: 0.3 }}
              >
                A
              </motion.text>
            </svg>
          </div>

          {/* Wordmark + Tagline */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 text-center"
          >
            <h1 className="font-display text-3xl font-extrabold tracking-[0.18em] theme-text-primary">
              AAKSHA
            </h1>
            <p className="mt-1.5 text-xs font-medium tracking-wide theme-text-muted">
              See Your Style · Capture Your Story
            </p>
          </motion.div>

          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            transition={{ delay: 0.7 }}
            className="mt-8 text-[11px] theme-text-muted"
          >
            Tap anywhere to skip
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
