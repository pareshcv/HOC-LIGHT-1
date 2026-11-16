export type ThemeAmbience = 'none' | 'soft' | 'glow';
export type ThemeBorderStyle = 'solid' | 'dashed' | 'dotted';
export type ThemeSurfaceDepth = 1 | 2 | 3 | 4 | 5;
export type ThemeScopeId = 'public' | 'admin' | 'accounting' | 'salesRep' | 'salesHead' | 'customer' | 'factory' | 'production' | 'storeKeeper' | 'pcbMountingParty';

export interface ThemeSurfaceConfig {
  background: string; textColor: string; textMode: 'auto' | 'manual'; ambience: ThemeAmbience;
  ambienceColor: string; ambienceOpacity: number;
  borderEnabled: boolean; borderColor: string; borderWidth: number; borderStyle: ThemeBorderStyle;
  radius: number; shadow: number; shadowColor: string; shadowOpacity: number;
}

export interface ThemeCanvasConfig {
  mode: 'solid' | 'gradient'; color: string; gradientTo: string; angle: number;
  ambience: ThemeAmbience; ambienceColor: string; ambienceOpacity: number;
}

export type ThemeMetricCategory = 'order' | 'physical' | 'toProduce' | 'produced' | 'total' | 'billed';
export interface ThemeSemanticColor { background: string; foreground: string; border: string; }
export interface ThemeSemanticTokens {
  metrics: Record<ThemeMetricCategory, ThemeSemanticColor>;
  editedOrders: { sales: ThemeSemanticColor; admin: ThemeSemanticColor; normal: ThemeSemanticColor };
  urgency: { safe: ThemeSemanticColor; approaching: ThemeSemanticColor; warning: ThemeSemanticColor; high: ThemeSemanticColor; critical: ThemeSemanticColor; emergency: ThemeSemanticColor };
}

export interface ThemeColorConfig {
  heading: string; body: string; pageText: string; muted: string; link: string; accent: string;
  button: string; buttonText: string; buttonHover: string;
  buttonSecondary: string; buttonSecondaryText: string; buttonSecondaryBorder: string; buttonSecondaryHover: string;
  buttonMenu: string; buttonMenuText: string; buttonMenuHover: string; buttonSignIn: string; buttonSignInText: string; buttonSignInHover: string;
  buttonLogout: string; buttonLogoutText: string; buttonLogoutHover: string; buttonDelete: string; buttonDeleteText: string; buttonDeleteHover: string;
  buttonSuccess: string; buttonSuccessText: string; buttonSuccessHover: string; buttonWarning: string; buttonWarningText: string; buttonWarningHover: string;
  buttonDanger: string; buttonDangerText: string; buttonDangerHover: string; buttonInfo: string; buttonInfoText: string; buttonInfoHover: string;
  input: string; inputText: string; inputPlaceholder: string; inputBorder: string; inputFocus: string;
  table: string; tableAlt: string; tableText: string;
  navigation: string; navigationText: string; navigationActive: string; navigationActiveText: string;
  overlay: string; overlayText: string;
}

export interface ThemeScopeOverride {
  inherit: boolean;
  presetId?: string;
  canvas?: Partial<ThemeCanvasConfig>;
  surfaces?: Partial<ThemeSurfaceConfig>[];
  colors?: Partial<ThemeColorConfig>;
}

export type ThemeCategoryId = 'executive' | 'jewel' | 'silver-slate' | 'soft-crystal';
export interface ThemeCategoryColorShift { hue: number; saturation: number; lightness: number; }
export type ThemeCategoryColorAdjustment = Record<string, ThemeCategoryColorShift>;
export type ThemeCategoryAdjustments = Partial<Record<ThemeCategoryId, ThemeCategoryColorAdjustment>>;

export interface ThemeConfig {
  version: 3; presetId: string; basePresetId?: string; name: string;
  categoryAdjustments?: ThemeCategoryAdjustments;
  canvas: ThemeCanvasConfig;
  surfaces: [ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig];
  popupSurface: ThemeSurfaceConfig;
  popupSurfaces: [ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig];
  colors: ThemeColorConfig;
  scopeOverrides: Partial<Record<ThemeScopeId, ThemeScopeOverride>>;
  semanticTokens?: ThemeSemanticTokens;
  presetLibrary?: Record<string, ThemePresetSnapshot>;
}

export type ThemePresetSnapshot = Pick<ThemeConfig, 'presetId' | 'name' | 'canvas' | 'surfaces' | 'popupSurface' | 'popupSurfaces' | 'colors' | 'semanticTokens'> & Pick<ThemeConfig, 'basePresetId'>;

type ThemeDefinition = {
  id: string; name: string; canvas: [string, string]; page: string;
  surfaces: [[string,string],[string,string],[string,string],[string,string],[string,string]];
  accent: string; accentText: string; hover: string; nav: string; navText: string;
  active: string; activeText: string; input: string; inputText: string; muted: string; border: string;
  ambience: string; ambienceOpacity: number; radius: number; shadow: string; shadowOpacity: number;
  btnSec?: string; btnSecText?: string;
};

const DANGER = '#B42318';
const DANGER_HOVER = '#8F1D16';
const SUCCESS = '#16794B';
const WARNING = '#A15C00';
const INFO = '#146C94';
const WHITE = '#FFFFFF';

function darken(color:string,amount=.12):string{return '#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*(1-amount)).toString(16).padStart(2,'0')).join('');}

const definitions: ThemeDefinition[] = [
  {id:'white-grey-master',name:'Steel Grey Master',canvas:['#8E9DAE','#7A8B9E'],page:'#090E17',surfaces:[['#B0BECE','#090E17'],['#9FB0C2','#090E17'],['#C8D3DF','#090E17'],['#B8C5D4','#090E17'],['#FFFFFF','#090E17']],accent:'#1E293B',accentText:'#FFFFFF',hover:'#0F172A',nav:'#16202E',navText:'#F8FAFC',active:'#334155',activeText:'#FFFFFF',btnSec:'#334155',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#090E17',muted:'#2D3A4B',border:'#64748B',ambience:'#334155',ambienceOpacity:.08,radius:12,shadow:'#090E17',shadowOpacity:.22},
  {id:'white-blue-master',name:'White & Royal Blue Master',canvas:['#D4E3F4','#C1D6EE'],page:'#06152D',surfaces:[['#E5EFF8','#06152D'],['#BDCBD8','#06152D'],['#EAF2F9','#06152D'],['#D8E5F0','#06152D'],['#FFFFFF','#06152D']],accent:'#1D4ED8',accentText:'#FFFFFF',hover:'#1E40AF',nav:'#10264A',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',input:'#FFFFFF',inputText:'#06152D',muted:'#1B355C',border:'#7F95AB',ambience:'#2563EB',ambienceOpacity:.10,radius:12,shadow:'#0E2244',shadowOpacity:.22},
  {id:'black-gold-master',name:'Black Gold Master',canvas:['#171614','#10100F'],page:'#F4F1E8',surfaces:[['#252320','#F4F1E8'],['#1F1E1B','#F4F1E8'],['#2C2A26','#F8F5EC'],['#191816','#F0EDE4'],['#3A362F','#F8F5EC']],accent:'#C6A45A',accentText:'#17140C',hover:'#A98943',nav:'#0C0C0B',navText:'#F4F1E8',active:'#C6A45A',activeText:'#17140C',input:'#1F1E1B',inputText:'#F4F1E8',muted:'#B9B5AA',border:'#4A463B',ambience:'#C6A45A',ambienceOpacity:.045,radius:12,shadow:'#000000',shadowOpacity:.27},
  {id:'vista-black-gold',name:'Black Sapphire Liquid Glass',canvas:['#14202B','#090F16'],page:'#F3F7FB',surfaces:[['#202E3B','#F3F7FB'],['#182633','#EEF4F9'],['#293B4B','#F6F9FC'],['#111D28','#EDF3F8'],['#364C5F','#F8FAFC']],accent:'#C6A45A',accentText:'#17140C',hover:'#A98943',nav:'#0B1520',navText:'#F3F7FB',active:'#C6A45A',activeText:'#17140C',btnSec:'#2F3945',btnSecText:'#F8FAFC',input:'#182633',inputText:'#F3F7FB',muted:'#AFC0CE',border:'#9AA6B2',ambience:'#4A9BD0',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-purple',name:'Amethyst Liquid Glass',canvas:['#1A1622','#0D0B12'],page:'#F7F3FC',surfaces:[['#2A2435','#F7F3FC'],['#211B2C','#F3EFF8'],['#332B40','#FBF9FD'],['#17131E','#F0ECF5'],['#403650','#FCFAFE']],accent:'#7353A5',accentText:'#FFFFFF',hover:'#583D83',nav:'#110E17',navText:'#F7F3FC',active:'#7353A5',activeText:'#FFFFFF',input:'#211B2C',inputText:'#F7F3FC',muted:'#BDB2CC',border:'#51465F',ambience:'#9A78C2',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-green',name:'Emerald Liquid Glass',canvas:['#142019','#090F0B'],page:'#F2F8F4',surfaces:[['#202D24','#F2F8F4'],['#18251C','#EFF6F0'],['#29392D','#F7FBF8'],['#111B14','#ECF3EE'],['#364B3C','#FAFCFA']],accent:'#267C5B',accentText:'#FFFFFF',hover:'#1D6247',nav:'#0B150E',navText:'#F2F8F4',active:'#267C5B',activeText:'#FFFFFF',input:'#18251C',inputText:'#F2F8F4',muted:'#AEC1B3',border:'#42594A',ambience:'#4F9B72',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-white-grey-glass',name:'Silver Crystal Glass',canvas:['#9AA8B8','#8494A6'],page:'#090E17',surfaces:[['#B8C4D2','#090E17'],['#A8B6C6','#090E17'],['#CFD8E3','#090E17'],['#C0CCD9','#090E17'],['#FFFFFF','#090E17']],accent:'#1E293B',accentText:'#FFFFFF',hover:'#0F172A',nav:'#16202E',navText:'#F8FAFC',active:'#334155',activeText:'#FFFFFF',btnSec:'#334155',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#090E17',muted:'#2C3A4B',border:'#64748B',ambience:'#475569',ambienceOpacity:.14,radius:14,shadow:'#0F172A',shadowOpacity:.20},
  {id:'vista-light-grey-glass',name:'Silver Mist Glass',canvas:['#8FA3B8','#7A90A8'],page:'#08111E',surfaces:[['#B0C2D4','#08111E'],['#9FB3C8','#08111E'],['#C9D6E4','#08111E'],['#BACAD9','#08111E'],['#FFFFFF','#08111E']],accent:'#1E3A5F',accentText:'#FFFFFF',hover:'#152C4A',nav:'#172B44',navText:'#F8FAFC',active:'#0284C7',activeText:'#FFFFFF',btnSec:'#2C4C75',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#08111E',muted:'#233852',border:'#5B7694',ambience:'#38BDF8',ambienceOpacity:.14,radius:14,shadow:'#0F2238',shadowOpacity:.20},
  {id:'vista-dark-grey-glass',name:'Gunmetal Blue Glass',canvas:['#181D24','#0F1318'],page:'#F8FAFC',surfaces:[['#252C36','#F8FAFC'],['#1E242D','#F1F5F9'],['#2F3845','#FFFFFF'],['#161B22','#E2E8F0'],['#3E4A5B','#FFFFFF']],accent:'#60A5FA',accentText:'#061024',hover:'#3B82F6',nav:'#0C1015',navText:'#F8FAFC',active:'#60A5FA',activeText:'#061024',btnSec:'#334155',btnSecText:'#F8FAFC',input:'#192028',inputText:'#F8FAFC',muted:'#B0BEC5',border:'#526378',ambience:'#60A5FA',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.40},
  {id:'vista-slate-grey-glass',name:'Smoked Slate Edge Glass',canvas:['#1D2530','#121820'],page:'#F8FAFC',surfaces:[['#2B3646','#F8FAFC'],['#232C3A','#F1F5F9'],['#364458','#FFFFFF'],['#19202B','#E2E8F0'],['#475870','#FFFFFF']],accent:'#38BDF8',accentText:'#06131E',hover:'#0EA5E9',nav:'#0F151E',navText:'#F8FAFC',active:'#38BDF8',activeText:'#06131E',btnSec:'#334155',btnSecText:'#F8FAFC',input:'#1C2430',inputText:'#F8FAFC',muted:'#B8C7D9',border:'#5A6E87',ambience:'#38BDF8',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.40},
  {id:'vista-liquid-champagne-glass',name:'Champagne Liquid Glass',canvas:['#FBF8F0','#F4E8CB'],page:'#211C15',surfaces:[['#FFFCF5','#211C15'],['#FBF4E5','#211C15'],['#FFFFFF','#211C15'],['#F7EBCF','#211C15'],['#FFFFFF','#211C15']],accent:'#D2AA46',accentText:'#2B2413',hover:'#C49B3D',nav:'#F3E8C8',navText:'#2B2413',active:'#D2AA46',activeText:'#2B2413',btnSec:'#E7CD87',btnSecText:'#2B2413',input:'#FFFFFF',inputText:'#211C15',muted:'#77663F',border:'#DCC578',ambience:'#E6C86F',ambienceOpacity:.10,radius:14,shadow:'#241F18',shadowOpacity:.18},
  {id:'vista-liquid-slate-glass',name:'Slate Liquid Glass',canvas:['#DBE4EE','#C6D5E5'],page:'#0B131D',surfaces:[['#EAF0F6','#0B131D'],['#E3ECF4','#0B131D'],['#F7FAFC','#0B131D'],['#D7E4F0','#0B131D'],['#FFFFFF','#0B131D']],accent:'#2563EB',accentText:'#FFFFFF',hover:'#1D4ED8',nav:'#152232',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',btnSec:'#1E40AF',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#0B131D',muted:'#33475B',border:'#7592B0',ambience:'#6E9FD2',ambienceOpacity:.16,radius:14,shadow:'#0A1420',shadowOpacity:.18},
  {id:'vista-liquid-pearl-glass',name:'Pearl Liquid Glass',canvas:['#F0F3F6','#E1E7ED'],page:'#1A2026',surfaces:[['#F8FAFC','#1A2026'],['#F1F5F8','#1A2026'],['#FFFFFF','#1A2026'],['#E7EDF3','#1A2026'],['#FFFFFF','#1A2026']],accent:'#0F766E',accentText:'#FFFFFF',hover:'#0F5E56',nav:'#222A33',navText:'#F8FAFC',active:'#0F766E',activeText:'#FFFFFF',btnSec:'#115E59',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#1A2026',muted:'#4A5568',border:'#94A3B8',ambience:'#57BEB1',ambienceOpacity:.16,radius:14,shadow:'#11171E',shadowOpacity:.18},
  {id:'vista-liquid-silver-glass',name:'Silver Liquid Glass',canvas:['#E9EBF6','#D9DDF0'],page:'#141724',surfaces:[['#F4F5FB','#141724'],['#E8EAF6','#141724'],['#FAFAFD','#141724'],['#DFE2F3','#141724'],['#FFFFFF','#141724']],accent:'#6259D6',accentText:'#FFFFFF',hover:'#5148C5',nav:'#1E2033',navText:'#F8FAFC',active:'#6259D6',activeText:'#FFFFFF',btnSec:'#5148B4',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#141724',muted:'#3F4359',border:'#8FA0D0',ambience:'#8B83E8',ambienceOpacity:.16,radius:14,shadow:'#151726',shadowOpacity:.18},
  {id:'vista-liquid-crystal-glass',name:'Crystal Liquid Glass',canvas:['#E8F2F8','#DAEAF5'],page:'#101D2B',surfaces:[['#F4F9FD','#101D2B'],['#E9F3FA','#101D2B'],['#FAFCFE','#101D2B'],['#D7E8F5','#101D2B'],['#FFFFFF','#101D2B']],accent:'#0284C7',accentText:'#FFFFFF',hover:'#0369A1',nav:'#13293D',navText:'#F8FAFC',active:'#0284C7',activeText:'#FFFFFF',btnSec:'#0284C7',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#101D2B',muted:'#334E68',border:'#7AAAD4',ambience:'#67C5EA',ambienceOpacity:.16,radius:14,shadow:'#0F2942',shadowOpacity:.18},
];

export const THEME_CATEGORIES: Array<{id:ThemeCategoryId;name:string;masterPresetId:string;presetIds:string[]}> = [
  {id:'executive',name:'Executive Themes',masterPresetId:'white-grey-master',presetIds:['white-grey-master','white-blue-master','black-gold-master']},
  {id:'jewel',name:'Dark Jewel Liquid Glass',masterPresetId:'vista-black-gold',presetIds:['vista-black-gold','vista-black-purple','vista-black-green']},
  {id:'silver-slate',name:'Silver & Slate Glass',masterPresetId:'vista-white-grey-glass',presetIds:['vista-white-grey-glass','vista-light-grey-glass','vista-dark-grey-glass','vista-slate-grey-glass']},
  {id:'soft-crystal',name:'Soft Crystal Liquid Glass',masterPresetId:'vista-liquid-champagne-glass',presetIds:['vista-liquid-champagne-glass','vista-liquid-slate-glass','vista-liquid-pearl-glass','vista-liquid-silver-glass','vista-liquid-crystal-glass']}
];

const REFINED_PRESET_IDS = new Set([
  'white-grey-master','white-blue-master',
  'vista-white-grey-glass','vista-light-grey-glass'
]);
const ALLOWED_PRESET_IDS = new Set(definitions.map(definition => definition.id));



function makeSurface(background: string, textColor: string, d: ThemeDefinition): ThemeSurfaceConfig {
  return { background, textColor:ensureTextContrast(textColor,background), textMode:'manual', ambience:'none', ambienceColor:d.ambience, ambienceOpacity:d.ambienceOpacity,
    borderEnabled:true, borderColor:d.border, borderWidth:1, borderStyle:'solid', radius:d.radius, shadow:2, shadowColor:d.shadow, shadowOpacity:d.shadowOpacity };
}

function mixColor(color:string,target:string,amount:number):string {
  return '#'+[1,3,5].map(index=>Math.round(
    parseInt(color.slice(index,index+2),16)*(1-amount)+parseInt(target.slice(index,index+2),16)*amount
  ).toString(16).padStart(2,'0')).join('');
}

export function normalizeThemeSurfaces(theme:Pick<ThemeConfig,'presetId'|'canvas'|'surfaces'>):ThemeConfig['surfaces'] {
  const canvasColors=theme.canvas.mode==='gradient'?[theme.canvas.color,theme.canvas.gradientTo]:[theme.canvas.color];
  const normalized=theme.surfaces.map((surface,index)=>{
    if(!REFINED_PRESET_IDS.has(theme.presetId) && index<4) return surface;
    const background=distinctSurfaceBackground(surface.background,canvasColors,index===4?1.18:1.12);
    return {...surface,background,textColor:ensureTextContrast(surface.textColor,background)};
  }) as ThemeConfig['surfaces'];
  const containerRefs=[...canvasColors,normalized[0].background,normalized[1].background,normalized[2].background];
  const cardBg=distinctSurfaceBackground(normalized[4].background,containerRefs,1.15);
  normalized[4]={...normalized[4],background:cardBg,textColor:ensureTextContrast(normalized[4].textColor,cardBg)};
  return normalized;
}

function distinctSurfaceBackground(background:string,canvasColors:string[],minimum=1.14):string {
  const references=[...new Set(canvasColors)];
  const score=(candidate:string)=>Math.min(...references.map(reference=>contrastRatio(candidate,reference)));
  if(score(background)>=minimum)return background;
  const isLight=relativeLuminance(background)>=0.45;
  const targets=isLight?['#FFFFFF','#000000']:['#FFFFFF','#000000'];
  const candidates=targets.map(target=>{
    for(let step=1;step<=100;step++){
      const candidate=mixColor(background,target,step/100);
      if(score(candidate)>=minimum)return {color:candidate,amount:step/100};
    }
    return {color:mixColor(background,target,1),amount:10};
  });
  return candidates.sort((a,b)=>a.amount-b.amount)[0].color;
}

export function createThemeSemanticTokens(isDark: boolean, isBlackGoldMaster = false): ThemeSemanticTokens {
  const metrics: ThemeSemanticTokens['metrics'] = isDark ? {
    order:{background:'#173451',foreground:'#DBEAFE',border:'#3B82F6'},
    physical:{background:'#34244D',foreground:'#E9D5FF',border:'#8B5CF6'},
    toProduce:{background:isBlackGoldMaster?'#443719':'#493516',foreground:'#FEF3C7',border:'#D4A72C'},
    produced:{background:'#173D32',foreground:'#D1FAE5',border:'#34D399'},
    total:{background:'#30343B',foreground:'#F3F4F6',border:'#7C8795'},
    billed:{background:'#153D3A',foreground:'#CCFBF1',border:'#2DD4BF'},
  } : {
    order:{background:'#DBEAFE',foreground:'#1E3A8A',border:'#1E3A8A'},
    physical:{background:'#EDE9FE',foreground:'#5B21B6',border:'#5B21B6'},
    toProduce:{background:isBlackGoldMaster?'#FFF5D6':'#FEF3C7',foreground:'#78350F',border:'#78350F'},
    produced:{background:'#DCFCE7',foreground:'#166534',border:'#166534'},
    total:{background:'#E2E8F0',foreground:'#1E293B',border:'#1E293B'},
    billed:{background:'#CCFBF1',foreground:'#115E59',border:'#115E59'},
  };
  return {
    metrics,
    editedOrders:{
      sales:isDark?{background:'#173D3B',foreground:'#D1FAE5',border:'#2DD4BF'}:{background:'#B9DFD7',foreground:'#0E3F3A',border:'#115E59'},
      admin:isDark?{background:'#263858',foreground:'#DBEAFE',border:'#60A5FA'}:{background:'#BCD0EC',foreground:'#122C55',border:'#1E3A8A'},
      normal:{background:isDark?'#292B2D':'#F8FAFC',foreground:isDark?'#F5F5F4':'#1F2937',border:isDark?'#8A8D91':'#1F2937'}
    },
    urgency:{
      safe:{background:'#DCFCE7',foreground:'#166534',border:'#166534'},
      approaching:{background:'#ECFCCB',foreground:'#3F6212',border:'#3F6212'},
      warning:{background:'#FEF3C7',foreground:'#92400E',border:'#78350F'},
      high:{background:'#FFE4E6',foreground:'#9F1239',border:'#9F1239'},
      critical:{background:'#FEE2E2',foreground:'#991B1B',border:'#991B1B'},
      emergency:{background:'#B91C1C',foreground:'#FFFFFF',border:'#FFFFFF'}
    }
  };
}

export function getThemeSemanticTokens(theme: ThemeConfig): ThemeSemanticTokens {
  if (REFINED_PRESET_IDS.has(theme.presetId)) {
    const surfaces=normalizeThemeSurfaces(theme);
    return createThemeSemanticTokens(relativeLuminance(surfaces[0].background)<.18);
  }
  if (theme.semanticTokens) return theme.semanticTokens;
  const dark = relativeLuminance(theme.canvas.color) < .18;
  return createThemeSemanticTokens(dark, theme.presetId === 'black-gold-master');
}

function makePreset(d: ThemeDefinition): ThemeConfig {
  const canvas={mode:'gradient' as const,color:d.canvas[0],gradientTo:d.canvas[1],angle:145,ambience:'soft' as const,ambienceColor:d.ambience,ambienceOpacity:d.ambienceOpacity};
  const rawSurfaces=d.surfaces.map(([background,text])=>makeSurface(background,text,d)) as ThemeConfig['surfaces'];
  const surfaces=normalizeThemeSurfaces({presetId:d.id,canvas,surfaces:rawSurfaces});
  const darkSurfaces=relativeLuminance(surfaces[0].background)<.18;
  const secBg=d.btnSec||surfaces[1].background;
  const secHover=darken(secBg,.08);
  const secText=ensureTextContrast(d.btnSecText||surfaces[1].textColor,secBg);
  const pageText=ensureTextContrast(ensureTextContrast(d.page,canvas.color),canvas.gradientTo);
  return { version:3, presetId:d.id, name:d.name, semanticTokens:createThemeSemanticTokens(darkSurfaces, d.id === 'black-gold-master'), canvas, surfaces, popupSurface:makeSurface(d.nav,d.navText,d), popupSurfaces:[{...surfaces[2]},{...surfaces[3]},{...surfaces[4]}],
    colors:{heading:pageText,body:pageText,pageText,muted:d.muted,link:d.accent,accent:d.accent,
      button:d.accent,buttonText:ensureTextContrast(d.accentText,d.accent),buttonHover:d.hover,
      buttonSecondary:secBg,buttonSecondaryText:secText,buttonSecondaryBorder:d.border,buttonSecondaryHover:secHover,
      buttonMenu:d.active,buttonMenuText:ensureTextContrast(d.activeText,d.active),buttonMenuHover:darken(d.active,.10),buttonSignIn:d.accent,buttonSignInText:ensureTextContrast(d.accentText,d.accent),buttonSignInHover:d.hover,
      buttonLogout:DANGER,buttonLogoutText:WHITE,buttonLogoutHover:DANGER_HOVER,buttonDelete:DANGER,buttonDeleteText:WHITE,buttonDeleteHover:DANGER_HOVER,
      buttonSuccess:SUCCESS,buttonSuccessText:WHITE,buttonSuccessHover:darken(SUCCESS,.12),buttonWarning:WARNING,buttonWarningText:WHITE,buttonWarningHover:darken(WARNING,.10),buttonDanger:DANGER,buttonDangerText:WHITE,buttonDangerHover:DANGER_HOVER,buttonInfo:INFO,buttonInfoText:WHITE,buttonInfoHover:darken(INFO,.12),
      input:d.input,inputText:ensureTextContrast(d.inputText,d.input),inputPlaceholder:d.muted,inputBorder:d.border,inputFocus:d.accent,
      table:surfaces[0].background,tableAlt:surfaces[1].background,tableText:ensureTextContrast(surfaces[0].textColor,surfaces[1].background),
      navigation:d.nav,navigationText:ensureTextContrast(d.navText,d.nav),navigationActive:d.active,navigationActiveText:ensureTextContrast(d.activeText,d.active),overlay:'#101820',overlayText:'#FFFFFF'}, scopeOverrides:{} };
}

export const THEME_PRESETS: ThemeConfig[] = definitions.map(makePreset);
export const DEFAULT_THEME_CONFIG = THEME_PRESETS[0];
const THEME_CATEGORY_BY_PRESET = new Map<string,ThemeCategoryId>(
  THEME_CATEGORIES.flatMap(category=>category.presetIds.map(presetId=>[presetId,category.id] as [string,ThemeCategoryId]))
);
export function getThemeCategoryId(theme:Pick<ThemeConfig,'presetId'|'basePresetId'>):ThemeCategoryId|undefined {
  return THEME_CATEGORY_BY_PRESET.get(theme.basePresetId||theme.presetId);
}
type ThemeColorPath = string;
function colorEntries(theme:ThemeConfig):Array<[ThemeColorPath,string]> {
  const entries:Array<[ThemeColorPath,string]>=[
    ['canvas.color',theme.canvas.color],['canvas.gradientTo',theme.canvas.gradientTo],['canvas.ambienceColor',theme.canvas.ambienceColor],
    ...Object.entries(theme.colors).map(([key,value])=>['colors.'+key,value] as [string,string])
  ];
  theme.surfaces.forEach((surface,index)=>{
    entries.push(['surfaces.'+index+'.background',surface.background],['surfaces.'+index+'.textColor',surface.textColor],
      ['surfaces.'+index+'.ambienceColor',surface.ambienceColor],['surfaces.'+index+'.borderColor',surface.borderColor],['surfaces.'+index+'.shadowColor',surface.shadowColor]);
  });
  const popup=theme.popupSurface;
  entries.push(['popupSurface.background',popup.background],['popupSurface.textColor',popup.textColor],['popupSurface.ambienceColor',popup.ambienceColor],['popupSurface.borderColor',popup.borderColor],['popupSurface.shadowColor',popup.shadowColor]);
  theme.popupSurfaces.forEach((surface,index)=>{
    entries.push(['popupSurfaces.'+index+'.background',surface.background],['popupSurfaces.'+index+'.textColor',surface.textColor],
      ['popupSurfaces.'+index+'.ambienceColor',surface.ambienceColor],['popupSurfaces.'+index+'.borderColor',surface.borderColor],['popupSurfaces.'+index+'.shadowColor',surface.shadowColor]);
  });
  return entries;
}
function hsl(hex:string):[number,number,number] {
  const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let hue=0,saturation=0;const lightness=(max+min)/2;
  if(d){saturation=d/(1-Math.abs(2*lightness-1));if(max===r)hue=60*(((g-b)/d)%6);else if(max===g)hue=60*((b-r)/d+2);else hue=60*((r-g)/d+4);if(hue<0)hue+=360;}
  return [hue,saturation*100,lightness*100];
}
function fromHsl(hue:number,saturation:number,lightness:number):string {
  const h=((hue%360)+360)%360/60,s=Math.max(0,Math.min(100,saturation))/100,l=Math.max(0,Math.min(100,lightness))/100;
  const chroma=(1-Math.abs(2*l-1))*s,x=chroma*(1-Math.abs(h%2-1)),m=l-chroma/2;
  const rgb=h<1?[chroma,x,0]:h<2?[x,chroma,0]:h<3?[0,chroma,x]:h<4?[0,x,chroma]:h<5?[x,0,chroma]:[chroma,0,x];
  return '#'+rgb.map(value=>Math.round((value+m)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
}
function shiftBetween(before:string,after:string):ThemeCategoryColorShift {
  const [bh,bs,bl]=hsl(before),[ah,as,al]=hsl(after);let hue=ah-bh;if(hue>180)hue-=360;if(hue< -180)hue+=360;
  return {hue:bs<1||as<1?0:hue,saturation:as-bs,lightness:al-bl};
}
export function deriveThemeCategoryColorAdjustment(before:ThemeConfig,after:ThemeConfig):ThemeCategoryColorAdjustment {
  const oldColors=new Map(colorEntries(before)),next=new Map(colorEntries(after)),result:ThemeCategoryColorAdjustment={};
  next.forEach((color,path)=>{const previous=oldColors.get(path);if(previous&&previous.toUpperCase()!==color.toUpperCase())result[path]=shiftBetween(previous,color);});
  return result;
}
export function mergeThemeCategoryColorAdjustment(current:ThemeCategoryColorAdjustment|undefined,next:ThemeCategoryColorAdjustment):ThemeCategoryColorAdjustment {
  const merged={...(current||{})};
  Object.entries(next).forEach(([path,shift])=>{
    const previous=merged[path]||{hue:0,saturation:0,lightness:0};let hue=previous.hue+shift.hue;
    if(hue>180)hue-=360;if(hue< -180)hue+=360;
    merged[path]={hue,saturation:Math.max(-100,Math.min(100,previous.saturation+shift.saturation)),lightness:Math.max(-100,Math.min(100,previous.lightness+shift.lightness))};
  });
  return merged;
}
function setThemeColorPath(theme:ThemeConfig,path:string,color:string):ThemeConfig {
  if(path.startsWith('canvas.')){
    const key=path.slice(7) as 'color'|'gradientTo'|'ambienceColor';return {...theme,canvas:{...theme.canvas,[key]:color}};
  }
  if(path.startsWith('colors.')){
    const key=path.slice(7) as keyof ThemeConfig['colors'];return {...theme,colors:{...theme.colors,[key]:color}};
  }
  const match=path.match(/^surfaces\.(\d+)\.(background|textColor|ambienceColor|borderColor|shadowColor)$/);
  if(match){const index=Number(match[1]),key=match[2] as keyof ThemeConfig['surfaces'][number];const surfaces=[...theme.surfaces] as ThemeConfig['surfaces'];surfaces[index]={...surfaces[index],[key]:color};return {...theme,surfaces};}
  const popupBaseMatch=path.match(/^popupSurface\.(background|textColor|ambienceColor|borderColor|shadowColor)$/);
  if(popupBaseMatch){const key=popupBaseMatch[1] as keyof ThemeSurfaceConfig;return {...theme,popupSurface:{...theme.popupSurface,[key]:color}};}
  const popupMatch=path.match(/^popupSurfaces\.(\d+)\.(background|textColor|ambienceColor|borderColor|shadowColor)$/);
  if(popupMatch){const index=Number(popupMatch[1]),key=popupMatch[2] as keyof ThemeSurfaceConfig;const popupSurfaces=[...theme.popupSurfaces] as ThemeConfig['popupSurfaces'];popupSurfaces[index]={...popupSurfaces[index],[key]:color};return {...theme,popupSurfaces};}
  return theme;
}
function ensureCategoryTextContrast(theme:ThemeConfig):ThemeConfig {
  const c={...theme.colors};
  const choose=(color:string,backgrounds:string[])=>{
    if(backgrounds.every(bg=>contrastRatio(color,bg)>=4.5))return color;
    const black=Math.min(...backgrounds.map(bg=>contrastRatio('#000000',bg))),white=Math.min(...backgrounds.map(bg=>contrastRatio('#FFFFFF',bg)));
    return black>=white?'#000000':'#FFFFFF';
  };
  const pageBg=theme.canvas.mode==='gradient'?[theme.canvas.color,theme.canvas.gradientTo]:[theme.canvas.color];
  c.heading=choose(c.heading,pageBg);c.body=choose(c.body,pageBg);c.pageText=choose(c.pageText,pageBg);c.muted=choose(c.muted,pageBg);c.link=choose(c.link,pageBg);
  const pairs:Array<[keyof typeof c,keyof typeof c,keyof typeof c]>=[
    ['buttonText','button','buttonHover'],['buttonSecondaryText','buttonSecondary','buttonSecondaryHover'],['buttonMenuText','buttonMenu','buttonMenuHover'],
    ['buttonSignInText','buttonSignIn','buttonSignInHover'],['buttonLogoutText','buttonLogout','buttonLogoutHover'],['buttonDeleteText','buttonDelete','buttonDeleteHover'],
    ['buttonSuccessText','buttonSuccess','buttonSuccessHover'],['buttonWarningText','buttonWarning','buttonWarningHover'],['buttonDangerText','buttonDanger','buttonDangerHover'],['buttonInfoText','buttonInfo','buttonInfoHover']
  ];
  pairs.forEach(([text,bg,hover])=>{c[text]=choose(c[text],[c[bg],c[hover]]);});
  c.inputText=choose(c.inputText,[c.input]);c.inputPlaceholder=choose(c.inputPlaceholder,[c.input]);c.tableText=choose(c.tableText,[c.table,c.tableAlt]);
  c.navigationText=choose(c.navigationText,[c.navigation]);c.navigationActiveText=choose(c.navigationActiveText,[c.navigationActive]);c.overlayText=choose(c.overlayText,[c.overlay]);
  const surfaces=theme.surfaces.map(surface=>({...surface,textColor:choose(surface.textColor,[surface.background])})) as ThemeConfig['surfaces'];
  const popupSurface={...theme.popupSurface,textColor:choose(theme.popupSurface.textColor,[theme.popupSurface.background])};
  const popupSurfaces=theme.popupSurfaces.map(surface=>({...surface,textColor:choose(surface.textColor,[surface.background])})) as ThemeConfig['popupSurfaces'];
  return {...theme,colors:c,surfaces,popupSurface,popupSurfaces};
}
export function applyThemeCategoryColorAdjustment(theme:ThemeConfig,adjustments=theme.categoryAdjustments):ThemeConfig {
  if(theme.presetId.startsWith('custom-'))return theme;
  const id=getThemeCategoryId(theme),adjustment=id?adjustments?.[id]:undefined;if(!adjustment)return theme;
  let result=theme;
  colorEntries(theme).forEach(([path,color])=>{const shift=adjustment[path];if(shift){const [h,s,l]=hsl(color);result=setThemeColorPath(result,path,fromHsl(h+shift.hue,s+shift.saturation,l+shift.lightness));}});
  return ensureCategoryTextContrast(result);
}

export const THEME_SCOPES: Array<{id:ThemeScopeId;label:string}> = [
  {id:'public',label:'Public Website'},{id:'admin',label:'Admin'},{id:'accounting',label:'Accounting'},
  {id:'salesRep',label:'Sales Rep'},{id:'salesHead',label:'Sales Head'},{id:'customer',label:'Customer'},
  {id:'factory',label:'Factory'},{id:'production',label:'Production'},{id:'storeKeeper',label:'Store Keeper'},{id:'pcbMountingParty',label:'PCB Mounting Party'}
];

export function isHexColor(value: unknown): value is string { return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value); }
export function relativeLuminance(color: string): number {
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
export function contrastRatio(first:string,second:string):number {
  if(!isHexColor(first)||!isHexColor(second))return 1;const [a,b]=[relativeLuminance(first),relativeLuminance(second)].sort((x,y)=>y-x);return(a+.05)/(b+.05);
}
export function readableTextColor(background:string):string {return contrastRatio(background,'#000000')>=contrastRatio(background,'#FFFFFF')?'#000000':'#FFFFFF';}
export function ensureTextContrast(foreground:string,background:string,minimum=4.5):string {
  if(!isHexColor(foreground)||!isHexColor(background)||contrastRatio(foreground,background)>=minimum)return foreground;
  const endpoint=readableTextColor(background);
  let low=0,high=1;
  for(let i=0;i<24;i++){
    const amount=(low+high)/2;
    const mixed='#'+[1,3,5].map(index=>Math.round(parseInt(foreground.slice(index,index+2),16)*(1-amount)+parseInt(endpoint.slice(index,index+2),16)*amount).toString(16).padStart(2,'0')).join('');
    if(contrastRatio(mixed,background)>=minimum)high=amount;else low=amount;
  }
  return '#'+[1,3,5].map(index=>Math.round(parseInt(foreground.slice(index,index+2),16)*(1-high)+parseInt(endpoint.slice(index,index+2),16)*high).toString(16).padStart(2,'0')).join('');
}
export function themeLinkColor(theme:ThemeConfig,background:string):string{return ensureTextContrast(theme.colors.link,background);}
export function surfaceTextColor(surface:ThemeSurfaceConfig):string{return surface.textMode==='manual'?surface.textColor:readableTextColor(surface.background);}

const AMBIENCES:ThemeAmbience[]=['none','soft','glow'];const BORDER_STYLES:ThemeBorderStyle[]=['solid','dashed','dotted'];
const COLOR_KEYS:(keyof ThemeColorConfig)[] = ['heading','body','pageText','muted','link','accent','button','buttonText','buttonHover','buttonSecondary','buttonSecondaryText','buttonSecondaryBorder','buttonSecondaryHover','buttonMenu','buttonMenuText','buttonMenuHover','buttonSignIn','buttonSignInText','buttonSignInHover','buttonLogout','buttonLogoutText','buttonLogoutHover','buttonDelete','buttonDeleteText','buttonDeleteHover','buttonSuccess','buttonSuccessText','buttonSuccessHover','buttonWarning','buttonWarningText','buttonWarningHover','buttonDanger','buttonDangerText','buttonDangerHover','buttonInfo','buttonInfoText','buttonInfoHover','input','inputText','inputPlaceholder','inputBorder','inputFocus','table','tableAlt','tableText','navigation','navigationText','navigationActive','navigationActiveText','overlay','overlayText'];
function validSurface(s:any):boolean{return !!s&&isHexColor(s.background)&&isHexColor(s.textColor)&&['auto','manual'].includes(s.textMode)&&AMBIENCES.includes(s.ambience)&&isHexColor(s.ambienceColor)&&Number.isFinite(s.ambienceOpacity)&&s.ambienceOpacity>=0&&s.ambienceOpacity<=.3&&typeof s.borderEnabled==='boolean'&&isHexColor(s.borderColor)&&Number.isInteger(s.borderWidth)&&s.borderWidth>=0&&s.borderWidth<=8&&BORDER_STYLES.includes(s.borderStyle)&&Number.isInteger(s.radius)&&s.radius>=0&&s.radius<=40&&Number.isInteger(s.shadow)&&s.shadow>=0&&s.shadow<=5&&isHexColor(s.shadowColor)&&Number.isFinite(s.shadowOpacity)&&s.shadowOpacity>=0&&s.shadowOpacity<=.5;}
function contrastPairs(c:ThemeConfig):Array<[string,string]>{
  const x=c.colors;const pageBackgrounds=[c.canvas.color,c.canvas.gradientTo];
  const buttons:Array<[string,string,string,string]>=[[x.button,x.buttonHover,x.buttonText,x.buttonText],[x.buttonSecondary,x.buttonSecondaryHover,x.buttonSecondaryText,x.buttonSecondaryText],[x.buttonMenu,x.buttonMenuHover,x.buttonMenuText,x.buttonMenuText],[x.buttonSignIn,x.buttonSignInHover,x.buttonSignInText,x.buttonSignInText],[x.buttonLogout,x.buttonLogoutHover,x.buttonLogoutText,x.buttonLogoutText],[x.buttonDelete,x.buttonDeleteHover,x.buttonDeleteText,x.buttonDeleteText],[x.buttonSuccess,x.buttonSuccessHover,x.buttonSuccessText,x.buttonSuccessText],[x.buttonWarning,x.buttonWarningHover,x.buttonWarningText,x.buttonWarningText],[x.buttonDanger,x.buttonDangerHover,x.buttonDangerText,x.buttonDangerText],[x.buttonInfo,x.buttonInfoHover,x.buttonInfoText,x.buttonInfoText]];
  return [...pageBackgrounds.flatMap(bg=>[[bg,x.pageText],[bg,x.heading],[bg,x.body],[bg,ensureTextContrast(x.muted,bg)],[bg,themeLinkColor(c,bg)]] as [string,string][]),
    ...buttons.flatMap(([bg,hover,text])=>[[bg,ensureTextContrast(text,bg)],[hover,ensureTextContrast(text,hover)] ] as [string,string][]),
    [x.input,x.inputText],[x.input,ensureTextContrast(x.inputPlaceholder,x.input)],[x.table,ensureTextContrast(x.tableText,x.table)],[x.tableAlt,ensureTextContrast(x.tableText,x.tableAlt)],[x.navigation,x.navigationText],[x.navigationActive,ensureTextContrast(x.navigationActiveText,x.navigationActive)],[x.overlay,x.overlayText],
    ...c.surfaces.flatMap(s=>[[s.background,surfaceTextColor(s)],[s.background,ensureTextContrast(x.muted,s.background)],[s.background,themeLinkColor(c,s.background)]] as [string,string][])];
}
export function hasThemeAaContrast(c:ThemeConfig):boolean{return contrastPairs(c).every(([bg,fg])=>contrastRatio(bg,fg)>=4.5);}

function validSemanticTokens(value:any):boolean {
  if(!value||typeof value!=='object')return false;
  const color=(item:any)=>!!item&&isHexColor(item.background)&&isHexColor(item.foreground)&&isHexColor(item.border)&&contrastRatio(item.background,item.foreground)>=4.5&&contrastRatio(item.background,item.border)>=3;
  const metrics=['order','physical','toProduce','produced','total','billed'];
  const urgency=['safe','approaching','warning','high','critical','emergency'];
  return metrics.every(key=>color(value.metrics?.[key]))&&color(value.editedOrders?.sales)&&color(value.editedOrders?.admin)&&color(value.editedOrders?.normal)&&urgency.every(key=>color(value.urgency?.[key]));
}
function validTheme(value:any, checkScopes=true):value is ThemeConfig {
  if(!value||typeof value!=='object'||value.version!==3||typeof value.presetId!=='string'||value.presetId.length>80||typeof value.name!=='string'||!value.name.trim()||value.name.length>80)return false;
  if(!value.canvas||!['solid','gradient'].includes(value.canvas.mode)||!isHexColor(value.canvas.color)||!isHexColor(value.canvas.gradientTo)||!Number.isInteger(value.canvas.angle)||value.canvas.angle<0||value.canvas.angle>360||!AMBIENCES.includes(value.canvas.ambience)||!isHexColor(value.canvas.ambienceColor)||!Number.isFinite(value.canvas.ambienceOpacity)||value.canvas.ambienceOpacity<0||value.canvas.ambienceOpacity>.3)return false;
  if(!Array.isArray(value.surfaces)||value.surfaces.length!==5||!value.surfaces.every(validSurface)||!validSurface(value.popupSurface)||!Array.isArray(value.popupSurfaces)||value.popupSurfaces.length!==3||!value.popupSurfaces.every(validSurface)||!value.colors||!COLOR_KEYS.every(k=>isHexColor(value.colors[k])))return false;
  if(!value.scopeOverrides||typeof value.scopeOverrides!=='object'||!hasThemeAaContrast(value))return false;
  if(value.semanticTokens&&!validSemanticTokens(value.semanticTokens))return false;
  if(checkScopes)for(const override of Object.values(value.scopeOverrides) as ThemeScopeOverride[]){if(!override||typeof override.inherit!=='boolean')return false;if(override.inherit)continue;const resolved=applyThemeOverride(value,override);if(!hasThemeAaContrast(resolved))return false;}
  return true;
}
export function isValidThemeConfig(value:unknown):value is ThemeConfig{return validTheme(value);}

export function applyThemeOverride(base:ThemeConfig,override?:ThemeScopeOverride):ThemeConfig {
  if(!override||override.inherit)return base;
  const preset=override.presetId ? (THEME_PRESETS.find(item=>item.presetId===override.presetId) || base.presetLibrary?.[override.presetId]) : undefined;
  const source=preset ? {...base,...preset} : base;
  const surfaces=source.surfaces.map((surface,index)=>({...surface,...(override.surfaces?.[index]||{})})) as ThemeConfig['surfaces'];
  return {...source,canvas:{...source.canvas,...override.canvas},surfaces,colors:{...source.colors,...override.colors},scopeOverrides:base.scopeOverrides,presetLibrary:base.presetLibrary};
}
export function resolveThemeScope(theme:ThemeConfig,scope?:ThemeScopeId,presetId?:string):ThemeConfig {
  if(!scope)return theme;
  const override={...(theme.scopeOverrides[scope]||{inherit:false}),...(presetId?{inherit:false,presetId}:{})};
  return applyThemeOverride(theme,override);
}

function upgradeLegacy(value:any):ThemeConfig {
  const base=DEFAULT_THEME_CONFIG;
  if(value?.presetId&&!ALLOWED_PRESET_IDS.has(value.presetId))return base;
  if(value?.version===3){
    const fallbackSurfaces=Array.isArray(value.surfaces)&&value.surfaces.length===5?value.surfaces:base.surfaces;
    return {...value,popupSurface:validSurface(value.popupSurface)?value.popupSurface:fallbackSurfaces[1],popupSurfaces:Array.isArray(value.popupSurfaces)&&value.popupSurfaces.length===3?value.popupSurfaces:[fallbackSurfaces[2],fallbackSurfaces[3],fallbackSurfaces[4]]};
  }
  if(!value||typeof value!=='object'||![1,2].includes(value.version))return base;
  const colors={...base.colors,...value.colors};
  colors.pageText=colors.body||colors.heading||base.colors.pageText;
  colors.buttonHover=colors.buttonHover||colors.button||base.colors.buttonHover;
  colors.buttonSecondary=colors.buttonSecondary||base.colors.buttonSecondary;colors.buttonSecondaryText=colors.buttonSecondaryText||base.colors.buttonSecondaryText;colors.buttonSecondaryBorder=colors.buttonSecondaryBorder||base.colors.buttonSecondaryBorder;colors.buttonSecondaryHover=colors.buttonSecondaryHover||base.colors.buttonSecondaryHover;
  colors.buttonMenu=colors.buttonMenu||colors.navigationActive||base.colors.buttonMenu;colors.buttonMenuText=colors.buttonMenuText||colors.navigationActiveText||base.colors.buttonMenuText;colors.buttonMenuHover=colors.buttonMenuHover||base.colors.buttonMenuHover;
  colors.buttonSignIn=colors.buttonSignIn||colors.button||base.colors.buttonSignIn;colors.buttonSignInText=colors.buttonSignInText||colors.buttonText||base.colors.buttonSignInText;colors.buttonSignInHover=colors.buttonSignInHover||colors.buttonHover||base.colors.buttonSignInHover;
  colors.buttonLogout=colors.buttonLogout||DANGER;colors.buttonLogoutText=colors.buttonLogoutText||WHITE;colors.buttonLogoutHover=colors.buttonLogoutHover||DANGER_HOVER;colors.buttonDelete=colors.buttonDelete||DANGER;colors.buttonDeleteText=colors.buttonDeleteText||WHITE;colors.buttonDeleteHover=colors.buttonDeleteHover||DANGER_HOVER;
  colors.buttonSuccess=colors.buttonSuccess||SUCCESS;colors.buttonSuccessText=colors.buttonSuccessText||WHITE;colors.buttonSuccessHover=colors.buttonSuccessHover||darken(SUCCESS);colors.buttonWarning=colors.buttonWarning||WARNING;colors.buttonWarningText=colors.buttonWarningText||WHITE;colors.buttonWarningHover=colors.buttonWarningHover||darken(WARNING);colors.buttonDanger=colors.buttonDanger||DANGER;colors.buttonDangerText=colors.buttonDangerText||WHITE;colors.buttonDangerHover=colors.buttonDangerHover||DANGER_HOVER;colors.buttonInfo=colors.buttonInfo||INFO;colors.buttonInfoText=colors.buttonInfoText||WHITE;colors.buttonInfoHover=colors.buttonInfoHover||darken(INFO);
  colors.inputPlaceholder=colors.inputPlaceholder||colors.muted||base.colors.inputPlaceholder;colors.inputFocus=colors.inputFocus||colors.accent||base.colors.inputFocus;
  const canvas={...base.canvas,...value.canvas,ambienceColor:value.canvas?.ambienceColor||colors.accent,ambienceOpacity:value.canvas?.ambienceOpacity??.06};
  const surfaces=(Array.isArray(value.surfaces)?value.surfaces:base.surfaces).map((s:any,i:number)=>({...base.surfaces[i],...s,ambienceColor:s.ambienceColor||colors.accent,ambienceOpacity:s.ambienceOpacity??.04,shadowColor:s.shadowColor||'#0F172A',shadowOpacity:s.shadowOpacity??.10})) as ThemeConfig['surfaces'];
  return {...base,...value,version:3,canvas,surfaces,popupSurfaces:(Array.isArray(value.popupSurfaces)?value.popupSurfaces:[surfaces[2],surfaces[3],surfaces[4]]).map((s:any,i:number)=>({...surfaces[i+2],...s,ambienceColor:s?.ambienceColor||colors.accent,ambienceOpacity:s?.ambienceOpacity??.04,shadowColor:s?.shadowColor||'#0F172A',shadowOpacity:s?.shadowOpacity??.10})) as ThemeConfig['popupSurfaces'],colors,scopeOverrides:{}};
}
export function normalizeThemeConfig(value:unknown):ThemeConfig {
  const source=value as any;
  const approvedIds=['white-blue-master','vista-black-gold'];
  if(source?.version===3&&approvedIds.includes(source.presetId)){
    const approvedPreset=THEME_PRESETS.find(preset=>preset.presetId===source.presetId)!;
    return {
      ...approvedPreset,
      presetLibrary:source.presetLibrary&&typeof source.presetLibrary==='object'?source.presetLibrary:{},
      scopeOverrides:source.scopeOverrides&&typeof source.scopeOverrides==='object'?source.scopeOverrides:{},
      categoryAdjustments:source.categoryAdjustments&&typeof source.categoryAdjustments==='object'?source.categoryAdjustments:{}
    };
  }
  const upgraded=upgradeLegacy(source);
  const normalized=isValidThemeConfig(upgraded)?upgraded:DEFAULT_THEME_CONFIG;
  if(approvedIds.includes(normalized.presetId)){
    const approvedPreset=THEME_PRESETS.find(preset=>preset.presetId===normalized.presetId)!;
    return {
      ...approvedPreset,
      presetLibrary:normalized.presetLibrary||{},
      scopeOverrides:normalized.scopeOverrides||{},
      categoryAdjustments:normalized.categoryAdjustments||{}
    };
  }
  return normalized;
}
