import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Paintbrush, RotateCcw, Save, Undo2, X } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useThemeController } from '../theme/ThemeProvider';

type ScopeType = 'page' | 'theme' | 'category';
type StyleKey = 'color' | 'background-color' | 'font-size' | 'font-family' | 'font-weight' | 'border-radius' | 'width' | 'height' | 'padding' | 'margin' | 'text-align';
type DesignPatch = { selector: string; styles: Partial<Record<StyleKey, string>>; text?: string; hidden?: boolean };
type DesignDocument = { version: 1; patches: DesignPatch[] };
type Revision = { id: string; revision: number; action: string; createdAt: string; changedBy?: string };

const EMPTY: DesignDocument = { version: 1, patches: [] };
const STYLE_KEYS: StyleKey[] = ['color', 'background-color', 'font-size', 'font-family', 'font-weight', 'border-radius', 'width', 'height', 'padding', 'margin', 'text-align'];

function categoryForTheme(presetId: string, basePresetId?: string) {
  const id = basePresetId || presetId;
  if (['white-grey-master', 'white-blue-master', 'black-gold-master'].includes(id)) return 'executive';
  if (['vista-black-gold', 'vista-black-purple', 'vista-black-green'].includes(id)) return 'jewel';
  if (['vista-white-grey-glass', 'vista-light-grey-glass', 'vista-dark-grey-glass', 'vista-slate-grey-glass'].includes(id)) return 'silver-slate';
  const custom = presetId.match(/^custom-(executive|jewel|silver-slate|soft-crystal)-/);
  return custom?.[1] || 'soft-crystal';
}

function cssPath(element: HTMLElement, root: HTMLElement) {
  const parts: string[] = [];
  let current: HTMLElement | null = element;
  while (current && current !== root) {
    const tag = current.tagName.toLowerCase();
    const parent = current.parentElement;
    if (!parent) return null;
    const siblings = Array.from(parent.children).filter(child => child.tagName.toLowerCase() === tag);
    parts.unshift(`${tag}:nth-of-type(${siblings.indexOf(current) + 1})`);
    current = parent;
  }
  return current === root && parts.length ? `#root > ${parts.join(' > ')}` : null;
}

function cssColorToHex(value: string) {
  const match = value.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (match) return '#' + match.slice(1, 4).map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#334155';
}

function mergeDesigns(items: Array<{ design?: DesignDocument }>): DesignDocument {
  const merged = new Map<string, DesignPatch>();
  for (const item of items) {
    for (const patch of item.design?.patches || []) {
      const current = merged.get(patch.selector) || { selector: patch.selector, styles: {} };
      merged.set(patch.selector, {
        ...current,
        ...patch,
        styles: { ...current.styles, ...patch.styles }
      });
    }
  }
  return { version: 1, patches: Array.from(merged.values()) };
}

function editorHeaders(token: string): HeadersInit {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-auth-token': token };
}

function triggerDesignEditor() {
  window.dispatchEvent(new CustomEvent('hoc:open-page-design-editor'));
}

export const PageDesignEditorHost: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdminAuthenticated, adminUser } = useCatalogue();
  const { activeTheme } = useThemeController();
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [hasHeaderTrigger, setHasHeaderTrigger] = useState(false);
  const [pageKey, setPageKey] = useState('home');
  const [scopeType, setScopeType] = useState<ScopeType>('page');
  const [designs, setDesigns] = useState<DesignDocument>(EMPTY);
  const [draft, setDraft] = useState<DesignDocument>(EMPTY);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState('');
  const [selected, setSelected] = useState<{ selector: string; tag: string; textEditable: boolean } | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const selectedOutline = useRef<HTMLElement | null>(null);
  const mutationTimer = useRef<number | undefined>(undefined);
  const isMainAdmin = Boolean(isAdminAuthenticated && ['SUPER_ADMIN', 'MAIN_ADMIN', 'ADMIN'].includes(String(adminUser?.role || '').toUpperCase()));
  const themeKey = activeTheme.presetId;
  const categoryKey = categoryForTheme(activeTheme.presetId, activeTheme.basePresetId);
  const scopeKey = scopeType === 'page' ? pageKey : scopeType === 'theme' ? `${pageKey}::${themeKey}` : `${pageKey}::${categoryKey}`;
  const token = isMainAdmin ? (localStorage.getItem('hoc_admin_token') || '') : '';

  useEffect(() => {
    const syncPage = () => setPageKey(document.documentElement.dataset.pageDesignKey || 'home');
    syncPage();
    const observer = new MutationObserver(syncPage);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-page-design-key'] });
    const root = document.getElementById('root');
    const headerObserver = root ? new MutationObserver(() => setHasHeaderTrigger(Boolean(root.querySelector('[data-page-design-trigger="true"]')))) : null;
    if (root) {
      setHasHeaderTrigger(Boolean(root.querySelector('[data-page-design-trigger="true"]')));
      headerObserver?.observe(root, { childList: true, subtree: true });
    }
    const onToggle = () => setIsOpen(value => !value);
    const onEdit = () => { setIsOpen(true); setIsEditing(true); };
    const onReturn = () => { setIsOpen(false); setIsEditing(false); };
    const onPageKey = (event: Event) => { const key = (event as CustomEvent<string>).detail; if (typeof key === 'string' && /^[a-z0-9-]{1,100}$/.test(key)) setPageKey(key); };
    const onReturnToStudio = () => { setIsOpen(false); setIsEditing(false); setSelected(null); };
    window.addEventListener('hoc:toggle-page-design-editor', onToggle);
    window.addEventListener('hoc:open-page-design-editor', onEdit);
    window.addEventListener('hoc:close-page-design-editor', onReturn);
    window.addEventListener('hoc:page-design-key', onPageKey);
    window.addEventListener('hoc:design-return-studio', onReturnToStudio);
    return () => {
      observer.disconnect();
      headerObserver?.disconnect();
      window.removeEventListener('hoc:toggle-page-design-editor', onToggle);
      window.removeEventListener('hoc:open-page-design-editor', onEdit);
      window.removeEventListener('hoc:close-page-design-editor', onReturn);
      window.removeEventListener('hoc:page-design-key', onPageKey);
      window.removeEventListener('hoc:design-return-studio', onReturnToStudio);
    };
  }, []);

  const originalStyles = useRef(new WeakMap<HTMLElement, Map<string, { value: string; priority: string }>>());
  const originalTexts = useRef(new WeakMap<HTMLElement, string>());
  const appliedProperties = useRef(new Map<HTMLElement, Set<string>>());
  const appliedText = useRef(new Set<HTMLElement>());

  const applyDesign = useCallback((doc: DesignDocument, editing: boolean) => {
    const root = document.getElementById('root');
    if (!root) return;
    const nextApplied = new Map<HTMLElement, Set<string>>();
    const nextText = new Set<HTMLElement>();
    const rememberStyle = (element: HTMLElement, key: string) => {
      let originals = originalStyles.current.get(element);
      if (!originals) {
        originals = new Map();
        originalStyles.current.set(element, originals);
      }
      if (!originals.has(key)) originals.set(key, { value: element.style.getPropertyValue(key), priority: element.style.getPropertyPriority(key) });
      return originals;
    };
    const restoreStyle = (element: HTMLElement, key: string) => {
      const originals = originalStyles.current.get(element);
      const original = originals?.get(key);
      if (original?.value) element.style.setProperty(key, original.value, original.priority);
      else element.style.removeProperty(key);
      originals?.delete(key);
    };

    for (const patch of doc.patches) {
      let element: HTMLElement | null = null;
      try { element = document.querySelector<HTMLElement>(patch.selector); } catch { continue; }
      if (!element || !root.contains(element) || element.closest('[data-page-design-editor="true"]')) continue;
      const active = new Set<string>();
      for (const [key, value] of Object.entries(patch.styles || {})) {
        if (!STYLE_KEYS.includes(key as StyleKey)) continue;
        if (typeof value === 'string' && value) {
          rememberStyle(element, key);
          element.style.setProperty(key, value, 'important');
          active.add(key);
        } else {
          restoreStyle(element, key);
        }
      }
      if (!editing && patch.hidden) {
        rememberStyle(element, 'display');
        element.style.setProperty('display', 'none', 'important');
        active.add('display');
      }
      if (active.size) nextApplied.set(element, active);
      if (typeof patch.text === 'string' && element.children.length === 0) {
        if (!originalTexts.current.has(element)) originalTexts.current.set(element, element.textContent || '');
        if (element.textContent !== patch.text) element.textContent = patch.text;
        nextText.add(element);
      }
    }

    for (const [element, keys] of appliedProperties.current) {
      const next = nextApplied.get(element);
      for (const key of keys) if (!next?.has(key)) restoreStyle(element, key);
    }
    for (const element of appliedText.current) {
      if (nextText.has(element)) continue;
      const original = originalTexts.current.get(element);
      if (original !== undefined && element.children.length === 0) element.textContent = original;
      originalTexts.current.delete(element);
    }
    appliedProperties.current = nextApplied;
    appliedText.current = nextText;
  }, []);

  useEffect(() => {
    if (!isMainAdmin) {
      setIsOpen(false);
      setIsEditing(false);
      setSelected(null);
    }
    const params = new URLSearchParams({
      page: pageKey,
      theme: themeKey,
      category: categoryKey
    });
    let cancelled = false;
    fetch(`/api/page-designs?${params.toString()}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (cancelled) return;
        const merged = mergeDesigns(data?.designs || []);
        setDesigns(merged);
        applyDesign(merged, isEditing);
      })
      .catch(() => {
        if (!cancelled) setDesigns(EMPTY);
      });
    return () => { cancelled = true; };
  }, [isMainAdmin, pageKey, themeKey, categoryKey, applyDesign, isEditing]);

  useEffect(() => {
    if (!isMainAdmin || !token) return;
    let cancelled = false;
    setDraft(EMPTY);
    setRevisions([]);
    setSelectedRevision('');
    const params = new URLSearchParams({ scopeType, scopeKey });
    fetch(`/api/admin/page-designs?${params.toString()}`, { headers: editorHeaders(token), cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (cancelled || !isOpen) return;
        const next = data?.draft || data?.published || EMPTY;
        setDraft(next);
        setRevisions(data?.revisions || []);
        setSelectedRevision(data?.revisions?.[0]?.id || '');
      })
      .catch(() => {
        if (!cancelled) setStatus('Could not load saved design versions.');
      });
    return () => { cancelled = true; };
  }, [isMainAdmin, token, isOpen, scopeType, scopeKey]);

  useEffect(() => {
    applyDesign(designs, isEditing);
    if (!isMainAdmin) return;
    const root = document.getElementById('root');
    if (!root) return;
    const observer = new MutationObserver(() => {
      window.clearTimeout(mutationTimer.current);
      mutationTimer.current = window.setTimeout(() => applyDesign(isOpen ? draft : designs, isEditing), 40);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(mutationTimer.current);
    };
  }, [designs, draft, isOpen, isEditing, isMainAdmin, applyDesign, pageKey]);

  useEffect(() => {
    if (!isMainAdmin || !isEditing) {
      selectedOutline.current?.style.removeProperty('outline');
      selectedOutline.current = null;
      return;
    }
    const capture = (event: MouseEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : (event.target as Element | null)?.parentElement;
      if (!target || target.closest('[data-page-design-editor="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const root = document.getElementById('root');
      const path = root && cssPath(target, root);
      if (!path) return;
      selectedOutline.current?.style.removeProperty('outline');
      selectedOutline.current = target;
      target.style.setProperty('outline', '2px solid #f97316', 'important');
      setSelected({
        selector: path,
        tag: target.tagName.toLowerCase(),
        textEditable: target.children.length === 0 && Boolean(target.textContent?.trim())
      });
      setIsOpen(true);
    };
    document.addEventListener('click', capture, true);
    return () => {
      document.removeEventListener('click', capture, true);
      selectedOutline.current?.style.removeProperty('outline');
      selectedOutline.current = null;
    };
  }, [isMainAdmin, isEditing]);

  const activePatch = selected ? draft.patches.find(patch => patch.selector === selected.selector) : undefined;
  const selectedElement = useMemo(() => {
    if (!selected) return null;
    try { return document.querySelector<HTMLElement>(selected.selector); } catch { return null; }
  }, [selected, pageKey]);
  const updateSelected = (updater: (patch: DesignPatch) => DesignPatch) => {
    if (!selected) return;
    setDraft(current => {
      const index = current.patches.findIndex(patch => patch.selector === selected.selector);
      const previous = index >= 0 ? current.patches[index] : { selector: selected.selector, styles: {} };
      const next = updater(previous);
      const patches = [...current.patches];
      if (index >= 0) patches[index] = next;
      else patches.push(next);
      return { version: 1, patches };
    });
  };

  const updateStyle = (key: StyleKey, value: string) => {
    updateSelected(patch => ({ ...patch, styles: { ...patch.styles, [key]: value } }));
  };

  const handleSave = async () => {
    if (!token) return setStatus('Main Admin session is unavailable. Sign in again.');
    setSaving(true);
    setStatus('');
    try {
      const response = await fetch(`/api/admin/page-designs?scopeType=${encodeURIComponent(scopeType)}&scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: 'PUT',
        headers: editorHeaders(token),
        body: JSON.stringify({ design: draft })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Draft could not be saved.');
      setStatus(`Draft saved · version ${data.revision}`);
      const params = new URLSearchParams({ scopeType, scopeKey });
      const latest = await fetch(`/api/admin/page-designs?${params.toString()}`, { headers: editorHeaders(token), cache: 'no-store' });
      const latestData = await latest.json().catch(() => ({}));
      setRevisions(latestData.revisions || revisions);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Draft could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!token) return setStatus('Main Admin session is unavailable. Sign in again.');
    if (!window.confirm('Publish these page design changes for visitors?')) return;
    setSaving(true);
    setStatus('');
    try {
      const saveResponse = await fetch(`/api/admin/page-designs?scopeType=${encodeURIComponent(scopeType)}&scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: 'PUT',
        headers: editorHeaders(token),
        body: JSON.stringify({ design: draft })
      });
      const saved = await saveResponse.json().catch(() => ({}));
      if (!saveResponse.ok) throw new Error(saved.message || 'Draft could not be saved before publishing.');
      const response = await fetch(`/api/admin/page-designs/publish?scopeType=${encodeURIComponent(scopeType)}&scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: 'POST',
        headers: editorHeaders(token),
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Design could not be published.');
      const query = new URLSearchParams({ page: pageKey, theme: themeKey, category: categoryKey });
      const published = await fetch(`/api/page-designs?${query.toString()}`, { cache: 'no-store' });
      const publishedData = await published.json().catch(() => ({}));
      setDesigns(mergeDesigns(publishedData?.designs || [{ design: data.design }]));
      setDraft(EMPTY);
      setStatus(`Published · version ${data.revision}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Design could not be published.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!token || !selectedRevision) return;
    setSaving(true);
    setStatus('');
    try {
      const response = await fetch(`/api/admin/page-designs/restore?scopeType=${encodeURIComponent(scopeType)}&scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: 'POST',
        headers: editorHeaders(token),
        body: JSON.stringify({ revisionId: selectedRevision })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Version could not be restored.');
      setDraft(data.draft || EMPTY);
      setRevisions(data.revisions || revisions);
      setStatus('Version restored as a draft. Publish it to make it live.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Version could not be restored.');
    } finally {
      setSaving(false);
    }
  };

  const returnToStudio = () => window.dispatchEvent(new CustomEvent('hoc:design-return-studio'));
  if (!isMainAdmin) return <>{children}</>;

  const colorInput = (label: string, key: 'color' | 'background-color') => {
    const computed = selectedElement ? getComputedStyle(selectedElement).getPropertyValue(key).trim() : '';
    const value = activePatch?.styles?.[key] || computed || (key === 'color' ? '#172033' : '#ffffff');
    return <label className="block text-xs font-semibold text-slate-700">{label}<span className="mt-1 flex items-center gap-2"><input type="color" value={cssColorToHex(value)} onChange={event => updateStyle(key, event.target.value)} className="h-9 w-12 rounded border border-slate-300" /><input value={activePatch?.styles?.[key] || ''} onChange={event => updateStyle(key, event.target.value)} placeholder={value} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-xs" /></span></label>;
  };

  return <>
    {children}
    {!hasHeaderTrigger && <button type="button" data-page-design-editor="true" onClick={triggerDesignEditor} className="fixed right-3 top-3 z-[120] inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-300 bg-blue-700 px-3 py-2 text-xs font-bold text-white shadow-xl" aria-label="Edit this page design"><Paintbrush className="h-4 w-4" />Edit Page</button>}
    {isOpen && <div data-page-design-editor="true" className="fixed inset-0 z-[130]" aria-label="Page design editor">
      <div className="absolute inset-0 bg-slate-950/25" onClick={() => { if (!isEditing) setIsOpen(false); }} />
      <section className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-slate-300 bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div><h2 className="text-base font-bold">Page Design Editor</h2><p className="mt-0.5 text-[11px] text-slate-300">{pageKey} · {themeKey}</p></div>
          <button type="button" onClick={() => { setIsEditing(false); setIsOpen(false); }} aria-label="Close design editor" className="rounded-lg p-2 hover:bg-slate-700"><X className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex items-center gap-2">
            <label className="flex-1 text-xs font-semibold text-slate-700">Apply scope<select value={scopeType} onChange={event => setScopeType(event.target.value as ScopeType)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"><option value="page">This page · all themes</option><option value="theme">This page · current theme</option><option value="category">This page · {categoryKey} category</option></select></label>
            <button type="button" onClick={() => { setIsEditing(value => !value); setStatus(isEditing ? 'Design selection paused.' : 'Select an element on the page to edit.'); }} className={`mt-5 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${isEditing ? 'bg-amber-500 text-slate-950' : 'bg-blue-700 text-white'}`}><Paintbrush className="h-4 w-4" />{isEditing ? 'Stop selecting' : 'Select element'}</button>
          </div>
          <p className="rounded-lg bg-blue-50 p-2.5 text-xs leading-relaxed text-blue-950">Selection mode temporarily blocks page actions. Click a card, label, button or background. Use “Select parent” to move to its containing card.</p>
          {selected && <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between"><div className="text-xs font-bold text-slate-900">Selected: &lt;{selected.tag}&gt;</div><button type="button" onClick={() => { const parent = selectedElement?.parentElement; const root = document.getElementById('root'); const path = parent && root ? cssPath(parent, root) : null; if (parent && path) { selectedOutline.current?.style.removeProperty('outline'); selectedOutline.current = parent; parent.style.setProperty('outline', '2px solid #f97316', 'important'); setSelected({ selector: path, tag: parent.tagName.toLowerCase(), textEditable: parent.children.length === 0 && Boolean(parent.textContent?.trim()) }); } }} className="text-xs font-semibold text-blue-700">Select parent</button></div>
            {colorInput('Text color', 'color')}
            {colorInput('Background color', 'background-color')}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-slate-700">Font size<input value={activePatch?.styles?.['font-size'] || ''} onChange={event => updateStyle('font-size', event.target.value)} placeholder="16px" className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2" /></label>
              <label className="text-xs font-semibold text-slate-700">Font family<select value={activePatch?.styles?.['font-family'] || ''} onChange={event => updateStyle('font-family', event.target.value)} className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"><option value="">Theme default</option><option value="system-ui, sans-serif">System</option><option value="Arial, sans-serif">Arial</option><option value="Georgia, serif">Georgia</option><option value="serif">Serif</option></select></label>
              <label className="text-xs font-semibold text-slate-700">Corner radius<input value={activePatch?.styles?.['border-radius'] || ''} onChange={event => updateStyle('border-radius', event.target.value)} placeholder="12px" className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2" /></label>
              <label className="text-xs font-semibold text-slate-700">Width<input value={activePatch?.styles?.width || ''} onChange={event => updateStyle('width', event.target.value)} placeholder="auto or 100%" className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2" /></label>
              <label className="text-xs font-semibold text-slate-700">Height<input value={activePatch?.styles?.height || ''} onChange={event => updateStyle('height', event.target.value)} placeholder="auto" className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2" /></label>
              <label className="text-xs font-semibold text-slate-700">Padding<input value={activePatch?.styles?.padding || ''} onChange={event => updateStyle('padding', event.target.value)} placeholder="12px" className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2" /></label>
            </div>
            {selected.textEditable && <label className="block text-xs font-semibold text-slate-700">Caption<input value={activePatch?.text ?? selectedElement?.textContent ?? ''} onChange={event => updateSelected(patch => ({ ...patch, text: event.target.value.slice(0, 300) }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2" /></label>}
            <button type="button" onClick={() => updateSelected(patch => ({ ...patch, hidden: !patch.hidden }))} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-300 px-3 text-xs font-bold text-rose-700">{activePatch?.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}{activePatch?.hidden ? 'Restore hidden element' : 'Hide element (restorable)'}</button>
          </div>}
          <section className="space-y-2 rounded-xl border border-slate-200 p-3">
            <h3 className="text-xs font-bold text-slate-900">Version history</h3>
            <select value={selectedRevision} onChange={event => setSelectedRevision(event.target.value)} className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"><option value="">Choose a saved version</option>{revisions.map(item => <option key={item.id} value={item.id}>v{item.revision} · {item.action} · {new Date(item.createdAt).toLocaleString()}</option>)}</select>
            <button type="button" disabled={!selectedRevision || saving} onClick={handleRestore} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50"><RotateCcw className="h-4 w-4" />Restore as draft</button>
          </section>
          {status && <p role="status" className="rounded-lg bg-slate-100 p-2 text-xs text-slate-700">{status}</p>}
        </div>
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 p-3">
          {pageKey !== 'admin-design-studio' && <button type="button" onClick={returnToStudio} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" />All pages</button>}
          <button type="button" disabled={saving} onClick={handleSave} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-800 disabled:opacity-50"><Save className="h-4 w-4" />Save draft</button>
          <button type="button" disabled={saving} onClick={handlePublish} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white disabled:opacity-50"><Eye className="h-4 w-4" />Publish</button>
          <button type="button" onClick={() => { setDraft(EMPTY); setSelected(null); }} className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold"><Undo2 className="h-4 w-4" />Clear draft</button>
        </footer>
      </section>
    </div>}
  </>;
};
