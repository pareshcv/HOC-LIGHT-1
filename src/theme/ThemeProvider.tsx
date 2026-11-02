import React, { createContext, ReactNode, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DEFAULT_THEME_CONFIG, contrastRatio, normalizeThemeConfig, readableTextColor, surfaceTextColor, ThemeConfig } from './themeConfig';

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
    '--theme-canvas-image': theme.canvas.ambience === 'soft' ? `radial-gradient(ellipse at top left, color-mix(in srgb, ${theme.colors.accent} 9%, transparent), transparent 65%)` : 'none',
    '--theme-heading': theme.colors.heading,
    '--theme-body': theme.colors.body,
    '--theme-muted': theme.colors.muted,
    '--theme-link': theme.colors.link,
    '--theme-accent': theme.colors.accent,
    '--theme-button': theme.colors.button,
    '--theme-button-text': theme.colors.buttonText,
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
    values[`--theme-surface-${depth}`] = surface.ambience === 'glow'
      ? `color-mix(in srgb, ${surface.background} 94%, ${theme.colors.accent})`
      : surface.background;
    const surfaceText = surfaceTextColor(surface);
    const readable = (candidate: string) => contrastRatio(candidate, surface.background) >= 4.5 ? candidate : surfaceText;
    values[`--theme-surface-text-${depth}`] = surfaceText;
    values[`--theme-surface-heading-${depth}`] = readable(theme.colors.heading);
    values[`--theme-surface-body-${depth}`] = readable(theme.colors.body);
    values[`--theme-surface-muted-${depth}`] = readable(theme.colors.muted);
    values[`--theme-surface-link-${depth}`] = readable(theme.colors.link);
    values[`--theme-surface-border-${depth}`] = surface.borderEnabled ? surface.borderColor : 'transparent';
    values[`--theme-surface-border-width-${depth}`] = surface.borderEnabled ? `${surface.borderWidth}px` : '0px';
    values[`--theme-surface-border-style-${depth}`] = surface.borderStyle;
    values[`--theme-surface-radius-${depth}`] = `${surface.radius}px`;
    values[`--theme-surface-shadow-${depth}`] = shadowFor(surface.shadow);
    values[`--theme-surface-ambience-${depth}`] = surface.ambience === 'soft'
      ? `radial-gradient(ellipse at top left, color-mix(in srgb, ${theme.colors.accent} 7%, transparent), transparent 65%)`
      : 'none';
  });
  values['--theme-foreground'] = readableTextColor(theme.canvas.color);
  return values;
}

function isSurfaceCandidate(element: Element): boolean {
  if (element.closest('[data-theme-surface-skip]')) return false;
  const className = typeof element.className === 'string' ? element.className : '';
  const explicitDepth = className.match(/(?:^|\s)theme-surface-depth-([1-5])(?:\s|$)/);
  const declaredDepth = explicitDepth?.[1] || element.getAttribute('data-theme-surface-level');
  if (declaredDepth && /^[1-5]$/.test(declaredDepth)) return true;
  const tag = element.tagName.toLowerCase();
  if (!['article', 'section', 'aside', 'main', 'div'].includes(tag)) return false;
  const rounded = /(?:^|\s)rounded(?:-[^\s]+)?(?:\s|$)/.test(className);
  if (!rounded) return false;
  if (element.classList.contains('dashboard-card-outline') || element.id.startsWith('order-card-')) return true;
  const padded = /(?:^|\s)(?:p|px|py|pt|pb|pl|pr)-[^\s]+/.test(className);
  const neutralSurface = /(?:^|\s)bg-(?:white|slate-(?:50|100|200)|gray-(?:50|100|200))(?:\s|$)/.test(className);
  const framed = /(?:^|\s)(?:border|shadow)(?:-[^\s]+)?(?:\s|$)/.test(className) || neutralSurface;
  // Only color actual, padded card containers. Rounded wrapper divs and controls
  // must not consume a depth and shift every card inside them down a level.
  return padded && framed && neutralSurface;
}

function cssColorToHex(value: string): string | null {
  const match = value.match(/^rgba?\((.+)\)$/i);
  if (!match) return null;
  const parts = match[1].trim().split(/[\s,\/]+/).filter(Boolean);
  if (parts.length < 3 || parts.some(part => part.endsWith('%'))) return null;
  if (parts.length > 3 && Number(parts[3]) < 0.99) return null;
  const channels = parts.slice(0, 3).map(part => Math.max(0, Math.min(255, Math.round(Number(part)))));
  if (channels.some(channel => !Number.isFinite(channel))) return null;
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
}

function nearestBackground(element: Element, theme: ThemeConfig): string {
  let current: Element | null = element;
  while (current) {
    const style = window.getComputedStyle(current);
    const solid = cssColorToHex(style.backgroundColor);
    if (solid) return solid;
    if (style.backgroundImage !== 'none' && current.hasAttribute('data-theme-surface')) {
      const depth = Number(current.getAttribute('data-theme-surface') || 1);
      return theme.surfaces[Math.max(0, Math.min(4, depth - 1))].background;
    }
    current = current.parentElement;
  }
  return theme.canvas.color;
}

function applyContrastFallbacks(root: Element, theme: ThemeConfig): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  for (const element of elements) {
    if (!(element instanceof HTMLElement) || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH'].includes(element.tagName)) continue;
    const hasVisibleText = Array.from(element.childNodes).some(node => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()));
    if (!hasVisibleText) continue;
    const originalStored = element.getAttribute('data-theme-original-color');
    const currentColor = cssColorToHex(window.getComputedStyle(element).color);
    const foreground = originalStored || currentColor;
    const background = nearestBackground(element, theme);
    if (!foreground) continue;
    if (contrastRatio(foreground, background) >= 4.5) {
      element.removeAttribute('data-theme-contrast-fallback');
      element.removeAttribute('data-theme-original-color');
      element.style.removeProperty('--theme-contrast-color');
      continue;
    }
    if (!originalStored) element.setAttribute('data-theme-original-color', foreground);
    const safeColor = readableTextColor(background);
    element.setAttribute('data-theme-contrast-fallback', 'true');
    element.style.setProperty('--theme-contrast-color', safeColor);
  }
}

function assignSurfaceDepth(root: Element, theme: ThemeConfig): void {
  const visit = (element: Element, inheritedDepth: number) => {
    const className = typeof element.className === 'string' ? element.className : '';
    const isBackdrop = className.includes('fixed') && className.includes('inset-0') && !element.hasAttribute('role');
    if (isBackdrop) element.setAttribute('data-theme-overlay', 'true');
    else element.removeAttribute('data-theme-overlay');
    const isCard = isSurfaceCandidate(element);
    const explicitDepth = className.match(/(?:^|\s)theme-surface-depth-([1-5])(?:\s|$)/);
    const declaredDepth = explicitDepth?.[1] || element.getAttribute('data-theme-surface-level');
    const nextDepth = declaredDepth && /^[1-5]$/.test(declaredDepth)
      ? Number(declaredDepth)
      : isCard ? Math.min(5, inheritedDepth + 1) : inheritedDepth;
    if (isCard) {
      element.setAttribute('data-theme-surface', String(nextDepth));
      element.setAttribute('data-theme-ambience', theme.surfaces[nextDepth - 1].ambience);
    } else {
      element.removeAttribute('data-theme-surface');
      element.removeAttribute('data-theme-ambience');
    }
    for (const child of Array.from(element.children)) visit(child, nextDepth);
  };
  visit(root, 0);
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
      assignSurfaceDepth(appRoot, resolvedTheme);
      applyContrastFallbacks(appRoot, resolvedTheme);
    }
    html.dataset.themeReady = 'true';
    let scheduled = false;
    const observer = appRoot && typeof MutationObserver !== 'undefined' ? new MutationObserver(records => {
      records.forEach(record => {
        if (record.type === 'attributes' && record.attributeName === 'class' && record.target instanceof HTMLElement) {
          record.target.removeAttribute('data-theme-contrast-fallback');
          record.target.removeAttribute('data-theme-original-color');
          record.target.style.removeProperty('--theme-contrast-color');
        }
      });
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (appRoot.isConnected) {
          assignSurfaceDepth(appRoot, resolvedTheme);
          applyContrastFallbacks(appRoot, resolvedTheme);
        }
      });
    }) : null;
    if (appRoot) observer?.observe(appRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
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

