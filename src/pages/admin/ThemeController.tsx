import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, RotateCcw, Save, X } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useThemeController } from '../../theme/ThemeProvider';
import { contrastRatio, hasThemeAaContrast, isValidThemeConfig, DEFAULT_THEME_CONFIG, readableTextColor, THEME_PRESETS, ThemeConfig, ThemeSurfaceConfig } from '../../theme/themeConfig';

const cloneTheme = (theme: ThemeConfig): ThemeConfig => JSON.parse(JSON.stringify(theme));
type ColorKey = keyof ThemeConfig['colors'];

const COLOR_GROUPS: Array<{ title: string; fields: Array<[ColorKey, string]> }> = [
  { title: 'Typography and accents', fields: [['heading','Headings'],['body','Body text'],['muted','Secondary / muted text'],['link','Links'],['accent','Accent']] },
  { title: 'Buttons and inputs', fields: [
    ['button','Primary button background'],['buttonText','Primary button text'],
    ['buttonSuccess','Success button background'],['buttonSuccessText','Success button text'],
    ['buttonDanger','Danger button background'],['buttonDangerText','Danger button text'],
    ['buttonInfo','Information button background'],['buttonInfoText','Information button text'],
    ['buttonWarning','Warning button background'],['buttonWarningText','Warning button text'],
    ['buttonNeutral','Neutral button background'],['buttonNeutralText','Neutral button text'],
    ['input','Input background'],['inputText','Input text'],['inputBorder','Input border']
  ] },
  { title: 'Tables', fields: [['table','Table surface'],['tableAlt','Alternate row'],['tableText','Table text']] },
  { title: 'Navigation and overlays', fields: [['navigation','Navigation / sidebar'],['navigationText','Navigation text'],['navigationActive','Active navigation'],['navigationActiveText','Active navigation text'],['overlay','Dialog / overlay'],['overlayText','Dialog / overlay text']] },
];

const SurfaceEditor: React.FC<{ index: number; surface: ThemeSurfaceConfig; onChange: (patch: Partial<ThemeSurfaceConfig>) => void }> = ({ index, surface, onChange }) => {
  const foreground = surface.textMode === 'auto' ? readableTextColor(surface.background) : surface.textColor;
  const ratio = contrastRatio(surface.background, foreground);
  const label = index === 0 ? 'Outer section / card' : `Nested surface level ${index + 1}`;
  return <fieldset className="min-w-0 rounded-2xl border border-slate-300 bg-slate-50 p-4">
    <legend className="px-2 text-sm font-extrabold text-slate-900">{index + 1}. {label}</legend>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <ColorInput label="Background" value={surface.background} onChange={background => onChange({ background })} />
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Foreground text
        <select value={surface.textMode} onChange={event => onChange({ textMode: event.target.value as ThemeSurfaceConfig['textMode'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="auto">Automatic readable text</option><option value="manual">Manual override</option>
        </select>
      </label>
      {surface.textMode === 'manual' && <ColorInput label="Manual text color" value={surface.textColor} onChange={textColor => onChange({ textColor })} />}
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Ambience
        <select value={surface.ambience} onChange={event => onChange({ ambience: event.target.value as ThemeSurfaceConfig['ambience'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="none">None</option><option value="soft">Soft accent wash</option><option value="glow">Accent tint</option>
        </select>
      </label>
      <label className="flex items-center gap-2 self-end rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"><input type="checkbox" checked={surface.borderEnabled} onChange={event => onChange({ borderEnabled: event.target.checked })} /> Border enabled</label>
      <ColorInput label="Border color" value={surface.borderColor} disabled={!surface.borderEnabled} onChange={borderColor => onChange({ borderColor })} />
      <NumberControl label="Border width (px)" value={surface.borderWidth} min={0} max={8} disabled={!surface.borderEnabled} onChange={borderWidth => onChange({ borderWidth })} />
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Border style
        <select value={surface.borderStyle} disabled={!surface.borderEnabled} onChange={event => onChange({ borderStyle: event.target.value as ThemeSurfaceConfig['borderStyle'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50">
          <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
        </select>
      </label>
      <NumberControl label="Corner radius (px)" value={surface.radius} min={0} max={40} onChange={radius => onChange({ radius })} />
      <NumberControl label="Shadow / elevation (0–5)" value={surface.shadow} min={0} max={5} onChange={shadow => onChange({ shadow })} />
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className={ratio >= 4.5 ? 'font-bold text-emerald-800' : 'font-bold text-rose-800'}>{ratio.toFixed(2)}:1 contrast {ratio >= 4.5 ? '· WCAG AA' : '· Below WCAG AA'}</span>
      {surface.textMode === 'manual' && ratio < 4.5 && <span role="alert" className="rounded-md bg-rose-100 px-2 py-1 text-rose-900">Choose a higher contrast color or use automatic text.</span>}
    </div>
    <div className="mt-3 rounded-xl p-4 text-sm font-semibold" style={{ background: surface.background, color: foreground, border: surface.borderEnabled ? `${surface.borderWidth}px ${surface.borderStyle} ${surface.borderColor}` : 'none', borderRadius: surface.radius }}>
      Preview — sample card text
    </div>
  </fieldset>;
};

const ColorInput: React.FC<{ label: string; value: string; disabled?: boolean; onChange: (value: string) => void }> = ({ label, value, disabled, onChange }) =>
  <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-700">{label}
    <span className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white p-1.5">
      <input type="color" value={value} disabled={disabled} onChange={event => onChange(event.target.value)} className="h-8 w-10 cursor-pointer border-0 bg-transparent disabled:opacity-50" />
      <input type="text" value={value} disabled={disabled} onChange={event => onChange(event.target.value)} pattern="^#[0-9a-fA-F]{6}$" className="min-w-0 flex-1 bg-transparent px-1 py-1 font-mono text-xs text-slate-900 outline-none disabled:opacity-50" />
    </span>
  </label>;

const NumberControl: React.FC<{ label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (value: number) => void }> = ({ label, value, min, max, disabled, onChange }) =>
  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">{label}
    <input type="number" min={min} max={max} value={value} disabled={disabled} onChange={event => onChange(Math.max(min, Math.min(max, Math.round(Number(event.target.value) || 0))))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-50" />
  </label>;

export const ThemeController: React.FC = () => {
  const { updateSettings } = useCatalogue();
  const { activeTheme, previewTheme, clearPreview } = useThemeController();
  const [draft, setDraft] = useState<ThemeConfig>(() => cloneTheme(activeTheme));
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const configForPreview = useMemo(() => draft, [draft]);

  useEffect(() => {
    if (!dirty) setDraft(cloneTheme(activeTheme));
  }, [activeTheme, dirty]);

  useEffect(() => {
    if (!open) { clearPreview(); return; }
    previewTheme(configForPreview);
    return () => clearPreview();
  }, [configForPreview, previewTheme, clearPreview, open]);

  const edit = (next: ThemeConfig) => { setDraft(next); setDirty(true); setMessage(''); setError(''); };
  const selectPreset = (preset: ThemeConfig) => edit(cloneTheme(preset));
  const updateCanvas = (patch: Partial<ThemeConfig['canvas']>) => edit({ ...draft, canvas: { ...draft.canvas, ...patch } });
  const updateSurface = (index: number, patch: Partial<ThemeSurfaceConfig>) => {
    const surfaces = [...draft.surfaces] as ThemeConfig['surfaces'];
    surfaces[index] = { ...surfaces[index], ...patch };
    edit({ ...draft, surfaces });
  };
  const updateColor = (key: ColorKey, value: string) => edit({ ...draft, colors: { ...draft.colors, [key]: value } });
  const discard = () => { setDraft(cloneTheme(activeTheme)); setDirty(false); setError(''); setMessage('Unsaved preview discarded.'); clearPreview(); };
  const resetPreset = () => {
    const presetId = draft.basePresetId || draft.presetId;
    const preset = THEME_PRESETS.find(item => item.presetId === presetId) || DEFAULT_THEME_CONFIG;
    edit({ ...cloneTheme(preset), name: draft.name || preset.name });
  };
  const makeCustomCopy = () => edit({ ...draft, presetId: 'custom', basePresetId: draft.basePresetId || draft.presetId, name: `${draft.name} Custom`.slice(0, 80) });

  const save = async () => {
    if (!isValidThemeConfig(draft)) {
      setError('Theme settings are incomplete, invalid, or fail the WCAG AA contrast check.');
      return;
    }
    setSaving(true); setError(''); setMessage('');
    try {
      const result = await updateSettings({ themeConfig: { ...draft, version: 2 } });
      const saved = result.themeConfig || draft;
      setDraft(cloneTheme(saved)); setDirty(false); clearPreview(); setMessage('Theme saved globally for all visitors and devices.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Theme could not be saved.');
    } finally { setSaving(false); }
  };

  const warning = !hasThemeAaContrast(draft);
  const customBase = draft.basePresetId || draft.presetId;
  const isPresetSelected = (preset: ThemeConfig) => preset.presetId === customBase;

  return <details id="theme-controller" className="theme-controller rounded-2xl border border-[var(--theme-input-border)] bg-[var(--theme-surface-1)] p-4 text-[var(--theme-body)] shadow-md sm:p-6" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer list-none text-lg font-black text-[var(--theme-heading)]">Theme Controller <span className="ml-2 text-sm font-semibold text-[var(--theme-muted)]">Open global theme settings · {activeTheme.name}</span></summary>
    <div className="mt-4">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-widest text-[var(--theme-accent)]">Website Settings</p><h2 className="mt-1 text-xl font-black text-[var(--theme-heading)]">Theme Controller</h2><p className="mt-1 max-w-3xl text-sm text-[var(--theme-muted)]">Choose a global preset, preview changes live, then save them for every visitor and dashboard.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={discard} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 disabled:opacity-50"><X className="h-4 w-4" /> Cancel / Discard</button>
        <button type="button" onClick={() => { previewTheme(draft); setMessage('Live preview is active.'); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"><Eye className="h-4 w-4" /> Preview</button>
        <button type="button" onClick={() => void save()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[var(--theme-button)] px-3 py-2 text-xs font-bold text-[var(--theme-button-text)] disabled:opacity-50"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Apply / Save globally'}</button>
      </div>
    </header>

    {(message || error) && <div role={error ? 'alert' : 'status'} className={`mt-4 rounded-lg px-3 py-2 text-sm font-semibold ${error ? 'bg-rose-100 text-rose-900' : 'bg-emerald-100 text-emerald-900'}`}>{error || message}</div>}
    {warning && <div role="alert" className="mt-3 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">Contrast warning: ordinary text should be at least 4.5:1. Adjust manual foreground colors before saving.</div>}

    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {THEME_PRESETS.map(preset => <article key={preset.presetId} className={`rounded-xl border p-3 ${isPresetSelected(preset) ? 'border-amber-500 ring-2 ring-amber-200' : 'border-slate-300'}`} style={{ background: preset.surfaces[0].background, color: readableTextColor(preset.surfaces[0].background) }}>
        <div className="mb-3 h-8 rounded-lg" style={{ background: preset.canvas.mode === 'gradient' ? `linear-gradient(${preset.canvas.angle}deg, ${preset.canvas.color}, ${preset.canvas.gradientTo})` : preset.canvas.color }} />
        <div className="text-sm font-extrabold">{preset.name}</div><div className="mt-1 flex gap-1"><span className="h-4 flex-1 rounded" style={{ background: preset.surfaces[0].background }} /><span className="h-4 flex-1 rounded" style={{ background: preset.surfaces[1].background }} /><span className="h-4 flex-1 rounded" style={{ background: preset.surfaces[2].background }} /></div>
        <div className="mt-3 flex gap-2"><button type="button" onClick={() => { selectPreset(preset); previewTheme(preset); setMessage(`Previewing ${preset.name}.`); }} className="flex-1 rounded-lg border border-slate-400 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-900">Preview</button><button type="button" onClick={() => selectPreset(preset)} className="flex-1 rounded-lg bg-[var(--theme-button)] px-2 py-1.5 text-[11px] font-bold text-[var(--theme-button-text)]">Select</button></div>
      </article>)}
    </div>

    <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-end">
      <label className="flex-1 text-xs font-bold text-slate-800">Theme name
        <input value={draft.name} maxLength={80} onChange={event => edit({ ...draft, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
      </label>
      <button type="button" onClick={makeCustomCopy} className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-900">Make a custom copy</button>
      <button type="button" onClick={resetPreset} className="inline-flex items-center gap-2 rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-900"><RotateCcw className="h-4 w-4" /> Reset to preset</button>
      {!dirty && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800"><Check className="h-4 w-4" /> Saved</span>}
    </div>

    <details className="mt-4 rounded-xl border border-slate-300 bg-white p-4" open>
      <summary className="cursor-pointer text-sm font-extrabold text-slate-900">Website background and ambience</summary>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Background style<select value={draft.canvas.mode} onChange={event => updateCanvas({ mode: event.target.value as ThemeConfig['canvas']['mode'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="solid">Solid</option><option value="gradient">Gradient</option></select></label>
        <ColorInput label="Background color" value={draft.canvas.color} onChange={color => updateCanvas({ color })} />
        {draft.canvas.mode === 'gradient' && <ColorInput label="Gradient end color" value={draft.canvas.gradientTo} onChange={gradientTo => updateCanvas({ gradientTo })} />}
        <NumberControl label="Gradient angle" value={draft.canvas.angle} min={0} max={360} onChange={angle => updateCanvas({ angle })} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Ambience<select value={draft.canvas.ambience} onChange={event => updateCanvas({ ambience: event.target.value as ThemeConfig['canvas']['ambience'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="none">None</option><option value="soft">Soft</option><option value="glow">Glow</option></select></label>
      </div>
    </details>

    <details className="mt-4 rounded-xl border border-slate-300 bg-white p-4" open>
      <summary className="cursor-pointer text-sm font-extrabold text-slate-900">Nested surfaces: five independent levels</summary>
      <div className="mt-4 space-y-3">{draft.surfaces.map((surface, index) => <SurfaceEditor key={index} index={index} surface={surface} onChange={patch => updateSurface(index, patch)} />)}</div>
    </details>

    <details className="mt-4 rounded-xl border border-slate-300 bg-white p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-slate-900">Typography, links, controls, tables, navigation and overlays</summary>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">{COLOR_GROUPS.map(group => <fieldset key={group.title} className="grid gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 sm:grid-cols-2"><legend className="px-2 text-xs font-extrabold text-slate-900">{group.title}</legend>{group.fields.map(([key, label]) => <ColorInput key={key} label={label} value={draft.colors[key]} onChange={color => updateColor(key, color)} />)}</fieldset>)}</div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs">
        {[
          ['Canvas / body text', draft.canvas.color, draft.colors.body],
          ['Primary button', draft.colors.button, draft.colors.buttonText],
          ['Success button', draft.colors.buttonSuccess, draft.colors.buttonSuccessText],
          ['Danger button', draft.colors.buttonDanger, draft.colors.buttonDangerText],
          ['Information button', draft.colors.buttonInfo, draft.colors.buttonInfoText],
          ['Warning button', draft.colors.buttonWarning, draft.colors.buttonWarningText],
          ['Neutral button', draft.colors.buttonNeutral, draft.colors.buttonNeutralText],
          ['Input', draft.colors.input, draft.colors.inputText],
        ].map(([label, background, foreground]) => { const ratio = contrastRatio(background as string, foreground as string); return <div key={label as string} className={ratio >= 4.5 ? 'rounded-lg bg-emerald-50 p-2 font-bold text-emerald-900' : 'rounded-lg bg-rose-100 p-2 font-bold text-rose-900'}>{label}: {ratio.toFixed(2)}:1 {ratio >= 4.5 ? 'AA' : 'Below AA'}</div>; })}
      </div>
    </details>
    </div>
  </details>;
};

