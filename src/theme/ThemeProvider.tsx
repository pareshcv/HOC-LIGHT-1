import React, { createContext, ReactNode, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DEFAULT_THEME_CONFIG, normalizeThemeConfig, readableTextColor, surfaceTextColor, ThemeConfig } from './themeConfig';

interface ThemeContextValue {
  activeTheme: ThemeConfig;
  previewTheme: (theme: ThemeConfig | null) => void;
  clearPreview: () => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

const shadowFor = (level: number) => {
  if (level <= 0) return 'none';
  return `0 ${Math.max(1, level)}px ${level * 4}px rgb(15 23 42 / ${Math.min(0.24, 0.04 + level * 0.035)})`;
};

function cssThemeValues(theme: ThemeConfig): Record<string, string> {
  const canvas = theme.canvas.mode === 'gradient'
    ? `linear-gradient(${theme.canvas.angle}deg, ${theme.canvas.color}, ${theme.canvas.gradientTo})`
    : theme.canvas.color;
  const values: Record<string, string> = {
    '--theme-canvas': canvas,
    '--theme-canvas-color': theme.canvas.color,
    '--theme-canvas-image': theme.canvas.ambientColor
      ? `radial-gradient(ellipse at top left, ${theme.canvas.ambientColor}, transparent 65%)`
      : theme.canvas.ambience === 'soft' ? `radial-gradient(ellipse at top left, color-mix(in srgb, ${theme.colors.accent} 9%, transparent), transparent 65%)` : 'none',
    '--theme-heading': theme.colors.heading,
    '--theme-body': theme.colors.body,
    '--theme-muted': theme.colors.muted,
    '--theme-link': theme.colors.link,
    '--theme-accent': theme.colors.accent,
    '--theme-button': theme.colors.button,
    '--theme-button-text': theme.colors.buttonText,
    '--theme-button-hover': theme.colors.buttonHover || theme.colors.button,
    '--theme-button-secondary': theme.colors.buttonSecondary || theme.colors.buttonNeutral,
    '--theme-button-secondary-text': theme.colors.buttonSecondaryText || theme.colors.buttonNeutralText,
    '--theme-button-menu': theme.colors.buttonMenu || theme.colors.navigationActive,
    '--theme-button-menu-text': theme.colors.buttonMenuText || theme.colors.navigationActiveText,
    '--theme-button-signin': theme.colors.buttonSignIn || theme.colors.button,
    '--theme-button-signin-text': theme.colors.buttonSignInText || theme.colors.buttonText,
    '--theme-button-logout': theme.colors.buttonLogout || '#B42318',
    '--theme-button-logout-text': theme.colors.buttonLogoutText || '#FFFFFF',
    '--theme-button-success': theme.colors.buttonSuccess,
    '--theme-button-success-text': theme.colors.buttonSuccessText,
    '--theme-button-danger': theme.colors.buttonDanger,
    '--theme-button-danger-text': theme.colors.buttonDangerText,
    '--theme-button-info': theme.colors.buttonInfo,
    '--theme-button-info-text': theme.colors.buttonInfoText,
    '--theme-button-warning': theme.colors.buttonWarning,
    '--theme-button-warning-text': theme.colors.buttonWarningText,
    '--theme-button-neutral': theme.colors.buttonNeutral,
    '--theme-button-neutral-text': theme.colors.buttonNeutralText,
    '--theme-input': theme.colors.input,
    '--theme-input-text': theme.colors.inputText,
    '--theme-input-border': theme.colors.inputBorder,
    '--theme-input-focus': theme.colors.inputFocus || theme.colors.accent,
    '--theme-table': theme.colors.table,
    '--theme-table-alt': theme.colors.tableAlt,
    '--theme-table-text': theme.colors.tableText,
    '--theme-navigation': theme.colors.navigation,
    '--theme-navigation-text': theme.colors.navigationText,
    '--theme-navigation-active': theme.colors.navigationActive,
    '--theme-navigation-active-text': theme.colors.navigationActiveText,
    '--theme-overlay': theme.colors.overlay,
    '--theme-overlay-text': theme.colors.overlayText,
  };
  theme.surfaces.forEach((surface, index) => {
    const depth = index + 1;
    values[`--theme-surface-${depth}`] = surface.background;
    const surfaceText = surfaceTextColor(surface);
    values[`--theme-surface-text-${depth}`] = surfaceText;
    values[`--theme-surface-heading-${depth}`] = surfaceText;
    values[`--theme-surface-body-${depth}`] = surfaceText;
    values[`--theme-surface-muted-${depth}`] = theme.colors.muted;
    values[`--theme-surface-link-${depth}`] = theme.colors.link;
    values[`--theme-surface-border-${depth}`] = surface.borderEnabled ? surface.borderColor : 'transparent';
    values[`--theme-surface-border-width-${depth}`] = surface.borderEnabled ? `${surface.borderWidth}px` : '0px';
    values[`--theme-surface-border-style-${depth}`] = surface.borderStyle;
    values[`--theme-surface-radius-${depth}`] = `${surface.radius}px`;
    values[`--theme-surface-shadow-${depth}`] = surface.shadow <= 0 ? 'none' : surface.shadowColor
      ? `0 2px ${surface.shadow * 4}px ${surface.shadowColor}`
      : shadowFor(surface.shadow);
    const ambient = surface.ambientColor || theme.canvas.ambientColor;
    values[`--theme-surface-ambience-${depth}`] = ambient ? `radial-gradient(ellipse at top left, ${ambient}, transparent 65%)` : 'none';
  });
  values['--theme-foreground'] = readableTextColor(theme.canvas.color);
  return values;
}

function assignExplicitSurfaces(root: Element): void {
  const semanticLevels: Array<[string, string]> = [
    ['main, section', '1'], ['article', '2'], ['aside', '3'], ['details', '4'], ['dialog, [role="dialog"]', '5'],
  ];
  semanticLevels.forEach(([selector, level]) => {
    root.querySelectorAll<HTMLElement>(selector).forEach(element => {
      if (!element.hasAttribute('data-theme-surface-level')) element.setAttribute('data-theme-surface-level', level);
    });
  });
  root.querySelectorAll<HTMLElement>('[data-theme-surface-level]').forEach(element => {
    const level = element.getAttribute('data-theme-surface-level');
    if (level && /^[1-5]$/.test(level)) element.setAttribute('data-theme-surface', level);
    else element.removeAttribute('data-theme-surface');
  });
}

function scopedTheme(theme: ThemeConfig, scope: string): ThemeConfig {
  const override = theme.scopeOverrides?.[scope];
  if (!override || typeof override !== 'object') return theme;
  return normalizeThemeConfig({ ...theme, ...override, presetId: theme.presetId, scopeOverrides: theme.scopeOverrides });
}

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { settings, settingsLoaded, settingsRemoteLoaded } = useCatalogue();
  const [preview, setPreview] = useState<ThemeConfig | null>(null);
  const activeTheme = useMemo(() => settingsRemoteLoaded ? normalizeThemeConfig(settings.themeConfig || DEFAULT_THEME_CONFIG) : DEFAULT_THEME_CONFIG, [settings.themeConfig, settingsRemoteLoaded]);
  const resolvedTheme = preview || activeTheme;

  useLayoutEffect(() => {
    if (!settingsLoaded || typeof document === 'undefined') return;
    const html = document.documentElement;
    const values = cssThemeValues(resolvedTheme);
    Object.entries(values).forEach(([key, value]) => html.style.setProperty(key, value));
    html.dataset.themePreset = resolvedTheme.presetId;
    html.dataset.themeVersion = String(resolvedTheme.version);
    const appRoot = document.getElementById('root');
    if (appRoot) {
      assignExplicitSurfaces(appRoot);
      appRoot.querySelectorAll<HTMLElement>('[data-theme-scope]').forEach(element => {
        const scoped = scopedTheme(resolvedTheme, element.dataset.themeScope || 'global');
        Object.entries(cssThemeValues(scoped)).forEach(([key, value]) => element.style.setProperty(key, value));
      });
    }
    html.dataset.themeReady = 'true';
    let scheduled = false;
    const observer = appRoot && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (appRoot.isConnected) {
          assignExplicitSurfaces(appRoot);
          appRoot.querySelectorAll<HTMLElement>('[data-theme-scope]').forEach(element => {
            const scoped = scopedTheme(resolvedTheme, element.dataset.themeScope || 'global');
            Object.entries(cssThemeValues(scoped)).forEach(([key, value]) => element.style.setProperty(key, value));
          });
        }
      });
    }) : null;
    if (appRoot) observer?.observe(appRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-theme-surface-level', 'data-theme-scope'] });
    return () => observer?.disconnect();
  }, [resolvedTheme, settingsLoaded]);

  const value = useMemo<ThemeContextValue>(() => ({
    activeTheme,
    previewTheme: theme => setPreview(theme ? normalizeThemeConfig(theme) : null),
    clearPreview: () => setPreview(null),
  }), [activeTheme]);

  if (!settingsLoaded) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useThemeController(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeController must be used inside ThemeProvider.');
  return context;
}

