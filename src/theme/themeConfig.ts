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
  version: 1;
  presetId: string;
  basePresetId?: string;
  name: string;
  canvas: { mode: 'solid' | 'gradient'; color: string; gradientTo: string; angle: number; ambience: ThemeAmbience };
  surfaces: [ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig];
  colors: {
    heading: string; body: string; muted: string; link: string; accent: string;
    button: string; buttonText: string; input: string; inputText: string; inputBorder: string;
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
  version: 1, presetId, name,
  canvas: { mode: 'solid', color: canvas[0], gradientTo: canvas[1], angle: 145, ambience: 'soft' },
  surfaces: makeSurfaces(surfaces[0], surfaces[1], border),
  colors: {
    heading: readableTextColor(canvas[0]), body: readableTextColor(canvas[0]), muted: readableTextColor(canvas[0]), link: readableTextColor(canvas[0]), accent,
    button, buttonText: readableTextColor(button), input: '#ffffff', inputText: '#111827', inputBorder: border,
    table: surfaces[0], tableAlt: surfaces[1], tableText: readableTextColor(surfaces[0]),
    navigation: nav, navigationText: readableTextColor(nav), navigationActive: accent, navigationActiveText: readableTextColor(accent),
    overlay: '#111827', overlayText: '#ffffff',
  },
});

export const THEME_PRESETS: ThemeConfig[] = [
  makePreset('hoc-light', 'HOC Light', ['#a2a8af', '#a2a8af'], ['#ffffff', '#e2e8f0'], '#bd6e21', '#bd6e21', '#202832', '#f8fafc'),
  makePreset('warm-ivory', 'Warm Ivory', ['#ddd5c8', '#cfc4b4'], ['#fffdf8', '#f1eade'], '#9a5c2d', '#9a5c2d', '#44382f', '#fffaf2', '#d5c8b7'),
  makePreset('ocean-blue', 'Ocean Blue', ['#8ca8bd', '#7898b2'], ['#f8fcff', '#e3eef6'], '#0877a6', '#0877a6', '#12344a', '#f3faff', '#bdd0de'),
  makePreset('emerald-industrial', 'Emerald Industrial', ['#9aafa6', '#829e92'], ['#f8fcf9', '#e3eee8'], '#147d5a', '#147d5a', '#183a30', '#f2fff8', '#c0d5ca'),
  makePreset('midnight-charcoal', 'Midnight Charcoal', ['#737b84', '#737b84'], ['#ffffff', '#e4e8ec'], '#c27b27', '#a85f18', '#20252c', '#f8fafc', '#c4cbd2'),
  makePreset('soft-grey', 'Soft Grey', ['#b2b7bd', '#a6adb5'], ['#ffffff', '#e9edf1'], '#516477', '#516477', '#39434e', '#f8fafc', '#c5cbd2'),
  makePreset('graphite-amber', 'Graphite Amber', ['#777b80', '#777b80'], ['#fffefa', '#ebe8e1'], '#b76a1f', '#a65f1b', '#2f3338', '#fffaf2', '#c8c4bc'),
  makePreset('royal-indigo', 'Royal Indigo', ['#a4a2b9', '#918fae'], ['#fcfbff', '#e9e7f3'], '#5746a8', '#5746a8', '#292543', '#f8f7ff', '#ccc9dc'),
  makePreset('sandstone', 'Sandstone', ['#d2c2ad', '#c3af97'], ['#fffdf9', '#efe5d7'], '#8b5938', '#8b5938', '#49392d', '#fffaf2', '#d5c5b1'),
  makePreset('high-contrast', 'High Contrast', ['#b9c1c9', '#a8b2bc'], ['#ffffff', '#e5ebf0'], '#004f9e', '#004f9e', '#111827', '#ffffff', '#64748b'),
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
    'heading', 'body', 'muted', 'link', 'accent', 'button', 'buttonText', 'input', 'inputText',
    'inputBorder', 'table', 'tableAlt', 'tableText', 'navigation', 'navigationText',
    'navigationActive', 'navigationActiveText', 'overlay', 'overlayText',
  ];
  return config.version === 1 && typeof config.presetId === 'string' && config.presetId.length <= 80 &&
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
    [c.button, c.buttonText], [c.input, c.inputText], [c.table, c.tableText], [c.tableAlt, c.tableText],
    [c.navigation, c.navigationText], [c.navigationActive, c.navigationActiveText], [c.overlay, c.overlayText],
    ...config.surfaces.map(surface => [surface.background, surfaceTextColor(surface)] as [string, string]),
  ];
  return pairs.every(([background, foreground]) => contrastRatio(background, foreground) >= 4.5);
}

export function normalizeThemeConfig(value: unknown): ThemeConfig {
  return isValidThemeConfig(value) ? value : DEFAULT_THEME_CONFIG;
}
