import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { STUDIO_EASE } from '../../utils/motion';

interface ScoreRingProps {
  score: number | null;
  label: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ScoreRing({ score, label, size = 'md' }: ScoreRingProps) {
  const { effectiveReducedMotion } = useTheme();
  const hasValue = typeof score === 'number' && !Number.isNaN(score);
  const clamped = hasValue ? Math.max(0, Math.min(100, Math.round(score))) : 0;
  const dims = size === 'sm' ? 56 : size === 'lg' ? 88 : 68;
  const stroke = size === 'sm' ? 5 : 6;
  const radius = (dims - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = hasValue ? circumference - (clamped / 100) * circumference : circumference;

  const color = !hasValue
    ? 'var(--border-strong)'
    : clamped >= 80
      ? 'var(--success)'
      : clamped >= 60
        ? 'var(--accent)'
        : 'var(--danger)';

  return (
    <div
      className="flex flex-col items-center gap-1.5"
      role="group"
      aria-label={`${label}: ${hasValue ? `${clamped} out of 100` : 'waiting for live input'}`}
    >
      <div className="relative flex items-center justify-center" style={{ width: dims, height: dims }}>
        <svg width={dims} height={dims} className="-rotate-90" aria-hidden="true">
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            stroke="var(--border-subtle)"
            strokeWidth={stroke}
            fill="transparent"
          />
          <motion.circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={effectiveReducedMotion ? false : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={
              effectiveReducedMotion
                ? { duration: 0.01 }
                : { duration: 0.65, ease: STUDIO_EASE }
            }
            fill="transparent"
          />
        </svg>
        <span
          className={`absolute font-mono font-semibold ${
            hasValue ? 'theme-text-primary' : 'theme-text-muted'
          } ${size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-xs' : 'text-sm'}`}
        >
          {hasValue ? clamped : '—'}
        </span>
      </div>
      <span className="text-[11px] font-medium theme-text-muted text-center leading-tight">
        {label}
      </span>
    </div>
  );
}
