interface ScoreRingProps {
  score: number;
  label: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ScoreRing({ score, label, size = 'md' }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const dims = size === 'sm' ? 56 : size === 'lg' ? 88 : 68;
  const stroke = size === 'sm' ? 5 : 6;
  const radius = (dims - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 80
      ? 'var(--success)'
      : clamped >= 60
        ? 'var(--accent)'
        : 'var(--danger)';

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative flex items-center justify-center" style={{ width: dims, height: dims }}>
        <svg width={dims} height={dims} className="-rotate-90">
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            stroke="var(--border-subtle)"
            strokeWidth={stroke}
            fill="transparent"
          />
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            fill="transparent"
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <span
          className={`absolute font-mono font-semibold theme-text-primary ${
            size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-xs' : 'text-sm'
          }`}
        >
          {clamped}
        </span>
      </div>
      <span className="text-[11px] font-medium theme-text-muted text-center leading-tight">
        {label}
      </span>
    </div>
  );
}
