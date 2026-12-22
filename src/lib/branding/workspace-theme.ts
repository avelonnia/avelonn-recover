export type BrandSurfaceStyle = 'ARCHITECTURAL' | 'PURE_WHITE' | 'MINERAL';

export interface WorkspaceBrandThemeInput {
  brand_primary_color?: string | null;
  brand_secondary_color?: string | null;
  brand_surface_style?: BrandSurfaceStyle | string | null;
}

export interface BrandThemePreset {
  id: string;
  label: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  surfaceStyle: BrandSurfaceStyle;
}

export const DEFAULT_BRAND_PRIMARY = '#635BFF';
export const DEFAULT_BRAND_SECONDARY = '#111018';
export const DEFAULT_BRAND_SURFACE_STYLE: BrandSurfaceStyle = 'ARCHITECTURAL';

export const DEMO_BRAND_STORAGE_KEY = 'avelonn_demo_brand_theme_v1';
export const BRAND_THEME_EVENT = 'avelonn:brand-theme';

export const BRAND_PRESETS: BrandThemePreset[] = [
  {
    id: 'avelonn-violet',
    label: 'Indigo Studio',
    description: 'Signature lumineuse & contraste net',
    primaryColor: '#635BFF',
    secondaryColor: '#111018',
    surfaceStyle: 'ARCHITECTURAL',
  },
  {
    id: 'marine-cabinet',
    label: 'Bleu Marine',
    description: 'Conseil, finance & cabinet B2B',
    primaryColor: '#1E4D7B',
    secondaryColor: '#0B1320',
    surfaceStyle: 'MINERAL',
  },
  {
    id: 'emeraude-clair',
    label: 'Émeraude',
    description: 'Sérénité & clarté comptable',
    primaryColor: '#167953',
    secondaryColor: '#0F1B16',
    surfaceStyle: 'PURE_WHITE',
  },
  {
    id: 'obsidienne-mono',
    label: 'Obsidienne',
    description: 'Minimalisme éditorial noir & blanc',
    primaryColor: '#CBD5E1',
    secondaryColor: '#111018',
    surfaceStyle: 'ARCHITECTURAL',
  },
  {
    id: 'bordeaux-atelier',
    label: 'Bordeaux',
    description: 'Agence créative & artisanat',
    primaryColor: '#9F1239',
    secondaryColor: '#181114',
    surfaceStyle: 'MINERAL',
  },
  {
    id: 'ambre-terre',
    label: 'Ambre Cuivre',
    description: 'Chaleureux & direct',
    primaryColor: '#B45309',
    secondaryColor: '#1A140E',
    surfaceStyle: 'MINERAL',
  },
];

export const SURFACE_STYLE_OPTIONS: Array<{
  id: BrandSurfaceStyle;
  label: string;
  canvas: string;
  sidebar: string;
  surface: string;
  hover: string;
  hairline: string;
}> = [
  {
    id: 'ARCHITECTURAL',
    label: 'Obsidienne',
    canvas: '#090A14',
    sidebar: '#0D0F1C',
    surface: '#121526',
    hover: '#181C32',
    hairline: '#22263B',
  },
  {
    id: 'PURE_WHITE',
    label: 'Graphite',
    canvas: '#0B0B0E',
    sidebar: '#101014',
    surface: '#16161C',
    hover: '#1D1D25',
    hairline: '#2A2A33',
  },
  {
    id: 'MINERAL',
    label: 'Marine nuit',
    canvas: '#070D17',
    sidebar: '#0B1422',
    surface: '#101B2C',
    hover: '#162338',
    hairline: '#1F2D44',
  },
];

export function isValidHexColor(value?: string | null): value is string {
  if (!value) return false;
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return isValidHexColor(withHash) ? withHash.toUpperCase() : fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, DEFAULT_BRAND_PRIMARY).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function darkenHex(hex: string, factor = 0.14): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const nr = clamp(r * (1 - factor));
  const ng = clamp(g * (1 - factor));
  const nb = clamp(b * (1 - factor));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb
    .toString(16)
    .padStart(2, '0')}`.toUpperCase();
}

export function lightenHex(hex: string, ratio = 0.9): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const nr = clamp(r + (255 - r) * ratio);
  const ng = clamp(g + (255 - g) * ratio);
  const nb = clamp(b + (255 - b) * ratio);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb
    .toString(16)
    .padStart(2, '0')}`.toUpperCase();
}

export function getContrastTextColor(hex: string): '#FFFFFF' | '#111018' {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.48 ? '#111018' : '#FFFFFF';
}

/** Couleur de structure assez sombre pour teinter la barre latérale sans casser la lisibilité. */
export function isDarkStructureColor(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance < 0.03;
}

export function resolveSurfaceStyle(style?: string | null) {
  const found = SURFACE_STYLE_OPTIONS.find((item) => item.id === style);
  return found ?? SURFACE_STYLE_OPTIONS[0];
}

export function buildWorkspaceThemeVars(input?: WorkspaceBrandThemeInput | null): Record<string, string> {
  const primary = normalizeHexColor(input?.brand_primary_color, DEFAULT_BRAND_PRIMARY);
  const secondary = normalizeHexColor(input?.brand_secondary_color, DEFAULT_BRAND_SECONDARY);
  const surface = resolveSurfaceStyle(input?.brand_surface_style);

  return {
    '--brand-accent': primary,
    '--brand-accent-hover': lightenHex(primary, 0.12),
    '--brand-accent-soft': hexToRgba(primary, 0.14),
    '--brand-accent-border': hexToRgba(primary, 0.4),
    '--brand-accent-text': lightenHex(primary, 0.45),
    '--brand-accent-glow': hexToRgba(primary, 0.3),
    '--brand-accent-ink': getContrastTextColor(primary),
    '--brand-secondary': secondary,
    '--brand-secondary-hover': lightenHex(secondary, 0.06),
    '--brand-secondary-ink': getContrastTextColor(secondary),
    '--bg-canvas': surface.canvas,
    '--bg-sidebar': isDarkStructureColor(secondary) ? secondary : surface.sidebar,
    '--bg-surface': surface.surface,
    '--bg-hover': surface.hover,
    '--border-hairline': surface.hairline,
    '--accent-steel': primary,
  };
}

let inMemoryThemeOverrideJson: string | null = null;
const brandThemeListeners = new Set<() => void>();

export function publishBrandTheme(
  next: WorkspaceBrandThemeInput,
  persistDemoStorage = false
): void {
  const normalized: WorkspaceBrandThemeInput = {
    brand_primary_color: normalizeHexColor(next.brand_primary_color, DEFAULT_BRAND_PRIMARY),
    brand_secondary_color: normalizeHexColor(next.brand_secondary_color, DEFAULT_BRAND_SECONDARY),
    brand_surface_style: resolveSurfaceStyle(next.brand_surface_style).id,
  };
  const json = JSON.stringify(normalized);
  inMemoryThemeOverrideJson = json;
  if (persistDemoStorage && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_BRAND_STORAGE_KEY, json);
    } catch {
      // ignore storage errors
    }
  }
  brandThemeListeners.forEach((cb) => cb());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRAND_THEME_EVENT, { detail: normalized }));
  }
}

export function clearPublishedBrandTheme(clearDemoStorage = false): void {
  inMemoryThemeOverrideJson = null;
  if (clearDemoStorage && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(DEMO_BRAND_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  brandThemeListeners.forEach((cb) => cb());
}

export function subscribeBrandTheme(listener: () => void): () => void {
  brandThemeListeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      brandThemeListeners.delete(listener);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEMO_BRAND_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    brandThemeListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function getBrandThemeSnapshot(isDemo: boolean): string | null {
  if (inMemoryThemeOverrideJson) return inMemoryThemeOverrideJson;
  if (isDemo && typeof window !== 'undefined') {
    try {
      return window.localStorage.getItem(DEMO_BRAND_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function parseBrandThemeSnapshot(raw: string | null): WorkspaceBrandThemeInput | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as WorkspaceBrandThemeInput;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

