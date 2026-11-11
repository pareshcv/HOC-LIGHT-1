import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, RotateCcw, Save, X } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, hasThemeAaContrast, isValidThemeConfig, normalizeThemeConfig, readableTextColor, resolveThemeScope, THEME_PRESETS, THEME_SCOPES, ThemeColorConfig, ThemeConfig, ThemeScopeId, ThemeSurfaceConfig } from '../../theme/themeConfig';

const cloneTheme = (theme: ThemeConfig): ThemeConfig => JSON.parse(JSON.stringify(theme));
type ElementId = 'canvas'|'surface1'|'surface2'|'surface3'|'surface4'|'surface5'|'buttons'|'inputs'|'navigation'|'text'|'tables'|'overlay';
type ButtonKind = 'primary'|'secondary'|'menu'|'sign-in'|'logout'|'delete'|'success'|'warning'|'danger'|'info'|'outline'|'ghost';
const ELEMENTS: Array<[ElementId,string]> = [['canvas','Canvas'],['surface1','S1 · Outer section'],['surface2','S2 · Primary card'],['surface3','S3 · Nested card'],['surface4','S4 · Deeper card'],['surface5','S5 · Deepest panel'],['buttons','Buttons'],['inputs','Inputs'],['navigation','Navigation'],['text','Text'],['tables','Tables'],['overlay','Modal / Overlay']];
const BUTTONS: Array<[ButtonKind,string]> = [['primary','Primary'],['secondary','Secondary'],['menu','Menu'],['sign-in','Sign In'],['logout','Logout'],['delete','Delete'],['success','Success'],['warning','Warning'],['danger','Danger'],['info','Info'],['outline','Outline'],['ghost','Ghost']];
const BUTTON_COLOR_KEYS: Record<ButtonKind, Array<keyof ThemeColorConfig>> = {
  primary:['button','buttonText','buttonHover'], secondary:['buttonSecondary','buttonSecondaryText','buttonSecondaryBorder','buttonSecondaryHover'], menu:['buttonMenu','buttonMenuText','buttonMenuHover'],
  'sign-in':['buttonSignIn','buttonSignInText','buttonSignInHover'], logout:['buttonLogout','buttonLogoutText','buttonLogoutHover'], delete:['buttonDelete','buttonDeleteText','buttonDeleteHover'],
  success:['buttonSuccess','buttonSuccessText','buttonSuccessHover'], warning:['buttonWarning','buttonWarningText','buttonWarningHover'], danger:['buttonDanger','buttonDangerText','buttonDangerHover'], info:['buttonInfo','buttonInfoText','buttonInfoHover'], outline:['accent'], ghost:[]
};

const ColorField: React.FC<{label:string;value:string;onChange:(value:string)=>void}> = ({label,value,onChange}) => <label className="flex min-w-0 items-center justify-between gap-2 text-xs font-semibold text-slate-700">{label}<span className="flex min-w-0 items-center gap-1 rounded-md border border-slate-300 bg-white p-1"><input aria-label={`${label} swatch`} type="color" value={/^#[0-9a-fA-F]{6}$/.test(value)?value:'#ffffff'} onChange={e=>onChange(e.target.value)} className="h-7 w-8 cursor-pointer border-0 bg-transparent"/><input aria-label={`${label} hex`} type="text" value={value} onChange={e=>onChange(e.target.value)} pattern="^#[0-9a-fA-F]{6}$" className="w-[5.5rem] min-w-0 bg-transparent px-1 font-mono text-xs text-slate-900"/></span></label>;
const OptionField: React.FC<{label:string;value:string;options:Array<[string,string]>;onChange:(value:string)=>void}> = ({label,value,options,onChange}) => <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">{label}<select value={value} onChange={e=>onChange(e.target.value)} className="min-w-28 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs">{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
const NumberField: React.FC<{label:string;value:number;min:number;max:number;onChange:(value:number)=>void}> = ({label,value,min,max,onChange}) => <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">{label}<input type="number" min={min} max={max} value={value} onChange={e=>onChange(Math.max(min,Math.min(max,Number(e.target.value)||0)))} className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"/></label>;

function updateOverride(theme:ThemeConfig,scope:ThemeScopeId,patch:{canvas?:Partial<ThemeConfig['canvas']>;surface?:{index:number;values:Partial<ThemeSurfaceConfig>};colors?:Partial<ThemeColorConfig>}):ThemeConfig {
  const previous=theme.scopeOverrides[scope]||{inherit:false};
  const next:any={...previous,inherit:false};
  if(patch.canvas)next.canvas={...previous.canvas,...patch.canvas};
  if(patch.colors)next.colors={...previous.colors,...patch.colors};
  if(patch.surface){const surfaces=[...(previous.surfaces||Array(5).fill({}))];surfaces[patch.surface.index]={...(surfaces[patch.surface.index]||{}),...patch.surface.values};next.surfaces=surfaces;}
  return {...theme,scopeOverrides:{...theme.scopeOverrides,[scope]:next}};
}

function clearOverrideElement(theme:ThemeConfig,scope:ThemeScopeId,element:ElementId,button:ButtonKind):ThemeConfig {
  const override:any={...(theme.scopeOverrides[scope]||{inherit:false})};
  if(element==='canvas')delete override.canvas;
  else if(/^surface[1-5]$/.test(element)){const index=Number(element.slice(-1))-1;const surfaces=[...(override.surfaces||Array(5).fill({}))];surfaces[index]={};if(surfaces.every((s:any)=>!Object.keys(s||{}).length))delete override.surfaces;else override.surfaces=surfaces;}
  else if(override.colors){const keys=element==='buttons'?BUTTON_COLOR_KEYS[button]:element==='inputs'?['input','inputText','inputPlaceholder','inputBorder','inputFocus']:element==='navigation'?['navigation','navigationText','navigationActive','navigationActiveText']:element==='tables'?['table','tableAlt','tableText']:element==='overlay'?['overlay','overlayText']:['heading','body','pageText','muted','link','accent'];keys.forEach(key=>delete override.colors[key as keyof ThemeColorConfig]);if(!Object.keys(override.colors).length)delete override.colors;}
  const scopeOverrides={...theme.scopeOverrides};
  if(!override.canvas&&!override.colors&&!override.surfaces)delete scopeOverrides[scope];else scopeOverrides[scope]=override;
  return {...theme,scopeOverrides};
}

export const ThemeController: React.FC = () => {
  const {updateSettings}=useCatalogue();
  const {activeTheme,previewTheme,clearPreview,clearDashboardPresets}=useThemeController();
  const [draft,setDraft]=useState<ThemeConfig>(()=>cloneTheme(activeTheme));
  const [dirty,setDirty]=useState(false);
  const [presetMenu,setPresetMenu]=useState(false);
  const [scope,setScope]=useState<'global'|ThemeScopeId>('global');
  const [element,setElement]=useState<ElementId>('canvas');
  const [button,setButton]=useState<ButtonKind>('primary');
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [inheritScope,setInheritScope]=useState(true);

  useEffect(()=>{if(!dirty)setDraft(cloneTheme(activeTheme));},[activeTheme,dirty]);
  useEffect(()=>{previewTheme(draft);return()=>clearPreview();},[draft,previewTheme,clearPreview]);
  useEffect(()=>{if(scope==='global'){setInheritScope(true);return;}setInheritScope(draft.scopeOverrides[scope]?.inherit??true);},[scope,draft.scopeOverrides]);

  const effectiveTheme=useMemo(()=>scope==='global'?draft:resolveThemeScope(draft,scope),[draft,scope]);
  const selectedPreset=THEME_PRESETS.find(p=>p.presetId===(draft.basePresetId||draft.presetId))||DEFAULT_THEME_CONFIG;
  const edit=(next:ThemeConfig)=>{setDraft(next);setDirty(true);setMessage('');setError('');};
  const setScopeInheritance=(inherit:boolean)=>{
    if(scope==='global')return;
    setInheritScope(inherit);const scopeOverrides={...draft.scopeOverrides};
    if(inherit)delete scopeOverrides[scope];else scopeOverrides[scope]={...(scopeOverrides[scope]||{}),inherit:false};
    edit({...draft,scopeOverrides});
  };
  const patchCanvas=(patch:Partial<ThemeConfig['canvas']>)=>edit(scope==='global'?{...draft,canvas:{...effectiveTheme.canvas,...patch}}:updateOverride(draft,scope,{canvas:patch}));
  const patchSurface=(index:number,patch:Partial<ThemeSurfaceConfig>)=>{
    if(scope!=='global'){edit(updateOverride(draft,scope,{surface:{index,values:patch}}));return;}
    const surfaces=[...draft.surfaces] as ThemeConfig['surfaces'];surfaces[index]={...surfaces[index],...patch};edit({...draft,surfaces});
  };
  const patchColors=(patch:Partial<ThemeColorConfig>)=>{const values=patch.accent&&!patch.link?{...patch,link:patch.accent}:patch;edit(scope==='global'?{...draft,colors:{...effectiveTheme.colors,...values}}:updateOverride(draft,scope,{colors:values}));};
  const selectPreset=(preset:ThemeConfig)=>{const saved=draft.presetLibrary?.[preset.presetId];const selected=saved?{...draft,...saved}:cloneTheme(preset);const globalSelection=scope==='global';if(globalSelection)clearDashboardPresets();edit({...selected,presetLibrary:draft.presetLibrary,scopeOverrides:globalSelection?{}:draft.scopeOverrides});};
  const cancel=()=>{setDraft(cloneTheme(activeTheme));setDirty(false);setError('');setMessage('Preview discarded.');clearPreview();};
  const saveAsCustom=()=>edit({...draft,presetId:'custom',basePresetId:draft.basePresetId||draft.presetId,name:draft.presetId==='custom'?draft.name:`${draft.name} Custom`.slice(0,80)});
  const resetElement=()=>{
    if(scope!=='global'){edit(clearOverrideElement(draft,scope,element,button));return;}
    const base=selectedPreset;
    if(element==='canvas'){edit({...draft,canvas:cloneTheme(base).canvas});return;}
    if(/^surface[1-5]$/.test(element)){const index=Number(element.slice(-1))-1;const surfaces=[...draft.surfaces] as ThemeConfig['surfaces'];surfaces[index]=cloneTheme(base).surfaces[index];edit({...draft,surfaces});return;}
    const keys=element==='buttons'?BUTTON_COLOR_KEYS[button]:element==='inputs'?['input','inputText','inputPlaceholder','inputBorder','inputFocus']:element==='navigation'?['navigation','navigationText','navigationActive','navigationActiveText']:element==='tables'?['table','tableAlt','tableText']:element==='overlay'?['overlay','overlayText']:['heading','body','pageText','muted','link','accent'];
    const colors={...draft.colors};keys.forEach(key=>{(colors as any)[key]=(base.colors as any)[key];});edit({...draft,colors});
  };
  const save=async()=>{
    if(!isValidThemeConfig(draft)){setError('Theme settings are invalid or a text/button combination is below WCAG AA contrast.');return;}
    setSaving(true);setError('');setMessage('');
    try{const selectedPreset=THEME_PRESETS.find(preset=>preset.presetId===draft.presetId);const presetLibrary={...(draft.presetLibrary||{}),[draft.presetId]:{presetId:draft.presetId,name:selectedPreset?.name||draft.name,canvas:draft.canvas,surfaces:draft.surfaces,colors:draft.colors}};const globalSave=scope==='global';if(globalSave)clearDashboardPresets();const payload={...draft,scopeOverrides:globalSave?{}:draft.scopeOverrides,presetLibrary,version:3 as const};const result=await updateSettings({themeConfig:payload});const saved=normalizeThemeConfig(result.themeConfig||payload);setDraft(cloneTheme(saved));setDirty(false);clearPreview();setMessage(globalSave?'Theme saved and applied across all dashboards.':'Theme saved for the selected dashboard scope.');}
    catch(reason){setError(reason instanceof Error?reason.message:'Theme could not be saved.');}finally{setSaving(false);}
  };
  const surfaceIndex=element.startsWith('surface')?Number(element.slice(-1))-1:-1;
  const surface=surfaceIndex>=0?effectiveTheme.surfaces[surfaceIndex]:null;
  const buttonKeys=BUTTON_COLOR_KEYS[button];
  const colorFields: Array<[keyof ThemeColorConfig,string]> = element==='buttons' ? buttonKeys.map(key=>[key,({button:'Primary background',buttonText:'Button text',buttonHover:'Hover',buttonSecondary:'Secondary background',buttonSecondaryText:'Secondary text',buttonSecondaryBorder:'Border',buttonSecondaryHover:'Hover',buttonMenu:'Menu background',buttonMenuText:'Menu text',buttonMenuHover:'Hover',buttonSignIn:'Sign In background',buttonSignInText:'Sign In text',buttonSignInHover:'Hover',buttonLogout:'Logout background',buttonLogoutText:'Logout text',buttonLogoutHover:'Hover',buttonDelete:'Delete background',buttonDeleteText:'Delete text',buttonDeleteHover:'Hover',buttonSuccess:'Success background',buttonSuccessText:'Success text',buttonSuccessHover:'Hover',buttonWarning:'Warning background',buttonWarningText:'Warning text',buttonWarningHover:'Hover',buttonDanger:'Danger background',buttonDangerText:'Danger text',buttonDangerHover:'Hover',buttonInfo:'Info background',buttonInfoText:'Info text',buttonInfoHover:'Hover',accent:'Outline color'} as Record<string,string>)[key]||String(key)])
    :element==='inputs'?[['input','Background'],['inputText','Text'],['inputPlaceholder','Placeholder'],['inputBorder','Border'],['inputFocus','Focus ring']]
    :element==='navigation'?[['navigation','Background'],['navigationText','Text'],['navigationActive','Active background'],['navigationActiveText','Active text']]
    :element==='tables'?[['table','Table background'],['tableAlt','Alternate row'],['tableText','Table text']]
    :element==='overlay'?[['overlay','Overlay background'],['overlayText','Overlay text']]
    :element==='text'?[['pageText','Page text'],['heading','Headings'],['body','Body text'],['muted','Muted text'],['link','Links'],['accent','Accent']]:[];
  const previewBg=surface?.background||(element==='canvas'?effectiveTheme.canvas.color:effectiveTheme.surfaces[1].background);
  const previewText=surface?(surface.textMode==='auto'?readableTextColor(surface.background):surface.textColor):element==='canvas'?effectiveTheme.colors.pageText:effectiveTheme.surfaces[1].textColor;
  const warning=!hasThemeAaContrast(effectiveTheme);

  return <section id="theme-controller" data-theme-surface-level="2" className="theme-controller rounded-xl border border-slate-300 bg-white p-3 text-slate-900 shadow-sm sm:p-4" aria-labelledby="theme-controller-title">
    <h2 id="theme-controller-title" className="flex items-center justify-between gap-3 text-sm font-black">Theme Manager <span className="text-xs font-semibold text-slate-500">{activeTheme.name} · {THEME_PRESETS.length} business presets</span></h2>
    <div className="mt-3 space-y-3">
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(220px,1.4fr)_minmax(150px,1fr)_minmax(145px,1fr)_auto]">
        <div className="relative min-w-0">
          <label className="mb-1 block text-[11px] font-bold text-slate-600">Theme preset</label>
          <button type="button" aria-haspopup="listbox" aria-expanded={presetMenu} onClick={()=>setPresetMenu(!presetMenu)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-bold"><span className="flex min-w-0 items-center gap-2"><i className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20" style={{background:selectedPreset.canvas.color}}/><span className="truncate">{draft.name}</span></span><ChevronDown className="h-4 w-4 shrink-0"/></button>
          {presetMenu&&<div data-theme-surface-level="3" role="listbox" aria-label="Available themes" className="absolute left-0 top-full z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-300 bg-white p-1 shadow-xl">{THEME_PRESETS.map(p=><button key={p.presetId} type="button" role="option" aria-selected={selectedPreset.presetId===p.presetId} onClick={()=>{selectPreset(p);setPresetMenu(false);}} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-slate-100"><i className="h-3 w-3 shrink-0 rounded-full border border-black/20" style={{background:p.canvas.color}}/><span className="flex-1 truncate">{p.name}</span>{selectedPreset.presetId===p.presetId&&<Check className="h-3.5 w-3.5"/>}</button>)}</div>}
        </div>
        <label className="text-[11px] font-bold text-slate-600">Scope<select value={scope} onChange={e=>setScope(e.target.value as 'global'|ThemeScopeId)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"><option value="global">Global</option>{THEME_SCOPES.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label className="text-[11px] font-bold text-slate-600">Element<select value={element} onChange={e=>setElement(e.target.value as ElementId)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900">{ELEMENTS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        {element==='buttons'&&<label className="text-[11px] font-bold text-slate-600">Button type<select value={button} onChange={e=>setButton(e.target.value as ButtonKind)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900">{BUTTONS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
      </div>

      {scope!=='global'&&<label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={inheritScope} onChange={e=>setScopeInheritance(e.target.checked)}/>Inherit global theme for {THEME_SCOPES.find(x=>x.id===scope)?.label}</label>}
      <div data-theme-surface-level="3" className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="grid gap-x-5 gap-y-2 md:grid-cols-2">
          {element==='canvas'&&<><OptionField label="Background" value={effectiveTheme.canvas.mode} options={[["solid","Solid"],["gradient","Gradient"]]} onChange={v=>patchCanvas({mode:v as ThemeConfig['canvas']['mode']})}/><ColorField label="Start color" value={effectiveTheme.canvas.color} onChange={v=>patchCanvas({color:v})}/>{effectiveTheme.canvas.mode==='gradient'&&<ColorField label="End color" value={effectiveTheme.canvas.gradientTo} onChange={v=>patchCanvas({gradientTo:v})}/>}<NumberField label="Gradient angle" value={effectiveTheme.canvas.angle} min={0} max={360} onChange={v=>patchCanvas({angle:v})}/><OptionField label="Ambience" value={effectiveTheme.canvas.ambience} options={[["none","None"],["soft","Soft"],["glow","Glow"]]} onChange={v=>patchCanvas({ambience:v as ThemeConfig['canvas']['ambience']})}/><ColorField label="Ambience color" value={effectiveTheme.canvas.ambienceColor} onChange={v=>patchCanvas({ambienceColor:v})}/><NumberField label="Ambience strength (%)" value={Math.round(effectiveTheme.canvas.ambienceOpacity*100)} min={0} max={30} onChange={v=>patchCanvas({ambienceOpacity:v/100})}/></>}
          {surface&&<><ColorField label="Background" value={surface.background} onChange={v=>patchSurface(surfaceIndex,{background:v})}/><OptionField label="Foreground" value={surface.textMode} options={[["auto","Automatic AA readable"],["manual","Manual override"]]} onChange={v=>patchSurface(surfaceIndex,{textMode:v as ThemeSurfaceConfig['textMode']})}/>{surface.textMode==='manual'&&<ColorField label="Text color" value={surface.textColor} onChange={v=>patchSurface(surfaceIndex,{textColor:v})}/>}<OptionField label="Ambience" value={surface.ambience} options={[["none","None"],["soft","Soft"],["glow","Glow"]]} onChange={v=>patchSurface(surfaceIndex,{ambience:v as ThemeSurfaceConfig['ambience']})}/><ColorField label="Ambience color" value={surface.ambienceColor} onChange={v=>patchSurface(surfaceIndex,{ambienceColor:v})}/><NumberField label="Ambience strength (%)" value={Math.round(surface.ambienceOpacity*100)} min={0} max={30} onChange={v=>patchSurface(surfaceIndex,{ambienceOpacity:v/100})}/><label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={surface.borderEnabled} onChange={e=>patchSurface(surfaceIndex,{borderEnabled:e.target.checked})}/>Border on</label><ColorField label="Border color" value={surface.borderColor} onChange={v=>patchSurface(surfaceIndex,{borderColor:v})}/><NumberField label="Border width (px)" value={surface.borderWidth} min={0} max={8} onChange={v=>patchSurface(surfaceIndex,{borderWidth:v})}/><OptionField label="Border style" value={surface.borderStyle} options={[["solid","Solid"],["dashed","Dashed"],["dotted","Dotted"]]} onChange={v=>patchSurface(surfaceIndex,{borderStyle:v as ThemeSurfaceConfig['borderStyle']})}/><NumberField label="Radius (px)" value={surface.radius} min={0} max={40} onChange={v=>patchSurface(surfaceIndex,{radius:v})}/><NumberField label="Shadow / elevation (0–5)" value={surface.shadow} min={0} max={5} onChange={v=>patchSurface(surfaceIndex,{shadow:v})}/><ColorField label="Shadow color" value={surface.shadowColor} onChange={v=>patchSurface(surfaceIndex,{shadowColor:v})}/><NumberField label="Shadow strength (%)" value={Math.round(surface.shadowOpacity*100)} min={0} max={50} onChange={v=>patchSurface(surfaceIndex,{shadowOpacity:v/100})}/></>}
          {colorFields.map(([key,label])=><ColorField key={key} label={label} value={effectiveTheme.colors[key]} onChange={v=>patchColors({[key]:v})}/>)}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <div className="min-w-0 flex-1 rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold" style={{background:previewBg,color:previewText,borderColor:surface?.borderEnabled?surface.borderColor:undefined,borderRadius:surface?.radius}}><span className="mr-2 inline-block rounded px-2 py-1 text-[10px] font-black" style={{background:effectiveTheme.colors.button,color:ensureTextContrast(effectiveTheme.colors.buttonText,effectiveTheme.colors.button)}}>Sample action</span>Live theme sample · readable foreground</div>
          <div className="flex flex-wrap gap-1.5"><button type="button" onClick={resetElement} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold"><RotateCcw className="h-3.5 w-3.5"/>Reset element</button></div>
        </div>
        {warning&&<p role="alert" className="mt-2 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-950">Contrast warning: adjust manual text or button foregrounds to reach 4.5:1.</p>}
      </div>
      {(message||error)&&<div role={error?'alert':'status'} className={`rounded-md px-2.5 py-2 text-xs font-semibold ${error?'bg-rose-100 text-rose-900':'bg-emerald-100 text-emerald-900'}`}>{error||message}</div>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={cancel} disabled={!dirty||saving} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"><X className="h-3.5 w-3.5"/>Cancel / Discard</button><button type="button" onClick={()=>void save()} disabled={!dirty||saving} className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"><Save className="h-3.5 w-3.5"/>{saving?'Saving…':'Apply / Save globally'}</button>{!dirty&&<span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800"><Check className="h-3.5 w-3.5"/>Saved</span>}</div>
    </div>
  </section>;
};
