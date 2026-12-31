export type ManualThemeMode = 'auto' | 'light' | 'dark';

export interface ProgressiveThemeTokens {
  modeLabel: 'Noche profunda' | 'Amanecer' | 'Día' | 'Atardecer';
  isDark: boolean;
  darknessRatio: number; // 0 = full day, 1 = deep night
  bgPage: string;
  bgCard: string;
  bgSubtle: string;
  bgHeader: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentHover: string;
  cardShadow: string;
}

/**
 * Resolves light/dark theme cleanly against the closed Design System palette
 * guaranteeing AA contrast (>= 4.5:1) in every time-of-day window.
 */
export function computeProgressiveTheme(
  now: Date = new Date(),
  manualMode: ManualThemeMode = 'auto'
): ProgressiveThemeTokens {
  let isDark = false;
  let modeLabel: ProgressiveThemeTokens['modeLabel'] = 'Día';

  if (manualMode === 'dark') {
    isDark = true;
    modeLabel = 'Noche profunda';
  } else if (manualMode === 'light') {
    isDark = false;
    modeLabel = 'Día';
  } else {
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 1260 || mins < 420) {
      isDark = true;
      modeLabel = 'Noche profunda';
    } else if (mins >= 420 && mins < 510) {
      isDark = false;
      modeLabel = 'Amanecer';
    } else if (mins >= 510 && mins < 1170) {
      isDark = false;
      modeLabel = 'Día';
    } else {
      isDark = true;
      modeLabel = 'Atardecer';
    }
  }

  if (isDark) {
    return {
      modeLabel,
      isDark: true,
      darknessRatio: 1,
      bgPage: '#0B1120',
      bgCard: '#111827',
      bgSubtle: '#1E293B',
      bgHeader: 'rgba(11, 17, 32, 0.94)',
      borderSubtle: '#243044',
      textPrimary: '#F8FAFC',
      textSecondary: '#94A3B8',
      accent: '#60A5FA',
      accentHover: '#3B82F6',
      cardShadow: '0 1px 3px rgba(0, 0, 0, 0.32), 0 1px 2px rgba(0, 0, 0, 0.24)',
    };
  }

  return {
    modeLabel,
    isDark: false,
    darknessRatio: 0,
    bgPage: '#F8FAFC',
    bgCard: '#FFFFFF',
    bgSubtle: '#F1F5F9',
    bgHeader: 'rgba(255, 255, 255, 0.94)',
    borderSubtle: '#E2E8F0',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    accent: '#2563EB',
    accentHover: '#1D4ED8',
    cardShadow: '0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
  };
}

const SESSION_THEME_KEY = 'unilife_theme_override';

export function getStoredThemeMode(): ManualThemeMode {
  try {
    const val = sessionStorage.getItem(SESSION_THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'auto') return val;
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function setStoredThemeMode(mode: ManualThemeMode): void {
  try {
    sessionStorage.setItem(SESSION_THEME_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}
