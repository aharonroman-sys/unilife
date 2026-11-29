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

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.min(1, Math.max(0, t)));
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = lerpChannel(a.r, b.r, t).toString(16).padStart(2, '0');
  const g = lerpChannel(a.g, b.g, t).toString(16).padStart(2, '0');
  const bl = lerpChannel(a.b, b.b, t).toString(16).padStart(2, '0');
  return `#${r}${g}${bl}`;
}

function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes progressive time-of-day colors without abrupt jumps:
 * - Deep night: 21:30 (1290) to 06:30 (390)
 * - Dawn transition: 06:30 (390) to 08:30 (510)
 * - Full day: 08:30 (510) to 19:30 (1170)
 * - Dusk transition: 19:30 (1170) to 21:30 (1290)
 */
export function computeProgressiveTheme(
  now: Date = new Date(),
  manualMode: ManualThemeMode = 'auto'
): ProgressiveThemeTokens {
  let darkness = 0; // 0 = day, 1 = night
  let modeLabel: ProgressiveThemeTokens['modeLabel'] = 'Día';

  if (manualMode === 'dark') {
    darkness = 1;
    modeLabel = 'Noche profunda';
  } else if (manualMode === 'light') {
    darkness = 0;
    modeLabel = 'Día';
  } else {
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 1290 || mins < 390) {
      darkness = 1;
      modeLabel = 'Noche profunda';
    } else if (mins >= 390 && mins < 510) {
      const progress = smoothstep((mins - 390) / 120); // 0 = night, 1 = day
      darkness = 1 - progress;
      modeLabel = 'Amanecer';
    } else if (mins >= 510 && mins < 1170) {
      darkness = 0;
      modeLabel = 'Día';
    } else {
      const progress = smoothstep((mins - 1170) / 120); // 0 = day, 1 = night
      darkness = progress;
      modeLabel = 'Atardecer';
    }
  }

  // Piece-wise luminance-safe stops to ensure warm smooth transitions and >= 4.5:1 contrast everywhere
  let bgPage: string;
  let bgCard: string;
  let bgSubtle: string;
  let bgHeader: string;
  let borderSubtle: string;
  let textPrimary: string;
  let textSecondary: string;
  let accent: string;
  let accentHover: string;
  let isDark: boolean;

  if (darkness <= 0.45) {
    // Day -> Warm soft dawn/dusk cream (#FFFFFF -> #FAF3EB)
    const t = darkness / 0.45;
    isDark = false;
    bgPage = lerpHex('#FFFFFF', '#FAF3EB', t);
    bgCard = lerpHex('#FFFFFF', '#FFFBF6', t);
    bgSubtle = lerpHex('#F8FAFC', '#F3EAE0', t);
    bgHeader = lerpHex('#FFFFFF', '#FAF3EB', t);
    borderSubtle = lerpHex('#E2E8F0', '#E5D8C8', t);
    textPrimary = lerpHex('#0F172A', '#1E2433', t);
    textSecondary = lerpHex('#475569', '#5A5866', t);
    accent = lerpHex('#2563EB', '#2F68EC', t);
    accentHover = lerpHex('#1D4ED8', '#2558D4', t);
  } else if (darkness >= 0.55) {
    // Deep night -> Warm twilight slate (#090D16 -> #1B2132)
    const t = (1 - darkness) / 0.45; // 0 = deep night, 1 = twilight
    isDark = true;
    bgPage = lerpHex('#090D16', '#1B2132', t);
    bgCard = lerpHex('#111827', '#232B3E', t);
    bgSubtle = lerpHex('#161F30', '#2B354B', t);
    bgHeader = lerpHex('#090D16', '#1B2132', t);
    borderSubtle = lerpHex('#1E293B', '#374259', t);
    textPrimary = lerpHex('#F8FAFC', '#F4F1EA', t);
    textSecondary = lerpHex('#94A3B8', '#B6BAC9', t);
    accent = lerpHex('#3B82F6', '#5A94F8', t);
    accentHover = lerpHex('#60A5FA', '#79AAFA', t);
  } else {
    // Exact twilight crossover zone (0.45..0.55): warm soft slate twilight
    isDark = darkness >= 0.5;
    if (isDark) {
      bgPage = '#1B2132';
      bgCard = '#232B3E';
      bgSubtle = '#2B354B';
      bgHeader = '#1B2132';
      borderSubtle = '#374259';
      textPrimary = '#F4F1EA';
      textSecondary = '#B6BAC9';
      accent = '#5A94F8';
      accentHover = '#79AAFA';
    } else {
      bgPage = '#FAF3EB';
      bgCard = '#FFFBF6';
      bgSubtle = '#F3EAE0';
      bgHeader = '#FAF3EB';
      borderSubtle = '#E5D8C8';
      textPrimary = '#1E2433';
      textSecondary = '#5A5866';
      accent = '#2F68EC';
      accentHover = '#2558D4';
    }
  }

  return {
    modeLabel,
    isDark,
    darknessRatio: darkness,
    bgPage,
    bgCard,
    bgSubtle,
    bgHeader,
    borderSubtle,
    textPrimary,
    textSecondary,
    accent,
    accentHover,
    cardShadow: isDark
      ? '0 8px 24px -8px rgba(0, 0, 0, 0.45)'
      : '0 6px 20px -8px rgba(15, 23, 42, 0.08)',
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
