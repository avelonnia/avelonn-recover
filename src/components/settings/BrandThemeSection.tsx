'use client';

import React, { useMemo, useState } from 'react';
import { Check, Palette, RotateCcw, Sparkles } from 'lucide-react';
import {
  BRAND_PRESETS,
  DEFAULT_BRAND_PRIMARY,
  DEFAULT_BRAND_SECONDARY,
  DEFAULT_BRAND_SURFACE_STYLE,
  SURFACE_STYLE_OPTIONS,
  getContrastTextColor,
  hexToRgba,
  isValidHexColor,
  lightenHex,
  normalizeHexColor,
  resolveSurfaceStyle,
  type BrandSurfaceStyle,
} from '@/lib/branding/workspace-theme';

interface BrandThemeSectionProps {
  companyName: string;
  primaryColor: string;
  secondaryColor: string;
  surfaceStyle: BrandSurfaceStyle;
  onChange: (next: {
    brand_primary_color: string;
    brand_secondary_color: string;
    brand_surface_style: BrandSurfaceStyle;
  }) => void;
  onReset: () => void;
  isDemo: boolean;
}

export function BrandThemeSection({
  companyName,
  primaryColor,
  secondaryColor,
  surfaceStyle,
  onChange,
  onReset,
  isDemo,
}: BrandThemeSectionProps) {
  const safePrimary = normalizeHexColor(primaryColor, DEFAULT_BRAND_PRIMARY);
  const safeSecondary = normalizeHexColor(secondaryColor, DEFAULT_BRAND_SECONDARY);
  const safeSurface = resolveSurfaceStyle(surfaceStyle);

  const [primaryDraft, setPrimaryDraft] = useState(safePrimary);
  const [secondaryDraft, setSecondaryDraft] = useState(safeSecondary);

  const primaryInputText = isValidHexColor(primaryDraft) ? primaryDraft : safePrimary;
  const secondaryInputText = isValidHexColor(secondaryDraft) ? secondaryDraft : safeSecondary;

  const primaryContrast = useMemo(() => getContrastTextColor(safePrimary), [safePrimary]);
  const primarySoftBg = useMemo(() => hexToRgba(safePrimary, 0.16), [safePrimary]);
  const primarySoftText = useMemo(() => lightenHex(safePrimary, 0.45), [safePrimary]);
  const primaryBorder = useMemo(() => hexToRgba(safePrimary, 0.38), [safePrimary]);

  const emitUpdate = (
    nextPrimary: string,
    nextSecondary: string,
    nextSurface: BrandSurfaceStyle = safeSurface.id
  ) => {
    setPrimaryDraft(nextPrimary);
    setSecondaryDraft(nextSecondary);
    onChange({
      brand_primary_color: nextPrimary,
      brand_secondary_color: nextSecondary,
      brand_surface_style: nextSurface,
    });
  };

  return (
    <div className="space-y-5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-[6px]"
            style={{ backgroundColor: primarySoftBg, color: primarySoftText }}
          >
            <Palette className="h-4 w-4" strokeWidth={1.6} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Couleurs &amp; identité de votre espace
              </h2>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
                style={{ backgroundColor: primarySoftBg, color: primarySoftText }}
              >
                <Sparkles className="h-2.5 w-2.5" />
                Aperçu en direct
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Adaptez l’interface et l’accent de vos devis/factures PDF aux couleurs de votre marque.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPrimaryDraft(DEFAULT_BRAND_PRIMARY);
            setSecondaryDraft(DEFAULT_BRAND_SECONDARY);
            onReset();
          }}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Réinitialiser
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Controls Column */}
        <div className="space-y-5">
          {/* Curated Presets */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--ink-secondary)]">
              Palettes prêtes à l’emploi
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BRAND_PRESETS.map((preset) => {
                const isSelected =
                  safePrimary.toUpperCase() === preset.primaryColor.toUpperCase() &&
                  safeSecondary.toUpperCase() === preset.secondaryColor.toUpperCase() &&
                  safeSurface.id === preset.surfaceStyle;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      emitUpdate(preset.primaryColor, preset.secondaryColor, preset.surfaceStyle)
                    }
                    className="flex items-center gap-2.5 rounded-[6px] border p-2.5 text-left transition-colors"
                    style={{
                      borderColor: isSelected ? safePrimary : 'var(--border-hairline)',
                      backgroundColor: isSelected ? primarySoftBg : 'var(--bg-surface)',
                    }}
                  >
                    <span className="flex shrink-0 -space-x-1.5">
                      <span
                        className="h-4 w-4 rounded-full border border-[var(--bg-surface)] ring-1 ring-white/10"
                        style={{ backgroundColor: preset.primaryColor }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-[var(--bg-surface)] ring-1 ring-white/10"
                        style={{ backgroundColor: preset.secondaryColor }}
                      />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[var(--ink-primary)]">
                      {preset.label}
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0" style={{ color: safePrimary }} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Pickers */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <label className="mb-2 block text-xs font-semibold text-[var(--ink-secondary)]">
                Couleur principale (boutons &amp; PDF)
              </label>
              <div className="flex items-center gap-2.5">
                <label className="relative flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <input
                    type="color"
                    aria-label="Choisir la couleur principale"
                    value={safePrimary}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      emitUpdate(val, safeSecondary, safeSurface.id);
                    }}
                    className="absolute inset-0 h-12 w-14 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span
                    className="pointer-events-none h-6 w-8 rounded-[4px]"
                    style={{ backgroundColor: safePrimary }}
                  />
                </label>
                <input
                  type="text"
                  value={primaryDraft}
                  maxLength={7}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setPrimaryDraft(next);
                    if (isValidHexColor(next)) {
                      onChange({
                        brand_primary_color: next,
                        brand_secondary_color: safeSecondary,
                        brand_surface_style: safeSurface.id,
                      });
                    }
                  }}
                  onBlur={() => setPrimaryDraft(primaryInputText)}
                  placeholder="#6E52F5"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <label className="mb-2 block text-xs font-semibold text-[var(--ink-secondary)]">
                Teinte de la barre latérale
              </label>
              <div className="flex items-center gap-2.5">
                <label className="relative flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <input
                    type="color"
                    aria-label="Choisir la couleur d’encre"
                    value={safeSecondary}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      emitUpdate(safePrimary, val, safeSurface.id);
                    }}
                    className="absolute inset-0 h-12 w-14 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span
                    className="pointer-events-none h-6 w-8 rounded-[4px]"
                    style={{ backgroundColor: safeSecondary }}
                  />
                </label>
                <input
                  type="text"
                  value={secondaryDraft}
                  maxLength={7}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setSecondaryDraft(next);
                    if (isValidHexColor(next)) {
                      onChange({
                        brand_primary_color: safePrimary,
                        brand_secondary_color: next,
                        brand_surface_style: safeSurface.id,
                      });
                    }
                  }}
                  onBlur={() => setSecondaryDraft(secondaryInputText)}
                  placeholder="#111018"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>
          </div>

          {/* Surface Style */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--ink-secondary)]">
              Style de fond de l’espace
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SURFACE_STYLE_OPTIONS.map((opt) => {
                const active = safeSurface.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => emitUpdate(safePrimary, safeSecondary, opt.id)}
                    className="flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left text-xs font-semibold transition-colors"
                    style={{
                      borderColor: active ? safePrimary : 'var(--border-hairline)',
                      backgroundColor: active ? primarySoftBg : 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-[3px] border"
                      style={{ backgroundColor: opt.canvas, borderColor: opt.hairline }}
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!isDemo && (
            <p className="text-xs text-[var(--ink-muted)]">
              Cliquez sur «&nbsp;Enregistrer les réglages&nbsp;» ci-dessous pour mémoriser vos couleurs sur votre compte et vos PDF.
            </p>
          )}
          {isDemo && (
            <p className="text-xs text-[var(--ink-muted)]">
              Aperçu immédiat dans tout l’espace de démonstration. Passez à Solo / Pro pour sauvegarder votre charte sur vos vrais PDF.
            </p>
          )}
        </div>

        {/* Live Brand & Invoice Mini Preview (inspired by Dribbble reference) */}
        <div
          className="relative overflow-hidden rounded-[8px] border p-4 transition-colors"
          style={{
            backgroundColor: safeSurface.canvas,
            borderColor: safeSurface.hairline,
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Aperçu espace &amp; facture
            </span>
            <span
              className="rounded-full px-2 py-0.5 font-mono text-xs font-semibold"
              style={{
                backgroundColor: primarySoftBg,
                color: safePrimary,
                border: `1px solid ${primaryBorder}`,
              }}
            >
              {safePrimary}
            </span>
          </div>

          {/* Mini Workspace Nav Pill + Primary Button */}
          <div
            className="mb-3 flex items-center justify-between gap-2 rounded-[6px] border bg-[var(--bg-surface)] px-3 py-2"
            style={{ borderColor: safeSurface.hairline }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-4 w-1 shrink-0 rounded-full"
                style={{ backgroundColor: safePrimary }}
              />
              <span className="truncate text-xs font-bold" style={{ color: safeSecondary }}>
                {companyName || 'Votre Entreprise'}
              </span>
            </div>
            <span
              className="shrink-0 rounded-[5px] px-2.5 py-1 text-xs font-semibold"
              style={{ backgroundColor: safePrimary, color: primaryContrast }}
            >
              Approuver &amp; envoyer
            </span>
          </div>

          {/* Mini Invoice Card */}
          <div
            className="rounded-[6px] border bg-[var(--bg-surface)] p-3.5"
            style={{ borderColor: safeSurface.hairline }}
          >
            <div
              className="mb-3 flex items-start justify-between border-b pb-2.5"
              style={{ borderColor: safeSurface.hairline }}
            >
              <div>
                <div className="text-xs font-bold" style={{ color: safeSecondary }}>
                  {companyName || 'Votre Entreprise'}
                </div>
                <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  SIREN · Paris · contact@entreprise.fr
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-extrabold tracking-wide" style={{ color: primarySoftText }}>
                  FACTURE
                </div>
                <div className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                  FA-2026-001
                </div>
              </div>
            </div>

            <div
              className="mb-2 flex items-center justify-between rounded-[4px] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)]"
              style={{ backgroundColor: primarySoftBg }}
            >
              <span>Prestation conseil</span>
              <span className="tabular-nums">2&nbsp;400,00&nbsp;€</span>
            </div>

            <div className="flex items-center justify-between pt-1.5 text-xs">
              <span
                className="inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-xs font-semibold"
                style={{ backgroundColor: primarySoftBg, color: primarySoftText }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: safePrimary }} />
                Relance Co-pilote
              </span>
              <span className="font-bold tabular-nums text-[var(--ink-primary)]">
                Total TTC : <span style={{ color: primarySoftText }}>2&nbsp;880,00&nbsp;€</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { DEFAULT_BRAND_SURFACE_STYLE };
