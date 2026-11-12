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

export interface ThemeConfig {
  version: 3; presetId: string; basePresetId?: string; name: string;
  canvas: ThemeCanvasConfig;
  surfaces: [ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig, ThemeSurfaceConfig];
  colors: ThemeColorConfig;
  scopeOverrides: Partial<Record<ThemeScopeId, ThemeScopeOverride>>;
  semanticTokens?: ThemeSemanticTokens;
  presetLibrary?: Record<string, ThemePresetSnapshot>;
}

export type ThemePresetSnapshot = Pick<ThemeConfig, 'presetId' | 'name' | 'canvas' | 'surfaces' | 'colors' | 'semanticTokens'>;

type ThemeDefinition = {
  id: string; name: string; canvas: [string, string]; page: string;
  surfaces: [[string,string],[string,string],[string,string],[string,string],[string,string]];
  accent: string; accentText: string; hover: string; nav: string; navText: string;
  active: string; activeText: string; input: string; inputText: string; muted: string; border: string;
  ambience: string; ambienceOpacity: number; radius: number; shadow: string; shadowOpacity: number;
};

const DANGER = '#B42318';
const DANGER_HOVER = '#8F1D16';
const SUCCESS = '#16794B';
const WARNING = '#A15C00';
const INFO = '#146C94';
const WHITE = '#FFFFFF';

function darken(color:string,amount=.12):string{return '#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*(1-amount)).toString(16).padStart(2,'0')).join('');}

const definitions: ThemeDefinition[] = [
  {id:'hoc-graphite-classic',name:'HOC Graphite Classic',canvas:['#68717A','#5C6670'],page:'#F8FAFC',surfaces:[['#E2E8F0','#0F172A'],['#D5DEE8','#0F172A'],['#EEF2F6','#0F172A'],['#C8D3DF','#0F172A'],['#FFFFFF','#0F172A']],accent:'#D99112',accentText:'#211A0B',hover:'#B8750B',nav:'#0B1220',navText:'#F8FAFC',active:'#D99112',activeText:'#211A0B',input:'#FFFFFF',inputText:'#0F172A',muted:'#CBD5E1',border:'#CBD5E1',ambience:'#F59E0B',ambienceOpacity:.08,radius:14,shadow:'#0F172A',shadowOpacity:.14},
  {id:'pearl-grey',name:'Pearl Grey',canvas:['#DCE2E9','#CFD7E0'],page:'#1F2937',surfaces:[['#E5EAF0','#1F2937'],['#DAE1E9','#1F2937'],['#EFF3F7','#1F2937'],['#CED7E1','#1F2937'],['#FFFFFF','#1F2937']],accent:'#526477',accentText:'#FFFFFF',hover:'#3E4D5D',nav:'#202B38',navText:'#F8FAFC',active:'#DDE4EB',activeText:'#1F2937',input:'#FFFFFF',inputText:'#1F2937',muted:'#475569',border:'#B8C2CC',ambience:'#526477',ambienceOpacity:.06,radius:12,shadow:'#1F2937',shadowOpacity:.12},
  {id:'cool-silver',name:'Cool Silver',canvas:['#D6E0EA','#C7D3DF'],page:'#1E293B',surfaces:[['#E2EAF2','#1E293B'],['#D6E1EC','#1E293B'],['#EDF2F7','#1E293B'],['#C9D6E3','#1E293B'],['#FFFFFF','#1E293B']],accent:'#46657F',accentText:'#FFFFFF',hover:'#344E64',nav:'#1E293B',navText:'#F8FAFC',active:'#BFDBFE',activeText:'#1E3A5F',input:'#FFFFFF',inputText:'#1E293B',muted:'#475569',border:'#B5C4D1',ambience:'#46657F',ambienceOpacity:.06,radius:12,shadow:'#1E293B',shadowOpacity:.12},
  {id:'steel-graphite',name:'Steel Graphite',canvas:['#262C33','#1C2127'],page:'#F8FAFC',surfaces:[['#353E47','#FFFFFF'],['#2D353D','#F8FAFC'],['#3E4852','#FFFFFF'],['#252C33','#F8FAFC'],['#4E5A66','#FFFFFF']],accent:'#D7A84A',accentText:'#1E2329',hover:'#B9892F',nav:'#181E24',navText:'#F8FAFC',active:'#D7A84A',activeText:'#1E2329',input:'#262D34',inputText:'#FFFFFF',muted:'#CBD5E1',border:'#697581',ambience:'#D7A84A',ambienceOpacity:.08,radius:12,shadow:'#000000',shadowOpacity:.28},
  {id:'black-titanium',name:'Black Titanium',canvas:['#121518','#0B0D0F'],page:'#F8FAFC',surfaces:[['#20252B','#F8FAFC'],['#191D22','#F8FAFC'],['#282E35','#FFFFFF'],['#14181C','#F1F5F9'],['#363E47','#FFFFFF']],accent:'#D5A64A',accentText:'#1A1A1A',hover:'#B9882F',nav:'#080A0D',navText:'#F8FAFC',active:'#D5A64A',activeText:'#1A1A1A',input:'#191D22',inputText:'#F8FAFC',muted:'#AAB4C0',border:'#4A525B',ambience:'#D5A64A',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.35},
  {id:'hoc-amber-charcoal',name:'HOC Amber & Charcoal',canvas:['#DCE0E5','#CDD2D9'],page:'#252B33',surfaces:[['#E6E9ED','#252B33'],['#DBE0E6','#252B33'],['#F0F2F5','#252B33'],['#CFD5DC','#252B33'],['#FFFFFF','#252B33']],accent:'#B8750B',accentText:'#FFFFFF',hover:'#925B08',nav:'#172033',navText:'#F8FAFC',active:'#B8750B',activeText:'#FFFFFF',input:'#FFFFFF',inputText:'#252B33',muted:'#4B5563',border:'#C0C6CE',ambience:'#B8750B',ambienceOpacity:.07,radius:12,shadow:'#172033',shadowOpacity:.12},
  {id:'executive-navy-brass',name:'Executive Navy & Brass',canvas:['#D5E0EA','#C5D3E0'],page:'#1C2A38',surfaces:[['#E2EAF2','#1C2A38'],['#D6E2EC','#1C2A38'],['#EDF2F7','#1C2A38'],['#C9D7E4','#1C2A38'],['#FFFFFF','#1C2A38']],accent:'#9B711F',accentText:'#FFFFFF',hover:'#785716',nav:'#142638',navText:'#F8FAFC',active:'#C9A95E',activeText:'#211B0E',input:'#FFFFFF',inputText:'#1C2A38',muted:'#4A5B6C',border:'#B6C5D3',ambience:'#9B711F',ambienceOpacity:.07,radius:12,shadow:'#142638',shadowOpacity:.12},
  {id:'lacto-copper-graphite',name:'Lacto Copper & Graphite',canvas:['#E2D6CE','#D4C5BB'],page:'#302821',surfaces:[['#ECE2DC','#302821'],['#E3D6CE','#302821'],['#F4EDE9','#302821'],['#D7C7BD','#302821'],['#FFFFFF','#302821']],accent:'#96583C',accentText:'#FFFFFF',hover:'#77432D',nav:'#2B2521',navText:'#FAF7F4',active:'#C28D6B',activeText:'#281B13',input:'#FFFFFF',inputText:'#302821',muted:'#5C4F47',border:'#C7B4A7',ambience:'#96583C',ambienceOpacity:.07,radius:12,shadow:'#2B2521',shadowOpacity:.12},
  {id:'corporate-blue',name:'Corporate Blue',canvas:['#D4E2EE','#C3D5E5'],page:'#1B2E40',surfaces:[['#E1ECF5','#1B2E40'],['#D5E4F0','#1B2E40'],['#EDF3F8','#1B2E40'],['#C7D9E8','#1B2E40'],['#FFFFFF','#1B2E40']],accent:'#245B86',accentText:'#FFFFFF',hover:'#1B4567',nav:'#18324A',navText:'#F8FAFC',active:'#BFD3E2',activeText:'#18324A',input:'#FFFFFF',inputText:'#1B2E40',muted:'#485E73',border:'#B5C7D8',ambience:'#245B86',ambienceOpacity:.06,radius:12,shadow:'#18324A',shadowOpacity:.12},
  {id:'slate-blue',name:'Slate Blue',canvas:['#D5DFE7','#C5D1DC'],page:'#253545',surfaces:[['#E2E9EF','#253545'],['#D7E1E9','#253545'],['#EDF2F6','#253545'],['#CAD6E0','#253545'],['#FFFFFF','#253545']],accent:'#48677D',accentText:'#FFFFFF',hover:'#354F61',nav:'#253545',navText:'#F8FAFC',active:'#BCCDD8',activeText:'#1D303E',input:'#FFFFFF',inputText:'#253545',muted:'#4C6070',border:'#B5C3CE',ambience:'#48677D',ambienceOpacity:.06,radius:12,shadow:'#253545',shadowOpacity:.12},
  {id:'midnight-navy',name:'Midnight Navy',canvas:['#0E1724','#080E17'],page:'#F8FAFC',surfaces:[['#18273A','#F8FAFC'],['#132030','#F8FAFC'],['#20324A','#F8FAFC'],['#0F1A28','#FFFFFF'],['#2C4463','#FFFFFF']],accent:'#6E9FC4',accentText:'#102033',hover:'#5485AA',nav:'#070E18',navText:'#F8FAFC',active:'#6E9FC4',activeText:'#102033',input:'#132030',inputText:'#F8FAFC',muted:'#B7C8D8',border:'#415A76',ambience:'#6E9FC4',ambienceOpacity:.08,radius:12,shadow:'#000000',shadowOpacity:.30},
  {id:'emerald-executive',name:'Emerald Executive',canvas:['#D5E5DC','#C4D8CD'],page:'#21372B',surfaces:[['#E2EFE7','#21372B'],['#D7E7DD','#21372B'],['#EEF6F1','#21372B'],['#C9DDD1','#21372B'],['#FFFFFF','#21372B']],accent:'#286B4E',accentText:'#FFFFFF',hover:'#1E523B',nav:'#17382B',navText:'#F8FAF8',active:'#BFD9C9',activeText:'#17382B',input:'#FFFFFF',inputText:'#21372B',muted:'#495E52',border:'#B4C9BC',ambience:'#286B4E',ambienceOpacity:.06,radius:12,shadow:'#17382B',shadowOpacity:.12},
  {id:'forest-green',name:'Forest Green',canvas:['#D2E2D6','#C1D5C6'],page:'#1F3328',surfaces:[['#E0ECE3','#1F3328'],['#D4E4D8','#1F3328'],['#ECF4EE','#1F3328'],['#C6DACB','#1F3328'],['#FFFFFF','#1F3328']],accent:'#356B45',accentText:'#FFFFFF',hover:'#285236',nav:'#183225',navText:'#F8FAF8',active:'#C3D8C8',activeText:'#183225',input:'#FFFFFF',inputText:'#1F3328',muted:'#485B4E',border:'#B0C4B5',ambience:'#356B45',ambienceOpacity:.06,radius:12,shadow:'#183225',shadowOpacity:.12},
  {id:'teal-industrial',name:'Teal Industrial',canvas:['#D2E5E3','#C0D8D5'],page:'#203735',surfaces:[['#E0EFED','#203735'],['#D4E7E4','#203735'],['#ECF6F5','#203735'],['#C6DDD9','#203735'],['#FFFFFF','#203735']],accent:'#28736E',accentText:'#FFFFFF',hover:'#1D5B57',nav:'#183432',navText:'#F8FBFA',active:'#BCD8D5',activeText:'#183432',input:'#FFFFFF',inputText:'#203735',muted:'#485F5C',border:'#B0C7C4',ambience:'#28736E',ambienceOpacity:.06,radius:12,shadow:'#183432',shadowOpacity:.12},
  {id:'sandstone-brass',name:'Sandstone & Brass',canvas:['#E3DACB','#D5C9B6'],page:'#342D23',surfaces:[['#EDE6DA','#342D23'],['#E4DACA','#342D23'],['#F5F0E8','#342D23'],['#D8CCB8','#342D23'],['#FFFFFF','#342D23']],accent:'#8A6729',accentText:'#FFFFFF',hover:'#6C501F',nav:'#352E24',navText:'#FCFAF6',active:'#C5A66A',activeText:'#2E2517',input:'#FFFFFF',inputText:'#342D23',muted:'#5B5245',border:'#C6B8A2',ambience:'#8A6729',ambienceOpacity:.06,radius:12,shadow:'#352E24',shadowOpacity:.12},
  {id:'ivory-champagne',name:'Ivory & Champagne',canvas:['#E6DEC9','#D8CEB8'],page:'#302A22',surfaces:[['#EFE8D8','#302A22'],['#E6DEC9','#302A22'],['#F7F3E8','#302A22'],['#DBD1BC','#302A22'],['#FFFFFF','#302A22']],accent:'#9A742F',accentText:'#FFFFFF',hover:'#795B25',nav:'#372F25',navText:'#FCFAF6',active:'#CBB47E',activeText:'#2B241B',input:'#FFFFFF',inputText:'#302A22',muted:'#5D5448',border:'#C8BA9E',ambience:'#9A742F',ambienceOpacity:.06,radius:12,shadow:'#372F25',shadowOpacity:.12},
  {id:'cobalt-executive',name:'Cobalt Executive',canvas:['#D4E2F0','#C2D4E6'],page:'#1A2C42',surfaces:[['#E1ECF7','#1A2C42'],['#D5E4F2','#1A2C42'],['#EDF3FA','#1A2C42'],['#C7D8EA','#1A2C42'],['#FFFFFF','#1A2C42']],accent:'#174F83',accentText:'#FFFFFF',hover:'#123D65',nav:'#102A45',navText:'#F8FAFC',active:'#BDD1E2',activeText:'#102A45',input:'#FFFFFF',inputText:'#1A2C42',muted:'#475B70',border:'#B4C5D6',ambience:'#174F83',ambienceOpacity:.06,radius:12,shadow:'#102A45',shadowOpacity:.12},
  {id:'burgundy-executive',name:'Burgundy Executive',canvas:['#E4D5D9','#D6C3C8'],page:'#382A2F',surfaces:[['#EFE4E7','#382A2F'],['#E6D7DC','#382A2F'],['#F7F0F2','#382A2F'],['#DAC8CE','#382A2F'],['#FFFFFF','#382A2F']],accent:'#76394A',accentText:'#FFFFFF',hover:'#5E2D3B',nav:'#35232A',navText:'#FCF8F9',active:'#D9BCC4',activeText:'#35232A',input:'#FFFFFF',inputText:'#382A2F',muted:'#5E4B53',border:'#C7B3B9',ambience:'#76394A',ambienceOpacity:.06,radius:12,shadow:'#35232A',shadowOpacity:.12},
  {id:'steel-blue-copper',name:'Steel Blue & Copper',canvas:['#D4E0E5','#C3D2D8'],page:'#23333C',surfaces:[['#E1EAEE','#23333C'],['#D6E2E7','#23333C'],['#EDF3F5','#23333C'],['#C8D6DC','#23333C'],['#FFFFFF','#23333C']],accent:'#8B5B42',accentText:'#FFFFFF',hover:'#704631',nav:'#203540',navText:'#F8FAFB',active:'#C9D9DE',activeText:'#203540',input:'#FFFFFF',inputText:'#23333C',muted:'#495B63',border:'#B4C3C9',ambience:'#8B5B42',ambienceOpacity:.06,radius:12,shadow:'#203540',shadowOpacity:.12},
  {id:'black-gold-executive',name:'Black & Gold Executive',canvas:['#181A1C','#101112'],page:'#F5F5F4',surfaces:[['#26282A','#F5F5F4'],['#1F2123','#F5F5F4'],['#2E3033','#FFFFFF'],['#191B1D','#F5F5F4'],['#3B3E42','#FFFFFF']],accent:'#C6A45A',accentText:'#211B0D',hover:'#A98943',nav:'#0B0C0D',navText:'#F5F5F4',active:'#C6A45A',activeText:'#211B0D',input:'#222426',inputText:'#F5F5F4',muted:'#B8B8B5',border:'#494B4D',ambience:'#C6A45A',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.30},
  {id:'black-gold-master',name:'Black Gold Master',canvas:['#171614','#10100F'],page:'#F4F1E8',surfaces:[['#252320','#F4F1E8'],['#1F1E1B','#F4F1E8'],['#2C2A26','#F8F5EC'],['#191816','#F0EDE4'],['#3A362F','#F8F5EC']],accent:'#C6A45A',accentText:'#17140C',hover:'#A98943',nav:'#0C0C0B',navText:'#F4F1E8',active:'#C6A45A',activeText:'#17140C',input:'#1F1E1B',inputText:'#F4F1E8',muted:'#B9B5AA',border:'#4A463B',ambience:'#C6A45A',ambienceOpacity:.045,radius:12,shadow:'#000000',shadowOpacity:.27},
  {id:'vista-black-gold',name:'Black Sapphire (Vista)',canvas:['#14202B','#090F16'],page:'#F3F7FB',surfaces:[['#202E3B','#F3F7FB'],['#182633','#EEF4F9'],['#293B4B','#F6F9FC'],['#111D28','#EDF3F8'],['#364C5F','#F8FAFC']],accent:'#246FA5',accentText:'#FFFFFF',hover:'#1B567F',nav:'#0B1520',navText:'#F3F7FB',active:'#246FA5',activeText:'#FFFFFF',input:'#182633',inputText:'#F3F7FB',muted:'#AFC0CE',border:'#42596C',ambience:'#4A9BD0',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-white',name:'Classic White (Vista)',canvas:['#E4EBF1','#D4DEE7'],page:'#24313E',surfaces:[['#E8EEF3','#24313E'],['#DCE5ED','#263442'],['#EFF4F8','#24313E'],['#CFD9E3','#24313E'],['#FFFFFF','#24313E']],accent:'#536E85',accentText:'#FFFFFF',hover:'#405A72',nav:'#263847',navText:'#F7FAFC',active:'#D7E2EA',activeText:'#253543',input:'#FFFFFF',inputText:'#24313E',muted:'#566877',border:'#BCC9D4',ambience:'#6F91AC',ambienceOpacity:.07,radius:12,shadow:'#24313E',shadowOpacity:.12},
  {id:'vista-white-blue',name:'Aero Blue (Vista)',canvas:['#DCEDF9','#C5DCF0'],page:'#1B3650',surfaces:[['#E4F1FB','#1B3650'],['#D7E8F7','#1B3650'],['#EFF6FC','#1B3650'],['#C8DEF0','#1B3650'],['#FFFFFF','#1B3650']],accent:'#2E73A8',accentText:'#FFFFFF',hover:'#245D8A',nav:'#17344B',navText:'#F7FBFF',active:'#B7D8F1',activeText:'#17344B',input:'#FFFFFF',inputText:'#1B3650',muted:'#4B657C',border:'#B2C7DC',ambience:'#4D94C7',ambienceOpacity:.075,radius:12,shadow:'#193A56',shadowOpacity:.12},
  {id:'vista-white-purple',name:'Amethyst White (Vista)',canvas:['#EAE2F5','#DACEEB'],page:'#362B47',surfaces:[['#EDE6F6','#362B47'],['#E3DAF0','#362B47'],['#F5F0FA','#362B47'],['#D6CBE6','#362B47'],['#FFFFFF','#362B47']],accent:'#68488E',accentText:'#FFFFFF',hover:'#4E3676',nav:'#332743',navText:'#FCFAFF',active:'#D6C3EA',activeText:'#30223D',input:'#FFFFFF',inputText:'#362B47',muted:'#615370',border:'#C8B9D8',ambience:'#9271B6',ambienceOpacity:.065,radius:12,shadow:'#332743',shadowOpacity:.12},
  {id:'vista-silver-aero',name:'Silver Aero (Vista)',canvas:['#DEE7EE','#CAD7E1'],page:'#25343F',surfaces:[['#E5EDF3','#25343F'],['#DAE4EC','#25343F'],['#EFF4F8','#25343F'],['#CCD8E2','#25343F'],['#FFFFFF','#25343F']],accent:'#28748A',accentText:'#FFFFFF',hover:'#205C70',nav:'#1F3743',navText:'#F7FBFD',active:'#C2DCE2',activeText:'#1D3741',input:'#FFFFFF',inputText:'#25343F',muted:'#50636F',border:'#B8C7D1',ambience:'#4B8799',ambienceOpacity:.065,radius:12,shadow:'#1F3743',shadowOpacity:.12},
  {id:'vista-black-purple',name:'Black Amethyst (Vista)',canvas:['#1A1622','#0D0B12'],page:'#F7F3FC',surfaces:[['#2A2435','#F7F3FC'],['#211B2C','#F3EFF8'],['#332B40','#FBF9FD'],['#17131E','#F0ECF5'],['#403650','#FCFAFE']],accent:'#7353A5',accentText:'#FFFFFF',hover:'#583D83',nav:'#110E17',navText:'#F7F3FC',active:'#7353A5',activeText:'#FFFFFF',input:'#211B2C',inputText:'#F7F3FC',muted:'#BDB2CC',border:'#51465F',ambience:'#9A78C2',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-green',name:'Black Emerald (Vista)',canvas:['#142019','#090F0B'],page:'#F2F8F4',surfaces:[['#202D24','#F2F8F4'],['#18251C','#EFF6F0'],['#29392D','#F7FBF8'],['#111B14','#ECF3EE'],['#364B3C','#FAFCFA']],accent:'#267C5B',accentText:'#FFFFFF',hover:'#1D6247',nav:'#0B150E',navText:'#F2F8F4',active:'#267C5B',activeText:'#FFFFFF',input:'#18251C',inputText:'#F2F8F4',muted:'#AEC1B3',border:'#42594A',ambience:'#4F9B72',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-glass',name:'Black Glass (Vista)',canvas:['#06080C','#010204'],page:'#F8FAFC',surfaces:[['#121720','#F8FAFC'],['#0B0F16','#F1F5F9'],['#19212D','#FFFFFF'],['#080B10','#E2E8F0'],['#253042','#FFFFFF']],accent:'#38BDF8',accentText:'#06131E',hover:'#0EA5E9',nav:'#040609',navText:'#F8FAFC',active:'#38BDF8',activeText:'#06131E',input:'#0C1118',inputText:'#F8FAFC',muted:'#94A3B8',border:'#3B4A5E',ambience:'#38BDF8',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-gold-glass',name:'Black Gold Glass (Vista)',canvas:['#090806','#030201'],page:'#FAF8F5',surfaces:[['#181510','#FAF8F5'],['#110E0B','#F5F2EB'],['#221D16','#FFFFFF'],['#0C0A07','#EDE8DF'],['#322B1F','#FFFFFF']],accent:'#EAB308',accentText:'#171103',hover:'#CA8A04',nav:'#060503',navText:'#FAF8F5',active:'#EAB308',activeText:'#171103',input:'#120F0B',inputText:'#FAF8F5',muted:'#B8B0A0',border:'#574B35',ambience:'#F59E0B',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-blue-glass',name:'Black Blue Glass (Vista)',canvas:['#050914','#02040A'],page:'#F8FAFC',surfaces:[['#101829','#F8FAFC'],['#0A101D','#F1F5F9'],['#172238','#FFFFFF'],['#070C16','#E2E8F0'],['#233352','#FFFFFF']],accent:'#60A5FA',accentText:'#061024',hover:'#3B82F6',nav:'#03060E',navText:'#F8FAFC',active:'#60A5FA',activeText:'#061024',input:'#0B1220',inputText:'#F8FAFC',muted:'#94A3B8',border:'#364B70',ambience:'#3B82F6',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-emerald-glass',name:'Black Emerald Glass (Vista)',canvas:['#040B08','#010503'],page:'#F2FBF7',surfaces:[['#0E1D16','#F2FBF7'],['#09140F','#E6F7EF'],['#15281F','#FFFFFF'],['#060E0A','#DCF2E8'],['#203C2F','#FFFFFF']],accent:'#34D399',accentText:'#041A11',hover:'#10B981',nav:'#030806',navText:'#F2FBF7',active:'#34D399',activeText:'#041A11',input:'#0A1510',inputText:'#F2FBF7',muted:'#94B8A8',border:'#2E5945',ambience:'#10B981',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-amethyst-glass',name:'Black Amethyst Glass (Vista)',canvas:['#090612','#030208'],page:'#FAF5FF',surfaces:[['#181129','#FAF5FF'],['#100B1D','#F3E8FF'],['#221838','#FFFFFF'],['#0B0714','#E9D5FF'],['#322452','#FFFFFF']],accent:'#C084FC',accentText:'#160726',hover:'#A855F7',nav:'#05030B',navText:'#FAF5FF',active:'#C084FC',activeText:'#160726',input:'#110C1F',inputText:'#FAF5FF',muted:'#B5A4CC',border:'#4E3875',ambience:'#A855F7',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-white-blue-glass',name:'White Blue Glass (Vista)',canvas:['#DCEBFA','#C4DDF5'],page:'#0F2942',surfaces:[['#E5F0FC','#0F2942'],['#D7E8F8','#0F2942'],['#EEF5FD','#0F2942'],['#C9DFF4','#0F2942'],['#FFFFFF','#0F2942']],accent:'#1D5B96',accentText:'#FFFFFF',hover:'#154675',nav:'#122C46',navText:'#F8FAFC',active:'#B8D8F8',activeText:'#0F2942',input:'#FFFFFF',inputText:'#0F2942',muted:'#3B5773',border:'#9EC2E6',ambience:'#0EA5E9',ambienceOpacity:.14,radius:14,shadow:'#0F2942',shadowOpacity:.16},
  {id:'vista-white-green-glass',name:'White Green Glass (Vista)',canvas:['#D8F2E5','#C0E6D4'],page:'#0D3122',surfaces:[['#E2F6EC','#0D3122'],['#D4EFE2','#0D3122'],['#ECF9F2','#0D3122'],['#C6E7D7','#0D3122'],['#FFFFFF','#0D3122']],accent:'#166E4C',accentText:'#FFFFFF',hover:'#10543A',nav:'#103626',navText:'#F7FCF9',active:'#B4E6CE',activeText:'#0D3122',input:'#FFFFFF',inputText:'#0D3122',muted:'#385E4E',border:'#99CFB6',ambience:'#10B981',ambienceOpacity:.14,radius:14,shadow:'#0D3122',shadowOpacity:.16},
  {id:'vista-white-gold-glass',name:'White Gold Glass (Vista)',canvas:['#F2E6C9','#E4D4AE'],page:'#2E230D',surfaces:[['#F6EDD6','#2E230D'],['#EDE0C2','#2E230D'],['#FAF4E4','#2E230D'],['#E2D1AC','#2E230D'],['#FFFFFF','#2E230D']],accent:'#8A6214',accentText:'#FFFFFF',hover:'#6B4B0E',nav:'#332610',navText:'#FEFDFB',active:'#E6CE94',activeText:'#291E0A',input:'#FFFFFF',inputText:'#2E230D',muted:'#5C4B2B',border:'#CDB889',ambience:'#D97706',ambienceOpacity:.14,radius:14,shadow:'#2E230D',shadowOpacity:.16},
  {id:'vista-white-amethyst-glass',name:'White Amethyst Glass (Vista)',canvas:['#EAE0F8','#D8C8F0'],page:'#2A1B42',surfaces:[['#EFE8FA','#2A1B42'],['#E3D8F5','#2A1B42'],['#F5F0FC','#2A1B42'],['#D6C6EE','#2A1B42'],['#FFFFFF','#2A1B42']],accent:'#623B9C',accentText:'#FFFFFF',hover:'#4B2B7A',nav:'#281840',navText:'#FCFAFF',active:'#D5C0F5',activeText:'#25163B',input:'#FFFFFF',inputText:'#2A1B42',muted:'#574573',border:'#BEA9DE',ambience:'#8B5CF6',ambienceOpacity:.14,radius:14,shadow:'#2A1B42',shadowOpacity:.16},
  {id:'vista-white-rose-glass',name:'White Rose Glass (Vista)',canvas:['#F7DEE6','#EAC6D3'],page:'#3B1826',surfaces:[['#FAE7ED','#3B1826'],['#F2D8E1','#3B1826'],['#FCF0F4','#3B1826'],['#E8C6D2','#3B1826'],['#FFFFFF','#3B1826']],accent:'#942B53',accentText:'#FFFFFF',hover:'#731F3F',nav:'#381624',navText:'#FFFBFD',active:'#F0BDD0',activeText:'#361421',input:'#FFFFFF',inputText:'#3B1826',muted:'#694352',border:'#D9A9B9',ambience:'#EC4899',ambienceOpacity:.14,radius:14,shadow:'#3B1826',shadowOpacity:.16},
];

const REFINED_PRESET_IDS = new Set([
  'hoc-graphite-classic','pearl-grey','cool-silver','steel-graphite','black-titanium',
  'hoc-amber-charcoal','executive-navy-brass','lacto-copper-graphite','corporate-blue',
  'slate-blue','midnight-navy','emerald-executive','forest-green','teal-industrial',
  'sandstone-brass','ivory-champagne','cobalt-executive','burgundy-executive','steel-blue-copper'
]);

function makeSurface(background: string, textColor: string, d: ThemeDefinition): ThemeSurfaceConfig {
  return { background, textColor, textMode:'manual', ambience:'none', ambienceColor:d.ambience, ambienceOpacity:d.ambienceOpacity,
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
      sales:isDark?{background:'#173D3B',foreground:'#D1FAE5',border:'#2DD4BF'}:{background:'#DDF4EF',foreground:'#134E4A',border:'#115E59'},
      admin:isDark?{background:'#263858',foreground:'#DBEAFE',border:'#60A5FA'}:{background:'#E4EEFF',foreground:'#1E3A8A',border:'#1E3A8A'},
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
  return { version:3, presetId:d.id, name:d.name, semanticTokens:createThemeSemanticTokens(darkSurfaces, d.id === 'black-gold-master'), canvas, surfaces,
    colors:{heading:d.page,body:d.page,pageText:d.page,muted:d.muted,link:d.accent,accent:d.accent,
      button:d.accent,buttonText:d.accentText,buttonHover:d.hover,
      buttonSecondary:surfaces[1].background,buttonSecondaryText:surfaces[1].textColor,buttonSecondaryBorder:d.border,buttonSecondaryHover:darken(surfaces[1].background,.08),
      buttonMenu:d.active,buttonMenuText:d.activeText,buttonMenuHover:darken(d.active,.10),buttonSignIn:d.accent,buttonSignInText:d.accentText,buttonSignInHover:d.hover,
      buttonLogout:DANGER,buttonLogoutText:WHITE,buttonLogoutHover:DANGER_HOVER,buttonDelete:DANGER,buttonDeleteText:WHITE,buttonDeleteHover:DANGER_HOVER,
      buttonSuccess:SUCCESS,buttonSuccessText:WHITE,buttonSuccessHover:darken(SUCCESS,.12),buttonWarning:WARNING,buttonWarningText:WHITE,buttonWarningHover:darken(WARNING,.10),buttonDanger:DANGER,buttonDangerText:WHITE,buttonDangerHover:DANGER_HOVER,buttonInfo:INFO,buttonInfoText:WHITE,buttonInfoHover:darken(INFO,.12),
      input:d.input,inputText:d.inputText,inputPlaceholder:d.muted,inputBorder:d.border,inputFocus:d.accent,
      table:surfaces[0].background,tableAlt:surfaces[1].background,tableText:surfaces[0].textColor,
      navigation:d.nav,navigationText:d.navText,navigationActive:d.active,navigationActiveText:d.activeText,overlay:'#101820',overlayText:'#FFFFFF'}, scopeOverrides:{} };
}

export const THEME_PRESETS: ThemeConfig[] = definitions.map(makePreset);
export const DEFAULT_THEME_CONFIG = THEME_PRESETS[0];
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
    [x.input,x.inputText],[x.input,ensureTextContrast(x.inputPlaceholder,x.input)],[x.table,x.tableText],[x.tableAlt,x.tableText],[x.navigation,x.navigationText],[x.navigationActive,ensureTextContrast(x.navigationActiveText,x.navigationActive)],[x.overlay,x.overlayText],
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
  if(!Array.isArray(value.surfaces)||value.surfaces.length!==5||!value.surfaces.every(validSurface)||!value.colors||!COLOR_KEYS.every(k=>isHexColor(value.colors[k])))return false;
  if(!value.scopeOverrides||typeof value.scopeOverrides!=='object'||!hasThemeAaContrast(value))return false;
  if(value.semanticTokens&&!validSemanticTokens(value.semanticTokens))return false;
  if(checkScopes)for(const override of Object.values(value.scopeOverrides) as ThemeScopeOverride[]){if(!override||typeof override.inherit!=='boolean')return false;if(override.inherit)continue;const resolved=applyThemeOverride(value,override);if(!hasThemeAaContrast(resolved))return false;}
  return true;
}
export function isValidThemeConfig(value:unknown):value is ThemeConfig{return validTheme(value);}

export function applyThemeOverride(base:ThemeConfig,override?:ThemeScopeOverride):ThemeConfig {
  if(!override||override.inherit)return base;
  const preset=override.presetId ? (base.presetLibrary?.[override.presetId] || THEME_PRESETS.find(item=>item.presetId===override.presetId)) : undefined;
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
  if(value?.version===3)return value;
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
  return {...base,...value,version:3,canvas,surfaces,colors,scopeOverrides:{}};
}
export function normalizeThemeConfig(value:unknown):ThemeConfig {const upgraded=upgradeLegacy(value as any);return isValidThemeConfig(upgraded)?upgraded:DEFAULT_THEME_CONFIG;}
