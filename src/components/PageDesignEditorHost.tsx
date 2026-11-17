import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Paintbrush, RotateCcw, Save, X } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useThemeController } from '../theme/ThemeProvider';

type ScopeType = 'page' | 'theme' | 'category';
type StyleKey = 'color' | 'background-color' | 'background-image' | 'border-color' | 'border-width' | 'box-shadow' | 'font-size' | 'font-family' | 'font-weight' | 'border-radius' | 'width' | 'height' | 'padding' | 'margin' | 'text-align';
type DesignPatch = { selector: string; styles: Partial<Record<StyleKey, string>>; text?: string; hidden?: boolean; surfaceRemoved?: boolean };
type DesignDocument = { version: 1; patches: DesignPatch[] };
type Revision = { id: string; revision: number; action: string; name?: string; createdAt: string; changedBy?: string };

const EMPTY: DesignDocument = { version: 1, patches: [] };
const STYLE_KEYS: StyleKey[] = ['color', 'background-color', 'background-image', 'border-color', 'border-width', 'box-shadow', 'font-size', 'font-family', 'font-weight', 'border-radius', 'width', 'height', 'padding', 'margin', 'text-align'];

const FIXED_BUSINESS_COLOR_KEYS = new Set<StyleKey>(['color', 'background-color', 'background-image', 'border-color']);
const FIXED_BUSINESS_TARGETS = [
  '[data-theme-metric]',
  '[data-order-supply-type]',
  '[data-order-timeline-badge]',
  '.theme-urgency-safe',
  '.theme-urgency-approaching',
  '.theme-urgency-warning',
  '.theme-urgency-high',
  '.theme-urgency-critical',
  '.theme-urgency-emergency'
].join(',');

function isFixedBusinessColorTarget(element: HTMLElement | null): boolean {
  return Boolean(element?.closest(FIXED_BUSINESS_TARGETS));
}

function stripFixedBusinessColorOverrides(design: DesignDocument): DesignDocument {
  return {
    ...design,
    patches: design.patches.map(patch => {
      let element: HTMLElement | null = null;
      try { element = document.querySelector<HTMLElement>(patch.selector); } catch { return patch; }
      if (!isFixedBusinessColorTarget(element)) return patch;
      const styles = { ...(patch.styles || {}) };
      FIXED_BUSINESS_COLOR_KEYS.forEach(key => delete styles[key]);
      return { ...patch, styles, surfaceRemoved: false };
    })
  };
}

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

function relativeLuminance(value: string) {
  const hex = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  let channels: number[] = [];
  if (hex) {
    const full = hex.length === 3 ? hex.split('').map(char => char + char).join('') : hex;
    channels = [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16));
  } else {
    const rgb = value.match(/([0-9]{1,3})[^0-9]+([0-9]{1,3})[^0-9]+([0-9]{1,3})/);
    if (rgb) channels = rgb.slice(1, 4).map(Number);
  }
  if (channels.length !== 3) return 0.5;
  const linear = channels.map(channel => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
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

export const PageDesignEditorHost: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdminAuthenticated, adminUser } = useCatalogue();
  const { activeTheme } = useThemeController();
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [locatorOnly, setLocatorOnly] = useState(true);
  const [pageKey, setPageKey] = useState('home');
  const [scopeType, setScopeType] = useState<ScopeType>('page');
  const [designs, setDesigns] = useState<DesignDocument>(EMPTY);
  const [draft, setDraft] = useState<DesignDocument>(EMPTY);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState('');
  const [selected, setSelected] = useState<{ selector: string; tag: string; textEditable: boolean } | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [floatPosition, setFloatPosition] = useState<{ left: number; top: number } | null>(null);
  const dragOffset = useRef<{ x: number; y: number } | null>(null);
  const floatingPanel = useRef<HTMLElement | null>(null);
  const selectedOutline = useRef<HTMLElement | null>(null);
  const mutationTimer = useRef<number | undefined>(undefined);
  const isMainAdmin = Boolean(isAdminAuthenticated && ['SUPER_ADMIN', 'MAIN_ADMIN', 'ADMIN'].includes(String(adminUser?.role || '').toUpperCase()));
  const themeKey = activeTheme.presetId;
  const categoryKey = categoryForTheme(activeTheme.presetId, activeTheme.basePresetId);
  const editorIsDark = relativeLuminance(String(activeTheme.colors?.body || '#0f172a')) < 0.45;
  const scopeKey = scopeType === 'page' ? pageKey : scopeType === 'theme' ? `${pageKey}::${themeKey}` : `${pageKey}::${categoryKey}`;
  const token = isMainAdmin ? (localStorage.getItem('hoc_admin_token') || '') : '';

  useEffect(() => {
    const syncPage = () => setPageKey(document.documentElement.dataset.pageDesignKey || 'home');
    syncPage();
    const observer = new MutationObserver(syncPage);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-page-design-key'] });
    const onToggle = () => setIsOpen(value => !value);
    const onEdit = () => { setSelected(null); setIsOpen(true); setLocatorOnly(true); setIsEditing(true); setStatus('Locator-only mode is on. Tap an element to copy its page and surface reference.'); };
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

  const applyDesign = useCallback((doc: DesignDocument) => {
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
      const fixedBusinessTarget = isFixedBusinessColorTarget(element);
      for (const [key, value] of Object.entries(patch.styles || {})) {
        if (!STYLE_KEYS.includes(key as StyleKey)) continue;
        if (fixedBusinessTarget && FIXED_BUSINESS_COLOR_KEYS.has(key as StyleKey)) {
          restoreStyle(element, key);
          continue;
        }
        if (typeof value === 'string' && value) {
          rememberStyle(element, key);
          element.style.setProperty(key, value, 'important');
          active.add(key);
        } else {
          restoreStyle(element, key);
        }
      }
      if (patch.surfaceRemoved && !fixedBusinessTarget) {
        const surfaceStyles: Partial<Record<StyleKey, string>> = {
          'background-color': 'transparent',
          'background-image': 'none',
          'border-color': 'transparent',
          'border-width': '0px',
          'box-shadow': 'none'
        };
        for (const [key, value] of Object.entries(surfaceStyles)) {
          if (!STYLE_KEYS.includes(key as StyleKey) || typeof value !== 'string') continue;
          rememberStyle(element, key);
          element.style.setProperty(key, value, 'important');
          active.add(key);
        }
      }
      if (patch.hidden) {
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
        const merged = stripFixedBusinessColorOverrides(mergeDesigns(data?.designs || []));
        setDesigns(merged);
        applyDesign(merged);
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
        const next = stripFixedBusinessColorOverrides(data?.draft || data?.published || EMPTY);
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
    const activeDesign = isOpen ? mergeDesigns([{ design: designs }, { design: draft }]) : designs;
    applyDesign(activeDesign);
    if (!isMainAdmin) return;
    const root = document.getElementById('root');
    if (!root) return;
    const observer = new MutationObserver(() => {
      window.clearTimeout(mutationTimer.current);
      mutationTimer.current = window.setTimeout(() => {
        applyDesign(isOpen ? mergeDesigns([{ design: designs }, { design: draft }]) : designs);
      }, 40);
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

  const selectedElement = useMemo(() => {
    if (!selected) return null;
    try { return document.querySelector<HTMLElement>(selected.selector); } catch { return null; }
  }, [selected, pageKey]);
  const storedActivePatch = selected ? draft.patches.find(patch => patch.selector === selected.selector) : undefined;
  const activePatch = storedActivePatch && selectedElement && isFixedBusinessColorTarget(selectedElement)
    ? { ...storedActivePatch, styles: Object.fromEntries(Object.entries(storedActivePatch.styles || {}).filter(([key]) => !FIXED_BUSINESS_COLOR_KEYS.has(key as StyleKey))) }
    : storedActivePatch;
  const selectedReference = useMemo(() => {
    const element = selectedElement;
    const root = document.getElementById('root');
    if (!element || !root) return '';
    const pagePath = window.location.pathname + window.location.search;
    const pageRoot = element.closest<HTMLElement>('[data-page-design-key], [data-page-id], [data-theme-scope], main, [role="main"]') || root;
    const section = element.closest<HTMLElement>('[data-page-section], section, article');
    const surface = element.closest<HTMLElement>('[data-theme-surface-level], [data-theme-surface-id]') || element;
    const rect = element.getBoundingClientRect();
    const label = element.dataset.themeComponentName || element.getAttribute('aria-label') || element.getAttribute('title') || element.innerText?.trim().replace(/\s+/g, ' ').slice(0, 120) || element.tagName.toLowerCase();
    const sectionName = section?.dataset.pageSection || section?.querySelector<HTMLElement>('h1,h2,h3,h4')?.innerText?.trim() || section?.id || 'Not labelled';
    const elementId = element.dataset.themeComponentId || element.id || element.dataset.testid || selected?.selector || 'Not assigned';
    const sourceLevel = surface.dataset.themeSurfaceSourceLevel || surface.dataset.themeSurfaceLevel || 'not marked';
    const surfaceSelector = cssPath(surface, root) || selected.selector;
    const surfaceName = surface.dataset.themeSurfaceName || surface.querySelector<HTMLElement>('h1,h2,h3,h4')?.innerText?.trim() || surface.dataset.themeSurfaceLevel && ('Surface ' + sourceLevel) || surface.tagName.toLowerCase();
    const surfaceId = surface.dataset.themeSurfaceId || surface.id || (pageKey + ':surface-' + sourceLevel + ':' + surfaceSelector);
    const rectNumber = (value: number) => Math.round(value * 10) / 10;
    const computed = getComputedStyle(element);
    return [
      'THEME EDIT TARGET',
      'Page name: ' + (pageRoot.dataset.pageName || pageRoot.querySelector<HTMLElement>('h1,h2')?.innerText?.trim() || document.title || pageKey),
      'Page key / ID: ' + (document.documentElement.dataset.pageDesignKey || pageRoot.dataset.pageId || pageRoot.id || pageKey),
      'Route: ' + pagePath,
      'Page section: ' + sectionName,
      'Theme: ' + themeKey + ' · ' + categoryKey,
      'Theme scope: ' + (pageRoot.dataset.themeScope || 'page'),
      'Element name / caption: ' + label,
      'Element tag: ' + element.tagName.toLowerCase(),
      'Element ID: ' + elementId,
      'Element selector: ' + selected.selector,
      'Surface name: ' + surfaceName,
      'Surface ID: ' + surfaceId,
      'Surface level: ' + sourceLevel,
      'Surface selector: ' + surfaceSelector,
      'Screen position (left, top, width, height): ' + [rectNumber(rect.left), rectNumber(rect.top), rectNumber(rect.width), rectNumber(rect.height)].join(', '),
      'Page position (left, top): ' + [rectNumber(rect.left + window.scrollX), rectNumber(rect.top + window.scrollY)].join(', '),
      'Current text color: ' + computed.color,
      'Current background color: ' + computed.backgroundColor,
      'Class names: ' + String(element.className || '').slice(0, 300)
    ].join('\n');
  }, [selectedElement, selected, pageKey, themeKey, categoryKey]);

  const copySelectedReference = async () => {
    if (!selectedReference) return;
    try {
      await navigator.clipboard.writeText(selectedReference);
      setStatus('Element reference copied. Paste it into your code-edit prompt.');
    } catch {
      const textarea = document.getElementById('page-design-target-reference') as HTMLTextAreaElement | null;
      textarea?.focus();
      textarea?.select();
      setStatus('Clipboard was blocked. The reference is selected; copy it manually.');
    }
  };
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
    if (FIXED_BUSINESS_COLOR_KEYS.has(key) && selectedElement && isFixedBusinessColorTarget(selectedElement)) {
      setStatus('This element uses fixed business colors and cannot be recolored in Page Design.');
      return;
    }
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
        body: JSON.stringify({ design: stripFixedBusinessColorOverrides(draft) })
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

  const handleSaveAs = async () => {
    if (!token) return setStatus('Main Admin session is unavailable. Sign in again.');
    const versionName = window.prompt('Name this saved version (up to 120 characters):')?.trim();
    if (!versionName) return;
    if (versionName.length > 120) return setStatus('Version name must be 120 characters or fewer.');
    setSaving(true);
    setStatus('');
    try {
      const response = await fetch(`/api/admin/page-designs?scopeType=${encodeURIComponent(scopeType)}&scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: 'PUT',
        headers: editorHeaders(token),
        body: JSON.stringify({ design: draft, versionName })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Named version could not be saved.');
      const params = new URLSearchParams({ scopeType, scopeKey });
      const latest = await fetch(`/api/admin/page-designs?${params.toString()}`, { headers: editorHeaders(token), cache: 'no-store' });
      const latestData = await latest.json().catch(() => ({}));
      setRevisions(latestData.revisions || revisions);
      setStatus(`Saved as “${versionName}” · version ${data.revision}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Named version could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const returnToStudio = () => window.dispatchEvent(new CustomEvent('hoc:design-return-studio'));
  if (!isMainAdmin) return <>{children}</>;

  const colorInput = (label: string, key: 'color' | 'background-color') => {
    const computed = selectedElement ? getComputedStyle(selectedElement).getPropertyValue(key).trim() : '';
    const value = activePatch?.styles?.[key] || computed || (key === 'color' ? '#172033' : '#ffffff');
    const isLocked = Boolean(selectedElement && isFixedBusinessColorTarget(selectedElement));
    return <label className="block min-w-0 text-xs font-semibold">
      <span>{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input type="color" value={cssColorToHex(value)} disabled={isLocked} onChange={event => updateStyle(key, event.target.value)} className="h-10 w-12 shrink-0 rounded border border-slate-300 bg-white disabled:opacity-50" aria-label={label} />
        <input value={activePatch?.styles?.[key] || ''} disabled={isLocked} onChange={event => updateStyle(key, event.target.value)} placeholder={value} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 disabled:opacity-50" aria-label={`${label} value`} />
      </span>
    </label>;
  };

  const startDragging = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, input, select, summary, label')) return;
    const rect = floatingPanel.current?.getBoundingClientRect();
    if (!rect) return;
    dragOffset.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const dragPanel = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragOffset.current || !floatingPanel.current) return;
    const rect = floatingPanel.current.getBoundingClientRect();
    setFloatPosition({
      left: Math.max(8, Math.min(window.innerWidth - rect.width - 8, event.clientX - dragOffset.current.x)),
      top: Math.max(8, Math.min(window.innerHeight - rect.height - 8, event.clientY - dragOffset.current.y))
    });
  };
  const stopDragging = () => { dragOffset.current = null; };

  const currentLabel = selected
    ? `Selected ${selected.tag}${selected.textEditable ? ` · ${(selectedElement?.textContent || '').trim().slice(0, 40)}` : ''}`
    : 'No element selected';
  const selectParent = () => {
    const parent = selectedElement?.parentElement;
    const root = document.getElementById('root');
    const path = parent && root ? cssPath(parent, root) : null;
    if (!parent || !path) return;
    selectedOutline.current?.style.removeProperty('outline');
    selectedOutline.current = parent;
    parent.style.setProperty('outline', '2px solid #f97316', 'important');
    setSelected({
      selector: path,
      tag: parent.tagName.toLowerCase(),
      textEditable: parent.children.length === 0 && Boolean(parent.textContent?.trim())
    });
  };

  return <>
    {children}
    {isOpen && <>
      <div data-page-design-editor="true" className="pointer-events-none fixed z-[130]" style={floatPosition ? { left: floatPosition.left, top: floatPosition.top } : { right: 12, bottom: 12, paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <section ref={floatingPanel} aria-label="Page design controls" className={`pointer-events-auto flex ${isCollapsed ? 'w-auto' : 'w-[min(350px,calc(100vw-16px))]'} max-h-[min(48dvh,480px)] flex-col overflow-hidden rounded-2xl border shadow-2xl`} style={{ background: editorIsDark ? '#111827' : '#f1f5f9', color: editorIsDark ? '#f8fafc' : '#0f172a', borderColor: editorIsDark ? '#475569' : '#94a3b8' }}>
          <header className="flex shrink-0 touch-none select-none items-center gap-1.5 border-b border-slate-300 px-2 py-1.5" onPointerDown={startDragging} onPointerMove={dragPanel} onPointerUp={stopDragging} onPointerCancel={stopDragging} onLostPointerCapture={stopDragging} title="Drag to move">
            <span className="cursor-move px-1 text-slate-500" aria-hidden="true">⠿</span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{locatorOnly ? 'Element Locator' : 'Page Design'}</p>{!isCollapsed && <p className="truncate text-[10px] opacity-75">{pageKey} · {themeKey} · {currentLabel}</p>}</div>
            {!isCollapsed && <button type="button" onClick={() => { const next = !locatorOnly; setLocatorOnly(next); setIsEditing(next); setStatus(next ? 'Locator-only mode: select an element and copy its exact page/surface reference.' : 'Design mode: select an element to edit its styling.'); }} aria-pressed={locatorOnly} className={`min-h-8 rounded-lg border px-2 text-[10px] font-semibold ${locatorOnly ? 'border-blue-300 bg-blue-700 text-white' : 'border-slate-300'}`}>{locatorOnly ? 'Locator only' : 'Design mode'}</button>}
            <button type="button" onClick={() => setIsCollapsed(v => !v)} aria-label={isCollapsed ? 'Expand editor' : 'Collapse editor'} className="min-h-8 rounded-lg border border-slate-300 px-2 text-[10px] font-semibold">{isCollapsed ? 'Expand' : 'Minimize'}</button>
            {!isCollapsed && <button type="button" onClick={() => { setIsEditing(v => !v); setStatus(isEditing ? 'Page actions enabled.' : locatorOnly ? 'Tap an element to capture its location.' : 'Tap an element on the page to edit it.'); }} className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[10px] font-bold ${isEditing ? 'bg-amber-400 text-slate-950' : 'bg-blue-700 text-white'}`}><Paintbrush className="h-3.5 w-3.5" />{isEditing ? 'Pause' : 'Select'}</button>}
            <button type="button" onClick={() => { setIsEditing(false); setIsOpen(false); setSelected(null); }} aria-label="Close page design mode" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white"><X className="h-4 w-4" /></button>
          </header>
          {!isCollapsed && <>
            {!locatorOnly && <>            <div className="shrink-0 border-b border-slate-200 px-2 py-1.5"><label className="block text-[10px] font-semibold">Apply changes to
              <select value={scopeType} onChange={event => setScopeType(event.target.value as ScopeType)} className="mt-1 min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"><option value="page">This page · all themes</option><option value="theme">This page · current theme</option><option value="category">This page · {categoryKey} category</option></select>
            </label></div>            </>}
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2">
              {selected ? <>
                <div className="flex items-center justify-between gap-2"><div className="truncate text-xs font-bold">{currentLabel}</div><button type="button" onClick={selectParent} className="rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-semibold">Parent</button></div>
                {locatorOnly ? <div className="space-y-2 rounded-lg border border-blue-300 bg-slate-50 p-2 text-slate-900"><p className="text-[10px]">Copy this reference into ChatGPT to target this exact element in a code change.</p><textarea id="page-design-target-reference" readOnly value={selectedReference} rows={13} aria-label="Selected element location reference" className="block w-full resize-y rounded-lg border border-slate-300 bg-white p-2 font-mono text-[10px] text-slate-900"/><button type="button" onClick={() => void copySelectedReference()} className="min-h-8 w-full rounded-lg bg-blue-700 px-2 text-xs font-bold text-white">Copy target details</button></div> : null}
                {!locatorOnly && <>
                {selected.textEditable && <label className="block text-[10px] font-semibold">Text / caption<input value={activePatch?.text ?? selectedElement?.textContent ?? ''} onChange={event => updateSelected(patch => ({ ...patch, text: event.target.value.slice(0, 300) }))} className="mt-1 min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900" /></label>}
                {selectedElement && isFixedBusinessColorTarget(selectedElement) && <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] text-slate-900">Fixed business colors are locked for metrics, supply badges, and delivery urgency.</p>}
                <div className="grid grid-cols-2 gap-1.5">{colorInput('Text color','color')}{colorInput('Background','background-color')}
                  <label className="text-[10px] font-semibold">Font size<input value={activePatch?.styles?.['font-size'] || ''} onChange={event => updateStyle('font-size',event.target.value)} placeholder={selectedElement ? getComputedStyle(selectedElement).fontSize : '16px'} className="mt-1 min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900" /></label>
                  <label className="text-[10px] font-semibold">Width<input value={activePatch?.styles?.width || ''} onChange={event => updateStyle('width',event.target.value)} placeholder="auto" className="mt-1 min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900" /></label>
                </div>
                <details className="rounded-lg border border-slate-200 px-2 py-1"><summary className="cursor-pointer text-[10px] font-bold">More style controls</summary><div className="mt-2 grid grid-cols-2 gap-1.5">
                  <label className="text-[10px] font-semibold">Font family<select value={activePatch?.styles?.['font-family'] || ''} onChange={event => updateStyle('font-family',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-1 text-[10px] text-slate-900"><option value="">Theme default</option><option value="system-ui, sans-serif">System</option><option value="Arial, sans-serif">Arial</option><option value="Georgia, serif">Georgia</option><option value="serif">Serif</option></select></label>
                  <label className="text-[10px] font-semibold">Weight<select value={activePatch?.styles?.['font-weight'] || ''} onChange={event => updateStyle('font-weight',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-1 text-[10px] text-slate-900"><option value="">Theme default</option><option value="400">Regular</option><option value="600">Semibold</option><option value="700">Bold</option></select></label>
                  <label className="text-[10px] font-semibold">Height<input value={activePatch?.styles?.height || ''} onChange={event => updateStyle('height',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-2 text-xs text-slate-900" /></label>
                  <label className="text-[10px] font-semibold">Radius<input value={activePatch?.styles?.['border-radius'] || ''} onChange={event => updateStyle('border-radius',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-2 text-xs text-slate-900" /></label>
                  <label className="text-[10px] font-semibold">Padding<input value={activePatch?.styles?.padding || ''} onChange={event => updateStyle('padding',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-2 text-xs text-slate-900" /></label>
                  <label className="text-[10px] font-semibold">Margin<input value={activePatch?.styles?.margin || ''} onChange={event => updateStyle('margin',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-2 text-xs text-slate-900" /></label>
                  <label className="text-[10px] font-semibold">Alignment<select value={activePatch?.styles?.['text-align'] || ''} onChange={event => updateStyle('text-align',event.target.value)} className="mt-1 min-h-8 w-full rounded-lg border bg-white px-1 text-[10px] text-slate-900"><option value="">Default</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
                </div></details>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => updateSelected(patch => ({...patch, hidden: !patch.hidden}))} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-rose-300 px-2 text-[10px] font-bold text-rose-700">{activePatch?.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{activePatch?.hidden ? 'Restore element' : 'Delete element (restorable)'}</button>
                  <button type="button" aria-pressed={Boolean(activePatch?.surfaceRemoved)} onClick={() => { updateSelected(patch => ({...patch, surfaceRemoved: !patch.surfaceRemoved})); setStatus(activePatch?.surfaceRemoved ? 'Surface restored. Its child elements remain in place.' : 'Parent surface removed. Its contents and child cards remain visible.'); }} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-blue-300 px-2 text-[10px] font-bold text-blue-800">{activePatch?.surfaceRemoved ? <Eye className="h-3.5 w-3.5" /> : <Paintbrush className="h-3.5 w-3.5" />}{activePatch?.surfaceRemoved ? 'Restore surface' : 'Remove surface only · keep contents'}</button>
                </div>
                </>}
              </> : <div className="rounded-lg border border-dashed border-slate-300 p-2 text-xs"><p className="font-semibold">Page stays scrollable.</p><p className="mt-1 text-[10px] opacity-75">{locatorOnly ? 'Tap Select, then choose the element whose location you want to copy.' : isEditing ? 'Tap any page element to select it.' : 'Tap Select, then choose an element.'}</p></div>}
              {!locatorOnly && <details className="rounded-lg border border-slate-200 px-2 py-1"><summary className="cursor-pointer text-[10px] font-bold">History · {revisions.length}</summary><div className="mt-2 space-y-1.5"><select value={selectedRevision} onChange={event => setSelectedRevision(event.target.value)} className="min-h-8 w-full rounded-lg border bg-white px-2 text-[10px] text-slate-900"><option value="">Choose saved version</option>{revisions.map(item => <option key={item.id} value={item.id}>{item.name || `v${item.revision} · ${item.action}`} · {new Date(item.createdAt).toLocaleString()}</option>)}</select><button type="button" disabled={!selectedRevision || saving} onClick={handleRestore} className="min-h-8 rounded-lg border px-2 text-[10px] disabled:opacity-50"><RotateCcw className="mr-1 inline h-3 w-3" />Restore as draft</button></div></details>}
              {status && <p role="status" className="rounded bg-slate-100 p-1.5 text-[10px] text-slate-700">{status}</p>}
            </div>
            {!locatorOnly && <footer className="flex shrink-0 justify-end gap-1 border-t border-slate-200 p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
              <button type="button" disabled={saving} onClick={handleSave} className="min-h-8 rounded-lg border px-2 text-[10px] font-bold disabled:opacity-50"><Save className="mr-1 inline h-3 w-3" />Save</button>
              <button type="button" disabled={saving} onClick={handleSaveAs} className="min-h-8 rounded-lg border px-2 text-[10px] font-bold disabled:opacity-50"><Save className="mr-1 inline h-3 w-3" />Save As</button>
              <button type="button" disabled={saving} onClick={handlePublish} className="min-h-8 rounded-lg bg-blue-700 px-2 text-[10px] font-bold text-white disabled:opacity-50"><Eye className="mr-1 inline h-3 w-3" />Publish</button>
            </footer>}
          </>}
        </section>
      </div>
    </>}
  </>;
};