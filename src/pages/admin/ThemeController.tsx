import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Minus, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, isValidThemeConfig, normalizeThemeConfig, readableTextColor, THEME_PRESETS, THEME_SCOPES, ThemeConfig, ThemePresetSnapshot, ThemeScopeId } from '../../theme/themeConfig';

type CategoryId = 'executive' | 'jewel' | 'silver-slate' | 'soft-crystal';
const CUSTOMIZE = '__customize_theme__';
const CATEGORIES: Array<{id:CategoryId;name:string;presetIds:string[]}> = [
  {id:'executive',name:'Executive Themes',presetIds:['white-grey-master','white-blue-master','black-gold-master']},
  {id:'jewel',name:'Dark Jewel Liquid Glass',presetIds:['vista-black-gold','vista-black-purple','vista-black-green']},
  {id:'silver-slate',name:'Silver & Slate Glass',presetIds:['vista-white-grey-glass','vista-light-grey-glass','vista-dark-grey-glass','vista-slate-grey-glass']},
  {id:'soft-crystal',name:'Soft Crystal Liquid Glass',presetIds:['vista-liquid-champagne-glass','vista-liquid-slate-glass','vista-liquid-pearl-glass','vista-liquid-silver-glass','vista-liquid-crystal-glass']}
];
const cloneTheme = (theme:ThemeConfig):ThemeConfig => JSON.parse(JSON.stringify(theme));
const presetById = (id:string) => THEME_PRESETS.find(theme=>theme.presetId===id);
const categoryFor = (theme:ThemeConfig):CategoryId => {
  const base=theme.basePresetId||theme.presetId;
  const fixed=CATEGORIES.find(category=>category.presetIds.includes(base));
  if(fixed)return fixed.id;
  const custom=theme.presetId.match(/^custom-(executive|jewel|silver-slate|soft-crystal)-/);
  return custom ? custom[1] as CategoryId : 'executive';
};
const darken = (hex:string,amount=.12) => '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-amount)).toString(16).padStart(2,'0')).join('');
const readable = (background:string) => ensureTextContrast(readableTextColor(background),background);

function withAutomaticText(theme:ThemeConfig):ThemeConfig {
  const canvas=theme.canvas.color;
  const colors={...theme.colors};
  const pageText=readable(canvas);
  colors.heading=pageText;colors.body=pageText;colors.pageText=pageText;colors.muted=pageText;
  colors.link=ensureTextContrast(colors.link,canvas);colors.accent=ensureTextContrast(colors.accent,canvas);
  const buttonPairs:Array<[keyof typeof colors,keyof typeof colors,keyof typeof colors]>=[
    ['button','buttonText','buttonHover'],['buttonSecondary','buttonSecondaryText','buttonSecondaryHover'],
    ['buttonMenu','buttonMenuText','buttonMenuHover'],['buttonSignIn','buttonSignInText','buttonSignInHover'],
    ['buttonLogout','buttonLogoutText','buttonLogoutHover'],['buttonDelete','buttonDeleteText','buttonDeleteHover'],
    ['buttonSuccess','buttonSuccessText','buttonSuccessHover'],['buttonWarning','buttonWarningText','buttonWarningHover'],
    ['buttonDanger','buttonDangerText','buttonDangerHover'],['buttonInfo','buttonInfoText','buttonInfoHover']
  ];
  for(const [background,text,hover] of buttonPairs){colors[text]=readable(colors[background]);if(hover)colors[hover]=colors[hover];}
  colors.inputText=readable(colors.input);colors.inputPlaceholder=readable(colors.input);
  colors.tableText=readable(colors.table);
  colors.navigationText=readable(colors.navigation);
  colors.navigationActiveText=readable(colors.navigationActive);
  colors.overlayText=readable(colors.overlay);
  const surfaces=theme.surfaces.map(surface=>({...surface,textColor:readable(surface.background),textMode:'auto' as const})) as ThemeConfig['surfaces'];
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
    surfaces[index]={...surfaces[index],background:value,textColor:readable(value),textMode:'auto'};
    next.surfaces=surfaces;
  }
  return withAutomaticText(next);
}

const AUTO_TEXT_KEYS = new Set<keyof ThemeConfig['colors']>([
  'heading','body','pageText','muted','buttonText','buttonSecondaryText','buttonMenuText','buttonSignInText',
  'buttonLogoutText','buttonDeleteText','buttonSuccessText','buttonWarningText','buttonDangerText','buttonInfoText',
  'inputText','inputPlaceholder','tableText','navigationText','navigationActiveText','overlayText'
]);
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
const ColorControl:React.FC<{label:string;value:string;onChange:(value:string)=>void;disabled?:boolean}> = ({label,value,onChange,disabled=false}) => {
  const [pickerOpen,setPickerOpen]=useState(false);
  const [hsv,setHsv]=useState<HSV>(()=>hexToHsv(value));
  const [hexDraft,setHexDraft]=useState(value.toUpperCase());
  useEffect(()=>{setHexDraft(value.toUpperCase());setHsv(hexToHsv(value));},[value]);
  const copy=async()=>{try{await navigator.clipboard.writeText(hexDraft.toUpperCase());}catch{const input=document.createElement('textarea');input.value=hexDraft.toUpperCase();document.body.appendChild(input);input.select();document.execCommand('copy');input.remove();}};
  const setHsvValue=(next:HSV)=>{setHsv(next);const hex=hsvToHex(next);setHexDraft(hex);onChange(hex);};
  const setHexValue=(next:string)=>{setHexDraft(next);if(/^#[0-9a-fA-F]{6}$/.test(next)){const hex=next.toUpperCase();setHsv(hexToHsv(hex));onChange(hex);}};
  const adjust=(target:string)=>onChange(blendColor(value,target,.08));
  const pureHue=`hsl(${Math.round(hsv.h)} 100% 50%)`;
  const fullValue=hsvToHex({h:hsv.h,s:hsv.s,v:100});
  return <div className="relative grid min-w-0 grid-cols-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs sm:grid-cols-[minmax(7rem,1fr)_2.25rem_minmax(5.5rem,7rem)_auto]">
    <span className="min-w-0 break-words font-semibold text-slate-700">{label}</span>
    <div className="flex min-w-0 items-center gap-2 sm:contents">
      <button type="button" aria-label={label+' open HSV color picker'} aria-expanded={pickerOpen} disabled={disabled} onClick={()=>{setHexDraft(value.toUpperCase());setHsv(hexToHsv(value));setPickerOpen(open=>!open);}} className="h-9 w-9 shrink-0 cursor-pointer rounded border border-slate-400 bg-white p-0.5 disabled:cursor-not-allowed" style={{backgroundColor:value}}/>
      <input aria-label={label+' hex color'} value={hexDraft} disabled={disabled} maxLength={7} onChange={event=>setHexValue(event.target.value.trim())} onBlur={()=>{if(!/^#[0-9a-fA-F]{6}$/.test(hexDraft))setHexDraft(value.toUpperCase());}} className="h-9 min-w-0 w-0 flex-1 rounded border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 disabled:bg-slate-100 sm:w-auto sm:flex-none"/>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" aria-label={'Lighten '+label} title="Lighten" disabled={disabled} onClick={()=>adjust('#FFFFFF')} className="rounded border p-1 disabled:opacity-40"><Plus className="h-3.5 w-3.5"/></button>
        <button type="button" aria-label={'Darken '+label} title="Darken" disabled={disabled} onClick={()=>adjust('#000000')} className="rounded border p-1 disabled:opacity-40"><Minus className="h-3.5 w-3.5"/></button>
        <button type="button" aria-label={'Copy '+label+' hex code'} title="Copy color code" onClick={copy} className="rounded border p-1"><Copy className="h-3.5 w-3.5"/></button>
      </div>
    </div>
    {pickerOpen&&<div role="dialog" aria-label={label+' HSV color picker'} className="col-span-full min-w-0 rounded-xl border border-slate-600 bg-[#25282d] p-3 text-white shadow-xl sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h5 className="text-sm font-bold">{label}</h5>
        <button type="button" onClick={()=>setPickerOpen(false)} className="min-h-9 rounded-md border border-slate-500 px-3 text-xs font-semibold text-white">Done</button>
      </div>
      <label className="mt-3 flex min-w-0 items-center gap-2 text-xs font-semibold">
        <span className="shrink-0">HEX</span>
        <input aria-label={label+' selected color code'} value={hexDraft} maxLength={7} spellCheck={false} onChange={event=>setHexValue(event.target.value.trim())} onBlur={()=>{if(!/^#[0-9a-fA-F]{6}$/.test(hexDraft))setHexDraft(value.toUpperCase());}} className="h-10 min-w-0 flex-1 rounded-md border border-slate-500 bg-[#17191d] px-3 font-mono text-sm text-white"/>
        <button type="button" aria-label={'Copy '+label+' selected hex code'} onClick={copy} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-md border border-slate-500 px-2 text-xs"><Copy className="h-4 w-4"/>Copy</button>
      </label>
      <div className="mt-3 space-y-3">
        <label className="block text-xs font-semibold">Hue <span className="font-mono text-slate-300">{Math.round(hsv.h)}°</span>
          <input aria-label={label+' hue'} type="range" min="0" max="360" step="1" value={hsv.h} onChange={event=>setHsvValue({...hsv,h:Number(event.target.value)})} className="mt-1 block h-10 w-full cursor-pointer accent-sky-400" style={{background:'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)'}}/>
        </label>
        <label className="block text-xs font-semibold">Saturation <span className="font-mono text-slate-300">{Math.round(hsv.s)}%</span>
          <input aria-label={label+' saturation'} type="range" min="0" max="100" step="1" value={hsv.s} onChange={event=>setHsvValue({...hsv,s:Number(event.target.value)})} className="mt-1 block h-10 w-full cursor-pointer accent-sky-400" style={{background:`linear-gradient(to right, hsl(${Math.round(hsv.h)} 0% 50%), ${pureHue})`}}/>
        </label>
        <label className="block text-xs font-semibold">Value <span className="font-mono text-slate-300">{Math.round(hsv.v)}%</span>
          <input aria-label={label+' value'} type="range" min="0" max="100" step="1" value={hsv.v} onChange={event=>setHsvValue({...hsv,v:Number(event.target.value)})} className="mt-1 block h-10 w-full cursor-pointer accent-sky-400" style={{background:`linear-gradient(to right, #000, ${fullValue})`}}/>
        </label>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs">
        <span className="text-slate-300">Selected color</span><span className="h-8 w-8 rounded border border-slate-400" style={{backgroundColor:value}}/><span className="font-mono">{value.toUpperCase()}</span>
      </div>
    </div>}
  </div>;
};
function snapshot(theme:ThemeConfig):ThemePresetSnapshot {
  return {presetId:theme.presetId,name:theme.name,basePresetId:theme.basePresetId,canvas:theme.canvas,surfaces:theme.surfaces,colors:theme.colors,semanticTokens:theme.semanticTokens};
}

export const ThemeController: React.FC = () => {
  const {updateSettings}=useCatalogue();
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

  useEffect(()=>{if(!dirty&&!customizing){setDraft(cloneTheme(activeTheme));}},[activeTheme,dirty,customizing]);
  useEffect(()=>{previewTheme(draft);return()=>clearPreview();},[draft,previewTheme,clearPreview]);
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
  const persist=async(theme:ThemeConfig,customId?:string)=>{
    if(!isValidThemeConfig(theme)){setError('Some colors do not meet the required readable contrast. Adjust the background or card colors and try again.');return false;}
    setSaving(true);setError('');setMessage('');
    try{
      const library=theme.presetLibrary||activeTheme.presetLibrary||{};
      const payload:ThemeConfig=scope==='global'
        ? {...theme,presetLibrary:library,scopeOverrides:{}}
        : {...activeTheme,presetLibrary:library,scopeOverrides:{...activeTheme.scopeOverrides,[scope]:{inherit:false,presetId:theme.presetId}}};
      if(scope==='global')clearDashboardPresets();
      const result=await updateSettings({themeConfig:payload});
      const saved=normalizeThemeConfig(result.themeConfig||payload);
      setDraft(cloneTheme(scope==='global'?saved:(theme.presetLibrary?.[theme.presetId]?theme:saved)));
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
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Theme category
          <select value={categoryId} onChange={event=>chooseCategory(event.target.value as CategoryId)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
            {CATEGORIES.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="text-xs font-bold text-slate-700"><label htmlFor="theme-preset-select">Theme</label>
          <div className="mt-1 flex gap-2">
            <select aria-label="Theme preset" id="theme-preset-select" value={selectedId} onChange={event=>chooseTheme(event.target.value)} className="block min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
              {options.map(item=><option key={item.presetId} value={item.presetId}>{item.name} · Preset</option>)}
              {customThemes.map(item=><option key={item.id} value={item.id}>{item.theme.name} · Custom</option>)}
              <option value={CUSTOMIZE}>Customize Theme</option>
            </select>
            {!customizing&&<button type="button" disabled={saving} onClick={()=>beginCustomize(selectedId===CUSTOMIZE?category.presetIds[0]:selectedId)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 disabled:opacity-50" aria-label="Copy and edit selected preset"><Pencil className="h-4 w-4"/>Copy / Edit</button>}
          </div>
        </div>
      </div>

      {customizing&&<div data-theme-surface-level="3" className="min-w-0 max-h-[70dvh] overflow-y-auto overscroll-contain space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-3 sm:max-h-none sm:overflow-visible sm:p-4">
        <div><h3 className="text-sm font-black">Customize {selectedBase.name}</h3><p className="mt-1 text-xs text-slate-600">This makes a copy of the selected preset. Presets stay fixed; name the copy and use Save As. Text colors calculate automatically for contrast.</p></div>
        <label className="block text-xs font-bold text-slate-700">Custom theme name
          <input value={customName} onChange={event=>setCustomName(event.target.value.slice(0,80))} maxLength={80} placeholder="For example: Ocean Blue Glass" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"/>
        </label>
        <div className="min-w-0 space-y-3">
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
            <h4 className="mb-2 text-xs font-black text-slate-800">Canvas background</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Background type
                <select value={draft.canvas.mode} onChange={event=>{setDraft(current=>setColor(current,'canvas-mode',event.target.value));setDirty(true);}} className="mt-1 block min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-900"><option value="solid">Solid color</option><option value="gradient">Gradient</option></select>
              </label>
              {draft.canvas.mode==='gradient'&&<label className="text-xs font-semibold text-slate-700">Gradient angle
                <input type="number" min={0} max={360} value={draft.canvas.angle} onChange={event=>{const angle=Math.max(0,Math.min(360,Number(event.target.value)||0));setDraft(current=>({...current,canvas:{...current.canvas,angle}}));setDirty(true);}} className="mt-1 block min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-900"/>
              </label>}
            </div>
            <div className="mt-2 grid gap-2">{draft.canvas.mode==='gradient'?<>
              <ColorControl label="Gradient start color" value={draft.canvas.color} onChange={value=>{setDraft(current=>setColor(current,'canvas-start',value));setDirty(true);setError('');}}/>
              <ColorControl label="Gradient end color" value={draft.canvas.gradientTo} onChange={value=>{setDraft(current=>setColor(current,'canvas-end',value));setDirty(true);setError('');}}/>
            </>:<ColorControl label="Canvas background" value={draft.canvas.color} onChange={value=>{setDraft(current=>setColor(current,'canvas-start',value));setDirty(true);setError('');}}/>}
              <ColorControl label="Ambient glow" value={draft.canvas.ambienceColor} onChange={value=>{setDraft(current=>setColor(current,'ambient',value));setDirty(true);setError('');}}/>
            </div>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
            <h4 className="mb-2 text-xs font-black text-slate-800">Five card and panel surfaces</h4>
            <div className="grid gap-2">{draft.surfaces.map((surface,index)=><ColorControl key={index} label={'Surface '+(index+1)+' background'} value={surface.background} onChange={value=>{setDraft(current=>setColor(current,'surface-'+index,value));setDirty(true);setError('');}}/>)}</div>
          </div>
          {COLOR_TOKEN_GROUPS.map(group=><details key={group.title} open={group.title!=='Text colors (automatic contrast)'} className="rounded-lg border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer text-xs font-black text-slate-800">{group.title}</summary>
            <div className="mt-2 grid gap-2">{group.items.map(([key,label])=><ColorControl key={key} label={label} value={draft.colors[key]} disabled={AUTO_TEXT_KEYS.has(key)} onChange={value=>{setDraft(current=>setColor(current,'token-'+key,value));setDirty(true);setError('');}}/>)}</div>
          </details>)}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-xs font-bold text-slate-700">Live preview</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[0,1,2].map(index=><div key={index} className="rounded-lg border p-3 text-xs" style={{background:draft.surfaces[index].background,color:draft.surfaces[index].textColor,borderColor:draft.surfaces[index].borderColor}}><strong>Card surface {index+1}</strong><div className="mt-1">Automatic readable text</div></div>)}
          </div>
          <button type="button" className="theme-button mt-3 rounded-lg px-4 py-2 text-sm font-bold" style={{background:draft.colors.button,color:draft.colors.buttonText}}>Primary button preview</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={saving||!customName.trim()} onClick={saveCustom} className="theme-button inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"><Save className="h-4 w-4"/>Save As &amp; Apply</button>
          <button type="button" disabled={saving} onClick={cancelCustomize} className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold">Cancel</button>
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        {!customizing&&<button type="button" disabled={saving} onClick={()=>persist(draft)} className="theme-button inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"><Check className="h-4 w-4"/>Apply Theme</button>}
        {isCustomSelected&&!customizing&&<button type="button" disabled={saving} onClick={deleteCustom} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50"><Trash2 className="h-4 w-4"/>Delete Custom Theme</button>}
        <label className="ml-auto text-xs font-semibold text-slate-600">Apply scope
          <select value={scope} onChange={event=>setScope(event.target.value as 'global'|ThemeScopeId)} className="ml-2 min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"><option value="global">Global</option>{THEME_SCOPES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select>
        </label>
      </div>
      <p aria-live="polite" className={error?'text-xs font-semibold text-red-700':'text-xs text-slate-600'}>{error||message||'Choose a category and preset, or create a custom theme. Built-in presets cannot be edited or deleted.'}</p>
    </div>
  </section>;
};
