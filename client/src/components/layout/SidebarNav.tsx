import { motion } from 'framer-motion';
import {
  Award,
  Camera,
  Columns2,
  Compass,
  GraduationCap,
  History,
  Home,
  ImagePlus,
  LogIn,
  Sliders,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type NavTab =
  | 'home'
  | 'live'
  | 'analyze'
  | 'poses'
  | 'best_shot'
  | 'before_after'
  | 'golden_hour'
  | 'spots'
  | 'learn'
  | 'history'
  | 'preferences';

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenAuth: () => void;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: NavTab; label: string; icon: typeof Camera; badge?: string }>;
}> = [
  {
    heading: 'Overview',
    items: [{ id: 'home', label: 'Studio Home', icon: Home }],
  },
  {
    heading: 'Capture & Coach',
    items: [
      { id: 'live', label: 'Live Camera Coach', icon: Camera, badge: 'Live CV' },
      { id: 'analyze', label: 'AI Photo Analysis', icon: ImagePlus },
      { id: 'poses', label: 'Pose & Group Guide', icon: Users },
    ],
  },
  {
    heading: 'Compare & Improve',
    items: [
      { id: 'best_shot', label: 'Best Shot Picker', icon: Award },
      { id: 'before_after', label: 'Before & After', icon: Columns2 },
    ],
  },
  {
    heading: 'Plan & Learn',
    items: [
      { id: 'golden_hour', label: 'Golden Hour Guide', icon: Sun },
      { id: 'spots', label: 'Photo Spot Finder', icon: Compass },
      { id: 'learn', label: 'Learning Mode', icon: GraduationCap },
    ],
  },
  {
    heading: 'Personal Studio',
    items: [
      { id: 'history', label: 'Session History', icon: History },
      { id: 'preferences', label: 'Themes & Settings', icon: Sliders },
    ],
  },
];

const MOBILE_TABS: Array<{ id: NavTab; label: string; icon: typeof Camera }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'live', label: 'Live', icon: Camera },
  { id: 'analyze', label: 'Analyze', icon: ImagePlus },
  { id: 'spots', label: 'Spots', icon: Compass },
  { id: 'preferences', label: 'Themes', icon: Sliders },
];

export function SidebarNav({ activeTab, onSelectTab, onOpenAuth }: SidebarNavProps) {
  const { user, localProfileName } = useAuth();

  return (
    <>
      {/* Desktop Left Studio Rail */}
      <aside className="theme-sidebar hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:border-r">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-3 border-b theme-border px-5 py-4 text-left hover:theme-bg-subtle transition"
        >
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl font-display font-extrabold text-lg shadow-md"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            A
          </div>
          <div>
            <div className="font-display text-base font-bold tracking-tight theme-text-primary">
              AAKSHA
            </div>
            <div className="text-[11px] theme-text-muted">AI Photography Coach</div>
          </div>
        </button>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider theme-text-muted">
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTab(item.id)}
                      className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'theme-text-primary'
                          : 'theme-text-muted hover:theme-text-primary hover:theme-bg-subtle'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-xl"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                          }}
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5">
                        <Icon
                          className="h-4 w-4 transition-colors"
                          style={{ color: active ? 'var(--accent)' : undefined }}
                        />
                        {item.label}
                      </span>
                      {item.badge && (
                        <span className="relative z-10 theme-pill-success rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t theme-border p-3">
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex w-full items-center gap-3 rounded-xl border theme-border theme-bg-subtle px-3 py-2.5 text-left hover:border-[var(--border-strong)] transition"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {user ? <UserCheck className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold theme-text-primary">
                {user ? user.displayName || user.email || 'Signed In' : localProfileName || 'Guest Mode'}
              </div>
              <div className="truncate text-[11px] theme-text-muted">
                {user
                  ? 'Private Cloud Sync Active'
                  : localProfileName
                    ? 'Local Studio Profile'
                    : 'Sign in or set profile'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Nav with Animated Moving Active Pill */}
      <nav className="theme-header fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t px-1 py-1.5 lg:hidden">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
                active ? 'theme-text-accent' : 'theme-text-muted'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute inset-0 rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    border: '1px solid var(--accent-border)',
                  }}
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
