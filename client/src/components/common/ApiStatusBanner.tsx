import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info } from 'lucide-react';
import type { ServiceStatusReport } from '../../types';
import { isFirebaseConfigured } from '../../config/firebase';

interface ApiStatusBannerProps {
  status: ServiceStatusReport | null;
  mapsConfigured: boolean;
}

export function ApiStatusBanner({ status, mapsConfigured }: ApiStatusBannerProps) {
  const [expanded, setExpanded] = useState(false);

  const geminiReady = Boolean(status?.gemini.configured);
  const placesReady = Boolean(status?.placesProxy.configured) || mapsConfigured;
  const allCloudReady = geminiReady && placesReady && isFirebaseConfigured;

  return (
    <div className="studio-card mb-5 rounded-2xl px-3.5 py-2.5 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          {allCloudReady ? (
            <CheckCircle2 className="h-4 w-4 theme-text-success shrink-0" />
          ) : (
            <Info className="h-4 w-4 theme-text-accent shrink-0" />
          )}
          <span className="font-semibold theme-text-primary">System Readiness:</span>
          <span className="theme-pill-success rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            MediaPipe CV & Golden Hour Active (Free)
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              geminiReady ? 'theme-pill-success' : 'theme-pill-accent'
            }`}
          >
            {geminiReady ? 'AI Coaching Ready' : 'Local Coaching Ready'}
          </span>
          <span className="theme-pill-success rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            {placesReady ? 'Spot Finder Ready' : 'Spot Finder (Open Maps)'}
          </span>
          <span className="theme-pill-success rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            {isFirebaseConfigured ? 'Cloud Account Sync Ready' : 'Studio Account & OTP Ready'}
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 theme-text-muted shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 theme-text-muted shrink-0" />
        )}
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="mt-3 grid gap-2 border-t theme-border pt-3 text-xs theme-text-secondary sm:grid-cols-2">
              <div className="rounded-xl theme-bg-subtle p-3">
                <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                  {geminiReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 theme-text-success" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 theme-text-accent" />
                  )}
                  AI Photo Coaching
                </div>
                <p className="mt-1 theme-text-muted">
                  {geminiReady
                    ? 'Cloud vision coaching is ready when you tap Analyze or Ask AI Coach. Live viewfinder guidance remains 100% on-device.'
                    : 'On-device framing, lighting telemetry, and Golden Hour planning are active.'}
                </p>
              </div>
              <div className="rounded-xl theme-bg-subtle p-3">
                <div className="font-semibold theme-text-primary flex items-center gap-1.5">
                  {placesReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 theme-text-success" />
                  ) : (
                    <Info className="h-3.5 w-3.5 theme-text-accent" />
                  )}
                  Spot Finder &amp; Studio Accounts
                </div>
                <p className="mt-1 theme-text-muted">
                  Interactive maps combine location photo previews with nearby scenic landmarks. Your sessions stay private in local storage unless synced to your signed-in account.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
