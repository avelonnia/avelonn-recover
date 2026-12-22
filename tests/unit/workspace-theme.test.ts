import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRAND_PRIMARY,
  DEFAULT_BRAND_SECONDARY,
  buildWorkspaceThemeVars,
  getContrastTextColor,
  normalizeHexColor,
} from '@/lib/branding/workspace-theme';

describe('workspace-theme helpers', () => {
  it('normalizes valid hex codes and falls back safely for invalid values', () => {
    expect(normalizeHexColor('#6e52f5', DEFAULT_BRAND_PRIMARY)).toBe('#6E52F5');
    expect(normalizeHexColor('1e4d7b', DEFAULT_BRAND_PRIMARY)).toBe('#1E4D7B');
    expect(normalizeHexColor('not-a-color', DEFAULT_BRAND_PRIMARY)).toBe(DEFAULT_BRAND_PRIMARY);
    expect(normalizeHexColor(null, DEFAULT_BRAND_SECONDARY)).toBe(DEFAULT_BRAND_SECONDARY);
  });

  it('picks readable WCAG foreground ink color for light vs dark brand accents', () => {
    expect(getContrastTextColor('#6E52F5')).toBe('#FFFFFF');
    expect(getContrastTextColor('#111018')).toBe('#FFFFFF');
    expect(getContrastTextColor('#FACC15')).toBe('#111018');
  });

  it('builds complete CSS variable map for custom brand colors and surface styles', () => {
    const vars = buildWorkspaceThemeVars({
      brand_primary_color: '#167953',
      brand_secondary_color: '#0F1B16',
      brand_surface_style: 'PURE_WHITE',
    });

    expect(vars['--brand-accent']).toBe('#167953');
    expect(vars['--brand-accent-ink']).toBe('#FFFFFF');
    expect(vars['--bg-sidebar']).toBe('#0F1B16');
    expect(vars['--bg-canvas']).toBe('#0B0B0E');
    expect(vars['--bg-surface']).toBe('#16161C');
    expect(vars['--ink-primary']).toBeUndefined();
  });
});
