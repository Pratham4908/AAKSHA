import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Compass, Lock, Mic, ShieldCheck, X } from 'lucide-react';

export type PermissionKind = 'camera' | 'microphone' | 'location';

interface PermissionModalProps {
  kind: PermissionKind | null;
  onConfirm: () => void;
  onCancel: () => void;
}

const COPY: Record<
  PermissionKind,
  {
    title: string;
    subtitle: string;
    points: string[];
    icon: typeof Camera;
  }
> = {
  camera: {
    title: 'Camera Access for Live Coaching',
    subtitle: 'AAKSHA runs MediaPipe pose & lighting analysis directly in your browser.',
    points: [
      'Live video frames stay 100% on your device at 30fps — zero automatic cloud uploads.',
      'A single compressed frame is sent to Gemini AI only when you manually tap "Ask AI Coach" or capture a photo.',
      'AAKSHA only evaluates framing, lighting, angle, and posture — never physical attractiveness.',
    ],
    icon: Camera,
  },
  microphone: {
    title: 'Microphone Access for Hands-Free Voice Commands',
    subtitle: 'Say "Capture", "Next Pose", or "Coach" while standing back from your camera.',
    points: [
      'Uses your browser’s built-in speech recognition.',
      'Audio is never recorded or stored by AAKSHA.',
      'You can toggle voice commands off anytime from the camera bar.',
    ],
    icon: Mic,
  },
  location: {
    title: 'Location Access for Light & Nearby Photo Spots',
    subtitle: 'Used to calculate exact sun angles, Golden Hour windows, and nearby scenic locations.',
    points: [
      'Coordinates are used on demand for Open-Meteo solar weather and Google Places discovery.',
      'You can also type any city or coordinates manually without sharing GPS.',
    ],
    icon: Compass,
  },
};

export function PermissionModal({ kind, onConfirm, onCancel }: PermissionModalProps) {
  return (
    <AnimatePresence>
      {kind && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          {(() => {
            const info = COPY[kind];
            const Icon = info.icon;
            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="studio-card relative w-full max-w-md rounded-3xl p-6"
              >
                <button
                  type="button"
                  onClick={onCancel}
                  className="absolute right-4 top-4 rounded-lg p-1.5 theme-text-muted hover:theme-bg-subtle hover:theme-text-primary transition"
                  aria-label="Close permission dialog"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="mb-4 flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold theme-text-primary">{info.title}</h3>
                    <p className="text-xs theme-text-muted">Explicit Consent & Privacy First</p>
                  </div>
                </div>

                <p className="mb-4 text-sm leading-relaxed theme-text-secondary">{info.subtitle}</p>

                <ul className="mb-5 space-y-2.5 rounded-2xl border theme-border theme-bg-subtle p-3.5 text-xs theme-text-secondary">
                  {info.points.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 theme-text-success" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="theme-btn-secondary flex-1 rounded-xl px-4 py-2.5 text-sm font-medium"
                  >
                    Not Now
                  </button>
                  <button
                    type="button"
                    onClick={onConfirm}
                    className="theme-btn-primary flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Allow & Continue
                  </button>
                </div>
              </motion.div>
            );
          })()}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
