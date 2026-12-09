import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Camera,
  ChevronDown,
  Columns2,
  Compass,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  Palette,
  ScanSearch,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { AppRoute } from '../../utils/router';

interface TopStudioNavProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenHelp: () => void;
}

const PRIMARY_LINKS: Array<{ route: AppRoute; label: string; icon: typeof Camera }> = [
  { route: '/', label: 'Showcase', icon: Sparkles },
  { route: '/studio', label: 'Camera Studio', icon: Camera },
  { route: '/editor', label: 'Enhancer & Color', icon: SlidersHorizontal },
  { route: '/dashboard', label: 'AI Dashboard', icon: LayoutDashboard },
  { route: '/analysis', label: 'Analysis Lab', icon: ScanSearch },
];

const MORE_TOOLS: Array<{ route: AppRoute; label: string; desc: string; icon: typeof Camera }> = [
  { route: '/poses', label: 'Pose & Group Guide', desc: 'Selfies, portraits & group triangles', icon: Users },
  { route: '/best-shot', label: 'Best Shot Picker', desc: 'Rank 2–4 takes side by side', icon: Award },
  { route: '/before-after', label: 'Before & After', desc: 'Split slider & score progress', icon: Columns2 },
  { route: '/golden-hour', label: 'Golden Hour Guide', desc: 'Sun compass & cloud forecast', icon: Sun },
  { route: '/spots', label: 'Photo Spot Finder', desc: 'Map pins with real location photos', icon: Compass },
  { route: '/learn', label: 'Learning Mode', desc: 'Beginner lessons & AI drills', icon: GraduationCap },
  { route: '/settings', label: 'Themes & Settings', desc: '9 light/dark themes & motion prefs', icon: Palette },
];

export function TopStudioNav({ currentRoute, onNavigate, onOpenHelp }: TopStudioNavProps) {
  const { user, localProfileName } = useAuth();
  const { activeTheme, selectedTheme, setTheme, effectiveReducedMotion } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const cycleQuickTheme = () => {
    if (selectedTheme === 'system') {
      void setTheme(activeTheme.mode === 'light' ? 'midnight-dark' : 'ivory-cream');
    } else if (activeTheme.mode === 'light') {
      void setTheme('midnight-dark');
    } else {
      void setTheme('system');
    }
  };

  const handleLinkClick = (e: React.MouseEvent, route: AppRoute) => {
    e.preventDefault();
    setMoreOpen(false);
    setMobileOpen(false);
    onNavigate(route);
  };

  const isMoreRoute = MORE_TOOLS.some((t) => t.route === currentRoute);

  return (
    <header className="theme-header sticky top-0 z-40 border-b">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Brand Logo */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="flex items-center gap-2.5 rounded-xl pr-2 focus-visible:outline-none"
        >
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl studio-gradient-cta shadow-md">
            <span className="font-display text-base font-extrabold tracking-tight text-white">A</span>
          </div>
          <div className="leading-tight">
            <div className="font-display text-sm font-extrabold tracking-wider theme-text-primary">
              AAKSHA
            </div>
            <div className="hidden sm:block text-[10px] theme-text-muted">
              AI Photography Studio
            </div>
          </div>
        </a>

        {/* Primary Desktop Links */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
          {PRIMARY_LINKS.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => handleLinkClick(e, item.route)}
                className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  active ? 'theme-text-primary font-semibold' : 'theme-text-muted hover:theme-text-primary'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="top-nav-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      border: '1px solid var(--accent-border)',
                    }}
                  />
                )}
                <Icon
                  className="relative z-10 h-3.5 w-3.5"
                  style={{ color: active ? 'var(--accent)' : undefined }}
                />
                <span className="relative z-10">{item.label}</span>
              </a>
            );
          })}

          {/* More Studio Tools Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition ${
                isMoreRoute ? 'theme-pill-accent font-semibold' : 'theme-text-muted hover:theme-text-primary'
              }`}
            >
              Tools
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {moreOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMoreOpen(false)}
                    aria-hidden="true"
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="studio-card absolute right-0 top-11 z-50 w-72 rounded-2xl p-2 space-y-1 shadow-2xl"
                    style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
                  >
                    {MORE_TOOLS.map((tool) => {
                      const Icon = tool.icon;
                      const active = currentRoute === tool.route;
                      return (
                        <a
                          key={tool.route}
                          href={tool.route}
                          onClick={(e) => handleLinkClick(e, tool.route)}
                          className={`flex items-start gap-2.5 rounded-xl px-3 py-2 transition ${
                            active ? 'theme-pill-accent' : 'hover:theme-bg-subtle'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0 mt-0.5 theme-text-accent" />
                          <div>
                            <div className="text-xs font-semibold theme-text-primary">{tool.label}</div>
                            <div className="text-[10px] theme-text-muted">{tool.desc}</div>
                          </div>
                        </a>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </nav>

        {/* Right Actions: Theme Switch, Help, Sign In, Launch Studio */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleQuickTheme}
            aria-label={`Switch theme appearance (currently ${selectedTheme === 'system' ? `System · ${activeTheme.mode}` : activeTheme.name})`}
            title={
              selectedTheme === 'system'
                ? `System Default (${activeTheme.mode}) — click to switch`
                : `${activeTheme.name} — click to switch`
            }
            className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium"
          >
            {activeTheme.mode === 'dark' ? (
              <Moon className="h-3.5 w-3.5 theme-text-accent" />
            ) : (
              <Sun className="h-3.5 w-3.5 theme-text-accent" />
            )}
            <span className="hidden xl:inline">
              {selectedTheme === 'system' ? 'Auto' : activeTheme.mode === 'dark' ? 'Dark' : 'Light'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Open help and privacy guide"
            title="Help & Permissions"
            className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium"
          >
            <HelpCircle className="h-3.5 w-3.5 theme-text-accent" />
            <span className="hidden md:inline">Help</span>
          </button>

          <a
            href="/signin"
            onClick={(e) => handleLinkClick(e, '/signin')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
              currentRoute === '/signin' ? 'theme-pill-accent font-semibold' : 'theme-btn-secondary'
            }`}
          >
            {user ? (
              <>
                <UserCheck className="h-3.5 w-3.5 theme-text-success" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName || user.email || user.phoneNumber || 'Account'}
                </span>
              </>
            ) : localProfileName ? (
              <>
                <UserCheck className="h-3.5 w-3.5 theme-text-accent" />
                <span className="hidden sm:inline max-w-[96px] truncate">{localProfileName}</span>
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5 theme-text-accent" />
                <span>Sign In</span>
              </>
            )}
          </a>

          <a
            href="/studio"
            onClick={(e) => handleLinkClick(e, '/studio')}
            className="studio-gradient-cta hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs shadow-md"
          >
            <Camera className="h-3.5 w-3.5" />
            Launch Studio
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="theme-btn-secondary rounded-xl p-2 lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Expanded Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={effectiveReducedMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={effectiveReducedMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: effectiveReducedMotion ? 0.01 : 0.2 }}
            className="overflow-hidden border-t theme-border lg:hidden"
            style={{ backgroundColor: 'var(--bg-sidebar)' }}
          >
            <div className="space-y-3 p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[...PRIMARY_LINKS, ...MORE_TOOLS].map((item) => {
                  const Icon = item.icon;
                  const active = currentRoute === item.route;
                  return (
                    <a
                      key={item.route}
                      href={item.route}
                      onClick={(e) => handleLinkClick(e, item.route)}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium ${
                        active ? 'theme-pill-accent font-semibold' : 'theme-bg-subtle theme-text-secondary'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </a>
                  );
                })}
              </div>
              <a
                href="/studio"
                onClick={(e) => handleLinkClick(e, '/studio')}
                className="studio-gradient-cta sm:hidden w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-md"
              >
                <Camera className="h-3.5 w-3.5" />
                Launch Studio
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
