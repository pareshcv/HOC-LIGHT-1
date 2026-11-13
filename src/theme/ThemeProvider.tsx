import React, { createContext, ReactNode, useContext, useLayoutEffect, useMemo, useState, useEffect } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, getThemeSemanticTokens, normalizeThemeConfig, resolveThemeScope, surfaceTextColor, themeLinkColor, normalizeThemeSurfaces, ThemeConfig, ThemeScopeId, ThemeSemanticColor, THEME_PRESETS } from './themeConfig';

interface ThemeContextValue {
  activeTheme: ThemeConfig;
  previewTheme: (theme: ThemeConfig | null) => void;
  clearPreview: () => void;
  dashboardPresets: Partial<Record<ThemeScopeId,string>>;
  selectDashboardPreset: (scope:ThemeScopeId,presetId:string)=>void;
  clearDashboardPresets: () => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

const rgba = (hex: string, opacity: number) => {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`;
};
const buttonText = (_theme:ThemeConfig, foreground:string, background:string, ..._hoverBackgrounds:string[]) => ensureTextContrast(foreground,background);
const shadowFor = (surface: ThemeConfig['surfaces'][number]) => {
  if (surface.shadow <= 0 || surface.shadowOpacity <= 0) return 'none';
  const alpha = Math.min(.5, surface.shadowOpacity * (surface.shadow / 2));
  return `0 ${Math.max(1, surface.shadow)}px ${surface.shadow * 4}px ${rgba(surface.shadowColor, alpha)}`;
};

function lightenLiquidGlassTheme(theme: ThemeConfig): ThemeConfig {
  if (!theme.presetId.startsWith('vista-liquid-')) return theme;

  // Soften liquid-glass surfaces by mixing their current hue halfway toward
  // white. Keep text colors contrast-safe and retain semantic status hues.
  const lighten = (color: string, amount = 0.5) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return color;
    return '#' + [1, 3, 5].map(index => Math.round(
      parseInt(color.slice(index, index + 2), 16) * (1 - amount) + 255 * amount
    ).toString(16).padStart(2, '0')).join('');
  };
  const colors = theme.colors;
  const button = lighten(colors.button);
  const buttonHover = lighten(colors.buttonHover);
  const buttonSecondary = lighten(colors.buttonSecondary);
  const buttonSecondaryHover = lighten(colors.buttonSecondaryHover);
  const buttonMenu = lighten(colors.buttonMenu);
  const buttonMenuHover = lighten(colors.buttonMenuHover);
  const buttonSignIn = lighten(colors.buttonSignIn);
  const buttonSignInHover = lighten(colors.buttonSignInHover);
  const navigation = lighten(colors.navigation);
  const navigationActive = lighten(colors.navigationActive);
  const overlay = lighten(colors.overlay);
  const input = lighten(colors.input);
  const table = lighten(colors.table);
  const tableAlt = lighten(colors.tableAlt);
  const semantic = getThemeSemanticTokens(theme);
  const lightenSemanticGroup = <T extends Record<string, ThemeSemanticColor>>(group: T): T =>
    Object.fromEntries(Object.entries(group).map(([key, token]) => {
      const background = lighten(token.background);
      return [key, {
        background,
        foreground: ensureTextContrast(token.foreground, background),
        border: lighten(token.border, 0.22),
      }];
    })) as T;

  return {
    ...theme,
    canvas: {
      ...theme.canvas,
      color: lighten(theme.canvas.color),
      gradientTo: lighten(theme.canvas.gradientTo),
      ambienceColor: lighten(theme.canvas.ambienceColor),
    },
    surfaces: theme.surfaces.map(surface => {
      const background = lighten(surface.background);
      return {
        ...surface,
        background,
        textColor: ensureTextContrast(surface.textColor, background),
        ambienceColor: lighten(surface.ambienceColor),
        borderColor: lighten(surface.borderColor, 0.22),
        shadowColor: lighten(surface.shadowColor),
        shadowOpacity: surface.shadowOpacity * 0.55,
      };
    }) as ThemeConfig['surfaces'],
    colors: {
      ...colors,
      accent: lighten(colors.accent),
      button,
      buttonText: ensureTextContrast(colors.buttonText, button),
      buttonHover,
      buttonSecondary,
      buttonSecondaryText: ensureTextContrast(colors.buttonSecondaryText, buttonSecondary),
      buttonSecondaryBorder: lighten(colors.buttonSecondaryBorder, 0.22),
      buttonSecondaryHover,
      buttonMenu,
      buttonMenuText: ensureTextContrast(colors.buttonMenuText, buttonMenu),
      buttonMenuHover,
      buttonSignIn,
      buttonSignInText: ensureTextContrast(colors.buttonSignInText, buttonSignIn),
      buttonSignInHover,
      buttonLogout: lighten(colors.buttonLogout),
      buttonLogoutText: ensureTextContrast(colors.buttonLogoutText, lighten(colors.buttonLogout)),
      buttonLogoutHover: lighten(colors.buttonLogoutHover),
      buttonDelete: lighten(colors.buttonDelete),
      buttonDeleteText: ensureTextContrast(colors.buttonDeleteText, lighten(colors.buttonDelete)),
      buttonDeleteHover: lighten(colors.buttonDeleteHover),
      buttonSuccess: lighten(colors.buttonSuccess),
      buttonSuccessText: ensureTextContrast(colors.buttonSuccessText, lighten(colors.buttonSuccess)),
      buttonSuccessHover: lighten(colors.buttonSuccessHover),
      buttonWarning: lighten(colors.buttonWarning),
      buttonWarningText: ensureTextContrast(colors.buttonWarningText, lighten(colors.buttonWarning)),
      buttonWarningHover: lighten(colors.buttonWarningHover),
      buttonDanger: lighten(colors.buttonDanger),
      buttonDangerText: ensureTextContrast(colors.buttonDangerText, lighten(colors.buttonDanger)),
      buttonDangerHover: lighten(colors.buttonDangerHover),
      buttonInfo: lighten(colors.buttonInfo),
      buttonInfoText: ensureTextContrast(colors.buttonInfoText, lighten(colors.buttonInfo)),
      buttonInfoHover: lighten(colors.buttonInfoHover),
      input,
      inputText: ensureTextContrast(colors.inputText, input),
      inputBorder: lighten(colors.inputBorder, 0.22),
      navigation,
      navigationText: ensureTextContrast(colors.navigationText, navigation),
      navigationActive,
      navigationActiveText: ensureTextContrast(colors.navigationActiveText, navigationActive),
      overlay,
      overlayText: ensureTextContrast(colors.overlayText, overlay),
      table,
      tableAlt,
      tableText: ensureTextContrast(colors.tableText, table),
    },
    semanticTokens: {
      metrics: lightenSemanticGroup(semantic.metrics),
      editedOrders: lightenSemanticGroup(semantic.editedOrders),
      urgency: lightenSemanticGroup(semantic.urgency),
    },
  };
}

export function cssThemeValues(theme: ThemeConfig): Record<string, string> {
  theme = lightenLiquidGlassTheme(theme);
  const canvas = theme.canvas.mode === 'gradient'
    ? `linear-gradient(${theme.canvas.angle}deg, ${theme.canvas.color}, ${theme.canvas.gradientTo})`
    : theme.canvas.color;
  const canvasTextBackground = theme.canvas.color;
  const semantic = getThemeSemanticTokens(theme);
  const surfaces = normalizeThemeSurfaces(theme);
  const values: Record<string, string> = {
    '--theme-canvas': canvas,
    '--theme-canvas-color': theme.canvas.color,
    '--theme-canvas-image': theme.canvas.ambience === 'none' ? 'none' : `radial-gradient(ellipse at top left, ${rgba(theme.canvas.ambienceColor, theme.canvas.ambienceOpacity)}, transparent 65%)`,
    '--theme-page-text': ensureTextContrast(theme.colors.pageText, canvasTextBackground),
    '--theme-heading': ensureTextContrast(theme.colors.heading, canvasTextBackground),