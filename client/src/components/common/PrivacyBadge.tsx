import { Cpu, ShieldCheck, Sparkles } from 'lucide-react';

interface PrivacyBadgeProps {
  mode: 'on_device' | 'cloud_demand';
  busy?: boolean;
}

export function PrivacyBadge({ mode, busy }: PrivacyBadgeProps) {
  if (mode === 'cloud_demand' || busy) {
    return (
      <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium">
        <Sparkles className="h-3 w-3" />
        {busy ? 'Analyzing Single Snapshot via Gemini...' : 'On-Demand Snapshot Mode'}
      </span>
    );
  }

  return (
    <span
      className="theme-pill-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
      title="MediaPipe pose & lighting analysis runs locally in browser. Zero frames uploaded."
    >
      <Cpu className="h-3 w-3" />
      On-Device CV · 0 Frames Uploaded
      <ShieldCheck className="h-3 w-3 hidden sm:inline opacity-80" />
    </span>
  );
}
