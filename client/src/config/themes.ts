export type ThemeId =
  | 'system'
  | 'ivory-cream'
  | 'sky-blue'
  | 'soft-beige'
  | 'sage-green'
  | 'rose-mist'
  | 'midnight-dark'
  | 'deep-ocean'
  | 'mocha-dark'
  | 'forest-dark';

export type ConcreteThemeId = Exclude<ThemeId, 'system'>;

export interface ThemeDefinition {
  id: ConcreteThemeId;
  name: string;
  mode: 'light' | 'dark';
  tagline: string;
  tokens: {
    bgApp: string;
    bgRadialA: string;
    bgRadialB: string;
    bgSidebar: string;
    bgSurface: string;
    bgSurfaceElevated: string;
    bgSubtle: string;
    bgInput: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    borderSubtle: string;
    borderStrong: string;
    accent: string;
    accentHover: string;
    accentFg: string;
    accentSoft: string;
    accentBorder: string;
    success: string;
    successSoft: string;
    danger: string;
    dangerSoft: string;
    cardShadow: string;
  };
}

export const THEMES: ThemeDefinition[] = [
  // --- LIGHT THEMES ---
  {
    id: 'ivory-cream',
    name: 'Ivory & Cream',
    mode: 'light',
    tagline: 'Warm gallery paper & burnished gold',
    tokens: {
      bgApp: '#FAF7F0',
      bgRadialA: 'rgba(217, 119, 6, 0.10)',
      bgRadialB: 'rgba(180, 83, 9, 0.06)',
      bgSidebar: '#F4EFE4',
      bgSurface: 'rgba(255, 255, 255, 0.90)',
      bgSurfaceElevated: '#FFFFFF',
      bgSubtle: 'rgba(28, 24, 19, 0.045)',
      bgInput: '#F5F0E6',
      textPrimary: '#1D1813',
      textSecondary: '#4B4237',
      textMuted: '#786D60',
      borderSubtle: 'rgba(28, 24, 19, 0.10)',
      borderStrong: 'rgba(28, 24, 19, 0.20)',
      accent: '#B45309',
      accentHover: '#92400E',
      accentFg: '#FFFFFF',
      accentSoft: 'rgba(217, 119, 6, 0.12)',
      accentBorder: 'rgba(180, 83, 9, 0.30)',
      success: '#047857',
      successSoft: 'rgba(5, 150, 105, 0.12)',
      danger: '#BE123C',
      dangerSoft: 'rgba(225, 29, 72, 0.10)',
      cardShadow: '0 14px 36px -18px rgba(72, 52, 24, 0.18)',
    },
  },
  {
    id: 'sky-blue',
    name: 'Sky Blue',
    mode: 'light',
    tagline: 'Alpine daylight & crisp cerulean',
    tokens: {
      bgApp: '#EFF6FC',
      bgRadialA: 'rgba(2, 132, 199, 0.12)',
      bgRadialB: 'rgba(56, 189, 248, 0.10)',
      bgSidebar: '#E5EFFA',
      bgSurface: 'rgba(255, 255, 255, 0.90)',
      bgSurfaceElevated: '#FFFFFF',
      bgSubtle: 'rgba(13, 31, 51, 0.045)',
      bgInput: '#EAF2FA',
      textPrimary: '#0D1F33',
      textSecondary: '#2E4661',
      textMuted: '#5B7490',
      borderSubtle: 'rgba(13, 31, 51, 0.10)',
      borderStrong: 'rgba(13, 31, 51, 0.20)',
      accent: '#0284C7',
      accentHover: '#0369A1',
      accentFg: '#FFFFFF',
      accentSoft: 'rgba(2, 132, 199, 0.12)',
      accentBorder: 'rgba(2, 132, 199, 0.32)',
      success: '#047857',
      successSoft: 'rgba(5, 150, 105, 0.12)',
      danger: '#BE123C',
      dangerSoft: 'rgba(225, 29, 72, 0.10)',
      cardShadow: '0 14px 36px -18px rgba(14, 54, 96, 0.16)',
    },
  },
  {
    id: 'soft-beige',
    name: 'Soft Beige',
    mode: 'light',
    tagline: 'Warm cashmere & terracotta bronze',
    tokens: {
      bgApp: '#F5EFE6',
      bgRadialA: 'rgba(194, 65, 12, 0.10)',
      bgRadialB: 'rgba(180, 120, 70, 0.09)',
      bgSidebar: '#ECE2D5',
      bgSurface: 'rgba(252, 249, 244, 0.92)',
      bgSurfaceElevated: '#FCF9F4',
      bgSubtle: 'rgba(35, 27, 20, 0.05)',
      bgInput: '#EFE6D9',
      textPrimary: '#231B14',
      textSecondary: '#4F4034',
      textMuted: '#7A695B',
      borderSubtle: 'rgba(35, 27, 20, 0.11)',
      borderStrong: 'rgba(35, 27, 20, 0.22)',
      accent: '#C2410C',
      accentHover: '#9A3412',
      accentFg: '#FFFFFF',
      accentSoft: 'rgba(194, 65, 12, 0.12)',
      accentBorder: 'rgba(194, 65, 12, 0.32)',
      success: '#047857',
      successSoft: 'rgba(5, 150, 105, 0.12)',
      danger: '#B91C1C',
      dangerSoft: 'rgba(220, 38, 38, 0.10)',
      cardShadow: '0 14px 36px -18px rgba(72, 46, 26, 0.18)',
    },
  },
  {
    id: 'sage-green',
    name: 'Sage Green',
    mode: 'light',
    tagline: 'Botanical mist & calm eucalyptus',
    tokens: {
      bgApp: '#F0F5F1',
      bgRadialA: 'rgba(5, 150, 105, 0.11)',
      bgRadialB: 'rgba(101, 163, 13, 0.08)',
      bgSidebar: '#E4EDE6',
      bgSurface: 'rgba(250, 253, 251, 0.92)',
      bgSurfaceElevated: '#FFFFFF',
      bgSubtle: 'rgba(19, 35, 25, 0.045)',
      bgInput: '#E8F0EA',
      textPrimary: '#132319',
      textSecondary: '#31493B',
      textMuted: '#5D7767',
      borderSubtle: 'rgba(19, 35, 25, 0.10)',
      borderStrong: 'rgba(19, 35, 25, 0.20)',
      accent: '#059669',
      accentHover: '#047857',
      accentFg: '#FFFFFF',
      accentSoft: 'rgba(5, 150, 105, 0.12)',
      accentBorder: 'rgba(5, 150, 105, 0.30)',
      success: '#047857',
      successSoft: 'rgba(5, 150, 105, 0.13)',
      danger: '#BE123C',
      dangerSoft: 'rgba(225, 29, 72, 0.10)',
      cardShadow: '0 14px 36px -18px rgba(20, 56, 36, 0.15)',
    },
  },
  {
    id: 'rose-mist',
    name: 'Rose Mist',
    mode: 'light',
    tagline: 'Soft silk blush & editorial rosewood',
    tokens: {
      bgApp: '#FBF1F4',
      bgRadialA: 'rgba(190, 24, 93, 0.10)',
      bgRadialB: 'rgba(244, 114, 182, 0.10)',
      bgSidebar: '#F5E6EB',
      bgSurface: 'rgba(255, 249, 251, 0.92)',
      bgSurfaceElevated: '#FFFFFF',
      bgSubtle: 'rgba(40, 21, 29, 0.045)',
      bgInput: '#F6E8ED',
      textPrimary: '#28151D',
      textSecondary: '#543542',
      textMuted: '#7D5B69',
      borderSubtle: 'rgba(40, 21, 29, 0.10)',
      borderStrong: 'rgba(40, 21, 29, 0.20)',
      accent: '#BE185D',
      accentHover: '#9D174D',
      accentFg: '#FFFFFF',
      accentSoft: 'rgba(190, 24, 93, 0.12)',
      accentBorder: 'rgba(190, 24, 93, 0.30)',
      success: '#047857',
      successSoft: 'rgba(5, 150, 105, 0.12)',
      danger: '#B91C1C',
      dangerSoft: 'rgba(220, 38, 38, 0.10)',
      cardShadow: '0 14px 36px -18px rgba(90, 24, 52, 0.15)',
    },
  },

  // --- DARK THEMES ---
  {
    id: 'midnight-dark',
    name: 'Midnight Dark',
    mode: 'dark',
    tagline: 'Near-black studio glass & prismatic highlights',
    tokens: {
      bgApp: '#07080D',
      bgRadialA: 'rgba(236, 72, 153, 0.08)',
      bgRadialB: 'rgba(139, 92, 246, 0.09)',
      bgSidebar: '#0A0C14',
      bgSurface: 'rgba(17, 20, 30, 0.80)',
      bgSurfaceElevated: '#151926',
      bgSubtle: 'rgba(255, 255, 255, 0.045)',
      bgInput: 'rgba(9, 11, 18, 0.82)',
      textPrimary: '#F5F6FA',
      textSecondary: '#CBD5E1',
      textMuted: '#8B95A8',
      borderSubtle: 'rgba(255, 255, 255, 0.09)',
      borderStrong: 'rgba(255, 255, 255, 0.20)',
      accent: '#F59E0B',
      accentHover: '#FBBF24',
      accentFg: '#07080D',
      accentSoft: 'rgba(245, 158, 11, 0.14)',
      accentBorder: 'rgba(245, 158, 11, 0.34)',
      success: '#2DD4BF',
      successSoft: 'rgba(20, 184, 166, 0.14)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251, 113, 133, 0.14)',
      cardShadow: '0 22px 48px -22px rgba(0, 0, 0, 0.90)',
    },
  },
  {
    id: 'deep-ocean',
    name: 'Deep Ocean',
    mode: 'dark',
    tagline: 'Abyssal marine teal & luminous cyan',
    tokens: {
      bgApp: '#07141F',
      bgRadialA: 'rgba(34, 211, 238, 0.11)',
      bgRadialB: 'rgba(14, 165, 233, 0.09)',
      bgSidebar: '#091A28',
      bgSurface: 'rgba(13, 33, 49, 0.88)',
      bgSurfaceElevated: '#132D42',
      bgSubtle: 'rgba(186, 230, 253, 0.06)',
      bgInput: 'rgba(6, 17, 27, 0.75)',
      textPrimary: '#ECF6FA',
      textSecondary: '#C2DCE8',
      textMuted: '#7DA4B8',
      borderSubtle: 'rgba(148, 216, 242, 0.11)',
      borderStrong: 'rgba(148, 216, 242, 0.22)',
      accent: '#22D3EE',
      accentHover: '#67E8F9',
      accentFg: '#061520',
      accentSoft: 'rgba(34, 211, 238, 0.15)',
      accentBorder: 'rgba(34, 211, 238, 0.36)',
      success: '#34D399',
      successSoft: 'rgba(52, 211, 153, 0.15)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251, 113, 133, 0.15)',
      cardShadow: '0 22px 48px -22px rgba(2, 10, 18, 0.88)',
    },
  },
  {
    id: 'mocha-dark',
    name: 'Mocha Dark',
    mode: 'dark',
    tagline: 'Roasted espresso & warm copper gold',
    tokens: {
      bgApp: '#140E0B',
      bgRadialA: 'rgba(227, 150, 73, 0.12)',
      bgRadialB: 'rgba(180, 105, 50, 0.08)',
      bgSidebar: '#1A120E',
      bgSurface: 'rgba(33, 24, 19, 0.90)',
      bgSurfaceElevated: '#2C2019',
      bgSubtle: 'rgba(246, 238, 230, 0.055)',
      bgInput: 'rgba(16, 11, 8, 0.78)',
      textPrimary: '#F6EEE6',
      textSecondary: '#D8C7B8',
      textMuted: '#A18D7D',
      borderSubtle: 'rgba(246, 230, 212, 0.10)',
      borderStrong: 'rgba(246, 230, 212, 0.20)',
      accent: '#E39649',
      accentHover: '#F0AC67',
      accentFg: '#160F0B',
      accentSoft: 'rgba(227, 150, 73, 0.16)',
      accentBorder: 'rgba(227, 150, 73, 0.36)',
      success: '#4ADE80',
      successSoft: 'rgba(74, 222, 128, 0.14)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251, 113, 133, 0.15)',
      cardShadow: '0 22px 48px -22px rgba(8, 4, 2, 0.90)',
    },
  },
  {
    id: 'forest-dark',
    name: 'Forest Dark',
    mode: 'dark',
    tagline: 'Nocturnal pine canopy & jade mist',
    tokens: {
      bgApp: '#08130E',
      bgRadialA: 'rgba(52, 211, 153, 0.11)',
      bgRadialB: 'rgba(16, 185, 129, 0.08)',
      bgSidebar: '#0B1913',
      bgSurface: 'rgba(16, 33, 25, 0.88)',
      bgSurfaceElevated: '#172E23',
      bgSubtle: 'rgba(220, 252, 231, 0.055)',
      bgInput: 'rgba(6, 15, 11, 0.78)',
      textPrimary: '#ECF6EF',
      textSecondary: '#C2DEC9',
      textMuted: '#83A38E',
      borderSubtle: 'rgba(167, 243, 208, 0.10)',
      borderStrong: 'rgba(167, 243, 208, 0.20)',
      accent: '#34D399',
      accentHover: '#6EE7B7',
      accentFg: '#06150E',
      accentSoft: 'rgba(52, 211, 153, 0.15)',
      accentBorder: 'rgba(52, 211, 153, 0.35)',
      success: '#4ADE80',
      successSoft: 'rgba(74, 222, 128, 0.14)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251, 113, 133, 0.14)',
      cardShadow: '0 22px 48px -22px rgba(2, 10, 6, 0.90)',
    },
  },
];

export function resolveConcreteTheme(themeId: ThemeId, systemPrefersDark: boolean): ThemeDefinition {
  const targetId: ConcreteThemeId =
    themeId === 'system' ? (systemPrefersDark ? 'midnight-dark' : 'ivory-cream') : themeId;
  return THEMES.find((t) => t.id === targetId) || THEMES[5]; // midnight-dark fallback
}

export function applyThemeToDocument(theme: ThemeDefinition): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { tokens } = theme;

  root.dataset.theme = theme.id;
  root.classList.toggle('dark', theme.mode === 'dark');
  root.style.colorScheme = theme.mode;

  root.style.setProperty('--bg-app', tokens.bgApp);
  root.style.setProperty('--bg-radial-a', tokens.bgRadialA);
  root.style.setProperty('--bg-radial-b', tokens.bgRadialB);
  root.style.setProperty('--bg-sidebar', tokens.bgSidebar);
  root.style.setProperty('--bg-surface', tokens.bgSurface);
  root.style.setProperty('--bg-surface-elevated', tokens.bgSurfaceElevated);
  root.style.setProperty('--bg-subtle', tokens.bgSubtle);
  root.style.setProperty('--bg-input', tokens.bgInput);
  root.style.setProperty('--text-primary', tokens.textPrimary);
  root.style.setProperty('--text-secondary', tokens.textSecondary);
  root.style.setProperty('--text-muted', tokens.textMuted);
  root.style.setProperty('--border-subtle', tokens.borderSubtle);
  root.style.setProperty('--border-strong', tokens.borderStrong);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-hover', tokens.accentHover);
  root.style.setProperty('--accent-fg', tokens.accentFg);
  root.style.setProperty('--accent-soft', tokens.accentSoft);
  root.style.setProperty('--accent-border', tokens.accentBorder);
  root.style.setProperty('--success', tokens.success);
  root.style.setProperty('--success-soft', tokens.successSoft);
  root.style.setProperty('--danger', tokens.danger);
  root.style.setProperty('--danger-soft', tokens.dangerSoft);
  root.style.setProperty('--card-shadow', tokens.cardShadow);
}
