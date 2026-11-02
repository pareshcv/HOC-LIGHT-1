export type ThemeAmbience = 'none' | 'soft' | 'glow';
export type ThemeBorderStyle = 'solid' | 'dashed' | 'dotted';
export type ThemeSurfaceDepth = 1 | 2 | 3 | 4 | 5;

export interface ThemeSurfaceConfig {
  background: string;
  textColor: string;
  textMode: 'auto' | 'manual';
  ambience: ThemeAmbience;
  borderEnabled: boolean;
  borderColor: string;
  borderWidth: number;
  borderStyle: ThemeBorderStyle;
  radius: number;
  shadow: number;
}

export interface ThemeConfig {
  version: 2;
  presetId: string;
  basePresetId?: string;
  name: string;
  canvas: { mode: 'solid' | 'gradient'; color: string; gradientTo: string; angle: number; ambience: ThemeAmbience };
  surfaces: [ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig];
  colors: {
    heading: string; body: string; muted: string; link: string; accent: string;
    button: string; buttonText: string;
    buttonSuccess: string; buttonSuccessText: string;
    buttonDanger: string; buttonDangerText: string;
    buttonInfo: string; buttonInfoText: string;
    buttonWarning: string; buttonWarningText: string;
    buttonNeutral: string; buttonNeutralText: string;
    input: string; inputText: string; inputBorder: string;
    table: string; tableAlt: string; tableText: string; navigation: string; navigationText: string;
    navigationActive: string; navigationActiveText: string; overlay: string; overlayText: string;
  };
}

const makeSurfaces = (outer: string, nested: string, border: string, darkText = '#172033'): ThemeConfig['surfaces'] =>
  [outer, nested, outer, nested, outer].map((background, index) => ({
    background,
    textColor: darkText,
    textMode: 'auto' as const,
    ambience: index === 0 ? 'soft' as const : 'none' as const,
    borderEnabled: false,
    borderColor: border,
    borderWidth: 1,
    borderStyle: 'solid' as const,
    radius: 16,
    shadow: index === 0 ? 2 : 1,
  })) as ThemeConfig['surfaces'];

const makePreset = (
  presetId: string, name: string, canvas: [string, string], surfaces: [string, string],
  accent: string, button: string, nav: string, navText: string, border = '#cbd5e1'
): ThemeConfig => ({
  version: 2, presetId, name,
  canvas: { mode: 'solid', color: canvas[0], gradientTo: canvas[1], angle: 145, ambience: 'soft' },
  surfaces: makeSurfaces(surfaces[0], surfaces[1], border),
  colors: {
    heading: readableTextColor(canvas[0]), body: readableTextColor(canvas[0]), muted: readableTextColor(canvas[0]), link: readableTextColor(canvas[0]), accent,
    button, buttonText: readableTextColor(button),
    buttonSuccess: '#15803d', buttonSuccessText: '#ffffff',
    buttonDanger: '#b91c1c', buttonDangerText: '#ffffff',
    buttonInfo: '#1d4ed8', buttonInfoText: '#ffffff',
    buttonWarning: '#a16207', buttonWarningText: '#ffffff',
    buttonNeutral: '#475569', buttonNeutralText: '#ffffff',
    input: '#ffffff', inputText: '#111827', inputBorder: border,
    table: surfaces[0], tableAlt: surfaces[1], tableText: readableTextColor(surfaces[0]),
    navigation: nav, navigationText: readableTextColor(nav), navigationActive: accent, navigationActiveText: readableTextColor(accent),
    overlay: '#111827', overlayText: '#ffffff',
  },
});

export const THEME_PRESETS: ThemeConfig[] = [
  makePreset('hoc-light', 'HOC Light', ['#d8dadd', '#d8dadd'], ['#ffffff', '#f1f2f3'], '#40464d', '#40464d', '#25292e', '#ffffff', '#c5c9ce'),
  makePreset('pure-white', 'Pure White', ['#ffffff', '#ffffff'], ['#ffffff', '#f5f5f5'], '#30343a', '#30343a', '#202328', '#ffffff', '#d8dadd'),
  makePreset('soft-grey', 'Soft Grey', ['#eceeef', '#eceeef'], ['#ffffff', '#f4f5f6'], '#515860', '#515860', '#30343a', '#ffffff', '#d1d5d9'),
  makePreset('silver-grey', 'Silver Grey', ['#c9cdd1', '#c9cdd1'], ['#ffffff', '#e9ebed'], '#40464d', '#40464d', '#292d32', '#ffffff', '#b8bdc2'),
  makePreset('pearl-grey', 'Pearl Grey', ['#e2e4e6', '#e2e4e6'], ['#ffffff', '#f0f1f2'], '#4b5158', '#4b5158', '#30343a', '#ffffff', '#c9cdd1'),
  makePreset('cool-grey', 'Cool Grey', ['#cfd3d7', '#cfd3d7'], ['#ffffff', '#e8ebee'], '#3f4852', '#3f4852', '#262c32', '#ffffff', '#bbc1c7'),
  makePreset('graphite', 'Graphite', ['#34383d', '#34383d'], ['#ffffff', '#f0f1f2'], '#454b52', '#454b52', '#202328', '#ffffff', '#c9cdd1'),
  makePreset('charcoal', 'Charcoal', ['#25282c', '#25282c'], ['#ffffff', '#eeeeef'], '#3b4046', '#3b4046', '#181a1d', '#ffffff', '#bfc3c7'),
  makePreset('mist-grey', 'Mist Grey', ['#f3f4f5', '#f3f4f5'], ['#ffffff', '#f7f8f8'], '#52575d', '#52575d', '#34383d', '#ffffff', '#d9dcdf'),
  makePreset('high-contrast', 'High Contrast', ['#ffffff', '#ffffff'], ['#ffffff', '#eeeeee'], '#000000', '#000000', '#000000', '#ffffff', '#555555'),
];

export const DEFAULT_THEME_CONFIG = THEME_PRESETS[0];

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

export function relativeLuminance(color: string): number {
  const rgb = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastRatio(first: string, second: string): number {
  if (!isHexColor(first) || !isHexColor(second)) return 1;
  const values = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function readableTextColor(background: string): string {
  return contrastRatio(background, '#000000') >= contrastRatio(background, '#ffffff') ? '#000000' : '#ffffff';
}

export function surfaceTextColor(surface: ThemeSurfaceConfig): string {
  return surface.textMode === 'manual' ? surface.textColor : readableTextColor(surface.background);
}

const AMBIENCES: ThemeAmbience[] = ['none', 'soft', 'glow'];
const BORDER_STYLES: ThemeBorderStyle[] = ['solid', 'dashed', 'dotted'];
const validSurface = (surface: any): surface is ThemeSurfaceConfig =>
  !!surface && isHexColor(surface.background) && isHexColor(surface.textColor) &&
  ['auto', 'manual'].includes(surface.textMode) && AMBIENCES.includes(surface.ambience) &&
  typeof surface.borderEnabled === 'boolean' && isHexColor(surface.borderColor) &&
  Number.isInteger(surface.borderWidth) && surface.borderWidth >= 0 && surface.borderWidth <= 8 &&
  BORDER_STYLES.includes(surface.borderStyle) && Number.isInteger(surface.radius) && surface.radius >= 0 && surface.radius <= 40 &&
  Number.isInteger(surface.shadow) && surface.shadow >= 0 && surface.shadow <= 5;

export function isValidThemeConfig(value: unknown): value is ThemeConfig {
  if (!value || typeof value !== 'object') return false;
  const config = value as any;
  const colorKeys: Array<keyof ThemeConfig['colors']> = [
    'heading', 'body', 'muted', 'link', 'accent', 'button', 'buttonText',
    'buttonSuccess', 'buttonSuccessText', 'buttonDanger', 'buttonDangerText',
    'buttonInfo', 'buttonInfoText', 'buttonWarning', 'buttonWarningText', 'buttonNeutral', 'buttonNeutralText', 'input', 'inputText',
    'inputBorder', 'table', 'tableAlt', 'tableText', 'navigation', 'navigationText',
    'navigationActive', 'navigationActiveText', 'overlay', 'overlayText',
  ];
  return config.version === 2 && typeof config.presetId === 'string' && config.presetId.length <= 80 &&
    typeof config.name === 'string' && config.name.trim().length > 0 && config.name.length <= 80 &&
    (config.basePresetId === undefined || (typeof config.basePresetId === 'string' && config.basePresetId.length <= 80)) &&
    !!config.canvas && ['solid', 'gradient'].includes(config.canvas.mode) &&
    isHexColor(config.canvas.color) && isHexColor(config.canvas.gradientTo) &&
    Number.isInteger(config.canvas.angle) && config.canvas.angle >= 0 && config.canvas.angle <= 360 &&
    AMBIENCES.includes(config.canvas.ambience) && Array.isArray(config.surfaces) && config.surfaces.length === 5 &&
    config.surfaces.every(validSurface) && !!config.colors &&
    colorKeys.every(key => isHexColor(config.colors[key])) && hasThemeAaContrast(config);
}

export function hasThemeAaContrast(config: ThemeConfig): boolean {
  const c = config.colors;
  const canvasText = [c.heading, c.body, c.muted, c.link];
  const surfaceText = config.surfaces.map(surface => surfaceTextColor(surface));
  const pairs: Array<[string, string]> = [
    ...canvasText.flatMap(color => [[config.canvas.color, color], [config.canvas.gradientTo, color]] as [string, string][]),
    [c.button, c.buttonText], [c.buttonSuccess, c.buttonSuccessText], [c.buttonDanger, c.buttonDangerText],
    [c.buttonInfo, c.buttonInfoText], [c.buttonWarning, c.buttonWarningText], [c.buttonNeutral, c.buttonNeutralText],
    [c.input, c.inputText], [c.table, c.tableText], [c.tableAlt, c.tableText],
    [c.navigation, c.navigationText], [c.navigationActive, c.navigationActiveText], [c.overlay, c.overlayText],
    ...config.surfaces.map(surface => [surface.background, surfaceTextColor(surface)] as [string, string]),
  ];
  return pairs.every(([background, foreground]) => contrastRatio(background, foreground) >= 4.5);
}

export function normalizeThemeConfig(value: unknown): ThemeConfig {
  if (isValidThemeConfig(value)) return value;
  if (value && typeof value === 'object' && (value as any).version === 1) {
    const legacy = value as any;
    const base = DEFAULT_THEME_CONFIG.colors;
    const migrated: ThemeConfig = {
      ...legacy,
      version: 2,
      colors: {
        ...legacy.colors,
        buttonSuccess: legacy.colors?.buttonSuccess || base.buttonSuccess,
        buttonSuccessText: legacy.colors?.buttonSuccessText || base.buttonSuccessText,
        buttonDanger: legacy.colors?.buttonDanger || base.buttonDanger,
        buttonDangerText: legacy.colors?.buttonDangerText || base.buttonDangerText,
        buttonInfo: legacy.colors?.buttonInfo || base.buttonInfo,
        buttonInfoText: legacy.colors?.buttonInfoText || base.buttonInfoText,
        buttonWarning: legacy.colors?.buttonWarning || base.buttonWarning,
        buttonWarningText: legacy.colors?.buttonWarningText || base.buttonWarningText,
        buttonNeutral: legacy.colors?.buttonNeutral || base.buttonNeutral,
        buttonNeutralText: legacy.colors?.buttonNeutralText || base.buttonNeutralText,
      },
    };
    if (isValidThemeConfig(migrated)) return migrated;
  }
  return DEFAULT_THEME_CONFIG;
}

