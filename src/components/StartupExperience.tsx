import { hasTransparentPixels, hasTransparentPixelsAtUrl, readOriginalMediaAsDataUrl } from '../utils/originalMedia';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Plus, Save, SkipForward, Trash2, Upload } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { DynamicBrandLogo } from './logos/DynamicBrandLogo';
import type { Product, StartupPreviewConfig, StartupPreviewScene } from '../types';
import './StartupExperience.css';

declare global {
  interface Window {
    __HOC_STARTUP_STARTED_AT__?: number;
    __HOC_STARTUP_APP_READY__?: boolean;
    __HOC_STARTUP_IS_REFRESH__?: boolean;
  }
}

const STARTUP_MIN_DISPLAY_MS = 10_000;
const PREVIEW_DISPLAY_GRACE_MS = 1_000;
const NETWORK_NOTICE_AFTER_MS = 15_000;
const MAX_STARTUP_SCENES = 5;
const MAX_STARTUP_MEDIA_BYTES = 15 * 1024 * 1024;

const ANIMATION_PATTERNS = [
  { value: 'light-beam', label: 'Light Beam Sweep' },
  { value: 'studio-reveal', label: 'Studio Product Reveal' },
  { value: 'circuit-trace', label: 'Circuit Trace' },
  { value: 'product-crossfade', label: 'Product Crossfade' },
  { value: 'soft-glow', label: 'HOC Product Sequence' }
] as const;

const ORBIT_ANIMATIONS = [
  { value: 'dual-orbit', label: 'Classic five-ring orbit' },
  { value: 'neon-rings', label: 'Neon concentric rings' },
  { value: 'segmented-hud', label: 'Segmented digital HUD' },
  { value: 'radar-sweep', label: 'Radar sweep' },
  { value: 'sunburst', label: 'Sunburst rays' },
  { value: 'fireworks', label: 'Firework burst' },
  { value: 'crackle', label: 'Crackle wheel' },
  { value: 'radial-ripple', label: 'Radial ripple' },
  { value: 'particle-burst', label: 'Particle constellation' },
  { value: 'soft-halo', label: 'Soft halo layers' }
] as const;

const LEGACY_ORBIT_ANIMATIONS: Record<string, string> = {
  clockwise: 'dual-orbit',
  'counter-clockwise': 'dual-orbit',
  'pulse-rings': 'radial-ripple',
  'comet-trail': 'fireworks',
  'halo-pulse': 'soft-halo',
  'dotted-orbit': 'particle-burst'
};

const resolveOrbitAnimation = (value?: string) => {
  const normalized = value ? (LEGACY_ORBIT_ANIMATIONS[value] || value) : '';
  return ORBIT_ANIMATIONS.some(item => item.value === normalized) ? normalized : 'dual-orbit';
};


const ORBIT_MOTIONS = [
  { value: 'counter-rotating', label: 'Counter-rotating layers' },
  { value: 'clockwise', label: 'Clockwise sweep' },
  { value: 'counter-clockwise', label: 'Counter-clockwise sweep' },
  { value: 'fast-sweep', label: 'Fast sweep' },
  { value: 'slow-drift', label: 'Slow drift' },
  { value: 'breathing', label: 'Breathing pulse' },
  { value: 'ripple-wave', label: 'Expanding ripple' },
  { value: 'radial-weave', label: 'Radial weave' }
] as const;

const LEGACY_ORBIT_MOTIONS: Record<string, string> = {
  clockwise: 'clockwise',
  'counter-clockwise': 'counter-clockwise',
  'pulse-rings': 'ripple-wave',
  'comet-trail': 'radial-weave',
  'radar-sweep': 'fast-sweep',
  'halo-pulse': 'breathing'
};

const resolveOrbitMotion = (value?: string, legacyDesign?: string) => {
  const normalized = value || (legacyDesign ? LEGACY_ORBIT_MOTIONS[legacyDesign] : undefined);
  return ORBIT_MOTIONS.some(item => item.value === normalized) ? String(normalized) : 'counter-rotating';
};

const BACKGROUND_ANIMATIONS = [
  { value: 'ambient-glow', label: 'Ambient glow' },
  { value: 'aurora-drift', label: 'Aurora drift' },
  { value: 'circuit-grid', label: 'Circuit grid' },
  { value: 'light-columns', label: 'Moving light columns' },
  { value: 'diagonal-glint', label: 'Diagonal glint' },
  { value: 'starfield', label: 'Starfield' },
  { value: 'pulse-halo', label: 'Pulsing halo' },
  { value: 'soft-waves', label: 'Soft waves' }
] as const;

const LOOK_PRESETS = [
  { value: 'follow-theme', label: 'Follow selected website theme' },
  { value: 'black-gold', label: 'Black Gold Executive' },
  { value: 'graphite', label: 'Graphite and Silver' },
  { value: 'pearl', label: 'Pearl White and Champagne' },
  { value: 'industrial', label: 'Industrial Steel and Amber' }
] as const;

const STARTUP_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'video/webm'
]);

const STARTUP_MEDIA_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webm: 'video/webm',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  svg: 'image/svg+xml',
  tif: 'image/tiff',
  tiff: 'image/tiff'
};

function getStartupMediaMimeType(file: File): string | undefined {
  const declaredType = file.type.toLowerCase();
  if (STARTUP_MEDIA_MIME_TYPES.has(declaredType)) return declaredType;
  if (declaredType === 'image/x-ms-bmp') return 'image/bmp';
  if (declaredType.startsWith('image/')) return declaredType;
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return STARTUP_MEDIA_MIME_BY_EXTENSION[extension];
}

function isStartupVideo(url: string): boolean {
  return url.split(/[?#]/, 1)[0].toLowerCase().endsWith('.webm');
}

function activeProducts(products: Product[]) {
  const active = products.filter(product => product.status === 'active');
  return active.length ? active : products;
}

function defaultScenes(products: Product[]): StartupPreviewScene[] {
  return activeProducts(products).slice(0, 3).map((product, index) => ({
    id: 'default-scene-' + String(index + 1),
    productId: product.id,
    imageUrl: product.mainImage || '',
    title: product.modelNumber ? product.name + ' · ' + product.modelNumber : product.name,
    description: product.shortDescription || ''
  }));
}

function resolveScenes(config: StartupPreviewConfig | undefined, products: Product[]): StartupPreviewScene[] {
  const configured = Array.isArray(config?.scenes) ? config.scenes.filter(scene => scene && typeof scene === 'object') : [];
  const source = configured.length ? configured : defaultScenes(products);
  return source.map((scene, index) => {
    const product = products.find(item => item.id === scene.productId);
    return {
      id: scene.id || 'startup-scene-' + String(index + 1),
      productId: scene.productId || '',
      imageUrl: scene.imageUrl || product?.mainImage || '',
      title: scene.title || product?.name || 'HOC Lighting',
      description: scene.description || product?.shortDescription || ''
    };
  });
}

const LOOK_STYLE: Record<string, React.CSSProperties> = {
  'follow-theme': {
    '--hoc-startup-bg': 'var(--theme-surface-1, #101318)',
    '--hoc-startup-fg': 'var(--theme-surface-text-1, #f8fafc)',
    '--hoc-startup-accent': 'var(--theme-accent, #d5a640)',
    '--hoc-startup-panel': 'var(--theme-surface-2, #1f2937)'
  } as React.CSSProperties,
  'black-gold': {
    '--hoc-startup-bg': '#111111',
    '--hoc-startup-fg': '#f8f5eb',
    '--hoc-startup-accent': '#e6bd58',
    '--hoc-startup-panel': '#22201a'
  } as React.CSSProperties,
  graphite: {
    '--hoc-startup-bg': '#171c23',
    '--hoc-startup-fg': '#f4f6f8',
    '--hoc-startup-accent': '#c5d0dc',
    '--hoc-startup-panel': '#27313b'
  } as React.CSSProperties,
  pearl: {
    '--hoc-startup-bg': '#f7f6f2',
    '--hoc-startup-fg': '#222a33',
    '--hoc-startup-accent': '#a98643',
    '--hoc-startup-panel': '#e9e6dd'
  } as React.CSSProperties,
  industrial: {
    '--hoc-startup-bg': '#20262c',
    '--hoc-startup-fg': '#f5f6f7',
    '--hoc-startup-accent': '#e4a83a',
    '--hoc-startup-panel': '#303a42'
  } as React.CSSProperties
};

interface StartupPreviewCanvasProps {
  config?: StartupPreviewConfig;
  scene: StartupPreviewScene | null;
  brandName?: string;
  compact?: boolean;
  networkNotice?: boolean;
  previewVisible?: boolean;
  canSkip?: boolean;
  showSkip?: boolean;
  onSkip?: () => void;
  onPreviewReady?: () => void;
}

const StartupPreviewCanvas: React.FC<StartupPreviewCanvasProps> = ({
  config,
  scene,
  brandName,
  compact = false,
  networkNotice = false,
  previewVisible = true,
  canSkip = false,
  showSkip = false,
  onSkip,
  onPreviewReady
}) => {
  const [mediaFailed, setMediaFailed] = useState(false);
  useEffect(() => setMediaFailed(false), [scene?.imageUrl]);

  const pattern = ANIMATION_PATTERNS.some(item => item.value === config?.animationPattern)
    ? String(config?.animationPattern)
    : 'light-beam';
  const lookPreset = LOOK_STYLE[config?.lookPreset || 'follow-theme']
    ? (config?.lookPreset || 'follow-theme')
    : 'follow-theme';
  const orbitAnimation = resolveOrbitAnimation(config?.orbitAnimation);
  const orbitMotion = resolveOrbitMotion(config?.orbitMotion, config?.orbitAnimation);
  const backgroundAnimation = BACKGROUND_ANIMATIONS.some(item => item.value === config?.backgroundAnimation)
    ? String(config?.backgroundAnimation)
    : 'ambient-glow';

  return (
    <div
      className={'hoc-startup-overlay' + (compact ? ' hoc-startup-live-preview' : '')}
      data-pattern={pattern}
      data-orbit={orbitAnimation}
      data-orbit-motion={orbitMotion}
      data-background={backgroundAnimation}
      data-phase="product"
      data-look={lookPreset}
      style={{ ...LOOK_STYLE[lookPreset], visibility: previewVisible ? 'visible' : 'hidden' }}
      role="status"
      aria-live="polite"
      aria-hidden={!previewVisible}
      aria-label={compact ? 'Live startup preview' : 'HOC Lighting website preview'}
    >
      <div className="hoc-startup-atmosphere" aria-hidden="true" />
      <div className="hoc-startup-content" data-phase="product">
        <div className="hoc-startup-brand">
          <DynamicBrandLogo type="hoc" className="hoc-startup-logo" showSubtitle={false} variant="full" />
        </div>
        <div className="hoc-startup-product" key={scene?.id || 'startup-default'}>
          <div className="hoc-startup-product-visual">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                className={`hoc-startup-orbit hoc-startup-orbit-ring hoc-startup-orbit-ring-${index + 1}`}
                aria-hidden="true"
                key={index}
              ><span /></div>
            ))}
            <div className="hoc-startup-media-frame">
              {scene?.imageUrl && !mediaFailed ? (
                isStartupVideo(scene.imageUrl) ? (
                  <video
                    className="hoc-transparent-media hoc-startup-product-image"
                    key={scene.imageUrl}
                    src={scene.imageUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload={compact ? 'metadata' : 'auto'}
                    onLoadedData={onPreviewReady}
                    onError={() => { setMediaFailed(true); onPreviewReady?.(); }}
                    aria-label={scene.title}
                  />
                ) : (
                  <img
                    className="hoc-transparent-media hoc-startup-product-image"
                    key={scene.imageUrl}
                    src={scene.imageUrl}
                    alt={scene.title}
                    fetchPriority={compact ? 'auto' : 'high'}
                    onLoad={onPreviewReady}
                    onError={() => { setMediaFailed(true); onPreviewReady?.(); }}
                  />
                )
              ) : (
                <div className="hoc-startup-light-icon" aria-hidden="true"><Lightbulb /></div>
              )}
            </div>
          </div>
          <div className="hoc-startup-copy">
            <div className="hoc-startup-title">{scene?.title || brandName || 'HOC Lighting'}</div>
            {scene?.description && <div className="hoc-startup-description">{scene.description}</div>}
          </div>
        </div>
        <div className="hoc-startup-indicator" aria-hidden="true">
          <span /><span /><span />
        </div>
      </div>
      {networkNotice && (
        <div className="hoc-startup-network-toast" role="alert" aria-live="assertive">
          <strong>{navigator.onLine ? 'Slow network connection' : 'No internet connection'}</strong>
          <span>{navigator.onLine ? 'Please check your network connection. The website is still loading.' : 'Waiting for the website connection to return.'}</span>
        </div>
      )}
      {canSkip && showSkip && (
        <button type="button" className="hoc-startup-skip" onClick={onSkip} aria-label="Skip startup preview">
          <SkipForward aria-hidden="true" />
          <span>Skip intro</span>
        </button>
      )}
    </div>
  );
};

export const StartupExperience: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, products, startupDataReady, isAdminAuthenticated } = useCatalogue();
  const { isRepAuthenticated, isMemberAuthenticated } = useCustomerAuth();
  const isStaffUser = isAdminAuthenticated || isRepAuthenticated || isMemberAuthenticated;
  const [staffRouteAllowsSkip, setStaffRouteAllowsSkip] = useState(false);
  const canSkipIntro = isStaffUser && staffRouteAllowsSkip;
  const startedAtRef = useRef(typeof window !== 'undefined' && Number.isFinite(window.__HOC_STARTUP_STARTED_AT__)
    ? Number(window.__HOC_STARTUP_STARTED_AT__)
    : Date.now());
  const isRefreshLoad = typeof window !== 'undefined' && window.__HOC_STARTUP_IS_REFRESH__ === true;
  const [pageReady, setPageReady] = useState(() => typeof document !== 'undefined' && document.documentElement.dataset.hocAppReady === 'true');
  const [minimumElapsed, setMinimumElapsed] = useState(() => isRefreshLoad || Date.now() - startedAtRef.current >= STARTUP_MIN_DISPLAY_MS);
  const [previewReady, setPreviewReady] = useState(false);
  const [previewDisplayMinimumElapsed, setPreviewDisplayMinimumElapsed] = useState(false);
  const [networkNotice, setNetworkNotice] = useState(false);
  const [activeScene, setActiveScene] = useState(0);
  const [introSkipped, setIntroSkipped] = useState(false);

  const config = settings.startupPreview;
  const scenes = useMemo(() => resolveScenes(config, products), [config, products]);
  const pattern = config?.animationPattern || 'light-beam';
  const currentScene = scenes.length ? scenes[activeScene % scenes.length] : null;

  useEffect(() => {
    if (startupDataReady && !currentScene?.imageUrl) setPreviewReady(true);
  }, [startupDataReady, currentScene?.imageUrl]);

  useEffect(() => {
    if (!previewReady) {
      setPreviewDisplayMinimumElapsed(false);
      return;
    }
    const timer = window.setTimeout(
      () => setPreviewDisplayMinimumElapsed(true),
      PREVIEW_DISPLAY_GRACE_MS
    );
    return () => window.clearTimeout(timer);
  }, [previewReady]);

  useLayoutEffect(() => {
    if (!previewReady) return;
    document.getElementById('hoc-startup-boot')?.remove();
    document.getElementById('hoc-startup-refresh-boot')?.remove();
  }, [previewReady]);

  useEffect(() => {
    const updateReady = () => {
      const root = document.documentElement;
      const ready = root.dataset.hocAppReady === 'true';
      const route = root.dataset.hocCurrentView;
      setPageReady(ready);
      setStaffRouteAllowsSkip(Boolean(route && route !== 'customer-dashboard'));
      if (ready) window.__HOC_STARTUP_APP_READY__ = true;
    };
    window.addEventListener('hoc-app-ready', updateReady);
    const observer = new MutationObserver(updateReady);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hoc-app-ready', 'data-hoc-current-view'] });
    updateReady();
    return () => {
      window.removeEventListener('hoc-app-ready', updateReady);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (isRefreshLoad) {
      setMinimumElapsed(true);
      return;
    }
    const remaining = Math.max(0, startedAtRef.current + STARTUP_MIN_DISPLAY_MS - Date.now());
    const timer = window.setTimeout(() => setMinimumElapsed(true), remaining);
    return () => window.clearTimeout(timer);
  }, [isRefreshLoad]);

  useEffect(() => {
    if (!scenes.length) return;
    setActiveScene(0);
    const sequenceInterval = pattern === 'soft-glow' ? 1800 : Math.max(1800, Math.floor(STARTUP_MIN_DISPLAY_MS / scenes.length));
    const interval = window.setInterval(() => {
      setActiveScene(index => (index + 1) % scenes.length);
    }, sequenceInterval);
    return () => window.clearInterval(interval);
  }, [scenes.length, pattern]);

  useEffect(() => {
    if (pageReady) {
      setNetworkNotice(false);
      window.__HOC_STARTUP_APP_READY__ = true;
      return;
    }
    const remaining = Math.max(0, startedAtRef.current + NETWORK_NOTICE_AFTER_MS - Date.now());
    const timer = window.setTimeout(() => {
      if (document.documentElement.dataset.hocAppReady !== 'true') setNetworkNotice(true);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [pageReady]);

  const minimumPreviewElapsed = isRefreshLoad ? pageReady : minimumElapsed && previewDisplayMinimumElapsed;
  const visible = previewReady && !(pageReady && minimumPreviewElapsed);
  const shouldRenderPreview = !pageReady || !minimumPreviewElapsed || !previewReady;
  if (introSkipped || !shouldRenderPreview) return <>{children}</>;

  return (
    <>
      {children}
      <StartupPreviewCanvas
        config={config}
        scene={currentScene}
        brandName={settings.hocBrandName}
        networkNotice={networkNotice}
        previewVisible={visible}
        canSkip={canSkipIntro}
        showSkip={pageReady}
        onSkip={() => setIntroSkipped(true)}
        onPreviewReady={() => setPreviewReady(true)}
      />
    </>
  );
};

export const StartupPreviewSettingsPanel: React.FC = () => {
  const { settings, products, updateSettings, settingsRemoteLoaded } = useCatalogue();
  const [draft, setDraft] = useState<StartupPreviewConfig>({
    animationPattern: 'light-beam',
    lookPreset: 'follow-theme',
    orbitAnimation: 'dual-orbit',
    backgroundAnimation: 'ambient-glow',
    durationMs: STARTUP_MIN_DISPLAY_MS,
    noSkip: true,
    loopWhileLoading: true,
    networkNoticeAfterMs: NETWORK_NOTICE_AFTER_MS,
    pullRefreshHoldMs: 1000,
    scenes: []
  });
  const [saving, setSaving] = useState(false);
  const [uploadingSceneId, setUploadingSceneId] = useState('');
  const [message, setMessage] = useState('');
  const draftDirtyRef = useRef(false);
  const livePreviewScene = useMemo(
    () => resolveScenes({ ...draft, scenes: draft.scenes }, products)[0] || null,
    [draft, products]
  );

  useEffect(() => {
    if (!settingsRemoteLoaded || draftDirtyRef.current) return;
    const configured = settings.startupPreview;
    const scenes = configured?.scenes?.length ? configured.scenes : defaultScenes(products);
    setDraft({
      animationPattern: configured?.animationPattern || 'light-beam',
      lookPreset: configured?.lookPreset || 'follow-theme',
      orbitAnimation: resolveOrbitAnimation(configured?.orbitAnimation),
      orbitMotion: resolveOrbitMotion(configured?.orbitMotion, configured?.orbitAnimation),
      backgroundAnimation: configured?.backgroundAnimation || 'ambient-glow',
      durationMs: STARTUP_MIN_DISPLAY_MS,
      noSkip: true,
      loopWhileLoading: true,
      networkNoticeAfterMs: NETWORK_NOTICE_AFTER_MS,
      pullRefreshHoldMs: 1000,
      scenes: scenes.slice(0, MAX_STARTUP_SCENES)
    });
  }, [settingsRemoteLoaded, settings.startupPreview, products.length]);

  const updateScene = (id: string, patch: Partial<StartupPreviewScene>) => {
    draftDirtyRef.current = true;
    setDraft(current => ({ ...current, scenes: current.scenes.map(scene => scene.id === id ? { ...scene, ...patch } : scene) }));
    setMessage('');
  };

  const addScene = () => {
    if (draft.scenes.length >= MAX_STARTUP_SCENES) return;
    draftDirtyRef.current = true;
    const id = 'startup-scene-' + Date.now().toString(36);
    const product = activeProducts(products).find(item => item.id === draft.scenes[draft.scenes.length - 1]?.productId) || activeProducts(products)[draft.scenes.length];
    setDraft(current => ({
      ...current,
      scenes: [...current.scenes, {
        id,
        productId: product?.id || '',
        imageUrl: product?.mainImage || '',
        title: product?.name || '',
        description: product?.shortDescription || ''
      }]
    }));
  };

  const removeScene = (id: string) => {
    draftDirtyRef.current = true;
    setDraft(current => ({ ...current, scenes: current.scenes.filter(scene => scene.id !== id) }));
  };

  const chooseProduct = (id: string, productId: string) => {
    const product = products.find(item => item.id === productId);
    updateScene(id, {
      productId,
      imageUrl: product?.mainImage || '',
      title: product ? (product.modelNumber ? product.name + ' · ' + product.modelNumber : product.name) : '',
      description: product?.shortDescription || ''
    });
  };

  const uploadSceneImage = async (sceneId: string, file?: File) => {
    if (!file) return;
    const mediaMimeType = getStartupMediaMimeType(file);
    if (!mediaMimeType) {
      setMessage('Choose a browser-supported image or WebM video.');
      return;
    }
    if (file.size > MAX_STARTUP_MEDIA_BYTES) {
      setMessage('Startup media files must be 15 MB or smaller.');
      return;
    }
    draftDirtyRef.current = true;
    setUploadingSceneId(sceneId);
    setMessage('');
    try {
      setMessage('Uploading original media...');
      const transparency = await hasTransparentPixels(file);
      const dataUrl = await readOriginalMediaAsDataUrl(file);
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: dataUrl, name: 'startup_scene_' + sceneId })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.isPersistent || !result.url) {
        throw new Error(result.message || result.error || 'Persistent image storage is unavailable.');
      }
      updateScene(sceneId, { imageUrl: result.url });
      const storedTransparency = await hasTransparentPixelsAtUrl(result.url);
      setMessage(transparency === true && storedTransparency === false
        ? 'The selected file has transparency, but the served upload does not. The source remains unchanged; check the storage response before publishing.'
        : transparency === false
          ? 'Image uploaded unchanged. This file has an opaque background; choose a transparent PNG or WebP if you want the background to show through. Save the startup preview to publish it.'
          : transparency === true && storedTransparency === true
            ? 'Transparent image verified after upload. Save the startup preview to publish it.'
            : 'Image uploaded unchanged. Save the startup preview to publish it.');
    } catch (error: any) {
      setMessage(error?.message || 'Image upload failed.');
    } finally {
      setUploadingSceneId('');
    }
  };

  const save = async () => {
    if (uploadingSceneId) {
      setMessage('Wait for the selected media upload to finish before saving.');
      return;
    }
    if (draft.scenes.length < 1) {
      setMessage('Add at least one product scene before saving.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await updateSettings({
        startupPreview: {
          ...draft,
          durationMs: STARTUP_MIN_DISPLAY_MS,
          noSkip: true,
          loopWhileLoading: true,
          networkNoticeAfterMs: NETWORK_NOTICE_AFTER_MS,
          pullRefreshHoldMs: 1000,
          scenes: draft.scenes.map(scene => ({
            ...scene,
            title: scene.title.slice(0, 120),
            description: scene.description.slice(0, 280)
          }))
        }
      });
      draftDirtyRef.current = false;
      setMessage('Startup preview settings saved.');
    } catch (error: any) {
      setMessage(error?.message || 'Startup preview settings could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section data-theme-surface-level="2" className="theme-token-surface space-y-5 rounded-3xl border p-5 sm:p-6" id="startup-preview-settings">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-black" style={{ color: 'var(--theme-heading, inherit)' }}>Website Startup Preview</h2>
          <p className="mt-1 text-xs opacity-80">Choose the products, copy, animation, and startup appearance shown on every full website load and refresh.</p>
        </div>
        <button type="button" onClick={save} disabled={saving || Boolean(uploadingSceneId)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-60">
          <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Startup Preview'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs font-semibold">
          <span>Animation pattern</span>
          <select value={draft.animationPattern} onChange={event => { draftDirtyRef.current = true; setDraft(current => ({ ...current, animationPattern: event.target.value })); }} className="w-full rounded-xl border px-3 py-2.5">
            {ANIMATION_PATTERNS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-semibold">
          <span>Startup color style</span>
          <select value={draft.lookPreset} onChange={event => { draftDirtyRef.current = true; setDraft(current => ({ ...current, lookPreset: event.target.value })); }} className="w-full rounded-xl border px-3 py-2.5">
            {LOOK_PRESETS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs font-semibold">
          <span>Circular product animation</span>
          <select value={draft.orbitAnimation || 'dual-orbit'} onChange={event => { draftDirtyRef.current = true; setDraft(current => ({ ...current, orbitAnimation: event.target.value })); }} className="w-full rounded-xl border px-3 py-2.5">
            {ORBIT_ANIMATIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-semibold">
          <span>Circular motion style</span>
          <select value={draft.orbitMotion || 'counter-rotating'} onChange={event => { draftDirtyRef.current = true; setDraft(current => ({ ...current, orbitMotion: event.target.value })); }} className="w-full rounded-xl border px-3 py-2.5">
            {ORBIT_MOTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-semibold">
          <span>Background motion</span>
          <select value={draft.backgroundAnimation || 'ambient-glow'} onChange={event => { draftDirtyRef.current = true; setDraft(current => ({ ...current, backgroundAnimation: event.target.value })); }} className="w-full rounded-xl border px-3 py-2.5">
            {BACKGROUND_ANIMATIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold">Live startup preview</h3>
        <StartupPreviewCanvas
          config={draft}
          scene={livePreviewScene}
          brandName={settings.hocBrandName}
          compact
        />
      </div>

      <div className="rounded-2xl border border-current/15 p-3 text-[11px] leading-relaxed opacity-85">
        On the first website load, the preview runs for at least 10 seconds. During refresh, it closes as soon as the page is ready. It loops while loading and reports a slow or unavailable connection after 15 seconds. Pull down and hold for 1 second to refresh.
      </div>

      <div className="space-y-3">
        {draft.scenes.map((scene, index) => {
          const product = products.find(item => item.id === scene.productId);
          const imageUrl = scene.imageUrl || product?.mainImage || '';
          return (
            <div key={scene.id} data-startup-scene-card className="grid grid-cols-1 gap-3 rounded-2xl border border-current/15 p-3 sm:grid-cols-[minmax(180px,1fr)_minmax(220px,1.3fr)_auto] sm:items-start">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs">Scene {index + 1}</strong>
                  <button type="button" aria-label={'Remove scene ' + String(index + 1)} onClick={() => removeScene(scene.id)} disabled={draft.scenes.length <= 1} className="rounded-lg p-1.5 opacity-75 disabled:opacity-35"><Trash2 className="h-4 w-4" /></button>
                </div>
                <select value={scene.productId || ''} onChange={event => chooseProduct(scene.id, event.target.value)} className="w-full rounded-xl border px-3 py-2 text-xs">
                  <option value="">Choose catalogue product</option>
                  {products.map(item => <option key={item.id} value={item.id}>{item.modelNumber} · {item.name}</option>)}
                </select>
                <label className="block space-y-1 text-[11px]">
                  <span>Image URL</span>
                  <input value={scene.imageUrl || ''} onChange={event => updateScene(scene.id, { imageUrl: event.target.value })} className="w-full rounded-xl border px-3 py-2" placeholder="Uses selected product photo when blank" />
                </label>
              </div>

              <div className="space-y-2">
                <label className="block space-y-1 text-[11px]">
                  <span>Scene title</span>
                  <input value={scene.title} maxLength={120} onChange={event => updateScene(scene.id, { title: event.target.value })} className="w-full rounded-xl border px-3 py-2" />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span>Short description</span>
                  <textarea value={scene.description} maxLength={280} rows={2} onChange={event => updateScene(scene.id, { description: event.target.value })} className="w-full resize-y rounded-xl border px-3 py-2" />
                </label>
              </div>

              <div data-startup-scene-upload className="flex items-center gap-3 rounded-xl p-2 sm:flex-col">
                <div className="hoc-media-transparency-preview grid h-20 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border" data-startup-scene-image>
                  {imageUrl ? (isStartupVideo(imageUrl)
                    ? <video key={imageUrl} src={imageUrl} className="h-full w-full object-contain" autoPlay loop muted playsInline preload="metadata" aria-label={'Scene ' + String(index + 1) + ' video preview'} />
                    : <img key={imageUrl} src={imageUrl} alt="" className="h-full w-full object-contain" />)
                    : <Lightbulb className="h-8 w-8 opacity-60" />}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-current/30 px-3 py-2 text-[11px] font-semibold">
                  <Upload className="h-4 w-4" />
                  {uploadingSceneId === scene.id ? 'Uploading original media…' : 'Browse files'}
                  <input type="file" accept="*/*" className="hidden" disabled={Boolean(uploadingSceneId)} onChange={event => { void uploadSceneImage(scene.id, event.target.files?.[0]); event.target.value = ''; }} />
                </label>
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={addScene} disabled={draft.scenes.length >= MAX_STARTUP_SCENES} className="inline-flex items-center gap-2 rounded-xl border border-current/25 px-3 py-2 text-xs font-bold disabled:opacity-50">
            <Plus className="h-4 w-4" /> Add product scene
          </button>
          <span className="text-[10px] opacity-70">Up to five scenes · Original image files and WebM videos are uploaded without conversion; animated GIF/WebP files play in the preview.</span>
        </div>
      </div>
      {message && <p role="status" aria-live="polite" className="text-xs font-semibold">{message}</p>}
    </section>
  );
};
