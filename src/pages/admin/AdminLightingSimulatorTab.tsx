import React, { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowDown, ArrowUp, Copy, Eye, EyeOff, ImagePlus, LoaderCircle, Plus, Save, Volume2 } from 'lucide-react';
import { getLightingSceneNumber, LIGHTING_SCENES, LightingSimulatorRecord } from '../../utils/lightingSimulator';

const authHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('member_token') || ''}`,
});

async function apiRequest(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(path, { method, headers: authHeaders(), cache: 'no-store', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}

async function readAndValidateImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('JPG, PNG અથવા WebP ફોટો પસંદ કરો.');
  if (file.size <= 0 || file.size > 10 * 1024 * 1024) throw new Error('ફોટો 10 MBથી નાનો હોવો જોઈએ.');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ફોટો વાંચી શકાયો નથી.'));
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('ફોટો વાંચી શકાયો નથી.'));
    reader.readAsDataURL(file);
  });
  const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('આ માન્ય ઇમેજ ફાઇલ નથી.'));
    image.src = dataUrl;
  });
  if (dimensions.width < 640 || dimensions.height < 360 || Math.abs(dimensions.width / dimensions.height - 16 / 9) >= 0.01) {
    throw new Error(`ફોટો 16:9 હોવો જરૂરી છે (ઓછામાં ઓછું 640×360). મળ્યું: ${dimensions.width}×${dimensions.height}.`);
  }
  return dataUrl;
}

export const AdminLightingSimulatorTab: React.FC = () => {
  const [simulators, setSimulators] = useState<LightingSimulatorRecord[]>([]);
  const [masterVisible, setMasterVisible] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<Partial<LightingSimulatorRecord>>({});
  const [previewScene, setPreviewScene] = useState(1);
  const [previewLights, setPreviewLights] = useState({ track: true, cob: true, strip: true });
  const [busy, setBusy] = useState(false);
  const [busyScene, setBusyScene] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async (keepSelection = true) => {
    const data = await apiRequest('/api/admin/lighting-simulators');
    const items: LightingSimulatorRecord[] = Array.isArray(data.simulators) ? data.simulators : [];
    setSimulators(items);
    setMasterVisible(data.masterVisible === true);
    setSelectedId(current => keepSelection && items.some(item => item.id === current) ? current : (items.find(item => !item.isArchived)?.id || ''));
  };

  useEffect(() => { void load().catch(reason => setError(reason.message)); }, []);

  const selected = simulators.find(item => item.id === selectedId);
  useEffect(() => {
    setDraft(selected ? { ...selected, buttonNames: { ...selected.buttonNames } } : {});
    setPreviewScene(1);
    setPreviewLights({ track: true, cob: true, strip: true });
  }, [selectedId, selected?.updatedAt]);

  const previewSceneNumber = useMemo(() => getLightingSceneNumber(previewLights.track, previewLights.cob, previewLights.strip), [previewLights]);
  useEffect(() => { setPreviewScene(previewSceneNumber); }, [previewSceneNumber]);
  const sceneForPreview = selected?.scenes.find(scene => scene.sceneNumber === previewScene);

  const run = async (action: () => Promise<void>, successMessage = 'ફેરફાર MySQLમાં સેવ થયો.') => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(successMessage); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'ફેરફાર સેવ થયો નથી.'); }
    finally { setBusy(false); }
  };

  const createSimulator = () => run(async () => {
    const name = window.prompt('નવા HOC Lighting Simulatorનું નામ લખો:');
    if (!name?.trim()) return;
    const data = await apiRequest('/api/admin/lighting-simulators', 'POST', { name: name.trim(), description: '' });
    await load(false); setSelectedId(data.simulator.id);
  }, 'નવો simulator draft તરીકે બન્યો. આઠ માન્ય ફોટા અપલોડ થયા પછી publish કરી શકશો.');

  const saveDraft = () => run(async () => {
    if (!selected || !draft.name) return;
    await apiRequest(`/api/admin/lighting-simulators/${selected.id}`, 'PUT', {
      name: draft.name, description: draft.description || '', buttonNames: draft.buttonNames,
      clickSound: Boolean(draft.clickSound), displayOrder: Number(draft.displayOrder) || 0,
    });
    await load();
  });

  const toggleMaster = (next: boolean) => run(async () => {
    const previous = masterVisible;
    setMasterVisible(next);
    try {
      const data = await apiRequest('/api/admin/lighting-simulators/visibility', 'PUT', { visible: next });
      setMasterVisible(data.visible === true);
    } catch (reason) { setMasterVisible(previous); throw reason; }
  }, next ? 'Homepage પર simulator section દેખાશે.' : 'Homepage પરથી simulator section છુપાવ્યો; સેટિંગ્સ જળવાઈ છે.');

  const setPublished = (next: boolean) => selected && run(async () => {
    await apiRequest(`/api/admin/lighting-simulators/${selected.id}`, 'PUT', { isPublished: next });
    await load();
  }, next ? 'Simulator પ્રકાશિત થયો.' : 'Simulator અનપબ્લિશ થયો.');

  const duplicate = (includeImages: boolean) => selected && run(async () => {
    const name = window.prompt('નકલ માટે નવું નામ લખો:', `${selected.name} Copy`);
    if (!name?.trim()) return;
    const data = await apiRequest(`/api/admin/lighting-simulators/${selected.id}/duplicate`, 'POST', { name: name.trim(), includeImages });
    await load(false); setSelectedId(data.simulator.id);
  }, includeImages ? 'ફોટા સાથે unpublished duplicate બનાવ્યો.' : 'ખાલી ફોટા સાથે unpublished duplicate બનાવ્યો.');

  const archive = () => selected && run(async () => {
    if (!window.confirm(`“${selected.name}” ને archive કરવું છે? ફોટા અને સેટિંગ્સ જળવાશે.`)) return;
    await apiRequest(`/api/admin/lighting-simulators/${selected.id}/archive`, 'POST', {});
    setSelectedId(''); await load(false);
  }, 'Simulator archive થયો; તેની વિગતો જળવાઈ છે.');

  const reorder = (direction: -1 | 1) => selected && run(async () => {
    const active = simulators.filter(item => !item.isArchived);
    const index = active.findIndex(item => item.id === selected.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= active.length) return;
    [active[index], active[target]] = [active[target], active[index]];
    await apiRequest('/api/admin/lighting-simulators/reorder', 'PUT', { ids: active.map(item => item.id) });
    await load();
  });

  const uploadScene = async (event: ChangeEvent<HTMLInputElement>, sceneNumber: number) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!selected || !file) return;
    setBusyScene(sceneNumber); setError(''); setNotice('');
    try {
      const dataUrl = await readAndValidateImage(file);
      await apiRequest(`/api/admin/lighting-simulators/${selected.id}/scenes/${sceneNumber}/image`, 'POST', { dataUrl });
      await load(); setNotice(`Scene ${sceneNumber}નો ફોટો durable storageમાં સેવ થયો.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ફોટો સેવ થયો નથી.'); }
    finally { setBusyScene(null); }
  };

  const statusLabel = (simulator: LightingSimulatorRecord) => simulator.isArchived ? 'Archived' : simulator.isPublished ? 'Published' : 'Draft / Hidden';

  return (
    <div className="mx-auto max-w-7xl space-y-5" id="admin-lighting-simulator">
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Homepage Experience</p><h1 className="mt-1 text-2xl font-bold text-slate-950">HOC Lighting Simulator</h1><p className="mt-1 text-sm text-slate-600">ત્રણ સ્વતંત્ર સ્વિચ અને આઠ સાચા 16:9 ફોટા. કોઈ brightness કે CCT control નથી.</p></div>
        <button type="button" onClick={() => void createSimulator()} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"><Plus className="h-4 w-4" /> Create simulator</button>
      </header>

      <section className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${masterVisible ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
        <div><div className="flex items-center gap-2 text-base font-bold text-slate-900">{masterVisible ? <Eye className="h-5 w-5 text-emerald-700" /> : <EyeOff className="h-5 w-5 text-slate-500" />} SHOW ON WEBSITE / HIDE FROM WEBSITE</div><p className="mt-1 text-sm text-slate-600">હાલની સ્થિતિ: <strong>{masterVisible ? 'Visible' : 'Hidden'}</strong>. Master switch individual publish સ્થિતિ બદલતો નથી.</p></div>
        <button type="button" role="switch" aria-checked={masterVisible} aria-label="Show or hide all HOC Lighting Simulators" disabled={busy} onClick={() => void toggleMaster(!masterVisible)} className={`relative h-11 w-24 shrink-0 rounded-full p-1 transition-colors disabled:opacity-50 ${masterVisible ? 'bg-emerald-600' : 'bg-slate-400'}`}><span className={`absolute top-1 h-9 w-9 rounded-full bg-white shadow transition-transform ${masterVisible ? 'translate-x-12' : 'translate-x-0'}`} /><span className={`absolute top-3 text-[10px] font-bold text-white ${masterVisible ? 'left-3' : 'right-3'}`}>{masterVisible ? 'ON' : 'OFF'}</span></button>
      </section>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice}</div>}
      {busy && <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> MySQL સાથે કામ ચાલુ છે…</div>}

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="px-1 text-sm font-bold text-slate-800">Simulators ({simulators.length})</h2>
          {simulators.length === 0 && <p className="px-1 py-3 text-sm text-slate-500">હજી simulator બનાવ્યો નથી.</p>}
          {simulators.map((item, index) => <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className={`w-full rounded-xl border p-3 text-left transition-colors ${selectedId === item.id ? 'border-amber-400 bg-amber-50' : 'border-slate-200 hover:bg-slate-50'} ${item.isArchived ? 'opacity-60' : ''}`}><span className="block truncate text-sm font-bold text-slate-900">{item.name}</span><span className="mt-1 flex items-center justify-between gap-2"><span className="text-[11px] text-slate-500">{statusLabel(item)}</span><span className="flex gap-1"><span role="img" aria-label={`position ${index + 1}`} className="text-[10px] text-slate-400">#{index + 1}</span></span></span></button>)}
        </aside>

        {selected && !selected.isArchived ? (
          <main className="min-w-0 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{statusLabel(selected)}</p><h2 className="text-xl font-bold text-slate-950">{selected.name}</h2></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void reorder(-1)} title="Move up" className="rounded-lg border p-2 text-slate-600 hover:bg-slate-50"><ArrowUp className="h-4 w-4" /></button><button type="button" onClick={() => void reorder(1)} title="Move down" className="rounded-lg border p-2 text-slate-600 hover:bg-slate-50"><ArrowDown className="h-4 w-4" /></button><button type="button" onClick={() => void duplicate(true)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Copy className="h-3.5 w-3.5" /> Duplicate with photos</button><button type="button" onClick={() => void duplicate(false)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">Duplicate blank</button></div></div>

            <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Simulator name<input value={draft.name || ''} maxLength={100} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500" /></label><label className="text-xs font-semibold text-slate-600">Description<textarea value={draft.description || ''} maxLength={1000} rows={2} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500" /></label></div>

            <div className="grid gap-3 sm:grid-cols-3">{(['track', 'cob', 'strip'] as const).map(key => <label key={key} className="text-xs font-semibold capitalize text-slate-600">{key} switch label<input value={draft.buttonNames?.[key] || ''} maxLength={32} onChange={event => setDraft(current => ({ ...current, buttonNames: { track: current.buttonNames?.track || 'Track', cob: current.buttonNames?.cob || 'COB', strip: current.buttonNames?.strip || 'Strip', [key]: event.target.value } }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500" /></label>)}</div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={Boolean(draft.clickSound)} onChange={event => setDraft(current => ({ ...current, clickSound: event.target.checked }))} className="h-4 w-4 accent-amber-500" /><Volume2 className="h-4 w-4" /> Optional switch click sound</label>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void saveDraft()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50"><Save className="h-4 w-4" /> Save draft</button><button type="button" onClick={() => void setPublished(!selected.isPublished)} disabled={busy || selected.isArchived} className={`rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50 ${selected.isPublished ? 'border border-slate-300 text-slate-700 hover:bg-slate-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>{selected.isPublished ? 'Unpublish' : 'Publish'}</button><button type="button" onClick={() => void archive()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"><Archive className="h-4 w-4" /> Archive</button></div>

            <section className="border-t border-slate-200 pt-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">Eight scene photos</h3><p className="text-xs text-slate-500">JPG / PNG / WebP · 16:9 · minimum 640×360 · maximum 10 MB · no crop/stretch</p></div><span className="text-xs font-bold text-slate-600">{selected.scenes.filter(item => item.imageUrl && item.imageWidth >= 640 && Math.abs(item.imageWidth / item.imageHeight - 16 / 9) < 0.01).length}/8 ready</span></div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{LIGHTING_SCENES.map(mapping => { const image = selected.scenes.find(item => item.sceneNumber === mapping.sceneNumber); const isActive = previewScene === mapping.sceneNumber; return <article key={mapping.sceneNumber} className={`overflow-hidden rounded-xl border ${isActive ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200'}`}><button type="button" onClick={() => { setPreviewLights({ track: mapping.trackOn, cob: mapping.cobOn, strip: mapping.stripOn }); setPreviewScene(mapping.sceneNumber); }} className="block w-full text-left"><div className="relative aspect-video bg-slate-100">{image?.imageUrl ? <img src={image.imageUrl} alt={`${selected.name}, scene ${mapping.sceneNumber}`} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImagePlus className="h-7 w-7" /></div>}<span className="absolute bottom-1.5 left-1.5 rounded bg-slate-950/80 px-2 py-1 text-[10px] font-bold text-white">Scene {mapping.sceneNumber}</span></div><div className="p-2 text-[10px] text-slate-600">Track {mapping.trackOn ? 'ON' : 'OFF'} · COB {mapping.cobOn ? 'ON' : 'OFF'} · Strip {mapping.stripOn ? 'ON' : 'OFF'}</div></button><label className="flex cursor-pointer items-center justify-center gap-1 border-t px-2 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50">{busyScene === mapping.sceneNumber ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}{image?.imageUrl ? 'Replace photo' : 'Upload photo'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busyScene !== null} onChange={event => void uploadScene(event, mapping.sceneNumber)} /></label></article>; })}</div>
            </section>

            <section className="border-t border-slate-200 pt-5"><h3 className="mb-3 font-bold text-slate-900">Scene preview</h3><div className="overflow-hidden rounded-2xl bg-slate-950"><div className="relative aspect-video">{sceneForPreview?.imageUrl ? <img src={sceneForPreview.imageUrl} alt={`${selected.name} scene ${previewScene}`} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-sm text-white/70">આ scene માટે 16:9 ફોટો અપલોડ કરો.</div>}<span className="absolute bottom-3 left-3 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-bold text-white">Preview · Scene {previewScene}</span></div></div><div className="mt-3 grid grid-cols-3 gap-2">{(['track', 'cob', 'strip'] as const).map(key => <button key={key} type="button" role="switch" aria-checked={previewLights[key]} onClick={() => setPreviewLights(current => ({ ...current, [key]: !current[key] }))} className={`rounded-xl border px-2 py-2 text-xs font-bold capitalize ${previewLights[key] ? 'border-amber-500 bg-amber-500 text-slate-950' : 'border-slate-300 bg-white text-slate-600'}`}>{draft.buttonNames?.[key] || key}: {previewLights[key] ? 'ON' : 'OFF'}</button>)}</div></section>
          </main>
        ) : selected ? <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center"><p className="text-sm text-slate-600">આ simulator archived છે. તેના ફોટા અને સેટિંગ્સ જળવાયેલા છે.</p><button type="button" disabled={busy} onClick={() => void run(async () => { await apiRequest(`/api/admin/lighting-simulators/${selected.id}`, 'PUT', { isArchived: false }); await load(); }, 'Archived simulator પાછો draft તરીકે સક્રિય થયો.')} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Restore as draft</button></div> : <div className="flex min-h-56 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Simulator પસંદ કરો અથવા નવો બનાવો. Archived simulatorની વિગતો પણ યાદીમાં સાચવેલી રહે છે.</div>}
      </div>
    </div>
  );
};
