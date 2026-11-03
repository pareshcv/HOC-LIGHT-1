import React, { createContext, ReactNode, useContext, useLayoutEffect, useMemo, useState, useEffect } from 'react';
import { Palette } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, normalizeThemeConfig, resolveThemeScope, surfaceTextColor, themeLinkColor, ThemeConfig, ThemeScopeId, THEME_PRESETS } from './themeConfig';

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
const blendHex = (base:string, tint:string, weight:number) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(base) || !/^#[0-9a-fA-F]{6}$/.test(tint)) return tint;
  const amount=Math.max(0,Math.min(1,weight));
  return '#'+[1,3,5].map(index=>Math.round(parseInt(base.slice(index,index+2),16)*(1-amount)+parseInt(tint.slice(index,index+2),16)*amount).toString(16).padStart(2,'0')).join('');
};
const mutedButton = (theme:ThemeConfig,color:string,weight=.34) => blendHex(theme.surfaces[1]?.background||'#e2e8f0',color,weight);
const mutedButtonText = (text:string,background:string) => ensureTextContrast(text,background);
const shadowFor = (surface: ThemeConfig['surfaces'][number]) => {
  if (surface.shadow <= 0 || surface.shadowOpacity <= 0) return 'none';
  const alpha = Math.min(.5, surface.shadowOpacity * (surface.shadow / 2));
  return `0 ${Math.max(1, surface.shadow)}px ${surface.shadow * 4}px ${rgba(surface.shadowColor, alpha)}`;
};

export function cssThemeValues(theme: ThemeConfig): Record<string, string> {
  const canvas = theme.canvas.mode === 'gradient'
    ? `linear-gradient(${theme.canvas.angle}deg, ${theme.canvas.color}, ${theme.canvas.gradientTo})`
    : theme.canvas.color;
  const canvasTextBackground = theme.canvas.color;
  const buttonColors = {
    primary: mutedButton(theme,theme.colors.button),
    primaryHover: mutedButton(theme,theme.colors.buttonHover,.44),
    secondary: mutedButton(theme,theme.colors.buttonSecondary,.20),
    secondaryHover: mutedButton(theme,theme.colors.buttonSecondaryHover,.28),
    menu: mutedButton(theme,theme.colors.buttonMenu,.30),
    menuHover: mutedButton(theme,theme.colors.buttonMenuHover,.40),
    signIn: mutedButton(theme,theme.colors.buttonSignIn),
    signInHover: mutedButton(theme,theme.colors.buttonSignInHover,.44),
    logout: mutedButton(theme,theme.colors.buttonLogout,.30),
    logoutHover: mutedButton(theme,theme.colors.buttonLogoutHover,.40),
    delete: mutedButton(theme,theme.colors.buttonDelete,.30),
    deleteHover: mutedButton(theme,theme.colors.buttonDeleteHover,.40),
    success: mutedButton(theme,theme.colors.buttonSuccess,.30),
    successHover: mutedButton(theme,theme.colors.buttonSuccessHover,.40),
    warning: mutedButton(theme,theme.colors.buttonWarning,.30),
    warningHover: mutedButton(theme,theme.colors.buttonWarningHover,.40),
    danger: mutedButton(theme,theme.colors.buttonDanger,.30),
    dangerHover: mutedButton(theme,theme.colors.buttonDangerHover,.40),
    info: mutedButton(theme,theme.colors.buttonInfo,.30),
    infoHover: mutedButton(theme,theme.colors.buttonInfoHover,.40),
    navigationActive: mutedButton(theme,theme.colors.navigationActive,.30),
  };
  const values: Record<string, string> = {
    '--theme-canvas': canvas,
    '--theme-canvas-color': theme.canvas.color,
    '--theme-canvas-image': theme.canvas.ambience === 'none' ? 'none' : `radial-gradient(ellipse at top left, ${rgba(theme.canvas.ambienceColor, theme.canvas.ambienceOpacity)}, transparent 65%)`,
    '--theme-page-text': ensureTextContrast(theme.colors.pageText, canvasTextBackground),
    '--theme-heading': ensureTextContrast(theme.colors.heading, canvasTextBackground),
    '--theme-body': ensureTextContrast(theme.colors.body, canvasTextBackground),
    '--theme-muted': ensureTextContrast(theme.colors.muted, canvasTextBackground),
    '--theme-link': themeLinkColor(theme, canvasTextBackground),
    '--theme-accent': theme.colors.accent,
     '--theme-button': buttonColors.primary,
     '--theme-button-text': mutedButtonText(theme.colors.buttonText,buttonColors.primary),
     '--theme-button-hover': buttonColors.primaryHover,
     '--theme-button-hover-text': mutedButtonText(theme.colors.buttonText,buttonColors.primaryHover),
     '--theme-button-secondary': buttonColors.secondary,
     '--theme-button-secondary-text': mutedButtonText(theme.colors.buttonSecondaryText,buttonColors.secondary),
    '--theme-button-secondary-border': theme.colors.buttonSecondaryBorder,
     '--theme-button-secondary-hover': buttonColors.secondaryHover,
     '--theme-button-secondary-hover-text': mutedButtonText(theme.colors.buttonSecondaryText,buttonColors.secondaryHover),
     '--theme-button-menu': buttonColors.menu,
     '--theme-button-menu-text': mutedButtonText(theme.colors.buttonMenuText,buttonColors.menu),
     '--theme-button-menu-hover': buttonColors.menuHover,
     '--theme-button-menu-hover-text': mutedButtonText(theme.colors.buttonMenuText,buttonColors.menuHover),
     '--theme-button-sign-in': buttonColors.signIn,
     '--theme-button-sign-in-text': mutedButtonText(theme.colors.buttonSignInText,buttonColors.signIn),
     '--theme-button-sign-in-hover': buttonColors.signInHover,
     '--theme-button-sign-in-hover-text': mutedButtonText(theme.colors.buttonSignInText,buttonColors.signInHover),
     '--theme-button-logout': buttonColors.logout,
     '--theme-button-logout-text': mutedButtonText(theme.colors.buttonLogoutText,buttonColors.logout),
     '--theme-button-logout-hover': buttonColors.logoutHover,
     '--theme-button-logout-hover-text': mutedButtonText(theme.colors.buttonLogoutText,buttonColors.logoutHover),
     '--theme-button-delete': buttonColors.delete,
     '--theme-button-delete-text': mutedButtonText(theme.colors.buttonDeleteText,buttonColors.delete),
     '--theme-button-delete-hover': buttonColors.deleteHover,
     '--theme-button-delete-hover-text': mutedButtonText(theme.colors.buttonDeleteText,buttonColors.deleteHover),
     '--theme-button-success': buttonColors.success,
     '--theme-button-success-text': mutedButtonText(theme.colors.buttonSuccessText,buttonColors.success),
     '--theme-button-success-hover': buttonColors.successHover,
     '--theme-button-success-hover-text': mutedButtonText(theme.colors.buttonSuccessText,buttonColors.successHover),
     '--theme-button-warning': buttonColors.warning,
     '--theme-button-warning-text': mutedButtonText(theme.colors.buttonWarningText,buttonColors.warning),
     '--theme-button-warning-hover': buttonColors.warningHover,
     '--theme-button-warning-hover-text': mutedButtonText(theme.colors.buttonWarningText,buttonColors.warningHover),
     '--theme-button-danger': buttonColors.danger,
     '--theme-button-danger-text': mutedButtonText(theme.colors.buttonDangerText,buttonColors.danger),
     '--theme-button-danger-hover': buttonColors.dangerHover,
     '--theme-button-danger-hover-text': mutedButtonText(theme.colors.buttonDangerText,buttonColors.dangerHover),
     '--theme-button-info': buttonColors.info,
     '--theme-button-info-text': mutedButtonText(theme.colors.buttonInfoText,buttonColors.info),
     '--theme-button-info-hover': buttonColors.infoHover,
     '--theme-button-info-hover-text': mutedButtonText(theme.colors.buttonInfoText,buttonColors.infoHover),
    '--theme-input': theme.colors.input,
    '--theme-input-text': theme.colors.inputText,
    '--theme-input-placeholder': ensureTextContrast(theme.colors.inputPlaceholder, theme.colors.input),
    '--theme-input-border': theme.colors.inputBorder,
    '--theme-input-focus': theme.colors.inputFocus,
    '--theme-table': theme.colors.table,
    '--theme-table-alt': theme.colors.tableAlt,
    '--theme-table-text': ensureTextContrast(theme.colors.tableText, theme.colors.table),
    '--theme-table-heading': ensureTextContrast(theme.colors.heading, theme.colors.table),
    '--theme-table-body': ensureTextContrast(theme.colors.body, theme.colors.table),
    '--theme-table-muted': ensureTextContrast(theme.colors.muted, theme.colors.table),
    '--theme-table-link': ensureTextContrast(theme.colors.link, theme.colors.table),
    '--theme-table-alt-text': ensureTextContrast(theme.colors.tableText, theme.colors.tableAlt),
    '--theme-table-alt-heading': ensureTextContrast(theme.colors.heading, theme.colors.tableAlt),
    '--theme-table-alt-body': ensureTextContrast(theme.colors.body, theme.colors.tableAlt),
    '--theme-table-alt-muted': ensureTextContrast(theme.colors.muted, theme.colors.tableAlt),
    '--theme-table-alt-link': ensureTextContrast(theme.colors.link, theme.colors.tableAlt),
    '--theme-navigation': theme.colors.navigation,
    '--theme-navigation-text': ensureTextContrast(theme.colors.navigationText, theme.colors.navigation),
     '--theme-navigation-active': buttonColors.navigationActive,
     '--theme-navigation-active-text': mutedButtonText(theme.colors.navigationActiveText,buttonColors.navigationActive),
    '--theme-overlay': theme.colors.overlay,
    '--theme-overlay-text': theme.colors.overlayText,
  };
  theme.surfaces.forEach((surface, index) => {
    const depth = index + 1;
    const background = surface.ambience === 'glow'
      ? `color-mix(in srgb, ${surface.background} ${100 - Math.round(surface.ambienceOpacity * 100)}%, ${surface.ambienceColor})`
      : surface.background;
    const foreground = surfaceTextColor(surface);
    values[`--theme-surface-${depth}`] = background;
    values[`--theme-surface-text-${depth}`] = foreground;
    values[`--theme-surface-heading-${depth}`] = ensureTextContrast(theme.colors.heading, background);
    values[`--theme-surface-body-${depth}`] = ensureTextContrast(theme.colors.body, background);
    values[`--theme-surface-muted-${depth}`] = ensureTextContrast(theme.colors.muted, background);
    values[`--theme-surface-link-${depth}`] = themeLinkColor(theme, background);
    values[`--theme-surface-border-${depth}`] = surface.borderEnabled ? surface.borderColor : 'transparent';
    values[`--theme-surface-border-width-${depth}`] = surface.borderEnabled ? `${surface.borderWidth}px` : '0px';
    values[`--theme-surface-border-style-${depth}`] = surface.borderStyle;
    values[`--theme-surface-radius-${depth}`] = `${surface.radius}px`;
    values[`--theme-surface-shadow-${depth}`] = shadowFor(surface);
    values[`--theme-surface-ambience-${depth}`] = surface.ambience === 'none' ? 'none' : `radial-gradient(ellipse at top left, ${rgba(surface.ambienceColor, surface.ambienceOpacity)}, transparent 65%)`;
  });
  const cardBorderSurface = theme.surfaces[1];
  values['--theme-card-border-color'] = cardBorderSurface.borderEnabled ? cardBorderSurface.borderColor : 'transparent';
  values['--theme-card-border-width'] = cardBorderSurface.borderEnabled ? `${cardBorderSurface.borderWidth}px` : '0px';
  values['--theme-card-border-style'] = cardBorderSurface.borderStyle;
  return values;
}

function applyValues(element: HTMLElement, values: Record<string, string>) {
  Object.entries(values).forEach(([key, value]) => element.style.setProperty(key, value));
}

function applyExplicitThemeScopes(root: HTMLElement, theme: ThemeConfig, dashboardPresets: Partial<Record<ThemeScopeId,string>>) {
  root.querySelectorAll<HTMLElement>('[data-theme-scope]').forEach(element => {
    const scope = element.dataset.themeScope as ThemeScopeId | undefined;
    if (!scope) return;
    // Admin uses the centrally selected site theme; discard legacy per-device Admin presets.
    const scopedTheme = scope === 'admin' ? theme : resolveThemeScope(theme, scope, dashboardPresets[scope]);
    applyValues(element, cssThemeValues(scopedTheme));
  });
}

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { settings, settingsLoaded, settingsRemoteLoaded } = useCatalogue();
  const [preview, setPreview] = useState<ThemeConfig | null>(null);
  const [dashboardPresets,setDashboardPresets]=useState<Partial<Record<ThemeScopeId,string>>>(()=>{try{const saved=JSON.parse(localStorage.getItem('hoc-dashboard-theme-presets')||'{}');if(!saved||typeof saved!=='object'||Array.isArray(saved))return {};const {admin:_legacyAdminPreset,...presets}=saved;return presets;}catch{return {}}});
  useEffect(()=>{try{localStorage.setItem('hoc-dashboard-theme-presets',JSON.stringify(dashboardPresets))}catch{}},[dashboardPresets]);
  const activeTheme = useMemo(() => settingsRemoteLoaded ? normalizeThemeConfig(settings.themeConfig || DEFAULT_THEME_CONFIG) : DEFAULT_THEME_CONFIG, [settings.themeConfig, settingsRemoteLoaded]);
  const resolvedTheme = preview || activeTheme;

  useLayoutEffect(() => {
    if (!settingsLoaded || !settingsRemoteLoaded || typeof document === 'undefined') return;
    const html = document.documentElement;
    const values = cssThemeValues(resolvedTheme);
    applyValues(html, values);
    html.dataset.themePreset = resolvedTheme.presetId;
    html.dataset.themeVersion = String(resolvedTheme.version);
    const appRoot = document.getElementById('root');
    if (appRoot instanceof HTMLElement) applyExplicitThemeScopes(appRoot, resolvedTheme, dashboardPresets);
    html.dataset.themeReady = 'true';
    let scheduled = false;
    const observer = appRoot && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (appRoot.isConnected) applyExplicitThemeScopes(appRoot, resolvedTheme, dashboardPresets);
      });
    }) : null;
    if (appRoot) observer?.observe(appRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-theme-scope'] });
    return () => observer?.disconnect();
  }, [resolvedTheme, settingsLoaded, settingsRemoteLoaded, dashboardPresets]);

  const value = useMemo<ThemeContextValue>(() => ({
    activeTheme,
    previewTheme: theme => setPreview(theme ? normalizeThemeConfig(theme) : null),
    clearPreview: () => setPreview(null),
    dashboardPresets,
    selectDashboardPreset:(scope,presetId)=>setDashboardPresets(current=>({...current,[scope]:presetId||undefined})),
    clearDashboardPresets:()=>setDashboardPresets({}),
  }), [activeTheme,dashboardPresets]);

  if (!settingsLoaded || !settingsRemoteLoaded) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};


const SCOPE_LABELS:Record<ThemeScopeId,string>={public:'Website',admin:'Admin',accounting:'Accounting',salesRep:'Sales Representative',salesHead:'Sales Head',customer:'Customer',factory:'Factory Head',production:'Production',storeKeeper:'Store Keeper',pcbMountingParty:'PCB Mounting'};
export const DashboardThemePicker:React.FC<{scope:ThemeScopeId}>=({scope})=>{
  const {activeTheme,dashboardPresets,selectDashboardPreset}=useThemeController();
  return <label className="flex w-full min-h-[46px] md:min-h-9 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer">
    <span className="flex items-center gap-3 md:gap-2.5 min-w-0">
      <Palette className="w-5 h-5 md:w-4 md:h-4 text-slate-400 shrink-0" />
      <span className="truncate">Change Theme</span>
    </span>
    <select aria-label={SCOPE_LABELS[scope]+' theme'} className="max-w-32 min-w-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white" value={dashboardPresets[scope]||activeTheme.presetId} onChange={event=>selectDashboardPreset(scope,event.target.value)}>
      {THEME_PRESETS.map(preset=><option key={preset.presetId} value={preset.presetId}>{preset.name}</option>)}
    </select>
  </label>;
};

export function useThemeController(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeController must be used inside ThemeProvider.');
  return context;
}
