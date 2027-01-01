export interface JamrThemeConfig {
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  packId?: string;
}

export const DEFAULT_THEME: JamrThemeConfig = {
  bg: '#FDF6EC',
  surface: '#FFFFFF',
  primary: '#B92222',
  accent: '#EF4136',
  text: '#2A0E0E',
  packId: 'jamr_classic',
};

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  theme: JamrThemeConfig;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'jamr_classic',
    name: 'جَمْر الأصلي',
    subtitle: 'الهوية الكلاسيكية الدافئة',
    theme: { ...DEFAULT_THEME },
  },
  {
    id: 'obsidian_gold',
    name: 'سبج وذهب ملكي',
    subtitle: 'داكن فاخر بحواف ذهبية',
    theme: {
      bg: '#0B0B10',
      surface: '#16161F',
      primary: '#D97706',
      accent: '#FBBF24',
      text: '#F8F4EC',
      packId: 'obsidian_gold',
    },
  },
  {
    id: 'neon_cyber',
    name: 'سايبر نيون',
    subtitle: 'إضاءة نيون أرجوانية وسماوية',
    theme: {
      bg: '#090D1A',
      surface: '#131A2E',
      primary: '#EC4899',
      accent: '#22D3EE',
      text: '#F0F9FF',
      packId: 'neon_cyber',
    },
  },
  {
    id: 'emerald_palace',
    name: 'قصر الزمرد',
    subtitle: 'أخضر ملكي عميق ولمعان فيروزي',
    theme: {
      bg: '#071B16',
      surface: '#0F2B23',
      primary: '#10B981',
      accent: '#34D399',
      text: '#ECFDF5',
      packId: 'emerald_palace',
    },
  },
  {
    id: 'desert_saffron',
    name: 'زعفران الصحراء',
    subtitle: 'رملي دافئ بنحاسي فخم',
    theme: {
      bg: '#F7EDE2',
      surface: '#FFFDF9',
      primary: '#B45309',
      accent: '#E07A5F',
      text: '#2B1B12',
      packId: 'desert_saffron',
    },
  },
  {
    id: 'midnight_ocean',
    name: 'أعماق المحيط',
    subtitle: 'أزرق ليلي وتوهج سماوي',
    theme: {
      bg: '#081426',
      surface: '#10223D',
      primary: '#0EA5E9',
      accent: '#38BDF8',
      text: '#EFF6FF',
      packId: 'midnight_ocean',
    },
  },
  {
    id: 'crimson_velvet',
    name: 'مخمل قرمزي',
    subtitle: 'أحمر داكن بطابع سينمائي',
    theme: {
      bg: '#1A0B10',
      surface: '#2A1219',
      primary: '#E11D48',
      accent: '#FB7185',
      text: '#FFF1F2',
      packId: 'crimson_velvet',
    },
  },
  {
    id: 'pastel_cotton',
    name: 'غزل البنات',
    subtitle: 'وردي ولافندر ناعم ومشرق',
    theme: {
      bg: '#FDF2F8',
      surface: '#FFFFFF',
      primary: '#DB2777',
      accent: '#A855F7',
      text: '#3B0764',
      packId: 'pastel_cotton',
    },
  },
  {
    id: 'forest_moss',
    name: 'أوراق الخريف',
    subtitle: 'زيتوني هادئ وعنبري',
    theme: {
      bg: '#F3F6EC',
      surface: '#FCFDF8',
      primary: '#4D7C0F',
      accent: '#CA8A04',
      text: '#1A2E05',
      packId: 'forest_moss',
    },
  },
  {
    id: 'lavender_dream',
    name: 'حلم الخزامى',
    subtitle: 'بنفسجي حالم مع نيلي ناعم',
    theme: {
      bg: '#F5F3FF',
      surface: '#FFFFFF',
      primary: '#7C3AED',
      accent: '#6366F1',
      text: '#2E1065',
      packId: 'lavender_dream',
    },
  },
  {
    id: 'aurora_nordic',
    name: 'الشفق القطبي',
    subtitle: 'أزرق سماوي وزمردي متوهج',
    theme: {
      bg: '#0B132B',
      surface: '#1C2541',
      primary: '#06B6D4',
      accent: '#10B981',
      text: '#E0F2FE',
      packId: 'aurora_nordic',
    },
  },
];

export const EDU_GREEN_THEME: JamrThemeConfig = {
  bg: '#ECFDF5',
  surface: '#FFFFFF',
  primary: '#15803D',
  accent: '#10B981',
  text: '#052E16',
  packId: 'edu_green',
};

export const GALAXY_SPACE_THEME: JamrThemeConfig = {
  bg: '#050312',
  surface: '#110C2A',
  primary: '#8B5CF6',
  accent: '#22D3EE',
  text: '#F5F3FF',
  packId: 'galaxy_space',
};

export const HACKER_MATRIX_THEME: JamrThemeConfig = {
  bg: '#020804',
  surface: '#06140A',
  primary: '#00FF41',
  accent: '#00C853',
  text: '#B9FFCA',
  packId: 'hacker_matrix',
};

const STORAGE_KEY = 'jamr_custom_theme_v1';
const EDU_MODE_STORAGE_KEY = 'jamr_edu_mode_v1';
const GALAXY_MODE_STORAGE_KEY = 'jamr_galaxy_mode_v1';
const HACKER_MODE_STORAGE_KEY = 'jamr_hacker_mode_v1';
const LIVE_MODE_STORAGE_KEY = 'jamr_live_unlocked_v1';
const MOUSE_MODE_STORAGE_KEY = 'jamr_mouse_mode_v1';
const ALHAMDAN_MODE_STORAGE_KEY = 'jamr_alhamdan_armed_v1';

export function loadAlhamdanArmed(): boolean {
  try {
    return window.localStorage.getItem(ALHAMDAN_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAlhamdanArmed(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(ALHAMDAN_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(ALHAMDAN_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadMouseMode(): boolean {
  try {
    return window.localStorage.getItem(MOUSE_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMouseMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(MOUSE_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(MOUSE_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLiveModeUnlocked(): boolean {
  try {
    return window.localStorage.getItem(LIVE_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveLiveModeUnlocked(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(LIVE_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(LIVE_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadEduMode(): boolean {
  try {
    return window.localStorage.getItem(EDU_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveEduMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(EDU_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(EDU_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadGalaxyMode(): boolean {
  try {
    return window.localStorage.getItem(GALAXY_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveGalaxyMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(GALAXY_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(GALAXY_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadHackerMode(): boolean {
  try {
    return window.localStorage.getItem(HACKER_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveHackerMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(HACKER_MODE_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(HACKER_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isDefaultTheme(theme: JamrThemeConfig): boolean {
  return (
    theme.bg.toLowerCase() === DEFAULT_THEME.bg.toLowerCase() &&
    theme.surface.toLowerCase() === DEFAULT_THEME.surface.toLowerCase() &&
    theme.primary.toLowerCase() === DEFAULT_THEME.primary.toLowerCase() &&
    theme.accent.toLowerCase() === DEFAULT_THEME.accent.toLowerCase() &&
    theme.text.toLowerCase() === DEFAULT_THEME.text.toLowerCase()
  );
}

export function loadThemeConfig(): JamrThemeConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME };
    const parsed = JSON.parse(raw) as Partial<JamrThemeConfig>;
    return {
      bg: parsed.bg || DEFAULT_THEME.bg,
      surface: parsed.surface || DEFAULT_THEME.surface,
      primary: parsed.primary || DEFAULT_THEME.primary,
      accent: parsed.accent || DEFAULT_THEME.accent,
      text: parsed.text || DEFAULT_THEME.text,
      packId: parsed.packId,
    };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function applyThemeConfig(
  theme: JamrThemeConfig,
  isEduMode = false,
  isGalaxyMode = loadGalaxyMode(),
  isHackerMode = loadHackerMode()
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const effective = isHackerMode
    ? HACKER_MATRIX_THEME
    : isGalaxyMode
      ? GALAXY_SPACE_THEME
      : isEduMode
        ? EDU_GREEN_THEME
        : theme;
  root.style.setProperty('--jamr-bg', effective.bg);
  root.style.setProperty('--jamr-surface', effective.surface);
  root.style.setProperty('--jamr-primary', effective.primary);
  root.style.setProperty('--jamr-accent', effective.accent);
  root.style.setProperty('--jamr-text', effective.text);

  if (isHackerMode) {
    root.setAttribute('data-jamr-hacker', 'true');
    root.setAttribute('data-jamr-themed', 'true');
    root.removeAttribute('data-jamr-galaxy');
    root.removeAttribute('data-jamr-edu');
    return;
  }

  root.removeAttribute('data-jamr-hacker');

  if (isGalaxyMode) {
    root.setAttribute('data-jamr-galaxy', 'true');
    root.setAttribute('data-jamr-themed', 'true');
    root.removeAttribute('data-jamr-edu');
    return;
  }

  root.removeAttribute('data-jamr-galaxy');

  if (isEduMode) {
    root.setAttribute('data-jamr-edu', 'true');
    root.setAttribute('data-jamr-themed', 'true');
    return;
  }

  root.removeAttribute('data-jamr-edu');
  if (isDefaultTheme(effective)) {
    root.removeAttribute('data-jamr-themed');
  } else {
    root.setAttribute('data-jamr-themed', 'true');
  }
}

export function saveThemeConfig(theme: JamrThemeConfig): void {
  applyThemeConfig(theme, loadEduMode(), loadGalaxyMode(), loadHackerMode());
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage limits
  }
}

export function resetThemeConfig(): JamrThemeConfig {
  const fresh = { ...DEFAULT_THEME };
  applyThemeConfig(fresh, loadEduMode(), loadGalaxyMode(), loadHackerMode());
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return fresh;
}
