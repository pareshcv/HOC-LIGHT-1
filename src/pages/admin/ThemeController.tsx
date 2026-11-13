import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Save, Trash2 } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { DEFAULT_THEME_CONFIG, ensureTextContrast, hasThemeAaContrast, isValidThemeConfig, normalizeThemeConfig, readableTextColor, THEME_PRESETS, THEME_SCOPES, ThemeConfig, ThemePresetSnapshot, ThemeScopeId } from '../../theme/themeConfig';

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
  colors.input=theme.surfaces[1].background;colors.inputText=readable(colors.input);colors.inputPlaceholder=readable(colors.input);
  colors.table=theme.surfaces[0].background;colors.tableAlt=theme.surfaces[1].background;colors.tableText=readable(colors.table);
  colors.navigation=theme.surfaces[3].background;colors.navigationText=readable(colors.navigation);
  colors.navigationActive=colors.button;colors.navigationActiveText=readable(colors.navigationActive);
  colors.overlayText=readable(colors.overlay);
  const surfaces=theme.surfaces.map(surface=>({...surface,textColor:readable(surface.background),textMode:'auto' as const}));
  return {...theme,surfaces,colors};
}

function setColor(theme:ThemeConfig,role:string,value:string):ThemeConfig {
  let next=cloneTheme(theme);
  if(role==='canvas'){
    next.canvas={...next.canvas,mode:'solid',color:value,gradientTo:value};
  } else if(role==='ambient'){
    next.canvas={...next.canvas,ambience:'soft',ambienceColor:value};
    next.surfaces=next.surfaces.map(surface=>({...surface,ambience:'soft',ambienceColor:value}));
  } else if(role==='button'){
    next.colors={...next.colors,accent:value,button:value,buttonSignIn:value,buttonMenu:value,buttonHover:darken(value),buttonSignInHover:darken(value),buttonMenuHover:darken(value),navigationActive:value};
  } else if(role==='button-secondary'){
    next.colors={...next.colors,buttonSecondary:value,buttonSecondaryHover:darken(value),buttonSecondaryBorder:value};
  } else if(role.startsWith('surface-')){
    const index=Number(role.slice(8));
    const surfaces=[...next.surfaces] as ThemeConfig['surfaces'];
    surfaces[index]={...surfaces[index],background:value,textColor:readable(value),textMode:'auto'};
    next.surfaces=surfaces;
  }
  return withAutomaticText(next);
}

function snapshot(theme:ThemeConfig):ThemePresetSnapshot {
  return {presetId:theme.presetId,name:theme.name,basePresetId:theme.basePresetId,canvas:theme.canvas,surfaces:theme.surfaces,colors:theme.colors,semanticTokens:theme.semanticTokens};
}

export const ThemeController: React.FC = () => {
  const {updateSettings}=useCatalogue();
  const {activeTheme,previewTheme,clearPreview,clearDashboardPresets}=useThemeController();
  const [scope,setScope]=useState<'global'|ThemeScopeId>('global');
  const [categoryId,setCategoryId]=useState<CategoryId>(()=>categoryFor(activeTheme));
  const initialCategory=CATEGORIES.find(item=>item.id===categoryFor(activeTheme))||CATEGORIES[0];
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
    const saved=activeTheme.presetLibrary?.[id];
    if(saved)return {...cloneTheme(DEFAULT_THEME_CONFIG),...JSON.parse(JSON.stringify(saved)),presetId:id,basePresetId:saved.basePresetId||category.presetIds[0],scopeOverrides:activeTheme.scopeOverrides,presetLibrary:activeTheme.presetLibrary||{}};
    const preset=presetById(id);
    return preset?{...cloneTheme(preset),presetLibrary:activeTheme.presetLibrary||{},scopeOverrides:activeTheme.scopeOverrides}:null;
  };
  const chooseCategory=(id:CategoryId)=>{
    const next=CATEGORIES.find(item=>item.id===id)||CATEGORIES[0];
    const first=next.presetIds[0];
    setCategoryId(next.id);setSelectedId(first);setCustomizing(false);setDirty(false);setError('');
    const theme=themeFromId(first)||DEFAULT_THEME_CONFIG;setDraft(cloneTheme(theme));
  };
  const chooseTheme=(id:string)=>{
    if(id===CUSTOMIZE){
      const seed=themeFromId(category.presetIds[0])||DEFAULT_THEME_CONFIG;
      setDraft(withAutomaticText({...cloneTheme(seed),presetLibrary:activeTheme.presetLibrary||{},scopeOverrides:activeTheme.scopeOverrides}));
      setSelectedId(CUSTOMIZE);setCustomizing(true);setCustomName('');setDirty(true);setMessage('Customize the first preset in this category, then name and save it.');setError('');
      return;
    }
    const theme=themeFromId(id);if(!theme)return;
    setSelectedId(id);setDraft(cloneTheme(theme));setCustomizing(false);setDirty(false);setError('');setMessage('Preset loaded. Select Apply to use it.');
  };
  const persist=async(theme:ThemeConfig,customId?:string)=>{
    if(!isValidThemeConfig(theme)){setError('Some colors do not meet the required readable contrast. Adjust the background or card colors and try again.');return false;}
    setSaving(true);setError('');setMessage('');
    try{
      const library=theme.presetLibrary||activeTheme.presetLibrary||{};
      const payload:ThemeConfig=scope==='global'
        ? {...theme,presetLibrary:library,scopeOverrides:activeTheme.scopeOverrides}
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
    const theme=withAutomaticText({...cloneTheme(draft),presetId:id,basePresetId:category.presetIds[0],name});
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
    const fallback=options[0]||DEFAULT_THEME_CONFIG;
    setDraft(cloneTheme(themeFromId(selectedId.startsWith('custom-')?selectedId: fallback.presetId)||fallback));
    setSelectedId(selectedId.startsWith('custom-')?selectedId:fallback.presetId);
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
        <label className="text-xs font-bold text-slate-700">Theme
          <select aria-label="Theme preset" value={selectedId} onChange={event=>chooseTheme(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
            {options.map(item=><option key={item.presetId} value={item.presetId}>{item.name} · Preset</option>)}
            {customThemes.map(item=><option key={item.id} value={item.id}>{item.theme.name} · Custom</option>)}
            <option value={CUSTOMIZE}>Customize Theme</option>
          </select>
        </label>
      </div>

      {customizing&&<div data-theme-surface-level="3" className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-3 sm:p-4">
        <div><h3 className="text-sm font-black">Customize {selectedBase.name}</h3><p className="mt-1 text-xs text-slate-600">Font colors are automatic and keep readable contrast on each selected surface and button.</p></div>
        <label className="block text-xs font-bold text-slate-700">Custom theme name
          <input value={customName} onChange={event=>setCustomName(event.target.value.slice(0,80))} maxLength={80} placeholder="For example: Ocean Blue Glass" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"/>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['canvas','Page background',draft.canvas.color],
            ['ambient','Ambient color',draft.canvas.ambienceColor],
            ['button','Primary button color',draft.colors.button],
            ['button-secondary','Secondary button color',draft.colors.buttonSecondary],
            ...draft.surfaces.map((surface,index)=>['surface-'+index,'Card surface '+(index+1),surface.background])
          ].map(([role,label,value])=><label key={role} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">{label}<input aria-label={label} type="color" value={value as string} onChange={event=>{setDraft(current=>setColor(current,role as string,event.target.value));setDirty(true);setError('');}} className="h-8 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"/></label>)}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-xs font-bold text-slate-700">Live preview</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[0,1,2].map(index=><div key={index} className="rounded-lg border p-3 text-xs" style={{background:draft.surfaces[index].background,color:draft.surfaces[index].textColor,borderColor:draft.surfaces[index].borderColor}}><strong>Card surface {index+1}</strong><div className="mt-1">Automatic readable text</div></div>)}
          </div>
          <button type="button" className="theme-button mt-3 rounded-lg px-4 py-2 text-sm font-bold" style={{background:draft.colors.button,color:draft.colors.buttonText}}>Primary button preview</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={saving||!customName.trim()} onClick={saveCustom} className="theme-button inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"><Save className="h-4 w-4"/>Save &amp; Apply</button>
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
