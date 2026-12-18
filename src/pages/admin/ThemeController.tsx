import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Minus, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, getThemeCategoryId, isValidThemeConfig, normalizeThemeConfig, readableTextColor, resolveThemeScope, THEME_CATEGORIES, THEME_PRESETS, THEME_SCOPES, ThemeCategoryId, ThemeConfig, ThemePresetSnapshot, ThemeScopeId } from '../../theme/themeConfig';

type CategoryId = ThemeCategoryId;
const CUSTOMIZE = '__customize_theme__';
const CATEGORIES = THEME_CATEGORIES;
const cloneTheme = (theme:ThemeConfig):ThemeConfig => JSON.parse(JSON.stringify(theme));
const presetById = (id:string) => THEME_PRESETS.find(theme=>theme.presetId===id);
const categoryFor = (theme:ThemeConfig):CategoryId => getThemeCategoryId(theme)||'executive';
const darken = (hex:string,amount=.12) => '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-amount)).toString(16).padStart(2,'0')).join('');
const readable = (background:string) => ensureTextContrast(readableTextColor(background),background);

function withAutomaticText(theme:ThemeConfig):ThemeConfig {
  const canvas=theme.canvas.color;
  const colors={...theme.colors};
  colors.heading=ensureTextContrast(colors.heading,canvas);colors.body=ensureTextContrast(colors.body,canvas);colors.pageText=ensureTextContrast(colors.pageText,canvas);colors.muted=ensureTextContrast(colors.muted,canvas);
  colors.link=ensureTextContrast(colors.link,canvas);colors.accent=ensureTextContrast(colors.accent,canvas);
  const buttonPairs:Array<[keyof typeof colors,keyof typeof colors,keyof typeof colors]>=[
    ['button','buttonText','buttonHover'],['buttonSecondary','buttonSecondaryText','buttonSecondaryHover'],
    ['buttonMenu','buttonMenuText','buttonMenuHover'],['buttonSignIn','buttonSignInText','buttonSignInHover'],
    ['buttonLogout','buttonLogoutText','buttonLogoutHover'],['buttonDelete','buttonDeleteText','buttonDeleteHover'],
    ['buttonSuccess','buttonSuccessText','buttonSuccessHover'],['buttonWarning','buttonWarningText','buttonWarningHover'],
    ['buttonDanger','buttonDangerText','buttonDangerHover'],['buttonInfo','buttonInfoText','buttonInfoHover']
  ];
  for(const [background,text,hover] of buttonPairs){colors[text]=ensureTextContrast(colors[text],colors[background]);if(hover)colors[text]=ensureTextContrast(colors[text],colors[hover]);}
  colors.inputText=ensureTextContrast(colors.inputText,colors.input);colors.inputPlaceholder=ensureTextContrast(colors.inputPlaceholder,colors.input);
  colors.tableText=ensureTextContrast(colors.tableText,colors.table);
  colors.navigationText=ensureTextContrast(colors.navigationText,colors.navigation);
  colors.navigationActiveText=ensureTextContrast(colors.navigationActiveText,colors.navigationActive);
  colors.overlayText=ensureTextContrast(colors.overlayText,colors.overlay);
  const surfaces=theme.surfaces.map(surface=>({...surface,textColor:ensureTextContrast(surface.textColor,surface.background)})) as ThemeConfig['surfaces'];
  return {...theme,surfaces,colors};
}

function setColor(theme:ThemeConfig,role:string,value:string):ThemeConfig {
  let next=cloneTheme(theme);
  if(role==='canvas-start'){
    next.canvas={...next.canvas,color:value,gradientTo:next.canvas.mode==='solid'?value:next.canvas.gradientTo};
  } else if(role==='canvas-end'){
    next.canvas={...next.canvas,mode:'gradient',gradientTo:value};
  } else if(role==='canvas-mode'){
    next.canvas={...next.canvas,mode:value as ThemeConfig['canvas']['mode'],gradientTo:value==='solid'?next.canvas.color:next.canvas.gradientTo};
  } else if(role==='ambient'){
    next.canvas={...next.canvas,ambience:'soft',ambienceColor:value};
    next.surfaces=next.surfaces.map(surface=>({...surface,ambience:'soft',ambienceColor:value})) as ThemeConfig['surfaces'];
  } else if(role.startsWith('token-')){
    const key=role.slice(6) as keyof ThemeConfig['colors'];
    next.colors={...next.colors,[key]:value};
  } else if(role.startsWith('surface-')){
    const index=Number(role.slice(8));
    const surfaces=[...next.surfaces] as ThemeConfig['surfaces'];
    surfaces[index]={...surfaces[index],background:value,textColor:ensureTextContrast(surfaces[index].textColor,value)};
    next.surfaces=surfaces;
  }
  return withAutomaticText(next);
}

const AUTO_TEXT_KEYS = new Set<keyof ThemeConfig['colors']>();
const COLOR_TOKEN_GROUPS:Array<{title:string;items:Array<[keyof ThemeConfig['colors'],string]>}> = [
  {title:'Buttons and actions',items:[
    ['accent','Accent'],['button','Primary button'],['buttonHover','Primary button hover'],
    ['buttonSecondary','Secondary button'],['buttonSecondaryBorder','Secondary button border'],['buttonSecondaryHover','Secondary button hover'],
    ['buttonMenu','Menu button'],['buttonMenuHover','Menu button hover'],['buttonSignIn','Sign-in button'],['buttonSignInHover','Sign-in button hover'],
    ['buttonLogout','Logout button'],['buttonLogoutHover','Logout button hover'],['buttonDelete','Delete button'],['buttonDeleteHover','Delete button hover'],
    ['buttonSuccess','Success button'],['buttonSuccessHover','Success button hover'],['buttonWarning','Warning button'],['buttonWarningHover','Warning button hover'],
    ['buttonDanger','Danger button'],['buttonDangerHover','Danger button hover'],['buttonInfo','Info button'],['buttonInfoHover','Info button hover']
  ]},
  {title:'Forms, tables and navigation',items:[
    ['input','Input and dropdown background'],['inputBorder','Input border'],['inputFocus','Input focus ring'],
    ['table','Table background'],['tableAlt','Alternate table background'],['navigation','Side navigation background'],['navigationActive','Selected navigation background'],
    ['overlay','Dialog and overlay background'],['link','Link color']
  ]},
  {title:'Text colors (automatic contrast)',items:[
    ['heading','Headings'],['body','Body text'],['pageText','Page text'],['muted','Muted text'],['buttonText','Primary button text'],
    ['buttonSecondaryText','Secondary button text'],['buttonMenuText','Menu button text'],['buttonSignInText','Sign-in button text'],
    ['buttonLogoutText','Logout button text'],['buttonDeleteText','Delete button text'],['buttonSuccessText','Success button text'],
    ['buttonWarningText','Warning button text'],['buttonDangerText','Danger button text'],['buttonInfoText','Info button text'],
    ['inputText','Input text'],['inputPlaceholder','Input placeholder'],['tableText','Table text'],['navigationText','Navigation text'],
    ['navigationActiveText','Selected navigation text'],['overlayText','Dialog text']
  ]}
];
function blendColor(hex:string,target:string,amount:number):string {
  return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-amount)+parseInt(target.slice(i,i+2),16)*amount).toString(16).padStart(2,'0')).join('');
}
type HSV={h:number;s:number;v:number};
function hexToHsv(hex:string):HSV {
  const red=parseInt(hex.slice(1,3),16)/255,green=parseInt(hex.slice(3,5),16)/255,blue=parseInt(hex.slice(5,7),16)/255;
  const max=Math.max(red,green,blue),min=Math.min(red,green,blue),delta=max-min;
  let h=0;
  if(delta){if(max===red)h=60*(((green-blue)/delta)%6);else if(max===green)h=60*((blue-red)/delta+2);else h=60*((red-green)/delta+4);}
  if(h<0)h+=360;
  return {h,s:max===0?0:(delta/max)*100,v:max*100};
}
function hsvToHex({h,s,v}:HSV):string {
  const saturation=Math.max(0,Math.min(100,s))/100,value=Math.max(0,Math.min(100,v))/100;
  const chroma=value*saturation,x=chroma*(1-Math.abs((h/60)%2-1)),match=value-chroma;
  const parts=h<60?[chroma,x,0]:h<120?[x,chroma,0]:h<180?[0,chroma,x]:h<240?[0,x,chroma]:h<300?[x,0,chroma]:[chroma,0,x];
  return '#'+parts.map(channel=>Math.round((channel+match)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
}
export const ThemeColorControl:React.FC<{label:string;value:string;onChange:(value:string)=>void;disabled?:boolean}> = ({label,value,onChange,disabled=false}) => {
  const [pickerOpen,setPickerOpen]=useState(false);
  const [hsv,setHsv]=useState<HSV>(()=>hexToHsv(value));
  const [hexDraft,setHexDraft]=useState(value.toUpperCase());
  useEffect(()=>{setHexDraft(value.toUpperCase());if(!pickerOpen)setHsv(hexToHsv(value));},[value,pickerOpen]);
  const copy=async()=>{const code=/^#[0-9a-fA-F]{6}$/.test(hexDraft)?hexDraft.toUpperCase():hsvToHex(hsv);try{await navigator.clipboard.writeText(code);}catch{const input=document.createElement('textarea');input.value=code;document.body.appendChild(input);input.select();document.execCommand('copy');input.remove();}};
  const adjust=(target:string)=>onChange(blendColor(value,target,.08));
  const openPicker=()=>{setHexDraft(value.toUpperCase());setHsv(hexToHsv(value));setPickerOpen(true);};
  const setHex=(next:string)=>{setHexDraft(next);if(/^#[0-9a-fA-F]{6}$/.test(next))setHsv(hexToHsv(next));};
  const updateHsv=(next:HSV)=>{setHsv(next);setHexDraft(hsvToHex(next));};
  const cancelPicker=()=>{setHexDraft(value.toUpperCase());setHsv(hexToHsv(value));setPickerOpen(false);};
  const applyPicker=()=>{const code=/^#[0-9a-fA-F]{6}$/.test(hexDraft)?hexDraft.toUpperCase():hsvToHex(hsv);onChange(code);setHexDraft(code);setPickerOpen(false);};
  const previewHex=/^#[0-9a-fA-F]{6}$/.test(hexDraft)?hexDraft.toUpperCase():hsvToHex(hsv);
  const saturationStart=hsvToHex({h:hsv.h,s:0,v:hsv.v});
  const saturationEnd=hsvToHex({h:hsv.h,s:100,v:hsv.v});
  const valueEnd=hsvToHex({h:hsv.h,s:hsv.s,v:100});
  const hueGradient='linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)';
  const rangeStyle=(gradient:string)=>({'--hsv-gradient':gradient} as React.CSSProperties);
  return <>
    <style>{`
      .theme-hsv-range{appearance:none;-webkit-appearance:none;display:block;box-sizing:border-box;width:100%;height:30px;margin-top:5px;padding:3px 6px;border:1px solid var(--theme-input-border,#9aabba);border-radius:8px;background:var(--theme-input,var(--theme-surface-4,#f3f7fb));touch-action:pan-x}
      .theme-hsv-range::-webkit-slider-runnable-track{height:22px;border:1px solid var(--theme-surface-border-3,#34495e);border-radius:6px;background:var(--hsv-gradient);box-shadow:inset 0 1px 2px #0005}
      .theme-hsv-range::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:24px;height:26px;margin-top:-3px;border:2px solid var(--theme-primary,#173c53);border-radius:999px;background:var(--theme-input,#fff);box-shadow:0 1px 4px #0007}
      .theme-hsv-range::-moz-range-track{height:22px;border:1px solid var(--theme-surface-border-3,#34495e);border-radius:6px;background:var(--hsv-gradient);box-shadow:inset 0 1px 2px #0005}
      .theme-hsv-range::-moz-range-thumb{width:20px;height:22px;border:2px solid var(--theme-primary,#173c53);border-radius:999px;background:var(--theme-input,#fff);box-shadow:0 1px 4px #0007}
      .theme-color-picker{color:var(--theme-surface-text-3,var(--theme-body,#172033));background:var(--theme-surface-3,#fff);border-color:var(--theme-surface-border-3,#cbd5e1)}
      .theme-color-picker-backdrop{background:rgb(0 0 0 / 58%)}
      .theme-color-picker [data-theme-surface-level="4"]{color:var(--theme-surface-text-4,var(--theme-surface-text-3,#172033));background:var(--theme-surface-4,#f8fafc);border-color:var(--theme-surface-border-4,var(--theme-surface-border-3,#cbd5e1))}
      .theme-color-copy,.theme-color-cancel{color:var(--theme-button-secondary-text,var(--theme-surface-text-3,#172033));background:var(--theme-button-secondary,var(--theme-surface-4,#fff));border-color:var(--theme-surface-border-3,#94a3b8)}
      .theme-color-set{color:var(--theme-button-text,#fff);background:var(--theme-button,#0876c9);border-color:var(--theme-button,#0876c9)}
    `}</style>
    <div className="grid min-w-0 grid-cols-[minmax(5.5rem,1fr)_1.75rem_minmax(5rem,6rem)_auto] items-center gap-1.5 border-b border-slate-200/80 py-2 text-xs last:border-b-0">
      <span className="min-w-0 break-words font-semibold text-slate-700">{label}</span>
      <button type="button" aria-label={'Open '+label+' HSV color picker'} disabled={disabled} onClick={openPicker} className="h-7 w-7 cursor-pointer overflow-hidden rounded border border-slate-300 bg-white p-0.5 disabled:cursor-not-allowed"><span className="block h-full w-full rounded-sm" style={{backgroundColor:value}}/></button>
      <input aria-label={label+' hex color'} value={value.toUpperCase()} disabled={disabled} maxLength={7} onChange={event=>{const next=event.target.value.trim();if(/^#[0-9a-fA-F]{6}$/.test(next))onChange(next.toUpperCase());}} className="h-9 min-w-0 rounded border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 disabled:bg-slate-100"/>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={'Lighten '+label} title="Lighten" disabled={disabled} onClick={()=>adjust('#FFFFFF')} className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"><Plus className="h-3.5 w-3.5"/></button>
        <button type="button" aria-label={'Darken '+label} title="Darken" disabled={disabled} onClick={()=>adjust('#000000')} className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"><Minus className="h-3.5 w-3.5"/></button>
        <button type="button" aria-label={'Copy '+label+' hex code'} title="Copy color code" onClick={copy} className="rounded border border-slate-300 bg-white p-1"><Copy className="h-3.5 w-3.5"/></button>
      </div>
    </div>
    {pickerOpen&&<div className="theme-color-picker-backdrop fixed inset-0 z-[10050] flex items-center justify-center p-3" onMouseDown={event=>{if(event.target===event.currentTarget)cancelPicker();}}>
      <div role="dialog" aria-modal="true" aria-label={label+' color picker'} data-theme-surface-level="3" className="theme-color-picker max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border p-3 shadow-2xl sm:p-4">
        <h4 className="text-xl font-semibold">Select colour</h4>
        <div className="mt-2 space-y-1.5">
          <label data-theme-surface-level="4" className="block rounded-lg border p-2 text-sm font-medium">Hue <span className="text-xs opacity-75">{Math.round(hsv.h)}°</span>
            <input aria-label={label+' hue'} type="range" min="0" max="360" step="1" value={hsv.h} onChange={event=>updateHsv({...hsv,h:Number(event.target.value)})} className="theme-hsv-range cursor-pointer" style={rangeStyle(hueGradient)}/>
          </label>
          <label data-theme-surface-level="4" className="block rounded-lg border p-2 text-sm font-medium">Saturation <span className="text-xs opacity-75">{Math.round(hsv.s)}%</span>
            <input aria-label={label+' saturation'} type="range" min="0" max="100" step="1" value={hsv.s} onChange={event=>updateHsv({...hsv,s:Number(event.target.value)})} className="theme-hsv-range cursor-pointer" style={rangeStyle('linear-gradient(to right, '+saturationStart+', '+saturationEnd+')')}/>
          </label>
          <label data-theme-surface-level="4" className="block rounded-lg border p-2 text-sm font-medium">Value <span className="text-xs opacity-75">{Math.round(hsv.v)}%</span>
            <input aria-label={label+' value'} type="range" min="0" max="100" step="1" value={hsv.v} onChange={event=>updateHsv({...hsv,v:Number(event.target.value)})} className="theme-hsv-range cursor-pointer" style={rangeStyle('linear-gradient(to right, #000000, '+valueEnd+')')}/>
          </label>
        </div>
        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
          <label htmlFor={'theme-selected-hex-'+label.replace(/[^a-z0-9]/gi,'-')} className="font-semibold">Chosen colour</label>
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded border" style={{ backgroundColor: previewHex, borderColor: "var(--theme-surface-border-3, #64748b)" }}></span>
            <input id={'theme-selected-hex-'+label.replace(/[^a-z0-9]/gi,'-')} aria-label={label+' selected HEX code'} value={hexDraft} maxLength={7} spellCheck={false} onChange={event=>setHex(event.target.value.trim())} onBlur={()=>{if(!/^#[0-9a-fA-F]{6}$/.test(hexDraft))setHexDraft(hsvToHex(hsv));}} className="h-9 min-w-0 w-full rounded border px-2 font-mono text-sm" style={{color:'var(--theme-input-text,var(--theme-surface-text-3,#172033))',background:'var(--theme-input,var(--theme-surface-4,#fff))',borderColor:'var(--theme-input-border,var(--theme-surface-border-3,#94a3b8))'}}/>
          </div>
          <button type="button" aria-label={'Copy '+label+' selected HEX'} onClick={copy} className="theme-color-copy flex h-9 w-9 items-center justify-center rounded-lg border"><Copy className="h-4 w-4"/></button>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={cancelPicker} className="theme-color-cancel min-h-9 rounded-lg border px-4 text-sm font-semibold">Cancel</button>
          <button type="button" onClick={applyPicker} className="theme-color-set min-h-9 rounded-lg border px-4 text-sm font-semibold">Set</button>
        </div>
      </div>
    </div>}
  </>;
};
function snapshot(theme:ThemeConfig):ThemePresetSnapshot {
  return {presetId:theme.presetId,name:theme.name,basePresetId:theme.basePresetId,canvas:theme.canvas,surfaces:theme.surfaces,surfaceVisibility:theme.surfaceVisibility,colors:theme.colors,semanticTokens:theme.semanticTokens};
}


type ThemeSurfaceReference = {
  pageName: string; pageId: string; pagePath: string; scope: string;
  componentName: string; componentId: string; surfaceName: string; surfaceId: string;
  surfaceLevel: string; selector: string; referenceText: string;
};

function elementSelector(element: HTMLElement, boundary: HTMLElement): string {
  const parts: string[] = [];
  let current: HTMLElement | null = element;
  while (current && current !== boundary && parts.length < 6) {
    if (current.id) { parts.unshift('#' + CSS.escape(current.id)); break; }
    const tag = current.tagName.toLowerCase();
    const siblings = current.parentElement ? Array.from(current.parentElement.children).filter(child => child.tagName === current!.tagName) : [];
    parts.unshift(siblings.length > 1 ? tag + ':nth-of-type(' + (siblings.indexOf(current) + 1) + ')' : tag);
    current = current.parentElement;
  }
  return parts.join(' > ') || element.tagName.toLowerCase();
}

function describeThemeSurface(target: HTMLElement): ThemeSurfaceReference {
  const pageRoot = target.closest<HTMLElement>('[data-page-id], [data-theme-scope], main, [role="main"]') || document.body;
  const component = target.closest<HTMLElement>('[data-theme-component-id], [data-theme-component-name], button, a, input, select, textarea, [role], h1, h2, h3') || target;
  const surface = target.closest<HTMLElement>('[data-theme-surface-level], [data-theme-surface-id]') || component;
  const pagePath = window.location.pathname + window.location.search;
  const pageId = pageRoot.dataset.pageId || pageRoot.id || pageRoot.dataset.themeScope || pagePath;
  const scope = pageRoot.dataset.themeScope || 'unscoped';
  const pageHeading = pageRoot.querySelector<HTMLElement>('h1, h2')?.innerText?.trim();
  const pageName = pageRoot.dataset.pageName || document.title || pageHeading || pagePath;
  const nameOf = (element: HTMLElement, role: 'component' | 'surface') => {
    const explicit = role === 'surface' ? element.dataset.themeSurfaceName : element.dataset.themeComponentName;
    const label = explicit || element.getAttribute('aria-label') || element.getAttribute('title') || element.querySelector('h1,h2,h3,h4')?.textContent?.trim() || element.innerText?.trim() || element.tagName.toLowerCase();
    return label.replace(/\s+/g, ' ').slice(0, 100);
  };
  const selector = elementSelector(surface, pageRoot);
  const componentSelector = elementSelector(component, pageRoot);
  const componentId = component.dataset.themeComponentId || component.id || componentSelector;
  const surfaceId = surface.dataset.themeSurfaceId || surface.id || scope + ':' + (surface.dataset.themeSurfaceSourceLevel || surface.dataset.themeSurfaceLevel || 'unmarked') + ':' + selector;
  const surfaceLevel = surface.dataset.themeSurfaceSourceLevel || surface.dataset.themeSurfaceLevel || 'not explicitly marked';
  const referenceText = [
    'Page: ' + pageName,
    'Page ID: ' + pageId,
    'Page path: ' + pagePath,
    'Theme scope: ' + scope,
    'Component: ' + nameOf(component, 'component'),
    'Component ID: ' + componentId,
    'Component selector: ' + componentSelector,
    'Surface: ' + nameOf(surface, 'surface'),
    'Surface ID: ' + surfaceId,
    'Surface level: ' + surfaceLevel,
    'Surface selector: ' + selector
  ].join('\n');
  return {pageName,pageId,pagePath,scope,componentName:nameOf(component,'component'),componentId,surfaceName:nameOf(surface,'surface'),surfaceId,surfaceLevel,selector,referenceText};
}

export const ThemeController: React.FC = () => {
  const {updateSettings,settings,isAdminAuthenticated}=useCatalogue();
  const {activeTheme,previewTheme,clearPreview,clearDashboardPresets}=useThemeController();
  const [scope,setScope]=useState<'global'|ThemeScopeId>('global');
  const [categoryId,setCategoryId]=useState<CategoryId>(()=>categoryFor(activeTheme));
  const [selectedId,setSelectedId]=useState(activeTheme.presetId);
  const [draft,setDraft]=useState<ThemeConfig>(()=>cloneTheme(activeTheme));
  const [customizing,setCustomizing]=useState(false);
  const [customName,setCustomName]=useState('');
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [dirty,setDirty]=useState(false);
  const [inspectorEnabled,setInspectorEnabled]=useState(false);
  const [surfaceReference,setSurfaceReference]=useState<ThemeSurfaceReference|null>(null);
    const [viewSaving,setViewSaving]=useState(false);
  const rawWebsiteView=(settings as any)?.websiteView;
  const websiteView:'old'|'new'|'gemini'=rawWebsiteView==='old'?'old':rawWebsiteView==='gemini'?'gemini':'new';
  const changeWebsiteView=async(nextView:'old'|'new'|'gemini')=>{
    if(!isAdminAuthenticated||nextView===websiteView)return;
    setViewSaving(true);setError('');
    try{
      await updateSettings({websiteView:nextView} as any);
      setMessage(
        nextView==='old'
          ?'Old View selected. Reloading all users onto the original website view…'
          :nextView==='gemini'
            ?'Gemini View selected. Reloading all users onto the Gemini clean website view…'
            :'New View selected. Reloading all users onto the redesigned website view…'
      );
      window.location.reload();
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Website view could not be saved.');
      setViewSaving(false);
    }
  };
catch(reason){
      setError(reason instanceof Error?reason.message:'Website view could not be saved.');
      setViewSaving(false);
    }
  };

  useEffect(()=>{if(!dirty&&!customizing){setDraft(cloneTheme(activeTheme));}},[activeTheme,dirty,customizing]);
  useEffect(()=>{previewTheme(draft);return()=>clearPreview();},[draft,previewTheme,clearPreview]);
  useEffect(()=>{
    if(!inspectorEnabled)return;
    const onPointerOver=(event:Event)=>{
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('*'):null;
      if(!target||target.closest('#theme-controller'))return;
      target.dataset.themeEditorInspectHover='true';
    };
    const onPointerOut=(event:Event)=>{
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('*'):null;
      if(target)delete target.dataset.themeEditorInspectHover;
    };
    const onClick=(event:Event)=>{
      const mouseEvent=event as MouseEvent;
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('*'):null;
      if(!target||target.closest('#theme-controller'))return;
      mouseEvent.preventDefault();mouseEvent.stopPropagation();mouseEvent.stopImmediatePropagation();
      document.querySelectorAll<HTMLElement>('[data-theme-editor-inspected]').forEach(item=>delete item.dataset.themeEditorInspected);
      const surface=target.closest<HTMLElement>('[data-theme-surface-level], [data-theme-surface-id]')||target;
      surface.dataset.themeEditorInspected='true';
      setSurfaceReference(describeThemeSurface(target));
    };
    document.addEventListener('pointerover',onPointerOver,true);
    document.addEventListener('pointerout',onPointerOut,true);
    document.addEventListener('click',onClick,true);
    return()=>{
      document.removeEventListener('pointerover',onPointerOver,true);
      document.removeEventListener('pointerout',onPointerOut,true);
      document.removeEventListener('click',onClick,true);
      document.querySelectorAll<HTMLElement>('[data-theme-editor-inspect-hover]').forEach(item=>delete item.dataset.themeEditorInspectHover);
      document.querySelectorAll<HTMLElement>('[data-theme-editor-inspected]').forEach(item=>delete item.dataset.themeEditorInspected);
    };
  },[inspectorEnabled]);

  const category=CATEGORIES.find(item=>item.id===categoryId)||CATEGORIES[0];
  const customThemes=useMemo(()=>Object.entries(activeTheme.presetLibrary||{}).filter(([id,item])=>id.startsWith('custom-'+categoryId+'-')&&!!item.basePresetId).map(([id,item])=>({id,theme:item})),[activeTheme.presetLibrary,categoryId]);
  const options=useMemo(()=>category.presetIds.map(id=>presetById(id)).filter((item):item is ThemeConfig=>!!item),[category]);
  const basePresetId=draft.basePresetId||draft.presetId;
  const selectedBase=presetById(basePresetId)||options[0]||DEFAULT_THEME_CONFIG;
  const isCustomSelected=selectedId.startsWith('custom-');

  const themeFromId=(id:string):ThemeConfig|null=>{
    const fixedPreset=presetById(id);
    if(fixedPreset)return {...cloneTheme(fixedPreset),presetLibrary:activeTheme.presetLibrary||{},scopeOverrides:activeTheme.scopeOverrides};
    const saved=activeTheme.presetLibrary?.[id];
    if(saved)return {...cloneTheme(DEFAULT_THEME_CONFIG),...JSON.parse(JSON.stringify(saved)),presetId:id,basePresetId:saved.basePresetId||category.presetIds[0],scopeOverrides:activeTheme.scopeOverrides,presetLibrary:activeTheme.presetLibrary||{}};
    return null;
  };
  const chooseCategory=(id:CategoryId)=>{
    const next=CATEGORIES.find(item=>item.id===id)||CATEGORIES[0];
    const first=next.presetIds[0];
    setCategoryId(next.id);setSelectedId(first);setCustomizing(false);setDirty(false);setError('');
    const theme=themeFromId(first)||DEFAULT_THEME_CONFIG;setDraft(cloneTheme(theme));
  };
  const beginCustomize=(sourceId=selectedId)=>{
    const seed=themeFromId(sourceId)||themeFromId(category.presetIds[0])||DEFAULT_THEME_CONFIG;
    setDraft(withAutomaticText({...cloneTheme(seed),presetLibrary:activeTheme.presetLibrary||{},scopeOverrides:activeTheme.scopeOverrides}));
    setSelectedId(sourceId);setCustomizing(true);setCustomName('');setDirty(true);
    setMessage('Copied from '+seed.name+'. Customize the colors, name the copy, and Save As. The preset remains unchanged.');setError('');
  };
  const chooseTheme=(id:string)=>{
    if(id===CUSTOMIZE){beginCustomize(category.presetIds[0]);return;}
    const theme=themeFromId(id);if(!theme)return;
    setSelectedId(id);setDraft(cloneTheme(theme));setCustomizing(false);setDirty(false);setError('');setMessage('Preset loaded. Select Apply to use it.');
  };
  const changeScope=(nextScope:'global'|ThemeScopeId)=>{
    setScope(nextScope);
    if(customizing)return;
    const selectedTheme=themeFromId(selectedId)||activeTheme;
    const nextTheme=nextScope==='global'?selectedTheme:resolveThemeScope(selectedTheme,nextScope);
    setDraft(cloneTheme(nextTheme));setDirty(false);setError('');setMessage(nextScope==='global'?'Editing the global theme preview.':'Loaded the saved theme for this dashboard scope.');
  };
  const persist=async(theme:ThemeConfig,customId?:string)=>{
    if(!isValidThemeConfig(theme)){setError('Some colors do not meet the required readable contrast. Adjust the background or card colors and try again.');return false;}
    setSaving(true);setError('');setMessage('');
    try{
      const library=theme.presetLibrary||activeTheme.presetLibrary||{};
      const preset=presetById(theme.presetId);
      const selected=preset?{...cloneTheme(preset),categoryAdjustments:{},surfaceVisibility:theme.surfaceVisibility,presetLibrary:library}:{...theme,categoryAdjustments:{}};
      const scopeOverrides={...activeTheme.scopeOverrides};
      if(scope==='global')Object.keys(scopeOverrides).forEach(key=>delete scopeOverrides[key as ThemeScopeId]);
      else scopeOverrides[scope]={inherit:false,presetId:theme.presetId,canvas:theme.canvas,surfaces:theme.surfaces,surfaceVisibility:theme.surfaceVisibility,colors:theme.colors};
      const payload:ThemeConfig=scope==='global'
        ? {...selected,presetLibrary:library,surfaceVisibility:theme.surfaceVisibility,scopeOverrides:{}}
        : {...activeTheme,presetLibrary:library,scopeOverrides,surfaceVisibility:activeTheme.surfaceVisibility};
      if(scope==='global')clearDashboardPresets();
      const result=await updateSettings({themeConfig:payload});
      const saved=normalizeThemeConfig(result.themeConfig||payload);
      setDraft(cloneTheme(scope==='global'?saved:resolveThemeScope(saved,scope)));
      setDirty(false);clearPreview();
      if(customId){setSelectedId(customId);setCustomizing(false);setMessage('Custom theme saved and applied.');}
      else setMessage(scope==='global'?'Theme applied across the website and dashboards.':'Theme applied to the selected dashboard scope.');
      return true;
    }catch(reason){setError(reason instanceof Error?reason.message:'Theme could not be saved.');return false;}
    finally{setSaving(false);}
  };
  const saveCustom=async()=>{
    const name=customName.trim();
    if(!name){setError('Enter a name for this custom theme.');return;}
    if(customThemes.some(item=>item.theme.name.trim().toLowerCase()===name.toLowerCase())){setError('A custom theme with this name already exists in this category.');return;}
    const id='custom-'+categoryId+'-'+Date.now().toString(36);
    const theme=withAutomaticText({...cloneTheme(draft),presetId:id,basePresetId:selectedBase.presetId,name});
    const library={...(activeTheme.presetLibrary||{}),[id]:snapshot(theme)};
    const custom={...theme,presetLibrary:library,scopeOverrides:activeTheme.scopeOverrides};
    await persist(custom,id);
  };
  const deleteCustom=async()=>{
    if(!isCustomSelected)return;
    const saved=activeTheme.presetLibrary?.[selectedId];
    if(!saved||!window.confirm('Delete the custom theme “'+saved.name+'”? This cannot be undone.'))return;
    const library={...(activeTheme.presetLibrary||{})};delete library[selectedId];
    const scopeOverrides={...activeTheme.scopeOverrides};
    Object.entries(scopeOverrides).forEach(([key,value])=>{if(value?.presetId===selectedId)delete scopeOverrides[key as ThemeScopeId];});
    const activeUses=activeTheme.presetId===selectedId;
    const base=presetById(saved.basePresetId||category.presetIds[0])||category.presetIds.map(presetById).find(Boolean)||DEFAULT_THEME_CONFIG;
    const payload:ThemeConfig=activeUses?{...cloneTheme(base),presetLibrary:library,scopeOverrides}:{...activeTheme,presetLibrary:library,scopeOverrides};
    setSaving(true);setError('');
    try{
      const result=await updateSettings({themeConfig:payload});
      const savedConfig=normalizeThemeConfig(result.themeConfig||payload);
      setDraft(cloneTheme(savedConfig));setSelectedId(base.presetId);setCategoryId(categoryFor(base));setCustomizing(false);setDirty(false);clearPreview();setMessage('Custom theme deleted.');
    }catch(reason){setError(reason instanceof Error?reason.message:'Custom theme could not be deleted.');}
    finally{setSaving(false);}
  };
  const cancelCustomize=()=>{
    const fallback=themeFromId(selectedId)||options[0]||DEFAULT_THEME_CONFIG;
    setDraft(cloneTheme(fallback));setSelectedId(fallback.presetId);
    setCustomizing(false);setCustomName('');setDirty(false);setError('');setMessage('Customization canceled.');
  };

  return <section id="theme-controller" data-theme-surface-level="2" className="theme-controller rounded-xl border border-slate-300 bg-white p-3 text-slate-900 shadow-sm sm:p-4" aria-labelledby="theme-controller-title">
    <h2 id="theme-controller-title" className="flex flex-wrap items-center justify-between gap-2 text-sm font-black">Theme Manager <span className="text-xs font-semibold text-slate-500">{activeTheme.name} · 15 fixed themes</span></h2>
    {isAdminAuthenticated&&<div className="mt-3 grid gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)] sm:items-center">
      <div><h3 className="text-sm font-black text-slate-900">Website View</h3><p className="mt-1 text-xs text-slate-600">Choose the website design for every user and device. The change is saved globally and active sessions refresh automatically.</p></div>
      <label className="text-xs font-bold text-slate-700">Active website view
                <select aria-label="Website View" value={websiteView} disabled={viewSaving} onChange={event=>void changeWebsiteView(event.target.value as 'old'|'new'|'gemini')} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 disabled:opacity-60">
          <option value="new">New View — Redesigned</option>
          <option value="gemini">Gemini View — Clean &amp; Simple</option>
          <option value="old">Old View — Original</option>
        </select>

      </label>
      {viewSaving&&<p className="text-xs font-semibold text-sky-800 sm:col-span-2">Saving website view…</p>}
    </div>}
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Theme category
          <select value={categoryId} onChange={event=>chooseCategory(event.target.value as CategoryId)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
            {CATEGORIES.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="text-xs font-bold text-slate-700"><label htmlFor="theme-preset-select">Theme</label>
          <div className="mt-1 flex flex-wrap gap-2">
            <select aria-label="Theme preset" id="theme-preset-select" value={selectedId} onChange={event=>chooseTheme(event.target.value)} className="block min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
              {options.map(item=><option key={item.presetId} value={item.presetId}>{item.name} · Preset</option>)}
              {customThemes.map(item=><option key={item.id} value={item.id}>{item.theme.name} · Custom</option>)}
              <option value={CUSTOMIZE}>Customize Theme</option>
            </select>
            {!customizing&&<button type="button" disabled={saving} onClick={()=>beginCustomize(selectedId===CUSTOMIZE?category.masterPresetId:selectedId)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 disabled:opacity-50" aria-label="Copy and edit selected preset"><Pencil className="h-4 w-4"/>Copy / Edit</button>}
          </div>
        </div>
      </div>

      {customizing&&<div data-theme-surface-level="3" className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-3 sm:p-4 overflow-x-auto overscroll-x-contain">
        <div className="min-w-0 space-y-3"><div><h3 className="text-sm font-black">{'Customize '+selectedBase.name}</h3><p className="mt-1 text-xs text-slate-600">This makes a separate copy of the selected preset. Built-in themes stay unchanged; name the copy and use Save As. Text colors calculate automatically for contrast.</p></div>
        <label className="block text-xs font-bold text-slate-700">Custom theme name
          <input value={customName} onChange={event=>setCustomName(event.target.value.slice(0,80))} maxLength={80} placeholder="For example: Ocean Blue Glass" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"/>
        </label>
        <div className="min-w-0 space-y-3">
          <div className="min-w-0 space-y-2 border-b border-slate-200 py-2">
            <h4 className="text-xs font-black text-slate-800">Canvas background</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Background type
                <select value={draft.canvas.mode} onChange={event=>{setDraft(current=>setColor(current,'canvas-mode',event.target.value));setDirty(true);}} className="mt-1 block min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-900"><option value="solid">Solid color</option><option value="gradient">Gradient</option></select>
              </label>
              {draft.canvas.mode==='gradient'&&<label className="text-xs font-semibold text-slate-700">Gradient angle
                <input type="number" min={0} max={360} value={draft.canvas.angle} onChange={event=>{const angle=Math.max(0,Math.min(360,Number(event.target.value)||0));setDraft(current=>({...current,canvas:{...current.canvas,angle}}));setDirty(true);}} className="mt-1 block min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-900"/>
              </label>}
            </div>
            <div className="mt-2 grid gap-2">{draft.canvas.mode==='gradient'?<>
              <ThemeColorControl label="Gradient start color" value={draft.canvas.color} onChange={value=>{setDraft(current=>setColor(current,'canvas-start',value));setDirty(true);setError('');}}/>
              <ThemeColorControl label="Gradient end color" value={draft.canvas.gradientTo} onChange={value=>{setDraft(current=>setColor(current,'canvas-end',value));setDirty(true);setError('');}}/>
            </>:<ThemeColorControl label="Canvas background" value={draft.canvas.color} onChange={value=>{setDraft(current=>setColor(current,'canvas-start',value));setDirty(true);setError('');}}/>}
              <ThemeColorControl label="Ambient glow" value={draft.canvas.ambienceColor} onChange={value=>{setDraft(current=>setColor(current,'ambient',value));setDirty(true);setError('');}}/>
            </div>
          </div>
          <div className="min-w-0 space-y-2 border-b border-slate-200 py-2">
            <h4 className="text-xs font-black text-slate-800">Five card and panel surfaces</h4>
            <p className="text-xs text-slate-600">Hide a surface to remove only that layer. Its content stays in place and deeper cards move up one level.</p>
            <div className="grid gap-2">{draft.surfaces.map((surface,index)=><div key={index} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 bg-white p-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <ThemeColorControl label={'Surface '+(index+1)+' background'} value={surface.background} onChange={value=>{setDraft(current=>setColor(current,'surface-'+index,value));setDirty(true);setError('');}}/>
              <label className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-200 px-3 text-xs font-semibold text-slate-700"><input type="checkbox" checked={draft.surfaceVisibility[index]} onChange={event=>{setDraft(current=>({...current,surfaceVisibility:current.surfaceVisibility.map((visible,level)=>level===index?event.target.checked:visible) as ThemeConfig['surfaceVisibility']}));setDirty(true);setError('');}}/>Keep surface {index+1}</label>
            </div>)}</div>
          </div>
          {COLOR_TOKEN_GROUPS.map(group=><details key={group.title} open={group.title!=='Text colors (automatic contrast)'} className="border-b border-slate-200 py-2">
            <summary className="cursor-pointer text-xs font-black text-slate-800">{group.title}</summary>
            <div className="mt-2 grid gap-2">{group.items.map(([key,label])=><ThemeColorControl key={key} label={label} value={draft.colors[key]} disabled={AUTO_TEXT_KEYS.has(key)} onChange={value=>{setDraft(current=>setColor(current,'token-'+key,value));setDirty(true);setError('');}}/>)}</div>
          </details>)}
        </div>
        <div className="min-w-0 space-y-2 border-t border-slate-200 py-3">
          <div className="text-xs font-bold text-slate-700">Live preview</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[0,1,2].map(index=><div key={index} className="rounded-lg border p-3 text-xs" style={{background:draft.surfaces[index].background,color:draft.surfaces[index].textColor,borderColor:draft.surfaces[index].borderColor}}><strong>Card surface {index+1}</strong><div className="mt-1">Automatic readable text</div></div>)}
          </div>
          
        </div>
        <div className="flex w-full flex-nowrap items-center justify-center gap-2">
          <button type="button" disabled={saving||!customName.trim()} onClick={saveCustom} className="theme-button inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"><Save className="h-4 w-4"/>Save As &amp; Apply</button>
          <button type="button" disabled={saving} onClick={cancelCustomize} className="min-h-10 shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold whitespace-nowrap">Cancel</button>
        </div></div>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        {!customizing&&<button type="button" disabled={saving} onClick={()=>persist(draft)} className="theme-button inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"><Check className="h-4 w-4"/>Apply Theme</button>}
        {isCustomSelected&&!customizing&&<button type="button" disabled={saving} onClick={deleteCustom} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50"><Trash2 className="h-4 w-4"/>Delete Custom Theme</button>}
        <label className="ml-auto text-xs font-semibold text-slate-600">Apply scope
          <select value={scope} onChange={event=>changeScope(event.target.value as 'global'|ThemeScopeId)} className="ml-2 min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"><option value="global">Global</option>{THEME_SCOPES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select>
        </label>
      </div>
      <div className="space-y-2">
        <button type="button" aria-pressed={inspectorEnabled} onClick={()=>{setInspectorEnabled(value=>!value);if(inspectorEnabled)setSurfaceReference(null);}} className={inspectorEnabled?'theme-button inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold':'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800'}>
          {inspectorEnabled?'Stop selecting a page component':'Select page component / surface'}
        </button>
        {inspectorEnabled&&<p className="text-xs text-slate-600">Click a visible component or card surface to capture its page, name, ID and selector. Navigation and form actions are paused while selection mode is active.</p>}
        {surfaceReference&&<div data-theme-surface-level="3" className="space-y-2 rounded-lg border border-slate-300 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs">Selected location reference</strong><button type="button" onClick={()=>{void navigator.clipboard?.writeText(surfaceReference.referenceText);}} className="inline-flex min-h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold"><Copy className="h-4 w-4"/>Copy reference</button></div>
          <textarea readOnly aria-label="Page, component and surface IDs for copying" value={surfaceReference.referenceText} rows={8} className="block w-full resize-y rounded-md border border-slate-300 bg-white p-2 font-mono text-xs text-slate-900"/>
        </div>}
      </div>
      <p aria-live="polite" className={error?'text-xs font-semibold text-red-700':'text-xs text-slate-600'}>{error||message||'Choose a category and preset, or create a custom theme. Built-in presets cannot be edited or deleted.'}</p>
    </div>
  </section>;
};
