import { motion } from 'framer-motion';
import type { CompositionGridMode } from '../../types';
import type { PoseTemplate } from '../../utils/poseLibrary';

interface ViewfinderFocusPoint {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  modeLabel?: string;
}

interface ViewfinderOverlaysProps {
  showGrid?: boolean;
  gridMode?: CompositionGridMode;
  showPoseGhost: boolean;
  activePose?: PoseTemplate;
  horizonTiltDeg?: number;
  headroomPct?: number;
  readyToShoot?: boolean;
  showFocusBracket?: boolean;
  focusPoint?: ViewfinderFocusPoint | null;
}

export function ViewfinderOverlays({
  showGrid = true,
  gridMode,
  showPoseGhost,
  activePose,
  horizonTiltDeg = 0,
  headroomPct = 0,
  readyToShoot = false,
  showFocusBracket = true,
  focusPoint = null,
}: ViewfinderOverlaysProps) {
  const effectiveGrid: CompositionGridMode = gridMode ?? (showGrid ? 'thirds' : 'off');
  const isLevel = Math.abs(horizonTiltDeg) <= 4;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {effectiveGrid !== 'off' && (
        <motion.svg
          key={effectiveGrid}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.28 }}
          className="h-full w-full"
          viewBox="0 0 300 300"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {effectiveGrid === 'thirds' && (
            <>
              <line x1="100" y1="0" x2="100" y2="300" stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
              <line x1="200" y1="0" x2="200" y2="300" stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
              <line x1="0" y1="100" x2="300" y2="100" stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
              <line x1="0" y1="200" x2="300" y2="200" stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
              {[100, 200].map((x) =>
                [100, 200].map((y) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="rgba(251,191,36,0.65)" />
                ))
              )}
            </>
          )}

          {effectiveGrid === 'golden_spiral' && (
            <>
              {/* Phi lines (38.2% & 61.8%) */}
              <line x1="114.6" y1="0" x2="114.6" y2="300" stroke="rgba(251,191,36,0.22)" strokeWidth="0.6" />
              <line x1="185.4" y1="0" x2="185.4" y2="300" stroke="rgba(251,191,36,0.22)" strokeWidth="0.6" />
              <line x1="0" y1="114.6" x2="300" y2="114.6" stroke="rgba(251,191,36,0.22)" strokeWidth="0.6" />
              <line x1="0" y1="185.4" x2="300" y2="185.4" stroke="rgba(251,191,36,0.22)" strokeWidth="0.6" />
              {/* Fibonacci curve */}
              <path
                d="M0 300 A300 300 0 0 1 185.4 0 A114.6 114.6 0 0 1 300 114.6 A70.8 70.8 0 0 1 229.2 185.4 A43.8 43.8 0 0 1 185.4 141.6 A27 27 0 0 1 212.4 114.6"
                fill="none"
                stroke="rgba(251,191,36,0.55)"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
              <circle cx="212" cy="128" r="3" fill="rgba(251,191,36,0.85)" />
            </>
          )}

          {effectiveGrid === 'center' && (
            <>
              <line x1="150" y1="0" x2="150" y2="300" stroke="rgba(255,255,255,0.24)" strokeWidth="0.7" />
              <line x1="0" y1="150" x2="300" y2="150" stroke="rgba(255,255,255,0.24)" strokeWidth="0.7" />
              <circle cx="150" cy="150" r="24" fill="none" stroke="rgba(251,191,36,0.45)" strokeWidth="0.8" />
            </>
          )}

          {effectiveGrid === 'crosshair' && (
            <>
              <line x1="150" y1="0" x2="150" y2="300" stroke="rgba(45,212,191,0.34)" strokeWidth="0.7" strokeDasharray="4 4" />
              <line x1="0" y1="150" x2="300" y2="150" stroke="rgba(45,212,191,0.34)" strokeWidth="0.7" strokeDasharray="4 4" />
              <line x1="138" y1="150" x2="162" y2="150" stroke="rgba(244,114,182,0.8)" strokeWidth="1.2" />
              <line x1="150" y1="138" x2="150" y2="162" stroke="rgba(244,114,182,0.8)" strokeWidth="1.2" />
              <circle cx="150" cy="150" r="18" fill="none" stroke="rgba(45,212,191,0.65)" strokeWidth="0.9" />
              <circle cx="150" cy="150" r="46" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" strokeDasharray="2 4" />
            </>
          )}

          {/* Ideal headroom zone (8% - 15% from top) */}
          <rect
            x="0"
            y="24"
            width="300"
            height="21"
            fill="rgba(251,191,36,0.06)"
            stroke="rgba(251,191,36,0.28)"
            strokeDasharray="3 3"
            strokeWidth="0.5"
          />
        </motion.svg>
      )}

      {/* Optical Focus Lock Bracket */}
      {showFocusBracket && (
        <motion.div
          animate={{
            scale: readyToShoot ? 0.94 : 1,
            opacity: readyToShoot ? 0.95 : 0.45,
          }}
          transition={{ duration: 0.25 }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-16 w-16"
        >
          <div
            className={`absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 rounded-tl ${
              readyToShoot ? 'border-emerald-400' : 'border-amber-300/80'
            }`}
          />
          <div
            className={`absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 rounded-tr ${
              readyToShoot ? 'border-emerald-400' : 'border-amber-300/80'
            }`}
          />
          <div
            className={`absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 rounded-bl ${
              readyToShoot ? 'border-emerald-400' : 'border-amber-300/80'
            }`}
          />
          <div
            className={`absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 rounded-br ${
              readyToShoot ? 'border-emerald-400' : 'border-amber-300/80'
            }`}
          />
        </motion.div>
      )}

      {/* Interactive Click-to-Focus Reticle */}
      {focusPoint && (
        <motion.div
          key={`${focusPoint.x.toFixed(2)}-${focusPoint.y.toFixed(2)}`}
          initial={{ scale: 1.28, opacity: 0.95 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22 }}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${Math.max(8, Math.min(92, focusPoint.x * 100))}%`,
            top: `${Math.max(8, Math.min(92, focusPoint.y * 100))}%`,
          }}
        >
          <div className="h-14 w-14 rounded-full border-2 border-teal-300 shadow-[0_0_16px_rgba(45,212,191,0.45)] flex items-center justify-center">
            <div className="h-2 w-2 rounded-full bg-teal-300" />
          </div>
          {focusPoint.modeLabel && (
            <div className="mt-1 text-center rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-teal-200 whitespace-nowrap">
              {focusPoint.modeLabel}
            </div>
          )}
        </motion.div>
      )}

      {/* Ghost Pose Silhouette Guide */}
      {showPoseGhost && activePose && (
        <motion.svg
          key={activePose.id}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 0.58, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 300 300"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          {activePose.ghostType === 'selfie_angle' && (
            <g fill="none" stroke={readyToShoot ? '#34d399' : '#fbbf24'} strokeWidth="1.6" strokeDasharray="5 4">
              <ellipse cx="152" cy="96" rx="28" ry="35" />
              <path d="M98 250 C102 182, 122 156, 152 152 C182 156, 206 184, 212 250" />
              <line x1="138" y1="90" x2="164" y2="92" strokeOpacity="0.6" />
            </g>
          )}
          {activePose.ghostType === 'portrait_window' && (
            <g fill="none" stroke={readyToShoot ? '#34d399' : '#fbbf24'} strokeWidth="1.6" strokeDasharray="5 4">
              <ellipse cx="130" cy="84" rx="22" ry="28" />
              <path d="M84 265 L92 162 C95 142, 114 134, 132 134 C152 134, 174 146, 180 174 L188 265" />
            </g>
          )}
          {activePose.ghostType === 'full_stride' && (
            <g fill="none" stroke={readyToShoot ? '#34d399' : '#fbbf24'} strokeWidth="1.6" strokeDasharray="5 4">
              <circle cx="150" cy="56" r="16" />
              <path d="M126 142 L134 86 Q150 78 168 86 L176 142" />
              <path d="M136 142 L124 214 L118 268" />
              <path d="M162 142 L174 212 L186 266" />
              <line x1="90" y1="276" x2="210" y2="276" strokeOpacity="0.45" />
            </g>
          )}
          {activePose.ghostType === 'pro_stance' && (
            <g fill="none" stroke={readyToShoot ? '#34d399' : '#fbbf24'} strokeWidth="1.6" strokeDasharray="5 4">
              <ellipse cx="150" cy="86" rx="23" ry="29" />
              <path d="M92 265 L100 165 C106 142, 128 134, 150 134 C172 134, 194 142, 200 165 L208 265" />
            </g>
          )}
          {activePose.ghostType === 'group_triangle' && (
            <g fill="none" stroke={readyToShoot ? '#34d399' : '#fbbf24'} strokeWidth="1.5" strokeDasharray="5 4">
              <circle cx="150" cy="76" r="18" />
              <path d="M122 215 L128 118 Q150 108 172 118 L178 215" />
              <circle cx="96" cy="98" r="16" />
              <path d="M68 235 L74 138 Q96 128 118 138 L122 235" />
              <circle cx="204" cy="102" r="16" />
              <path d="M178 235 L182 142 Q204 132 226 142 L232 235" />
            </g>
          )}
        </motion.svg>
      )}

      {/* Horizon & Headroom Mini HUD */}
      <div className="absolute left-3 bottom-3 flex items-center gap-2">
        <div
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono backdrop-blur-md transition-colors ${
            isLevel
              ? 'border-emerald-400/45 bg-emerald-950/65 text-emerald-200'
              : 'border-amber-400/45 bg-black/65 text-amber-200'
          }`}
        >
          <span
            className="inline-block h-0.5 w-4 rounded-full bg-current transition-transform"
            style={{ transform: `rotate(${Math.max(-25, Math.min(25, horizonTiltDeg))}deg)` }}
          />
          {Math.abs(horizonTiltDeg).toFixed(0)}° Tilt
        </div>

        {headroomPct > 0 && (
          <div className="rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-[11px] font-mono text-white backdrop-blur-md">
            Headroom {headroomPct}%
          </div>
        )}
      </div>
    </div>
  );
}
