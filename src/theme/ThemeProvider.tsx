import React, { createContext, ReactNode, useContext, useLayoutEffect, useMemo, useState, useEffect } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DEFAULT_THEME_CONFIG, applyThemeCategoryColorAdjustment, ensureTextContrast, getThemeSemanticTokens, normalizeThemeConfig, resolveThemeScope, surfaceTextColor, themeLinkColor, normalizeThemeSurfaces, ThemeConfig, ThemeScopeId, ThemeSemanticColor, THEME_PRESETS } from './themeConfig';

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
  if (theme.presetId.startsWith('custom-') || !(theme.basePresetId || theme.presetId).startsWith('vista-liquid-')) return theme;

  // Blend liquid-glass colors halfway toward white while preserving their hues.
  const lighten = (color: string, amount = 0.5) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return color;
    return '#' + [1, 3, 5].map(index => Math.round(
      parseInt(color.slice(index, index + 2), 16) * (1 - amount) + 255 * amount
    ).toString(16).padStart(2, '0')).join('');
  };
  const colors = theme.colors;
  const button = lighten(colors.button);
  const buttonSecondary = button;
  const buttonMenu = button;
  const buttonSignIn = lighten(colors.buttonSignIn);
  const navigation = lighten(colors.navigation);
  const navigationActive = button;
  const input = lighten(colors.input);
  const table = lighten(colors.table);
  const tableAlt = lighten(colors.tableAlt);
  const semantic = getThemeSemanticTokens(theme);
  const lightenSemanticColor = (token: ThemeSemanticColor): ThemeSemanticColor => {
    const background = lighten(token.background);
    return {
      background,
      foreground: ensureTextContrast(token.foreground, background),
      border: lighten(token.border, 0.22),
    };
  };
  const semanticTokens = {
    metrics: Object.fromEntries(Object.entries(semantic.metrics).map(([key, token]) => [key, lightenSemanticColor(token)])) as typeof semantic.metrics,
    editedOrders: Object.fromEntries(Object.entries(semantic.editedOrders).map(([key, token]) => [key, lightenSemanticColor(token)])) as typeof semantic.editedOrders,
    urgency: Object.fromEntries(Object.entries(semantic.urgency).map(([key, token]) => [key, lightenSemanticColor(token)])) as typeof semantic.urgency,
  };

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
      buttonHover: lighten(colors.buttonHover),
      buttonSecondary,
      buttonSecondaryText: ensureTextContrast(colors.buttonSecondaryText, buttonSecondary),
      buttonSecondaryBorder: lighten(colors.buttonSecondaryBorder, 0.22),
      buttonSecondaryHover: lighten(colors.buttonHover),
      buttonMenu,
      buttonMenuText: ensureTextContrast(colors.buttonMenuText, buttonMenu),
      buttonMenuHover: lighten(colors.buttonHover),
      buttonSignIn,
      buttonSignInText: ensureTextContrast(colors.buttonSignInText, buttonSignIn),
      buttonSignInHover: lighten(colors.buttonSignInHover),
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
      overlay: lighten(colors.overlay),
      overlayText: ensureTextContrast(colors.overlayText, lighten(colors.overlay)),
      table,
      tableAlt,
      tableText: ensureTextContrast(colors.tableText, table),
    },
    semanticTokens,
  };
}

export function cssThemeValues(theme: ThemeConfig): Record<string, string> {
  theme = applyThemeCategoryColorAdjustment(theme);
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
    '--theme-body': ensureTextContrast(theme.colors.body, canvasTextBackground),
    '--theme-muted': ensureTextContrast(theme.colors.muted, canvasTextBackground),
    '--theme-link': themeLinkColor(theme, canvasTextBackground),
    '--theme-accent': theme.colors.accent,
    '--theme-button': theme.colors.button,
    '--theme-button-text': buttonText(theme,theme.colors.buttonText,theme.colors.button,theme.colors.buttonHover),
    '--theme-button-hover': theme.colors.buttonHover,
    '--theme-button-hover-text': ensureTextContrast(theme.colors.buttonText,theme.colors.buttonHover),
    '--theme-button-secondary': theme.colors.buttonSecondary,
    '--theme-button-secondary-text': buttonText(theme,theme.colors.buttonSecondaryText,theme.colors.buttonSecondary,theme.colors.buttonSecondaryHover),
    '--theme-button-secondary-border': theme.colors.buttonSecondaryBorder,
    '--theme-button-secondary-hover': theme.colors.buttonSecondaryHover,
    '--theme-button-secondary-hover-text': ensureTextContrast(theme.colors.buttonSecondaryText,theme.colors.buttonSecondaryHover),
    '--theme-button-menu': theme.colors.buttonMenu,
    '--theme-button-menu-text': buttonText(theme,theme.colors.buttonMenuText,theme.colors.buttonMenu,theme.colors.buttonMenuHover),
    '--theme-button-menu-hover': theme.colors.buttonMenuHover,
    '--theme-button-menu-hover-text': ensureTextContrast(theme.colors.buttonMenuText,theme.colors.buttonMenuHover),
    '--theme-button-sign-in': theme.colors.buttonSignIn,
    '--theme-button-sign-in-text': buttonText(theme,theme.colors.buttonSignInText,theme.colors.buttonSignIn,theme.colors.buttonSignInHover),
    '--theme-button-sign-in-hover': theme.colors.buttonSignInHover,
    '--theme-button-sign-in-hover-text': ensureTextContrast(theme.colors.buttonSignInText,theme.colors.buttonSignInHover),
    '--theme-button-logout': theme.colors.buttonLogout,
    '--theme-button-logout-text': buttonText(theme,theme.colors.buttonLogoutText,theme.colors.buttonLogout,theme.colors.buttonLogoutHover),
    '--theme-button-logout-hover': theme.colors.buttonLogoutHover,
    '--theme-button-logout-hover-text': ensureTextContrast(theme.colors.buttonLogoutText,theme.colors.buttonLogoutHover),
    '--theme-button-delete': theme.colors.buttonDelete,
    '--theme-button-delete-text': buttonText(theme,theme.colors.buttonDeleteText,theme.colors.buttonDelete,theme.colors.buttonDeleteHover),
    '--theme-button-delete-hover': theme.colors.buttonDeleteHover,
    '--theme-button-delete-hover-text': ensureTextContrast(theme.colors.buttonDeleteText,theme.colors.buttonDeleteHover),
    '--theme-button-success': theme.colors.buttonSuccess,
    '--theme-button-success-text': buttonText(theme,theme.colors.buttonSuccessText,theme.colors.buttonSuccess,theme.colors.buttonSuccessHover),
    '--theme-button-success-hover': theme.colors.buttonSuccessHover,
    '--theme-button-success-hover-text': ensureTextContrast(theme.colors.buttonSuccessText,theme.colors.buttonSuccessHover),
    '--theme-button-warning': theme.colors.buttonWarning,
    '--theme-button-warning-text': buttonText(theme,theme.colors.buttonWarningText,theme.colors.buttonWarning,theme.colors.buttonWarningHover),
    '--theme-button-warning-hover': theme.colors.buttonWarningHover,
    '--theme-button-warning-hover-text': ensureTextContrast(theme.colors.buttonWarningText,theme.colors.buttonWarningHover),
    '--theme-button-danger': theme.colors.buttonDanger,
    '--theme-button-danger-text': buttonText(theme,theme.colors.buttonDangerText,theme.colors.buttonDanger,theme.colors.buttonDangerHover),
    '--theme-button-danger-hover': theme.colors.buttonDangerHover,
    '--theme-button-danger-hover-text': ensureTextContrast(theme.colors.buttonDangerText,theme.colors.buttonDangerHover),
    '--theme-button-info': theme.colors.buttonInfo,
    '--theme-button-info-text': buttonText(theme,theme.colors.buttonInfoText,theme.colors.buttonInfo,theme.colors.buttonInfoHover),
    '--theme-button-info-hover': theme.colors.buttonInfoHover,
    '--theme-button-info-hover-text': ensureTextContrast(theme.colors.buttonInfoText,theme.colors.buttonInfoHover),
    '--theme-input': theme.colors.input,
    '--theme-input-text': ensureTextContrast(theme.colors.inputText, theme.colors.input),
    '--theme-input-placeholder': ensureTextContrast(theme.colors.inputPlaceholder, theme.colors.input),
    '--theme-input-border': theme.colors.inputBorder,
    '--theme-input-focus': theme.colors.inputFocus,
    '--theme-dropdown-bg': theme.colors.input,
    '--theme-dropdown-text': ensureTextContrast(theme.colors.inputText, theme.colors.input),
    '--theme-dropdown-border': theme.colors.inputBorder,
    '--theme-dropdown-hover': theme.colors.buttonSecondaryHover,
    '--theme-dropdown-hover-text': ensureTextContrast(theme.colors.inputText, theme.colors.buttonSecondaryHover),
    '--theme-dropdown-selected': theme.colors.navigationActive,
    '--theme-dropdown-selected-text': ensureTextContrast(theme.colors.navigationActiveText, theme.colors.navigationActive),
    '--theme-dropdown-disabled': theme.colors.tableAlt,
    '--theme-dropdown-disabled-text': ensureTextContrast(theme.colors.muted, theme.colors.tableAlt),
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
    '--theme-navigation-active': theme.colors.navigationActive,
    '--theme-navigation-active-text': ensureTextContrast(theme.colors.navigationActiveText,theme.colors.navigationActive),
    '--theme-overlay': theme.colors.overlay,
    '--theme-overlay-text': theme.colors.overlayText,
  };
  (Object.entries(semantic.metrics) as Array<[string, ThemeSemanticColor]>).forEach(([key, color]) => {
    values[`--theme-metric-${key}-bg`] = color.background;
    values[`--theme-metric-${key}-text`] = color.foreground;
    values[`--theme-metric-${key}-border`] = color.border;
  });
  (Object.entries(semantic.editedOrders) as Array<[string, ThemeSemanticColor]>).forEach(([key, color]) => {
    values[`--theme-order-${key}-bg`] = color.background;
    values[`--theme-order-${key}-text`] = color.foreground;
    values[`--theme-order-${key}-border`] = color.border;
  });
  (Object.entries(semantic.urgency) as Array<[string, ThemeSemanticColor]>).forEach(([key, color]) => {
    values[`--theme-urgency-${key}-bg`] = color.background;
    values[`--theme-urgency-${key}-text`] = color.foreground;
    values[`--theme-urgency-${key}-border`] = color.border;
  });
  surfaces.forEach((surface, index) => {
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
  const cardBorderSurface = surfaces[1];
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
    element.dataset.themePreset = scopedTheme.basePresetId || scopedTheme.presetId;
    applyValues(element, cssThemeValues(scopedTheme));
  });
}

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { settings, settingsLoaded, settingsRemoteLoaded } = useCatalogue();
  const [preview, setPreview] = useState<ThemeConfig | null>(null);
  const [dashboardPresets,setDashboardPresets]=useState<Partial<Record<ThemeScopeId,string>>>(()=>{try{
    const saved=JSON.parse(localStorage.getItem('hoc-dashboard-theme-presets')||'{}');
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return {};
    const {admin:_legacyAdminPreset,...presets}=saved;
    const allowedPresetIds=new Set(THEME_PRESETS.map(preset=>preset.presetId));
    return Object.fromEntries(Object.entries(presets).filter(([,presetId])=>typeof presetId==='string'&&(allowedPresetIds.has(presetId)||presetId.startsWith('custom-'))));
  }catch{return {}}});
  useEffect(()=>{try{localStorage.setItem('hoc-dashboard-theme-presets',JSON.stringify(dashboardPresets))}catch{}},[dashboardPresets]);
  const activeTheme = useMemo(() => settingsRemoteLoaded ? normalizeThemeConfig(settings.themeConfig || DEFAULT_THEME_CONFIG) : DEFAULT_THEME_CONFIG, [settings.themeConfig, settingsRemoteLoaded]);
  useEffect(()=>{if(!settingsRemoteLoaded)return;const fixed=new Set(THEME_PRESETS.map(preset=>preset.presetId));setDashboardPresets(current=>Object.fromEntries(Object.entries(current).filter(([,id])=>typeof id==='string'&&(fixed.has(id)||!!activeTheme.presetLibrary?.[id]))));},[activeTheme.presetLibrary,settingsRemoteLoaded]);
  const resolvedTheme = preview || activeTheme;

  useLayoutEffect(() => {
    if (!settingsLoaded || !settingsRemoteLoaded || typeof document === 'undefined') return;
    const html = document.documentElement;
    const values = cssThemeValues(resolvedTheme);
    applyValues(html, values);
    const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeColorMeta) themeColorMeta.content = resolvedTheme.canvas.color;
    html.dataset.themePreset = resolvedTheme.basePresetId || resolvedTheme.presetId;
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
  return <ThemeContext.Provider value={value}>{children}<DashboardThemePicker /></ThemeContext.Provider>;
};


const SCOPE_LABELS:Record<ThemeScopeId,string>={public:'Website',admin:'Admin',accounting:'Accounting',salesRep:'Sales Representative',salesHead:'Sales Head',customer:'Customer',factory:'Factory Head',production:'Production',storeKeeper:'Store Keeper',pcbMountingParty:'PCB Mounting'};
const DashboardThemePicker:React.FC=()=>{
  const {activeTheme,dashboardPresets,selectDashboardPreset}=useThemeController();
  const [scope,setScope]=useState<ThemeScopeId|null>(null);
  useEffect(()=>{const read=()=>{const node=document.querySelector<HTMLElement>('[data-theme-scope]');const next=node?.dataset.themeScope as ThemeScopeId|undefined;setScope(next&&next!=='public'?next:null)};read();const observer=new MutationObserver(read);observer.observe(document.getElementById('root')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-theme-scope']});return()=>observer.disconnect()},[]);
  // Admin themes are managed centrally in Website Settings; avoid a floating picker covering Sign Out.
  if(!scope||scope==='admin')return null;
  return <label className="theme-picker fixed bottom-3 left-3 z-[110] flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-bold shadow-lg"><span>{SCOPE_LABELS[scope]} theme</span><select aria-label={SCOPE_LABELS[scope]+' theme'} className="theme-select-frame max-w-36 rounded border px-2 py-1 text-xs" value={dashboardPresets[scope]||activeTheme.presetId} onChange={event=>selectDashboardPreset(scope,event.target.value)}>{THEME_PRESETS.map(preset=><option key={preset.presetId} value={preset.presetId}>{preset.name}</option>)}{Object.entries(activeTheme.presetLibrary||{}).filter(([id,snapshot])=>id.startsWith('custom-')&&!!snapshot.basePresetId).map(([id,snapshot])=><option key={id} value={id}>{snapshot.name}</option>)}</select></label>;
};

export function useThemeController(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeController must be used inside ThemeProvider.');
  return context;
}