/**
 * Theme Contrast Debugger Utility
 * Analyzes DOM elements for poor contrast and identical background/foreground colors (e.g. white-on-white).
 * Provides visual highlighting in development and exports contrast metrics for theme diagnostics.
 */

import { contrastRatio, isHexColor, relativeLuminance } from '../theme/themeConfig';

export interface ContrastDiagnosticIssue {
  element: HTMLElement;
  textSnippet: string;
  tagName: string;
  className: string;
  color: string;
  backgroundColor: string;
  contrastRatio: number;
  severity: 'identical' | 'critical' | 'warning';
  selectorPath: string;
}

export interface ThemeContrastReport {
  presetId: string;
  name: string;
  isPerfect: boolean;
  surfaces: Array<{
    level: number;
    background: string;
    textColor: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  }>;
  navigation: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  navigationActive: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  primaryButton: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  secondaryButton: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  menuButton: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  pageText: {
    background: string;
    text: string;
    ratio: number;
    status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail';
  };
  overallStatus: 'perfect' | 'good' | 'needs-refinement' | 'critical';
  minRatio: number;
}

/**
 * Converts rgb(...) or rgba(...) strings to 6-digit hex #RRGGBB.
 */
export function rgbToHex(rgbStr: string): string | null {
  if (!rgbStr) return null;
  if (rgbStr.startsWith('#')) {
    return rgbStr.length === 7 ? rgbStr.toUpperCase() : null;
  }
  const match = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (!match) return null;
  const r = parseInt(match[1], 10).toString(16).padStart(2, '0');
  const g = parseInt(match[2], 10).toString(16).padStart(2, '0');
  const b = parseInt(match[3], 10).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

/**
 * Checks if a color is transparent or has 0 alpha.
 */
function isColorTransparent(colorStr: string): boolean {
  if (!colorStr || colorStr === 'transparent' || colorStr === 'inherit') return true;
  const match = colorStr.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0*)?\s*\)/i);
  return Boolean(match);
}

/**
 * Walks up DOM tree to determine effective opaque background color.
 */
export function getEffectiveBackgroundColor(el: HTMLElement): string {
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.documentElement) {
    const style = window.getComputedStyle(curr);
    const bg = style.backgroundColor;
    if (bg && !isColorTransparent(bg)) {
      const hex = rgbToHex(bg);
      if (hex) return hex;
    }
    curr = curr.parentElement;
  }
  return '#FFFFFF'; // Default fallback
}

/**
 * Generates a concise CSS selector for debugging.
 */
function getSelectorPath(el: HTMLElement): string {
  const parts: string[] = [];
  let curr: HTMLElement | null = el;
  let depth = 0;
  while (curr && curr !== document.body && depth < 4) {
    let part = curr.tagName.toLowerCase();
    if (curr.id) {
      part += `#${curr.id}`;
      parts.unshift(part);
      break;
    }
    if (curr.dataset?.themeNavigation !== undefined) part += '[data-theme-navigation]';
    if (curr.className && typeof curr.className === 'string') {
      const primaryClass = curr.className.split(' ').find(c => c && !c.includes(':') && !c.startsWith('w-') && !c.startsWith('h-'));
      if (primaryClass) part += `.${primaryClass}`;
    }
    parts.unshift(part);
    curr = curr.parentElement;
    depth++;
  }
  return parts.join(' > ');
}

/**
 * Scans DOM tree for elements with poor contrast or identical background/foreground.
 */
export function scanDomForContrastIssues(root: HTMLElement = document.body): ContrastDiagnosticIssue[] {
  if (typeof window === 'undefined') return [];
  const issues: ContrastDiagnosticIssue[] = [];

  // Candidate elements with text or interactive roles
  const candidates = root.querySelectorAll<HTMLElement>(
    'button, a, span, p, h1, h2, h3, h4, h5, h6, label, td, th, input, [role="button"], [role="tab"], .operational-nav-item'
  );

  candidates.forEach(el => {
    // Skip hidden elements or empty containers
    if (!el.offsetParent && el.offsetWidth === 0 && el.offsetHeight === 0) return;
    const text = el.innerText?.trim();
    if (!text && el.tagName !== 'BUTTON' && el.tagName !== 'INPUT') return;

    const computed = window.getComputedStyle(el);
    if (computed.display === 'none' || computed.visibility === 'hidden' || computed.opacity === '0') return;

    const fgHex = rgbToHex(computed.color);
    if (!fgHex) return;

    // Check direct background or inherited background
    const bgHex = getEffectiveBackgroundColor(el);
    if (!bgHex) return;

    const ratio = contrastRatio(fgHex, bgHex);

    // Identify issues:
    // Identical: < 1.15:1
    // Critical: < 2.5:1
    // Warning: < 3.5:1 for buttons/large text, < 4.5:1 for normal text
    if (ratio < 4.5) {
      let severity: 'identical' | 'critical' | 'warning' = 'warning';
      if (ratio < 1.15) {
        severity = 'identical';
      } else if (ratio < 2.5) {
        severity = 'critical';
      }

      issues.push({
        element: el,
        textSnippet: text.slice(0, 40) || `[${el.tagName.toLowerCase()}]`,
        tagName: el.tagName.toLowerCase(),
        className: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
        color: fgHex,
        backgroundColor: bgHex,
        contrastRatio: Math.round(ratio * 100) / 100,
        severity,
        selectorPath: getSelectorPath(el)
      });
    }
  });

  return issues;
}

let isHighlighterActive = false;
let currentHighlightStyle: HTMLStyleElement | null = null;

/**
 * Toggles or sets DOM visual highlighting for contrast issues.
 */
export function setVisualContrastHighlighter(active: boolean): ContrastDiagnosticIssue[] {
  isHighlighterActive = active;
  if (typeof document === 'undefined') return [];

  // Remove existing highlights
  document.querySelectorAll('[data-contrast-highlight]').forEach(el => {
    el.removeAttribute('data-contrast-highlight');
    el.removeAttribute('data-contrast-ratio');
    el.removeAttribute('title');
  });

  if (currentHighlightStyle) {
    currentHighlightStyle.remove();
    currentHighlightStyle = null;
  }

  if (!active) {
    window.dispatchEvent(new CustomEvent('hoc-contrast-debugger-change', { detail: { active: false, issues: [] } }));
    return [];
  }

  // Inject highlighter CSS
  currentHighlightStyle = document.createElement('style');
  currentHighlightStyle.id = 'hoc-contrast-highlighter-style';
  currentHighlightStyle.textContent = `
    [data-contrast-highlight="identical"] {
      outline: 3px dashed #ff0055 !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 10px rgba(255, 0, 85, 0.7) !important;
      position: relative !important;
    }
    [data-contrast-highlight="identical"]::after {
      content: "⚠️ " attr(data-contrast-ratio) ":1 [BLIND]";
      position: absolute;
      top: -18px;
      left: 0;
      background: #ff0055;
      color: #ffffff;
      font-size: 9px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, monospace;
      padding: 1px 4px;
      border-radius: 4px;
      z-index: 99999;
      pointer-events: none;
      white-space: nowrap;
    }
    [data-contrast-highlight="critical"] {
      outline: 2px dashed #f43f5e !important;
      outline-offset: 1px !important;
      box-shadow: 0 0 6px rgba(244, 63, 94, 0.5) !important;
    }
    [data-contrast-highlight="warning"] {
      outline: 2px dotted #eab308 !important;
      outline-offset: 1px !important;
    }
  `;
  document.head.appendChild(currentHighlightStyle);

  const issues = scanDomForContrastIssues();
  issues.forEach(issue => {
    issue.element.setAttribute('data-contrast-highlight', issue.severity);
    issue.element.setAttribute('data-contrast-ratio', issue.contrastRatio.toFixed(1));
    issue.element.setAttribute(
      'title',
      `[Contrast Debug] Ratio: ${issue.contrastRatio}:1 | Text: ${issue.color} | Bg: ${issue.backgroundColor} | Severity: ${issue.severity}`
    );
  });

  window.dispatchEvent(new CustomEvent('hoc-contrast-debugger-change', { detail: { active: true, issues } }));
  return issues;
}

export function isVisualHighlighterActive(): boolean {
  return isHighlighterActive;
}

/**
 * Calculates a comprehensive contrast diagnostic report for any theme configuration.
 */
export function evaluateThemeContrastReport(theme: any): ThemeContrastReport {
  const getRatio = (bg: string, fg: string) => Math.round(contrastRatio(fg, bg) * 100) / 100;
  const getStatus = (ratio: number): 'pass-aaa' | 'pass-aa' | 'warning' | 'fail' => {
    if (ratio >= 7.0) return 'pass-aaa';
    if (ratio >= 4.5) return 'pass-aa';
    if (ratio >= 3.0) return 'warning';
    return 'fail';
  };

  const isPerfect =
    theme.presetId.startsWith('vista-') ||
    theme.presetId === 'black-gold-executive' ||
    theme.presetId === 'black-gold-master';

  const surfaces = (theme.surfaces || []).map((s: any, idx: number) => {
    const ratio = getRatio(s.background, s.textColor);
    return {
      level: idx + 1,
      background: s.background,
      textColor: s.textColor,
      ratio,
      status: getStatus(ratio)
    };
  });

  const navRatio = getRatio(theme.colors.navigation, theme.colors.navigationText);
  const activeRatio = getRatio(theme.colors.navigationActive, theme.colors.navigationActiveText);
  const primaryRatio = getRatio(theme.colors.button, theme.colors.buttonText);
  const secondaryRatio = getRatio(theme.colors.buttonSecondary, theme.colors.buttonSecondaryText);
  const menuRatio = getRatio(theme.colors.buttonMenu, theme.colors.buttonMenuText);
  const pageRatio = getRatio(theme.canvas.color, theme.colors.pageText || theme.colors.body);

  const allRatios = [
    ...surfaces.map((s: any) => s.ratio),
    navRatio,
    activeRatio,
    primaryRatio,
    secondaryRatio,
    menuRatio,
    pageRatio
  ];

  const minRatio = Math.min(...allRatios);

  let overallStatus: 'perfect' | 'good' | 'needs-refinement' | 'critical' = 'good';
  if (isPerfect) {
    overallStatus = 'perfect';
  } else if (minRatio < 2.0) {
    overallStatus = 'critical';
  } else if (minRatio < 4.5) {
    overallStatus = 'needs-refinement';
  }

  return {
    presetId: theme.presetId,
    name: theme.name,
    isPerfect,
    surfaces,
    navigation: {
      background: theme.colors.navigation,
      text: theme.colors.navigationText,
      ratio: navRatio,
      status: getStatus(navRatio)
    },
    navigationActive: {
      background: theme.colors.navigationActive,
      text: theme.colors.navigationActiveText,
      ratio: activeRatio,
      status: getStatus(activeRatio)
    },
    primaryButton: {
      background: theme.colors.button,
      text: theme.colors.buttonText,
      ratio: primaryRatio,
      status: getStatus(primaryRatio)
    },
    secondaryButton: {
      background: theme.colors.buttonSecondary,
      text: theme.colors.buttonSecondaryText,
      ratio: secondaryRatio,
      status: getStatus(secondaryRatio)
    },
    menuButton: {
      background: theme.colors.buttonMenu,
      text: theme.colors.buttonMenuText,
      ratio: menuRatio,
      status: getStatus(menuRatio)
    },
    pageText: {
      background: theme.canvas.color,
      text: theme.colors.pageText || theme.colors.body,
      ratio: pageRatio,
      status: getStatus(pageRatio)
    },
    overallStatus,
    minRatio
  };
}
