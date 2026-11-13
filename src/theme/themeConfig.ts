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
  {id:'white-grey-master',name:'White & Grey Master',canvas:['#8E9DAE','#7A8B9E'],page:'#090E17',surfaces:[['#B0BECE','#090E17'],['#9FB0C2','#090E17'],['#C8D3DF','#090E17'],['#B8C5D4','#090E17'],['#FFFFFF','#090E17']],accent:'#1E293B',accentText:'#FFFFFF',hover:'#0F172A',nav:'#16202E',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',btnSec:'#334155',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#090E17',muted:'#2D3A4B',border:'#64748B',ambience:'#334155',ambienceOpacity:.08,radius:12,shadow:'#090E17',shadowOpacity:.22},
  {id:'white-black-master',name:'White & Black Executive',canvas:['#8B929F','#78808E'],page:'#070A10',surfaces:[['#AEB5C2','#070A10'],['#9CA4B3','#070A10'],['#C7CCD6','#070A10'],['#B7BECB','#070A10'],['#FFFFFF','#070A10']],accent:'#111827',accentText:'#FFFFFF',hover:'#030712',nav:'#090D16',navText:'#F8FAFC',active:'#1E293B',activeText:'#FFFFFF',btnSec:'#27272A',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#070A10',muted:'#272E3B',border:'#525B6C',ambience:'#111827',ambienceOpacity:.08,radius:12,shadow:'#070A10',shadowOpacity:.24},
  {id:'white-sky-blue-master',name:'White & Sky Blue Master',canvas:['#75B5EB','#5EA2DE'],page:'#061829',surfaces:[['#A4D2F7','#061829'],['#8EC4F2','#061829'],['#C2E2FA','#061829'],['#B0D8F8','#061829'],['#FFFFFF','#061829']],accent:'#0284C7',accentText:'#FFFFFF',hover:'#0369A1',nav:'#0C3554',navText:'#F0F9FF',active:'#0369A1',activeText:'#FFFFFF',btnSec:'#075985',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#061829',muted:'#163A59',border:'#2B82C9',ambience:'#0284C7',ambienceOpacity:.10,radius:12,shadow:'#082842',shadowOpacity:.22},
  {id:'white-navy-blue-master',name:'White & Navy Blue Executive',canvas:['#839AB8','#6F88A8'],page:'#071324',surfaces:[['#ABC0DA','#071324'],['#97B0CF','#071324'],['#C5D4E7','#071324'],['#B4C7DF','#071324'],['#FFFFFF','#071324']],accent:'#1E3A8A',accentText:'#FFFFFF',hover:'#172554',nav:'#0A192F',navText:'#F8FAFC',active:'#1D4ED8',activeText:'#FFFFFF',btnSec:'#1E3A5F',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#071324',muted:'#1E3350',border:'#4B6B96',ambience:'#1E3A8A',ambienceOpacity:.09,radius:12,shadow:'#0A192F',shadowOpacity:.24},
  {id:'white-blue-master',name:'White & Royal Blue Master',canvas:['#7CA3DC','#668FD0'],page:'#06152D',surfaces:[['#A6C4F0','#06152D'],['#91B5EA','#06152D'],['#C3D8F7','#06152D'],['#B1CBF3','#06152D'],['#FFFFFF','#06152D']],accent:'#1D4ED8',accentText:'#FFFFFF',hover:'#1E40AF',nav:'#10264A',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',btnSec:'#1E40AF',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#06152D',muted:'#1B355C',border:'#3B6EC2',ambience:'#2563EB',ambienceOpacity:.10,radius:12,shadow:'#0E2244',shadowOpacity:.22},
  {id:'black-gold-executive',name:'Black & Gold Executive',canvas:['#181A1C','#101112'],page:'#F5F5F4',surfaces:[['#26282A','#F5F5F4'],['#1F2123','#F5F5F4'],['#2E3033','#FFFFFF'],['#191B1D','#F5F5F4'],['#3B3E42','#FFFFFF']],accent:'#C6A45A',accentText:'#211B0D',hover:'#A98943',nav:'#0B0C0D',navText:'#F5F5F4',active:'#C6A45A',activeText:'#211B0D',input:'#222426',inputText:'#F5F5F4',muted:'#B8B8B5',border:'#494B4D',ambience:'#C6A45A',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.30},
  {id:'black-gold-master',name:'Black Gold Master',canvas:['#171614','#10100F'],page:'#F4F1E8',surfaces:[['#252320','#F4F1E8'],['#1F1E1B','#F4F1E8'],['#2C2A26','#F8F5EC'],['#191816','#F0EDE4'],['#3A362F','#F8F5EC']],accent:'#C6A45A',accentText:'#17140C',hover:'#A98943',nav:'#0C0C0B',navText:'#F4F1E8',active:'#C6A45A',activeText:'#17140C',input:'#1F1E1B',inputText:'#F4F1E8',muted:'#B9B5AA',border:'#4A463B',ambience:'#C6A45A',ambienceOpacity:.045,radius:12,shadow:'#000000',shadowOpacity:.27},
  {id:'vista-black-gold',name:'Black Sapphire (Vista)',canvas:['#14202B','#090F16'],page:'#F3F7FB',surfaces:[['#202E3B','#F3F7FB'],['#182633','#EEF4F9'],['#293B4B','#F6F9FC'],['#111D28','#EDF3F8'],['#364C5F','#F8FAFC']],accent:'#246FA5',accentText:'#FFFFFF',hover:'#1B567F',nav:'#0B1520',navText:'#F3F7FB',active:'#246FA5',activeText:'#FFFFFF',input:'#182633',inputText:'#F3F7FB',muted:'#AFC0CE',border:'#42596C',ambience:'#4A9BD0',ambienceOpacity:.07,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-white',name:'Classic White (Vista)',canvas:['#C8D4E0','#B6C5D4'],page:'#18232E',surfaces:[['#DCE5EE','#18232E'],['#CEDAE6','#18232E'],['#E7EEF4','#18232E'],['#C2D0DE','#18232E'],['#FFFFFF','#18232E']],accent:'#3B5975',accentText:'#FFFFFF',hover:'#2C455D',nav:'#263847',navText:'#F7FAFC',active:'#2C455D',activeText:'#FFFFFF',btnSec:'#3B5975',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#18232E',muted:'#3E5060',border:'#8FA3B8',ambience:'#6F91AC',ambienceOpacity:.07,radius:12,shadow:'#24313E',shadowOpacity:.16},
  {id:'vista-white-blue',name:'Aero Blue (Vista)',canvas:['#B8D6F0','#A2C7E8'],page:'#10263C',surfaces:[['#D2E7F9','#10263C'],['#C0DCF5','#10263C'],['#E3F0FC','#10263C'],['#B2D3F0','#10263C'],['#FFFFFF','#10263C']],accent:'#246394',accentText:'#FFFFFF',hover:'#1B4E78',nav:'#17344B',navText:'#F7FBFF',active:'#1B4E78',activeText:'#FFFFFF',btnSec:'#246394',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#10263C',muted:'#2E4B66',border:'#76A7D4',ambience:'#4D94C7',ambienceOpacity:.075,radius:12,shadow:'#193A56',shadowOpacity:.16},
  {id:'vista-white-purple',name:'Amethyst White (Vista)',canvas:['#D2C2E8','#C0ADE0'],page:'#241A33',surfaces:[['#E4D9F3','#241A33'],['#D7C9EC','#241A33'],['#EFE8F8','#241A33'],['#CBBCE4','#241A33'],['#FFFFFF','#241A33']],accent:'#5B3C82',accentText:'#FFFFFF',hover:'#462B69',nav:'#332743',navText:'#FCFAFF',active:'#462B69',activeText:'#FFFFFF',btnSec:'#5B3C82',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#241A33',muted:'#4A3B5C',border:'#9E88C2',ambience:'#9271B6',ambienceOpacity:.065,radius:12,shadow:'#332743',shadowOpacity:.16},
  {id:'vista-silver-aero',name:'Silver Aero (Vista)',canvas:['#C2D2DC','#B0C3D0'],page:'#172530',surfaces:[['#DAE5EC','#172530'],['#CAD9E3','#172530'],['#E6EEF3','#172530'],['#BDD0DC','#172530'],['#FFFFFF','#172530']],accent:'#206378',accentText:'#FFFFFF',hover:'#174D5E',nav:'#1F3743',navText:'#F7FBFD',active:'#174D5E',activeText:'#FFFFFF',btnSec:'#206378',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#172530',muted:'#384C59',border:'#85A0B0',ambience:'#4B8799',ambienceOpacity:.065,radius:12,shadow:'#1F3743',shadowOpacity:.16},
  {id:'vista-black-purple',name:'Black Amethyst (Vista)',canvas:['#1A1622','#0D0B12'],page:'#F7F3FC',surfaces:[['#2A2435','#F7F3FC'],['#211B2C','#F3EFF8'],['#332B40','#FBF9FD'],['#17131E','#F0ECF5'],['#403650','#FCFAFE']],accent:'#7353A5',accentText:'#FFFFFF',hover:'#583D83',nav:'#110E17',navText:'#F7F3FC',active:'#7353A5',activeText:'#FFFFFF',input:'#211B2C',inputText:'#F7F3FC',muted:'#BDB2CC',border:'#51465F',ambience:'#9A78C2',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-green',name:'Black Emerald (Vista)',canvas:['#142019','#090F0B'],page:'#F2F8F4',surfaces:[['#202D24','#F2F8F4'],['#18251C','#EFF6F0'],['#29392D','#F7FBF8'],['#111B14','#ECF3EE'],['#364B3C','#FAFCFA']],accent:'#267C5B',accentText:'#FFFFFF',hover:'#1D6247',nav:'#0B150E',navText:'#F2F8F4',active:'#267C5B',activeText:'#FFFFFF',input:'#18251C',inputText:'#F2F8F4',muted:'#AEC1B3',border:'#42594A',ambience:'#4F9B72',ambienceOpacity:.065,radius:12,shadow:'#000000',shadowOpacity:.32},
  {id:'vista-black-glass',name:'Black Glass (Vista)',canvas:['#06080C','#010204'],page:'#F8FAFC',surfaces:[['#121720','#F8FAFC'],['#0B0F16','#F1F5F9'],['#19212D','#FFFFFF'],['#080B10','#E2E8F0'],['#253042','#FFFFFF']],accent:'#38BDF8',accentText:'#06131E',hover:'#0EA5E9',nav:'#040609',navText:'#F8FAFC',active:'#38BDF8',activeText:'#06131E',input:'#0C1118',inputText:'#F8FAFC',muted:'#94A3B8',border:'#3B4A5E',ambience:'#38BDF8',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-gold-glass',name:'Black Gold Glass (Vista)',canvas:['#090806','#030201'],page:'#FAF8F5',surfaces:[['#181510','#FAF8F5'],['#110E0B','#F5F2EB'],['#221D16','#FFFFFF'],['#0C0A07','#EDE8DF'],['#322B1F','#FFFFFF']],accent:'#EAB308',accentText:'#171103',hover:'#CA8A04',nav:'#060503',navText:'#FAF8F5',active:'#EAB308',activeText:'#171103',input:'#120F0B',inputText:'#FAF8F5',muted:'#B8B0A0',border:'#574B35',ambience:'#F59E0B',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-blue-glass',name:'Black Blue Glass (Vista)',canvas:['#050914','#02040A'],page:'#F8FAFC',surfaces:[['#101829','#F8FAFC'],['#0A101D','#F1F5F9'],['#172238','#FFFFFF'],['#070C16','#E2E8F0'],['#233352','#FFFFFF']],accent:'#60A5FA',accentText:'#061024',hover:'#3B82F6',nav:'#03060E',navText:'#F8FAFC',active:'#60A5FA',activeText:'#061024',input:'#0B1220',inputText:'#F8FAFC',muted:'#94A3B8',border:'#364B70',ambience:'#3B82F6',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-emerald-glass',name:'Black Emerald Glass (Vista)',canvas:['#040B08','#010503'],page:'#F2FBF7',surfaces:[['#0E1D16','#F2FBF7'],['#09140F','#E6F7EF'],['#15281F','#FFFFFF'],['#060E0A','#DCF2E8'],['#203C2F','#FFFFFF']],accent:'#34D399',accentText:'#041A11',hover:'#10B981',nav:'#030806',navText:'#F2FBF7',active:'#34D399',activeText:'#041A11',input:'#0A1510',inputText:'#F2FBF7',muted:'#94B8A8',border:'#2E5945',ambience:'#10B981',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-black-amethyst-glass',name:'Black Amethyst Glass (Vista)',canvas:['#090612','#030208'],page:'#FAF5FF',surfaces:[['#181129','#FAF5FF'],['#100B1D','#F3E8FF'],['#221838','#FFFFFF'],['#0B0714','#E9D5FF'],['#322452','#FFFFFF']],accent:'#C084FC',accentText:'#160726',hover:'#A855F7',nav:'#05030B',navText:'#FAF5FF',active:'#C084FC',activeText:'#160726',input:'#110C1F',inputText:'#FAF5FF',muted:'#B5A4CC',border:'#4E3875',ambience:'#A855F7',ambienceOpacity:.14,radius:14,shadow:'#000000',shadowOpacity:.42},
  {id:'vista-white-blue-glass',name:'White Blue Glass (Vista)',canvas:['#B8DAF7','#9CC7F0'],page:'#091E34',surfaces:[['#D4E9FC','#091E34'],['#C0DDF8','#091E34'],['#E3F1FD','#091E34'],['#B2D4F5','#091E34'],['#FFFFFF','#091E34']],accent:'#0284C7',accentText:'#FFFFFF',hover:'#0369A1',nav:'#122C46',navText:'#F8FAFC',active:'#0369A1',activeText:'#FFFFFF',btnSec:'#1D5B96',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#091E34',muted:'#274766',border:'#68A8E2',ambience:'#0EA5E9',ambienceOpacity:.14,radius:14,shadow:'#0F2942',shadowOpacity:.18},
  {id:'vista-white-green-glass',name:'White Green Glass (Vista)',canvas:['#B4E4CC','#98D6B8'],page:'#072418',surfaces:[['#D0F0E0','#072418'],['#BCE8D2','#072418'],['#E2F7EC','#072418'],['#AEDEC6','#072418'],['#FFFFFF','#072418']],accent:'#059669',accentText:'#FFFFFF',hover:'#047857',nav:'#103626',navText:'#F7FCF9',active:'#047857',activeText:'#FFFFFF',btnSec:'#166E4C',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#072418',muted:'#214D3B',border:'#5CB892',ambience:'#10B981',ambienceOpacity:.14,radius:14,shadow:'#0D3122',shadowOpacity:.18},
  {id:'vista-white-gold-glass',name:'White Gold Glass (Vista)',canvas:['#E2CFA0','#D2BA82'],page:'#211807',surfaces:[['#EFE3C4','#211807'],['#E4D4AD','#211807'],['#F6EFE0','#211807'],['#DAC79A','#211807'],['#FFFFFF','#211807']],accent:'#9A6B12',accentText:'#FFFFFF',hover:'#78510B',nav:'#332610',navText:'#FEFDFB',active:'#8A6214',activeText:'#FFFFFF',btnSec:'#78510B',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#211807',muted:'#4A3A1E',border:'#BA9B56',ambience:'#D97706',ambienceOpacity:.14,radius:14,shadow:'#2E230D',shadowOpacity:.18},
  {id:'vista-white-amethyst-glass',name:'White Amethyst Glass (Vista)',canvas:['#D4C2F0','#C0AAE6'],page:'#1E1133',surfaces:[['#E5DAFA','#1E1133'],['#D6C7F4','#1E1133'],['#F0EAFC','#1E1133'],['#C8B5EE','#1E1133'],['#FFFFFF','#1E1133']],accent:'#6D28D9',accentText:'#FFFFFF',hover:'#5B21B6',nav:'#281840',navText:'#FCFAFF',active:'#5B21B6',activeText:'#FFFFFF',btnSec:'#623B9C',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#1E1133',muted:'#433060',border:'#9F84D4',ambience:'#8B5CF6',ambienceOpacity:.14,radius:14,shadow:'#2A1B42',shadowOpacity:.18},
  {id:'vista-white-rose-glass',name:'White Rose Glass (Vista)',canvas:['#ECBED0','#DFA6BD'],page:'#2B0E1A',surfaces:[['#F5D8E4','#2B0E1A'],['#ECC5D5','#2B0E1A'],['#FAEAEE','#2B0E1A'],['#E2B4C7','#2B0E1A'],['#FFFFFF','#2B0E1A']],accent:'#BE185D',accentText:'#FFFFFF',hover:'#9D174D',nav:'#381624',navText:'#FFFBFD',active:'#9D174D',activeText:'#FFFFFF',btnSec:'#942B53',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#2B0E1A',muted:'#572E40',border:'#CC84A0',ambience:'#EC4899',ambienceOpacity:.14,radius:14,shadow:'#381624',shadowOpacity:.18},
  {id:'vista-grey-cyan-glass',name:'Smoked Grey & Cyan Glass (Vista)',canvas:['#161D26','#0E131A'],page:'#F8FAFC',surfaces:[['#222C38','#F8FAFC'],['#1B242E','#F1F5F9'],['#2B3746','#FFFFFF'],['#141B23','#E2E8F0'],['#38475A','#FFFFFF']],accent:'#38BDF8',accentText:'#06131E',hover:'#0EA5E9',nav:'#0B1017',navText:'#F8FAFC',active:'#38BDF8',activeText:'#06131E',input:'#18202A',inputText:'#F8FAFC',muted:'#B0BEC5',border:'#4B5C70',ambience:'#06B6D4',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.38},
  {id:'vista-grey-gold-glass',name:'Smoked Grey & Gold Glass (Vista)',canvas:['#1B1A18','#11100E'],page:'#FAF8F5',surfaces:[['#292723','#FAF8F5'],['#211F1C','#F5F2EB'],['#33302A','#FFFFFF'],['#181614','#EDE8DF'],['#423E36','#FFFFFF']],accent:'#FBBF24',accentText:'#1C1404',hover:'#D97706',nav:'#0E0D0B',navText:'#FAF8F5',active:'#FBBF24',activeText:'#1C1404',input:'#1E1C19',inputText:'#FAF8F5',muted:'#C2B9A7',border:'#5E5646',ambience:'#F59E0B',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.38},
  {id:'vista-grey-emerald-glass',name:'Smoked Grey & Emerald Glass (Vista)',canvas:['#151F1B','#0D1411'],page:'#F2FBF7',surfaces:[['#21302A','#F2FBF7'],['#1A2621','#E6F7EF'],['#293B34','#FFFFFF'],['#131C18','#DCF2E8'],['#364E45','#FFFFFF']],accent:'#34D399',accentText:'#041A11',hover:'#10B981',nav:'#0A110E',navText:'#F2FBF7',active:'#34D399',activeText:'#041A11',input:'#17221E',inputText:'#F2FBF7',muted:'#A7C4B8',border:'#466357',ambience:'#10B981',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.38},
  {id:'vista-white-grey-glass',name:'White & Grey Crystal Glass (Vista)',canvas:['#9AA8B8','#8494A6'],page:'#090E17',surfaces:[['#B8C4D2','#090E17'],['#A8B6C6','#090E17'],['#CFD8E3','#090E17'],['#C0CCD9','#090E17'],['#FFFFFF','#090E17']],accent:'#1E293B',accentText:'#FFFFFF',hover:'#0F172A',nav:'#16202E',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',btnSec:'#334155',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#090E17',muted:'#2C3A4B',border:'#64748B',ambience:'#475569',ambienceOpacity:.14,radius:14,shadow:'#0F172A',shadowOpacity:.20},
  {id:'vista-offwhite-grey-glass',name:'Off-White & Warm Grey Glass (Vista)',canvas:['#A8A29A','#948D84'],page:'#141210',surfaces:[['#C4BEB6','#141210'],['#B5AEA5','#141210'],['#DAD5CE','#141210'],['#CCC6BE','#141210'],['#FAF8F5','#141210']],accent:'#292524',accentText:'#FAF8F5',hover:'#1C1917',nav:'#1F1C19',navText:'#FAF8F5',active:'#44403C',activeText:'#FAF8F5',btnSec:'#57534E',btnSecText:'#FAF8F5',input:'#FAF8F5',inputText:'#141210',muted:'#3E3A35',border:'#78716C',ambience:'#78716C',ambienceOpacity:.14,radius:14,shadow:'#1C1917',shadowOpacity:.20},
  {id:'vista-light-grey-glass',name:'Light Silver Grey Glass (Vista)',canvas:['#8FA3B8','#7A90A8'],page:'#08111E',surfaces:[['#B0C2D4','#08111E'],['#9FB3C8','#08111E'],['#C9D6E4','#08111E'],['#BACAD9','#08111E'],['#FFFFFF','#08111E']],accent:'#1E3A5F',accentText:'#FFFFFF',hover:'#152C4A',nav:'#172B44',navText:'#F8FAFC',active:'#0284C7',activeText:'#FFFFFF',btnSec:'#2C4C75',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#08111E',muted:'#233852',border:'#5B7694',ambience:'#38BDF8',ambienceOpacity:.14,radius:14,shadow:'#0F2238',shadowOpacity:.20},
  {id:'vista-dark-grey-glass',name:'Dark Gunmetal Grey Glass (Vista)',canvas:['#181D24','#0F1318'],page:'#F8FAFC',surfaces:[['#252C36','#F8FAFC'],['#1E242D','#F1F5F9'],['#2F3845','#FFFFFF'],['#161B22','#E2E8F0'],['#3E4A5B','#FFFFFF']],accent:'#60A5FA',accentText:'#061024',hover:'#3B82F6',nav:'#0C1015',navText:'#F8FAFC',active:'#60A5FA',activeText:'#061024',btnSec:'#334155',btnSecText:'#F8FAFC',input:'#192028',inputText:'#F8FAFC',muted:'#B0BEC5',border:'#526378',ambience:'#60A5FA',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.40},
  {id:'vista-slate-grey-glass',name:'Smoked Slate & White-Edge Glass (Vista)',canvas:['#1D2530','#121820'],page:'#F8FAFC',surfaces:[['#2B3646','#F8FAFC'],['#232C3A','#F1F5F9'],['#364458','#FFFFFF'],['#19202B','#E2E8F0'],['#475870','#FFFFFF']],accent:'#38BDF8',accentText:'#06131E',hover:'#0EA5E9',nav:'#0F151E',navText:'#F8FAFC',active:'#38BDF8',activeText:'#06131E',btnSec:'#334155',btnSecText:'#F8FAFC',input:'#1C2430',inputText:'#F8FAFC',muted:'#B8C7D9',border:'#5A6E87',ambience:'#38BDF8',ambienceOpacity:.15,radius:14,shadow:'#000000',shadowOpacity:.40},
  {id:'vista-liquid-crystal-glass',name:'Vista Liquid Crystal Glass',canvas:['#E8F2F8','#DAEAF5'],page:'#101D2B',surfaces:[['#F4F9FD','#101D2B'],['#E9F3FA','#101D2B'],['#FAFCFE','#101D2B'],['#D7E8F5','#101D2B'],['#FFFFFF','#101D2B']],accent:'#0284C7',accentText:'#FFFFFF',hover:'#0369A1',nav:'#13293D',navText:'#F8FAFC',active:'#0284C7',activeText:'#FFFFFF',btnSec:'#0284C7',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#101D2B',muted:'#334E68',border:'#7AAAD4',ambience:'#67C5EA',ambienceOpacity:.16,radius:14,shadow:'#0F2942',shadowOpacity:.18},
  {id:'vista-liquid-silver-glass',name:'Vista Liquid Silver Glass',canvas:['#E9EBF6','#D9DDF0'],page:'#141724',surfaces:[['#F4F5FB','#141724'],['#E8EAF6','#141724'],['#FAFAFD','#141724'],['#DFE2F3','#141724'],['#FFFFFF','#141724']],accent:'#6259D6',accentText:'#FFFFFF',hover:'#5148C5',nav:'#1E2033',navText:'#F8FAFC',active:'#6259D6',activeText:'#FFFFFF',btnSec:'#5148B4',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#141724',muted:'#3F4359',border:'#8FA0D0',ambience:'#8B83E8',ambienceOpacity:.16,radius:14,shadow:'#151726',shadowOpacity:.18},
  {id:'vista-liquid-frost-blue-glass',name:'Vista Liquid Frost Blue Glass',canvas:['#D6EBF9','#C7E2F6'],page:'#081C2E',surfaces:[['#EBF6FD','#081C2E'],['#DCEFFA','#081C2E'],['#F8FCFF','#081C2E'],['#CDE6F8','#081C2E'],['#FFFFFF','#081C2E']],accent:'#0EA5E9',accentText:'#FFFFFF',hover:'#0284C7',nav:'#0E2A42',navText:'#F8FAFC',active:'#0EA5E9',activeText:'#FFFFFF',btnSec:'#0369A1',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#081C2E',muted:'#264966',border:'#68B3E8',ambience:'#65C8EB',ambienceOpacity:.16,radius:14,shadow:'#0B243B',shadowOpacity:.18},
  {id:'vista-liquid-pearl-glass',name:'Vista Liquid Pearl Glass',canvas:['#F0F3F6','#E1E7ED'],page:'#1A2026',surfaces:[['#F8FAFC','#1A2026'],['#F1F5F8','#1A2026'],['#FFFFFF','#1A2026'],['#E7EDF3','#1A2026'],['#FFFFFF','#1A2026']],accent:'#0F766E',accentText:'#FFFFFF',hover:'#0F5E56',nav:'#222A33',navText:'#F8FAFC',active:'#0F766E',activeText:'#FFFFFF',btnSec:'#115E59',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#1A2026',muted:'#4A5568',border:'#94A3B8',ambience:'#57BEB1',ambienceOpacity:.16,radius:14,shadow:'#11171E',shadowOpacity:.18},
  {id:'vista-liquid-slate-glass',name:'Vista Liquid Slate Glass',canvas:['#DBE4EE','#C6D5E5'],page:'#0B131D',surfaces:[['#EAF0F6','#0B131D'],['#E3ECF4','#0B131D'],['#F7FAFC','#0B131D'],['#D7E4F0','#0B131D'],['#FFFFFF','#0B131D']],accent:'#2563EB',accentText:'#FFFFFF',hover:'#1D4ED8',nav:'#152232',navText:'#F8FAFC',active:'#2563EB',activeText:'#FFFFFF',btnSec:'#1E40AF',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#0B131D',muted:'#33475B',border:'#7592B0',ambience:'#6E9FD2',ambienceOpacity:.16,radius:14,shadow:'#0A1420',shadowOpacity:.18},
  {id:'vista-liquid-champagne-glass',name:'Vista Liquid Champagne Glass',canvas:['#FBF8F0','#F4E8CB'],page:'#211C15',surfaces:[['#FFFCF5','#211C15'],['#FBF4E5','#211C15'],['#FFFFFF','#211C15'],['#F7EBCF','#211C15'],['#FFFFFF','#211C15']],accent:'#D2AA46',accentText:'#2B2413',hover:'#C49B3D',nav:'#F3E8C8',navText:'#2B2413',active:'#D2AA46',activeText:'#2B2413',btnSec:'#E7CD87',btnSecText:'#2B2413',input:'#FFFFFF',inputText:'#211C15',muted:'#77663F',border:'#DCC578',ambience:'#E6C86F',ambienceOpacity:.10,radius:14,shadow:'#241F18',shadowOpacity:.18},
  {id:'vista-liquid-azure-glass',name:'Vista Liquid Azure Glass',canvas:['#C8E3F8','#B6D9F2'],page:'#061E36',surfaces:[['#E3F3FC','#061E36'],['#D6ECF9','#061E36'],['#F5FBFE','#061E36'],['#C6E4F7','#061E36'],['#FFFFFF','#061E36']],accent:'#0284C7',accentText:'#FFFFFF',hover:'#0369A1',nav:'#0E3154',navText:'#F8FAFC',active:'#0284C7',activeText:'#FFFFFF',btnSec:'#0369A1',btnSecText:'#FFFFFF',input:'#FFFFFF',inputText:'#061E36',muted:'#22486E',border:'#58A4E0',ambience:'#57BCE8',ambienceOpacity:.16,radius:14,shadow:'#0A2642',shadowOpacity:.18}
];

const REFINED_PRESET_IDS = new Set([
  'white-grey-master','white-black-master','white-sky-blue-master','white-navy-blue-master','white-blue-master',
  'vista-white-grey-glass','vista-offwhite-grey-glass','vista-light-grey-glass'
]);

const REMOVED_LEGACY_PRESET_IDS = new Set([
  'hoc-graphite-classic','pearl-grey','cool-silver','steel-graphite','black-titanium',
  'hoc-amber-charcoal','executive-navy-brass','lacto-copper-graphite','corporate-blue',
  'slate-blue','midnight-navy','emerald-executive','forest-green','teal-industrial',
  'sandstone-brass','ivory-champagne','cobalt-executive','burgundy-executive','steel-blue-copper'
]);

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
  const secBg=d.btnSec||surfaces[1].background;
  const secHover=darken(secBg,.08);
  const secText=ensureTextContrast(d.btnSecText||surfaces[1].textColor,secBg);
  const pageText=ensureTextContrast(ensureTextContrast(d.page,canvas.color),canvas.gradientTo);
  return { version:3, presetId:d.id, name:d.name, semanticTokens:createThemeSemanticTokens(darkSurfaces, d.id === 'black-gold-master'), canvas, surfaces,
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
  if(value?.presetId&&REMOVED_LEGACY_PRESET_IDS.has(value.presetId))return base;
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
