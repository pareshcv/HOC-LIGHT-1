import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Save, X } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { DEFAULT_THEME_CONFIG, hasThemeAaContrast, THEME_PRESETS, ThemeConfig, ThemeSurfaceConfig } from '../../theme/themeConfig';

const cloneTheme = (theme: ThemeConfig): ThemeConfig => JSON.parse(JSON.stringify(theme));
type Scope = 'global' | 'public' | 'admin' | 'accounting' | 'sales-rep' | 'sales-head' | 'customer' | 'factory' | 'production' | 'store-keeper' | 'pcb-party';
type ElementName = 'canvas' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'buttons' | 'inputs' | 'navigation' | 'text' | 'tables' | 'modal';
type ColorPair = { background: string; foreground: string; hover?: string; border?: string };
type ButtonName = 'Primary' | 'Secondary' | 'Menu' | 'Sign In' | 'Logout' | 'Success' | 'Warning' | 'Danger' | 'Info';
type ButtonOption = [name: ButtonName, background: keyof ThemeConfig['colors'], foreground: keyof ThemeConfig['colors'], hover?: keyof ThemeConfig['colors']];

const BUTTON_OPTIONS: ButtonOption[] = [
  ['Primary','button','buttonText','buttonHover'],['Secondary','buttonSecondary','buttonSecondaryText'],['Menu','buttonMenu','buttonMenuText'],
  ['Sign In','buttonSignIn','buttonSignInText'],['Logout','buttonLogout','buttonLogoutText'],['Success','buttonSuccess','buttonSuccessText'],
  ['Warning','buttonWarning','buttonWarningText'],['Danger','buttonDanger','buttonDangerText'],['Info','buttonInfo','buttonInfoText'],
];

const scopeNames: Array<[Scope, string]> = [
  ['global','Global'],['public','Public Website'],['admin','Admin'],['accounting','Accounting'],['sales-rep','Sales Rep'],
  ['sales-head','Sales Head'],['customer','Customer'],['factory','Factory'],['production','Production'],['store-keeper','Store Keeper'],['pcb-party','PCB Mounting Party'],
];

const ColorField: React.FC<{label:string;value:string;onChange:(value:string)=>void}> = ({label,value,onChange}) => <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-700">{label}<span className="flex items-center gap-2 rounded-md border border-slate-300 bg-white p-1"><input aria-label={`${label} color`} type="color" value={value} onChange={e=>onChange(e.target.value)} className="h-7 w-9 border-0 bg-transparent"/><input aria-label={`${label} hex`} value={value} onChange={e=>onChange(e.target.value)} className="min-w-0 flex-1 bg-transparent px-1 font-mono text-xs text-slate-900 outline-none"/></span></label>;

function safeSurface(theme: ThemeConfig, index: number): ThemeSurfaceConfig { return theme.surfaces[index]; }

export const ThemeController: React.FC = () => {
  const { updateSettings } = useCatalogue();
  const { activeTheme, previewTheme, clearPreview } = useThemeController();
  const [draft,setDraft] = useState<ThemeConfig>(()=>cloneTheme(activeTheme));
  const [scope,setScope] = useState<Scope>('global');
  const [customizing,setCustomizing] = useState(false);
  const [element,setElement] = useState<ElementName>('canvas');
  const [button,setButton] = useState<ButtonName>('Primary');
  const [open,setOpen] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [customName,setCustomName] = useState('');

  useEffect(()=>{ if(!dirty){const scoped=scope==='global'?activeTheme:activeTheme.scopeOverrides?.[scope]||activeTheme;setDraft(cloneTheme(scoped));} },[activeTheme,dirty,scope]);
  useEffect(()=>{ if(open) previewTheme(scope==='global'?draft:{...activeTheme,scopeOverrides:{...(activeTheme.scopeOverrides||{}),[scope]:draft}}); else clearPreview(); return ()=>clearPreview(); },[draft,scope,activeTheme,open,previewTheme,clearPreview]);
  const selectedPreset = useMemo(()=>THEME_PRESETS.find(p=>p.presetId===(draft.basePresetId||draft.presetId)) || DEFAULT_THEME_CONFIG,[draft.presetId,draft.basePresetId]);

  const edit=(next:ThemeConfig)=>{ setDraft(next); setDirty(true); setMessage(''); setError(''); };
  const patchSurface=(index:number,patch:Partial<ThemeSurfaceConfig>)=>{
    const surfaces=[...draft.surfaces] as ThemeConfig['surfaces']; surfaces[index]={...surfaces[index],...patch}; edit({...draft,surfaces});
  };
  const setColor=(key:keyof ThemeConfig['colors'],value:string)=>edit({...draft,colors:{...draft.colors,[key]:value}});
  const changeScope=(next:Scope)=>{
    setScope(next);
    if(next==='global') setDraft(cloneTheme(activeTheme));
    else {
      const saved=activeTheme.scopeOverrides?.[next];
      setDraft(cloneTheme(saved&&typeof saved==='object'?saved:activeTheme));
    }
    setDirty(false);setError('');setMessage('');
  };
  const currentButton=BUTTON_OPTIONS.find(item=>item[0]===button) || BUTTON_OPTIONS[0];
  const buttonPair:ColorPair={background:String(draft.colors[currentButton[1]] || draft.colors.button),foreground:String(draft.colors[currentButton[2]] || draft.colors.buttonText),hover:currentButton[3] ? String(draft.colors[currentButton[3]] || draft.colors.button) : undefined};

  const discard=()=>{const baseline=scope==='global'?activeTheme:activeTheme.scopeOverrides?.[scope]||activeTheme;setDraft(cloneTheme(baseline));setDirty(false);setError('');setMessage('Changes discarded.');clearPreview();};
  const resetElement=()=>{
    const preset=selectedPreset;
    if(['S1','S2','S3','S4','S5'].includes(element)){const i=Number(element.slice(1))-1;patchSurface(i,preset.surfaces[i]);return;}
    if(element==='canvas'){edit({...draft,canvas:cloneTheme(preset).canvas});return;}
    if(element==='buttons'){
      const fresh=cloneTheme(preset); const keys:Array<keyof ThemeConfig['colors']>=[currentButton[1],currentButton[2]]; if(currentButton[3]) keys.push(currentButton[3]);
      const colors={...draft.colors}; keys.forEach(k=>{(colors as any)[k]=(fresh.colors as any)[k];}); edit({...draft,colors});return;
    }
    if(element==='inputs'){const c=cloneTheme(preset).colors;edit({...draft,colors:{...draft.colors,input:c.input,inputText:c.inputText,inputBorder:c.inputBorder,inputFocus:c.inputFocus}});return;}
    if(element==='navigation'){const c=cloneTheme(preset).colors;edit({...draft,colors:{...draft.colors,navigation:c.navigation,navigationText:c.navigationText,navigationActive:c.navigationActive,navigationActiveText:c.navigationActiveText,buttonMenu:c.buttonMenu,buttonMenuText:c.buttonMenuText}});return;}
    if(element==='text'){const c=cloneTheme(preset).colors;edit({...draft,colors:{...draft.colors,heading:c.heading,body:c.body,muted:c.muted,link:c.link}});return;}
    if(element==='tables'){const c=cloneTheme(preset).colors;edit({...draft,colors:{...draft.colors,table:c.table,tableAlt:c.tableAlt,tableText:c.tableText}});return;}
    if(element==='modal'){const c=cloneTheme(preset).colors;edit({...draft,colors:{...draft.colors,overlay:c.overlay,overlayText:c.overlayText}});}
  };

  const save=async()=>{
    if(!dirty){setMessage('No unsaved changes.');return;}
    setSaving(true);setError('');
    try{
      const next=scope==='global'?draft:{...activeTheme,scopeOverrides:{...(activeTheme.scopeOverrides||{}),[scope]:draft}};
      const result=await updateSettings({themeConfig:next});
      const saved=result.themeConfig||next;setDraft(cloneTheme(saved));setDirty(false);clearPreview();setMessage(scope==='global'?'Theme saved globally.':`Theme saved for ${scopeNames.find(x=>x[0]===scope)?.[1]}.`);
    }catch(reason){setError(reason instanceof Error?reason.message:'Theme could not be saved.');}
    finally{setSaving(false);}
  };

  const presetChange=(id:string)=>{const preset=THEME_PRESETS.find(p=>p.presetId===id);if(preset)edit({...cloneTheme(preset),scopeOverrides:draft.scopeOverrides});};
  const saveCustom=()=>{
    const name=customName.trim()||`${draft.name} Custom`;
    edit({...draft,presetId:`custom-${Date.now()}`,basePresetId:draft.basePresetId||draft.presetId,name:name.slice(0,80)});setMessage('Custom copy ready. Save it to keep these changes.');
  };
  const surfaceIndex=['S1','S2','S3','S4','S5'].indexOf(element);
  const surface=surfaceIndex>=0?safeSurface(draft,surfaceIndex):null;
  const contrastWarning=!hasThemeAaContrast(draft);

  return <details id="theme-controller" className="theme-controller rounded-xl border border-[var(--theme-input-border)] bg-[var(--theme-surface-1)] p-3 text-[var(--theme-body)]" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer list-none text-base font-black text-[var(--theme-heading)]">Theme Manager <span className="ml-2 text-xs font-medium text-[var(--theme-muted)]">{activeTheme.name}</span></summary>
    <div className="mt-3 space-y-3">
      <div className="grid gap-2 md:grid-cols-[minmax(200px,1.4fr)_minmax(145px,1fr)_minmax(140px,1fr)]">
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">Theme preset
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-sm border border-slate-400" style={{background:draft.colors.accent}}/><select value={draft.basePresetId||draft.presetId} onChange={e=>presetChange(e.target.value)} className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900">
            {THEME_PRESETS.map(p=><option key={p.presetId} value={p.presetId} style={{backgroundColor:p.canvas.color,color:p.colors.body}}>● {p.name}</option>)}
          </select></span>
        </label>
        {!customizing&&<button type="button" onClick={()=>setCustomizing(true)} className="self-end rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800">Customize</button>}
        {customizing&&<label className="flex flex-col gap-1 text-xs font-bold text-slate-700">Scope<select value={scope} onChange={e=>changeScope(e.target.value as Scope)} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900">{scopeNames.map(([v,n])=><option key={v} value={v}>{n}{v!=='global'?' · Inherit global when empty':''}</option>)}</select></label>}
        {customizing&&<label className="flex flex-col gap-1 text-xs font-bold text-slate-700">Element<select value={element} onChange={e=>setElement(e.target.value as ElementName)} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900">{[['canvas','Canvas'],['S1','S1 · Main section'],['S2','S2 · Primary card'],['S3','S3 · Inner card'],['S4','S4 · Deeper card'],['S5','S5 · Deepest panel'],['buttons','Buttons'],['inputs','Inputs'],['navigation','Navigation'],['text','Text'],['tables','Tables'],['modal','Modal / Overlay']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>}
      </div>

      {customizing&&<>
      <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
        {surface && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ColorField label="Background" value={surface.background} onChange={background=>patchSurface(surfaceIndex,{background})}/>
          <ColorField label="Text" value={surface.textColor} onChange={textColor=>patchSurface(surfaceIndex,{textColor,textMode:'manual'})}/>
          <ColorField label="Border" value={surface.borderColor} onChange={borderColor=>patchSurface(surfaceIndex,{borderColor,borderEnabled:true})}/>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Border<select value={surface.borderEnabled?'on':'off'} onChange={e=>patchSurface(surfaceIndex,{borderEnabled:e.target.value==='on'})} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"><option value="on">On</option><option value="off">Off</option></select></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Border width<input type="number" min="0" max="8" value={surface.borderWidth} onChange={e=>patchSurface(surfaceIndex,{borderWidth:Math.max(0,Math.min(8,Number(e.target.value)||0))})} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"/></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Radius<input type="number" min="0" max="40" value={surface.radius} onChange={e=>patchSurface(surfaceIndex,{radius:Math.max(0,Math.min(40,Number(e.target.value)||0))})} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"/></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Shadow<select value={surface.shadow} onChange={e=>patchSurface(surfaceIndex,{shadow:Number(e.target.value)})} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm">{[0,1,2,3,4,5].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
          <ColorField label="Shadow color" value={surface.shadowColor||'#0F172A'} onChange={shadowColor=>patchSurface(surfaceIndex,{shadowColor})}/>
          <ColorField label="Ambience color" value={surface.ambientColor||draft.colors.accent} onChange={ambientColor=>patchSurface(surfaceIndex,{ambientColor})}/>
          <div className="sm:col-span-2 lg:col-span-4 rounded-md px-3 py-2 text-sm font-semibold" style={{background:surface.background,color:surface.textColor,border:surface.borderEnabled?`${surface.borderWidth}px ${surface.borderStyle} ${surface.borderColor}`:'none',borderRadius:surface.radius,boxShadow:surface.shadow?`0 2px ${surface.shadow*4}px ${draft.colors.accent}22`:'none'}}>Live sample · {element}</div>
        </div>}
        {element==='canvas'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><ColorField label="Canvas start" value={draft.canvas.color} onChange={color=>edit({...draft,canvas:{...draft.canvas,mode:'gradient',color}})}/><ColorField label="Canvas end" value={draft.canvas.gradientTo} onChange={gradientTo=>edit({...draft,canvas:{...draft.canvas,mode:'gradient',gradientTo}})}/><ColorField label="Page text" value={draft.colors.body} onChange={body=>edit({...draft,colors:{...draft.colors,body,heading:body}})}/><ColorField label="Ambient tint" value={draft.colors.accent} onChange={accent=>edit({...draft,colors:{...draft.colors,accent}})}/></div>}
        {element==='buttons'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Button type<select value={button} onChange={e=>setButton(e.target.value as ButtonName)} className="rounded-md border border-slate-300 bg-white px-2 py-2 text-sm">{BUTTON_OPTIONS.map(([name])=><option key={name}>{name}</option>)}</select></label><ColorField label="Background" value={buttonPair.background} onChange={v=>setColor(currentButton[1],v)}/><ColorField label="Text" value={buttonPair.foreground} onChange={v=>setColor(currentButton[2],v)}/>{currentButton[3]&&<ColorField label="Hover" value={buttonPair.hover||buttonPair.background} onChange={v=>setColor(currentButton[3]!,v)}/>}<div className="col-span-full rounded-md p-2"><button type="button" className="rounded-md px-3 py-2 text-xs font-bold" style={{background:buttonPair.background,color:buttonPair.foreground}}>{button} sample</button></div></div>}
        {element==='inputs'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><ColorField label="Input background" value={draft.colors.input} onChange={input=>setColor('input',input)}/><ColorField label="Text" value={draft.colors.inputText} onChange={inputText=>setColor('inputText',inputText)}/><ColorField label="Border" value={draft.colors.inputBorder} onChange={inputBorder=>setColor('inputBorder',inputBorder)}/><ColorField label="Focus ring" value={draft.colors.inputFocus||draft.colors.accent} onChange={inputFocus=>setColor('inputFocus',inputFocus)}/></div>}
        {element==='navigation'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([['navigation','Background'],['navigationText','Text'],['navigationActive','Active background'],['navigationActiveText','Active text']] as const).map(([key,label])=><ColorField key={key} label={label} value={draft.colors[key]} onChange={v=>setColor(key,v)}/>)}</div>}
        {element==='text'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([['heading','Headings'],['body','Body'],['muted','Muted'],['link','Links']] as const).map(([key,label])=><ColorField key={key} label={label} value={draft.colors[key]} onChange={v=>setColor(key,v)}/>)}</div>}
        {element==='tables'&&<div className="grid gap-3 sm:grid-cols-3">{([['table','Row background'],['tableAlt','Alternate row'],['tableText','Text']] as const).map(([key,label])=><ColorField key={key} label={label} value={draft.colors[key]} onChange={v=>setColor(key,v)}/>)}</div>}
        {element==='modal'&&<div className="grid gap-3 sm:grid-cols-2"><ColorField label="Overlay background" value={draft.colors.overlay} onChange={overlay=>setColor('overlay',overlay)}/><ColorField label="Overlay text" value={draft.colors.overlayText} onChange={overlayText=>setColor('overlayText',overlayText)}/></div>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={()=>void save()} disabled={saving||!dirty} className="inline-flex items-center gap-1 rounded-md bg-[var(--theme-button)] px-3 py-2 text-xs font-bold text-[var(--theme-button-text)] disabled:opacity-50"><Save size={14}/>{saving?'Saving…':'Apply / Save'}</button>
        <button type="button" onClick={discard} disabled={!dirty||saving} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 disabled:opacity-50"><X size={14}/>Cancel / Discard</button>
        <button type="button" onClick={resetElement} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"><RotateCcw size={14}/>Reset element</button>
        <input aria-label="Custom theme name" value={customName} onChange={e=>setCustomName(e.target.value)} placeholder="Custom theme name" className="min-w-36 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs"/>
        <button type="button" onClick={saveCustom} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800">Save as Custom</button>
        {!dirty&&<span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800"><Check size={14}/>Saved</span>}
      </div>
      {(message||error)&&<p role={error?'alert':'status'} className={`rounded-md px-3 py-2 text-xs font-semibold ${error?'bg-rose-100 text-rose-900':'bg-emerald-100 text-emerald-900'}`}>{error||message}</p>}
      {contrastWarning&&<p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">Some supplied foreground/background pairs are below WCAG AA contrast. Preset values remain unchanged; adjust the selected text or background if needed.</p>}
      <p className="text-[11px] text-slate-500">Preset definitions stay unchanged. Customize edits a copy and preview changes until you discard or save.</p>
      </>}
    </div>
  </details>;
};
