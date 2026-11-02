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
  ambientColor?: string;
  shadowColor?: string;
}

export interface ThemeConfig {
  version: 2;
  presetId: string;
  basePresetId?: string;
  name: string;
  canvas: { mode: 'solid' | 'gradient'; color: string; gradientTo: string; angle: number; ambience: ThemeAmbience; ambientColor?: string };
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
    buttonHover?: string; buttonSecondary?: string; buttonSecondaryText?: string;
    buttonMenu?: string; buttonMenuText?: string; buttonSignIn?: string; buttonSignInText?: string;
    buttonLogout?: string; buttonLogoutText?: string; outlineBorder?: string; outlineText?: string;
    ghostText?: string; inputFocus?: string;
  };
  scopeOverrides?: Record<string, any>;
}

type ThemeDefinition = {
  id: string; name: string; canvas: [string, string]; pageText: string;
  surfaces: [[string, string], [string, string], [string, string], [string, string], [string, string]];
  accent: string; onAccent: string; hover: string; nav: string; navText: string;
  activeNav: string; activeNavText: string; input: string; inputText: string;
  muted: string; border: string; ambient: string; radius: number; shadow: string;
};

const definitions: ThemeDefinition[] = [
  {id:'hoc-graphite-classic',name:'HOC Graphite Classic',canvas:['#68717A','#5C6670'],pageText:'#F8FAFC',surfaces:[['#FFFFFF','#0F172A'],['#E2E8F0','#0F172A'],['#FFFFFF','#0F172A'],['#F1F5F9','#0F172A'],['#E2E8F0','#0F172A']],accent:'#D99112',onAccent:'#211A0B',hover:'#B8750B',nav:'#0B1220',navText:'#F8FAFC',activeNav:'#D99112',activeNavText:'#211A0B',input:'#FFFFFF',inputText:'#0F172A',muted:'#CBD5E1',border:'#CBD5E1',ambient:'rgba(245,158,11,.08)',radius:14,shadow:'rgba(15,23,42,.12)'},
  {id:'pearl-grey',name:'Pearl Grey',canvas:['#F5F7FA','#E9EDF2'],pageText:'#1F2937',surfaces:[['#FFFFFF','#1F2937'],['#F1F3F6','#1F2937'],['#E6EAEE','#1F2937'],['#F9FAFB','#1F2937'],['#E9EDF2','#1F2937']],accent:'#526477',onAccent:'#FFFFFF',hover:'#3E4D5D',nav:'#202B38',navText:'#F8FAFC',activeNav:'#DDE4EB',activeNavText:'#1F2937',input:'#FFFFFF',inputText:'#1F2937',muted:'#64748B',border:'#CBD2DA',ambient:'rgba(82,100,119,.06)',radius:12,shadow:'rgba(31,41,55,.08)'},
  {id:'cool-silver',name:'Cool Silver',canvas:['#E8EDF2','#DDE4EA'],pageText:'#1E293B',surfaces:[['#FAFCFE','#1E293B'],['#E9EFF4','#1E293B'],['#F8FAFC','#1E293B'],['#DCE5ED','#1E293B'],['#F2F6F9','#1E293B']],accent:'#46657F',onAccent:'#FFFFFF',hover:'#344E64',nav:'#1E293B',navText:'#F8FAFC',activeNav:'#BFDBFE',activeNavText:'#1E3A5F',input:'#FFFFFF',inputText:'#1E293B',muted:'#64748B',border:'#C5D0DA',ambient:'rgba(70,101,127,.06)',radius:12,shadow:'rgba(30,41,59,.09)'},
  {id:'steel-graphite',name:'Steel Graphite',canvas:['#3C444D','#2C333B'],pageText:'#F8FAFC',surfaces:[['#515B66','#FFFFFF'],['#434D57','#F8FAFC'],['#5B6671','#FFFFFF'],['#37414B','#F8FAFC'],['#606B75','#FFFFFF']],accent:'#D7A84A',onAccent:'#1E2329',hover:'#B9892F',nav:'#202830',navText:'#F8FAFC',activeNav:'#D7A84A',activeNavText:'#1E2329',input:'#303840',inputText:'#FFFFFF',muted:'#CBD5E1',border:'#697581',ambient:'rgba(215,168,74,.08)',radius:12,shadow:'rgba(0,0,0,.24)'},
  {id:'black-titanium',name:'Black Titanium',canvas:['#171A1E','#0D0F12'],pageText:'#F8FAFC',surfaces:[['#252A30','#F8FAFC'],['#1E2329','#F8FAFC'],['#2D333A','#FFFFFF'],['#181D22','#F1F5F9'],['#343A42','#FFFFFF']],accent:'#D5A64A',onAccent:'#1A1A1A',hover:'#B9882F',nav:'#080A0D',navText:'#F8FAFC',activeNav:'#D5A64A',activeNavText:'#1A1A1A',input:'#1E2329',inputText:'#F8FAFC',muted:'#AAB4C0',border:'#424951',ambient:'rgba(213,166,74,.07)',radius:12,shadow:'rgba(0,0,0,.35)'},
  {id:'hoc-amber-charcoal',name:'HOC Amber & Charcoal',canvas:['#F4F5F6','#E6E8EB'],pageText:'#252B33',surfaces:[['#FFFFFF','#252B33'],['#F2F3F4','#252B33'],['#FFFFFF','#252B33'],['#E8EAED','#252B33'],['#F7F8F9','#252B33']],accent:'#B8750B',onAccent:'#FFFFFF',hover:'#925B08',nav:'#172033',navText:'#F8FAFC',activeNav:'#B8750B',activeNavText:'#FFFFFF',input:'#FFFFFF',inputText:'#252B33',muted:'#667085',border:'#D3D7DC',ambient:'rgba(184,117,11,.07)',radius:12,shadow:'rgba(23,32,51,.09)'},
  {id:'executive-navy-brass',name:'Executive Navy & Brass',canvas:['#EAF0F5','#DCE5ED'],pageText:'#1C2A38',surfaces:[['#F9FBFC','#1C2A38'],['#E9F0F5','#1C2A38'],['#FFFFFF','#1C2A38'],['#DDE7EF','#1C2A38'],['#F2F6F9','#1C2A38']],accent:'#9B711F',onAccent:'#FFFFFF',hover:'#785716',nav:'#142638',navText:'#F8FAFC',activeNav:'#C9A95E',activeNavText:'#211B0E',input:'#FFFFFF',inputText:'#1C2A38',muted:'#607080',border:'#C5D1DB',ambient:'rgba(155,113,31,.07)',radius:12,shadow:'rgba(20,38,56,.10)'},
  {id:'lacto-copper-graphite',name:'Lacto Copper & Graphite',canvas:['#F1ECE8','#E3D9D2'],pageText:'#302821',surfaces:[['#FFFCFA','#302821'],['#F3ECE7','#302821'],['#FFFFFF','#302821'],['#E7DCD5','#302821'],['#F8F3EF','#302821']],accent:'#96583C',onAccent:'#FFFFFF',hover:'#77432D',nav:'#2B2521',navText:'#FAF7F4',activeNav:'#C28D6B',activeNavText:'#281B13',input:'#FFFFFF',inputText:'#302821',muted:'#74665E',border:'#D5C4B9',ambient:'rgba(150,88,60,.07)',radius:12,shadow:'rgba(43,37,33,.10)'},
  {id:'corporate-blue',name:'Corporate Blue',canvas:['#EDF3F8','#DFE9F1'],pageText:'#1B2E40',surfaces:[['#FFFFFF','#1B2E40'],['#EDF3F8','#1B2E40'],['#FFFFFF','#1B2E40'],['#E2EBF2','#1B2E40'],['#F7FAFC','#1B2E40']],accent:'#245B86',onAccent:'#FFFFFF',hover:'#1B4567',nav:'#18324A',navText:'#F8FAFC',activeNav:'#BFD3E2',activeNavText:'#18324A',input:'#FFFFFF',inputText:'#1B2E40',muted:'#60758A',border:'#C7D5E0',ambient:'rgba(36,91,134,.06)',radius:12,shadow:'rgba(24,50,74,.09)'},
  {id:'slate-blue',name:'Slate Blue',canvas:['#E9EEF2','#DCE4EA'],pageText:'#253545',surfaces:[['#FAFBFC','#253545'],['#E7EDF1','#253545'],['#FFFFFF','#253545'],['#DDE5EA','#253545'],['#F3F6F8','#253545']],accent:'#48677D',onAccent:'#FFFFFF',hover:'#354F61',nav:'#253545',navText:'#F8FAFC',activeNav:'#BCCDD8',activeNavText:'#1D303E',input:'#FFFFFF',inputText:'#253545',muted:'#647786',border:'#C5D0D8',ambient:'rgba(72,103,125,.06)',radius:12,shadow:'rgba(37,53,69,.09)'},
  {id:'midnight-navy',name:'Midnight Navy',canvas:['#111C2B','#0A1220'],pageText:'#F8FAFC',surfaces:[['#1B2A3D','#F8FAFC'],['#22334A','#F8FAFC'],['#17263A','#F8FAFC'],['#2B3D55','#FFFFFF'],['#142235','#F1F5F9']],accent:'#6E9FC4',onAccent:'#102033',hover:'#5485AA',nav:'#070E18',navText:'#F8FAFC',activeNav:'#6E9FC4',activeNavText:'#102033',input:'#17263A',inputText:'#F8FAFC',muted:'#B7C8D8',border:'#3B5068',ambient:'rgba(110,159,196,.08)',radius:12,shadow:'rgba(0,0,0,.28)'},
  {id:'emerald-executive',name:'Emerald Executive',canvas:['#EDF3EF','#DDE9E1'],pageText:'#21372B',surfaces:[['#FAFCFA','#21372B'],['#E9F1EB','#21372B'],['#FFFFFF','#21372B'],['#DDE9E1','#21372B'],['#F3F7F4','#21372B']],accent:'#286B4E',onAccent:'#FFFFFF',hover:'#1E523B',nav:'#17382B',navText:'#F8FAF8',activeNav:'#BFD9C9',activeNavText:'#17382B',input:'#FFFFFF',inputText:'#21372B',muted:'#61756A',border:'#C6D7CB',ambient:'rgba(40,107,78,.06)',radius:12,shadow:'rgba(23,56,43,.09)'},
  {id:'forest-green',name:'Forest Green',canvas:['#E9F0EB','#D9E4DC'],pageText:'#1F3328',surfaces:[['#F9FBF9','#1F3328'],['#E5EEE7','#1F3328'],['#FFFFFF','#1F3328'],['#D7E4DA','#1F3328'],['#F1F6F2','#1F3328']],accent:'#356B45',onAccent:'#FFFFFF',hover:'#285236',nav:'#183225',navText:'#F8FAF8',activeNav:'#C3D8C8',activeNavText:'#183225',input:'#FFFFFF',inputText:'#1F3328',muted:'#607266',border:'#C0D1C4',ambient:'rgba(53,107,69,.06)',radius:12,shadow:'rgba(24,50,37,.09)'},
  {id:'teal-industrial',name:'Teal Industrial',canvas:['#E9F2F1','#D8E6E4'],pageText:'#203735',surfaces:[['#FAFCFC','#203735'],['#E7F0EF','#203735'],['#FFFFFF','#203735'],['#D9E7E5','#203735'],['#F2F7F6','#203735']],accent:'#28736E',onAccent:'#FFFFFF',hover:'#1D5B57',nav:'#183432',navText:'#F8FBFA',activeNav:'#BCD8D5',activeNavText:'#183432',input:'#FFFFFF',inputText:'#203735',muted:'#607774',border:'#C2D5D2',ambient:'rgba(40,115,110,.06)',radius:12,shadow:'rgba(24,52,50,.09)'},
  {id:'sandstone-brass',name:'Sandstone & Brass',canvas:['#F3EFE8','#E7DFD2'],pageText:'#342D23',surfaces:[['#FCFAF6','#342D23'],['#F0EAE0','#342D23'],['#FFFFFF','#342D23'],['#E8DFD1','#342D23'],['#F7F3EC','#342D23']],accent:'#8A6729',onAccent:'#FFFFFF',hover:'#6C501F',nav:'#352E24',navText:'#FCFAF6',activeNav:'#C5A66A',activeNavText:'#2E2517',input:'#FFFFFF',inputText:'#342D23',muted:'#71685A',border:'#D5C9B5',ambient:'rgba(138,103,41,.06)',radius:12,shadow:'rgba(53,46,36,.09)'},
  {id:'ivory-champagne',name:'Ivory & Champagne',canvas:['#F7F3EB','#EEE5D7'],pageText:'#302A22',surfaces:[['#FFFDF8','#302A22'],['#F4EDE2','#302A22'],['#FFFFFF','#302A22'],['#EDE2D2','#302A22'],['#F8F3EA','#302A22']],accent:'#9A742F',onAccent:'#FFFFFF',hover:'#795B25',nav:'#372F25',navText:'#FCFAF6',activeNav:'#CBB47E',activeNavText:'#2B241B',input:'#FFFFFF',inputText:'#302A22',muted:'#756B5E',border:'#D8CBB8',ambient:'rgba(154,116,47,.06)',radius:12,shadow:'rgba(55,47,37,.09)'},
  {id:'cobalt-executive',name:'Cobalt Executive',canvas:['#EDF3FA','#DDE8F3'],pageText:'#1A2C42',surfaces:[['#FBFCFE','#1A2C42'],['#E8EFF7','#1A2C42'],['#FFFFFF','#1A2C42'],['#DCE7F2','#1A2C42'],['#F3F7FB','#1A2C42']],accent:'#174F83',onAccent:'#FFFFFF',hover:'#123D65',nav:'#102A45',navText:'#F8FAFC',activeNav:'#BDD1E2',activeNavText:'#102A45',input:'#FFFFFF',inputText:'#1A2C42',muted:'#5E7288',border:'#C4D2E0',ambient:'rgba(23,79,131,.06)',radius:12,shadow:'rgba(16,42,69,.09)'},
  {id:'burgundy-executive',name:'Burgundy Executive',canvas:['#F2ECEE','#E6DADD'],pageText:'#382A2F',surfaces:[['#FCF9FA','#382A2F'],['#F0E7E9','#382A2F'],['#FFFFFF','#382A2F'],['#E7DADD','#382A2F'],['#F8F2F3','#382A2F']],accent:'#76394A',onAccent:'#FFFFFF',hover:'#5E2D3B',nav:'#35232A',navText:'#FCF8F9',activeNav:'#D9BCC4',activeNavText:'#35232A',input:'#FFFFFF',inputText:'#382A2F',muted:'#75616A',border:'#D5C3C9',ambient:'rgba(118,57,74,.06)',radius:12,shadow:'rgba(53,35,42,.09)'},
  {id:'steel-blue-copper',name:'Steel Blue & Copper',canvas:['#E9EEF1','#DCE4E8'],pageText:'#23333C',surfaces:[['#F9FBFC','#23333C'],['#E8EEF1','#23333C'],['#FFFFFF','#23333C'],['#DCE5E9','#23333C'],['#F2F6F7','#23333C']],accent:'#8B5B42',onAccent:'#FFFFFF',hover:'#704631',nav:'#203540',navText:'#F8FAFB',activeNav:'#C9D9DE',activeNavText:'#203540',input:'#FFFFFF',inputText:'#23333C',muted:'#60727A',border:'#C4D0D4',ambient:'rgba(139,91,66,.06)',radius:12,shadow:'rgba(32,53,64,.09)'},
  {id:'black-gold-executive',name:'Black & Gold Executive',canvas:['#181A1C','#101112'],pageText:'#F5F5F4',surfaces:[['#292B2D','#F5F5F4'],['#222426','#F5F5F4'],['#303234','#FFFFFF'],['#1D1F21','#F5F5F4'],['#353739','#FFFFFF']],accent:'#C6A45A',onAccent:'#211B0D',hover:'#A98943',nav:'#0B0C0D',navText:'#F5F5F4',activeNav:'#C6A45A',activeNavText:'#211B0D',input:'#222426',inputText:'#F5F5F4',muted:'#B8B8B5',border:'#494B4D',ambient:'rgba(198,164,90,.07)',radius:12,shadow:'rgba(0,0,0,.30)'},
];

const makePreset = (d: ThemeDefinition): ThemeConfig => ({
  version: 2, presetId: d.id, name: d.name,
  canvas: { mode: 'gradient', color: d.canvas[0], gradientTo: d.canvas[1], angle: 145, ambience: 'none', ambientColor: d.ambient },
  surfaces: d.surfaces.map(([background, textColor]) => ({background,textColor,textMode:'manual' as const,ambience:'none' as const,borderEnabled:true,borderColor:d.border,borderWidth:1,borderStyle:'solid' as const,radius:d.radius,shadow:2,ambientColor:d.ambient,shadowColor:d.shadow})) as ThemeConfig['surfaces'],
  colors: {
    heading:d.pageText, body:d.pageText, muted:d.muted, link:d.accent, accent:d.accent,
    button:d.accent, buttonText:d.onAccent, buttonHover:d.hover,
    buttonSuccess:'#16794B',buttonSuccessText:'#FFFFFF',buttonWarning:'#A15C00',buttonWarningText:'#FFFFFF',buttonDanger:'#B42318',buttonDangerText:'#FFFFFF',buttonInfo:'#146C94',buttonInfoText:'#FFFFFF',buttonNeutral:d.surfaces[1][0],buttonNeutralText:d.surfaces[1][1],
    buttonSecondary:d.surfaces[1][0],buttonSecondaryText:d.surfaces[1][1],buttonMenu:d.activeNav,buttonMenuText:d.activeNavText,buttonSignIn:d.accent,buttonSignInText:d.onAccent,buttonLogout:'#B42318',buttonLogoutText:'#FFFFFF',outlineBorder:d.accent,outlineText:d.accent,ghostText:d.pageText,
    input:d.input,inputText:d.inputText,inputBorder:d.border,inputFocus:d.accent,
    table:d.surfaces[0][0],tableAlt:d.surfaces[1][0],tableText:d.surfaces[0][1],navigation:d.nav,navigationText:d.navText,navigationActive:d.activeNav,navigationActiveText:d.activeNavText,overlay:'#111827',overlayText:'#FFFFFF',
  },
});

export const THEME_PRESETS: ThemeConfig[] = definitions.map(makePreset);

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
    colorKeys.every(key => isHexColor(config.colors[key])) &&
    Object.entries(config.colors).every(([key, color]) => colorKeys.includes(key as keyof ThemeConfig['colors']) || color === undefined || isHexColor(color));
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

