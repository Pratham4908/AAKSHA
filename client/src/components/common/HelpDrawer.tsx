import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Compass, HelpCircle, ImagePlus, ShieldCheck, Sliders, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { STUDIO_EASE } from '../../utils/motion';
import type { AppRoute } from '../../utils/router';

interface HelpDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function HelpDrawer({ open, onClose, onNavigate }: HelpDrawerProps) {
  const { effectiveReducedMotion } = useTheme();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="AAKSHA Help and Privacy Guide"
        >
          <motion.aside
            initial={effectiveReducedMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={effectiveReducedMotion ? undefined : { x: '100%' }}
            transition={{ duration: effectiveReducedMotion ? 0.01 : 0.25, ease: STUDIO_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-md overflow-y-auto border-l theme-border p-6 space-y-5 shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
          >
            <div className="flex items-center justify-between border-b theme-border pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl theme-pill-accent">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold theme-text-primary">
                    Help & Privacy Guide
                  </h2>
                  <p className="text-[11px] theme-text-muted">How AAKSHA protects your photos & keys</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close help panel"
                className="theme-btn-secondary rounded-xl p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="studio-card rounded-2xl p-4 space-y-1.5">
                <div className="font-semibold theme-text-primary flex items-center gap-2">
                  <Camera className="h-4 w-4 theme-text-accent" />
                  Camera & Microphone Permissions
                </div>
                <p className="theme-text-secondary leading-relaxed">
                  Camera access starts only after you press <strong>Enable Camera</strong> in Camera Studio. Live MediaPipe pose & pixel lighting run 100% locally in your browser — continuous video frames never leave your device.
                </p>
              </div>

              <div className="studio-card rounded-2xl p-4 space-y-1.5">
                <div className="font-semibold theme-text-primary flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 theme-text-accent" />
                  Cloud AI Photo Uploads
                </div>
                <p className="theme-text-secondary leading-relaxed">
                  Single compressed images are sent through your Express API proxy to Gemini only when you explicitly click <strong>Ask AI Coach</strong>, <strong>Analyze</strong>, or <strong>Compare</strong>. AAKSHA scores only lighting, framing, angle, and composition — never physical attractiveness.
                </p>
              </div>

              <div className="studio-card rounded-2xl p-4 space-y-1.5">
                <div className="font-semibold theme-text-primary flex items-center gap-2">
                  <Compass className="h-4 w-4 theme-text-accent" />
                  Location Access (Golden Hour & Spots)
                </div>
                <p className="theme-text-secondary leading-relaxed">
                  GPS is optional and requested only on click. You can always type any city name manually in Golden Hour Guide or Photo Spot Finder.
                </p>
              </div>

              <div className="theme-pill-success rounded-2xl p-4 space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" />
                  Guest Mode vs Firebase Cloud Sync
                </div>
                <p className="leading-relaxed theme-text-primary">
                  Guest Mode stores themes, editor sessions, and history locally via browser IndexedDB. Cloud sync activates only when Firebase is configured and you are signed in.
                </p>
              </div>
            </div>

            <div className="border-t theme-border pt-4 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider theme-text-muted">
                Quick Shortcuts
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/learn');
                  }}
                  className="theme-btn-secondary rounded-xl px-3 py-2.5 text-left font-medium"
                >
                  Open Learning Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/settings');
                  }}
                  className="theme-btn-secondary rounded-xl px-3 py-2.5 text-left font-medium inline-flex items-center gap-1.5"
                >
                  <Sliders className="h-3.5 w-3.5 theme-text-accent" />
                  Themes & Motion
                </button>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
