import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { getLightingSceneNumber, LightingSimulatorRecord } from '../utils/lightingSimulator';

type PublicSimulatorData = { visible: boolean; simulators: LightingSimulatorRecord[] };

let cachedPublicSimulatorData: PublicSimulatorData | null = null;
let publicSimulatorRequest: Promise<PublicSimulatorData> | null = null;

const PUBLIC_SIMULATOR_STORAGE_KEY = 'hoc_public_lighting_simulator_snapshot_v1';
const PUBLIC_SIMULATOR_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
let didReadPublicSimulatorStorage = false;

const readCachedPublicSimulatorData = (): PublicSimulatorData | null => {
  if (cachedPublicSimulatorData) return cachedPublicSimulatorData;
  if (didReadPublicSimulatorStorage || typeof window === 'undefined') return null;
  didReadPublicSimulatorStorage = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(PUBLIC_SIMULATOR_STORAGE_KEY) || 'null');
    if (!saved || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt > PUBLIC_SIMULATOR_CACHE_MAX_AGE) return null;
    const data = saved.data as PublicSimulatorData;
    const first = data?.simulators?.[0];
    if (data?.visible !== true || !first?.id || !Array.isArray(first.scenes) || !first.scenes.some(scene => scene.sceneNumber === 1 && scene.imageUrl)) return null;
    cachedPublicSimulatorData = { visible: true, simulators: [{ ...first, scenes: first.scenes.filter(scene => scene.sceneNumber === 1) }] };
    return cachedPublicSimulatorData;
  } catch {
    return null;
  }
};

const persistPublicSimulatorSnapshot = (data: PublicSimulatorData): void => {
  if (typeof window === 'undefined' || data.visible !== true) return;
  const first = data.simulators.find(item => item.scenes.some(scene => scene.sceneNumber === 1));
  if (!first) return;
  const snapshot: PublicSimulatorData = {
    visible: true,
    simulators: [{ ...first, scenes: first.scenes.filter(scene => scene.sceneNumber === 1) }]
  };
  try {
    const serialized = JSON.stringify({ savedAt: Date.now(), data: snapshot });
    if (serialized.length <= 2_500_000) window.localStorage.setItem(PUBLIC_SIMULATOR_STORAGE_KEY, serialized);
  } catch {
    // The simulator still works from the live API if browser storage is unavailable.
  }
};

const fetchPublicSimulators = async (): Promise<PublicSimulatorData> => {
  if (!publicSimulatorRequest) {
    publicSimulatorRequest = (async () => {
      const response = await fetch('/api/lighting-simulators', { cache: 'no-store' });
      if (!response.ok) throw new Error('Simulator unavailable');
      const data = await response.json();
      const result = {
        visible: data.visible === true,
        simulators: Array.isArray(data.simulators) ? data.simulators : []
      };
      cachedPublicSimulatorData = result;
      if (result.visible && result.simulators.length > 0) {
        persistPublicSimulatorSnapshot(result);
      } else if (typeof window !== 'undefined') {
        try { window.localStorage.removeItem(PUBLIC_SIMULATOR_STORAGE_KEY); } catch {}
      }
      return result;
    })().finally(() => {
      publicSimulatorRequest = null;
    });
  }
  return publicSimulatorRequest;
};

export const LightingSimulatorSection: React.FC = () => {
  const [simulators, setSimulators] = useState<LightingSimulatorRecord[]>(() => readCachedPublicSimulatorData()?.simulators || []);
  const [visible, setVisible] = useState(() => readCachedPublicSimulatorData()?.visible || false);
  const [selectedId, setSelectedId] = useState(() => readCachedPublicSimulatorData()?.simulators[0]?.id || '');
  const [loading, setLoading] = useState(() => !readCachedPublicSimulatorData()?.visible);
  const [lights, setLights] = useState({ track: true, cob: true, strip: true });
  const [shownScene, setShownScene] = useState(1);
  const [incomingScene, setIncomingScene] = useState<number | null>(null);
  const [fadeIn, setFadeIn] = useState(false);
  const [desktopCardSize, setDesktopCardSize] = useState<{ width: number; height: number } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const sceneFrameRef = useRef<HTMLDivElement>(null);
  const touchDevice = typeof window !== 'undefined' &&
    (window.matchMedia('(hover: none) and (pointer: coarse)').matches || navigator.maxTouchPoints > 0);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const data = await fetchPublicSimulators();
        if (!active) return;
        setVisible(data.visible && data.simulators.length > 0);
        setSimulators(data.simulators);
        setSelectedId(current => data.simulators.some(item => item.id === current) ? current : (data.simulators[0]?.id || ''));
        setLoading(false);
      } catch {
        if (active) setLoading(false);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const selected = simulators.find(item => item.id === selectedId);
  const sceneNumber = useMemo(() => getLightingSceneNumber(lights.track, lights.cob, lights.strip), [lights]);
  const scene = selected?.scenes.find(item => item.sceneNumber === sceneNumber);
  const currentScene = selected?.scenes.find(item => item.sceneNumber === shownScene);

  useEffect(() => {
    if (!selected) return;
    const next = scene;
    if (!next?.imageUrl) return;
    const image = new Image();
    image.decoding = 'async';
    let transitionTimer = 0;
    let cancelled = false;
    const beginTransition = async () => {
      try {
        if (typeof image.decode === 'function') await image.decode();
      } catch {
        if (!image.complete || image.naturalWidth === 0) return;
      }
      if (cancelled) return;
      setIncomingScene(sceneNumber);
      setFadeIn(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (!cancelled) setFadeIn(true);
      }));
      transitionTimer = window.setTimeout(() => {
        if (cancelled) return;
        setShownScene(sceneNumber);
        setIncomingScene(null);
        setFadeIn(false);
      }, 470);
    };
    image.src = next.imageUrl;
    if (image.complete && image.naturalWidth > 0) void beginTransition();
    else image.onload = () => { void beginTransition(); };
    return () => {
      cancelled = true;
      image.onload = null;
      if (transitionTimer) window.clearTimeout(transitionTimer);
    };
  }, [selectedId, sceneNumber, scene?.imageUrl]);

  useEffect(() => {
    setLights({ track: true, cob: true, strip: true });
    setShownScene(1);
    setIncomingScene(null);
    setFadeIn(false);
  }, [selectedId]);

  const playClick = (enabled: boolean) => {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 760;
      gain.gain.setValueAtTime(0.035, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.045);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + 0.05);
      oscillator.onended = () => { void context.close(); };
    } catch { /* Optional sound must never block the controls. */ }
  };

  const shownUrl = currentScene?.imageUrl || scene?.imageUrl || '';
  const incomingUrl = selected?.scenes.find(item => item.sceneNumber === incomingScene)?.imageUrl;
  const controls: Array<{ key: 'track' | 'cob' | 'strip'; label: string }> = selected ? [
    { key: 'track', label: selected.buttonNames.track },
    { key: 'cob', label: selected.buttonNames.cob },
    { key: 'strip', label: selected.buttonNames.strip },
  ] : [];

  useLayoutEffect(() => {
    const updateWidth = () => {
      const section = sectionRef.current;
      const card = cardRef.current;
      const frame = sceneFrameRef.current;
      if (!section || !card || !frame) return;
      if (!window.matchMedia('(min-width: 768px)').matches || touchDevice) {
        setDesktopCardSize(current => current === null ? current : null);
        return;
      }
      const cardRect = card.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      const frameHeight = frameRect.height;
      if (frameHeight <= 0) return;
      const image = frame.querySelector('img');
      const ratio = image?.naturalWidth && image.naturalHeight
        ? image.naturalWidth / image.naturalHeight
        : 16 / 9;
      const cardChromeWidth = cardRect.width - frameRect.width;
      const cardChromeHeight = cardRect.height - frameRect.height;
      const sectionStyle = window.getComputedStyle(section);
      const availableWidth = section.clientWidth - parseFloat(sectionStyle.paddingLeft) - parseFloat(sectionStyle.paddingRight);
      const frameWidth = Math.min(frameHeight * ratio, Math.max(1, availableWidth - cardChromeWidth));
      const width = Math.round(frameWidth + cardChromeWidth);
      const height = Math.round(frameWidth / ratio + cardChromeHeight);
      setDesktopCardSize(current => current?.width === width && current.height === height ? current : { width, height });
    };
    const section = sectionRef.current;
    const card = cardRef.current;
    const frame = sceneFrameRef.current;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
    if (section) observer?.observe(section);
    if (card) observer?.observe(card);
    if (frame) {
      observer?.observe(frame);
      frame.querySelectorAll('img').forEach(image => image.addEventListener('load', updateWidth));
    }
    window.addEventListener('resize', updateWidth);
    updateWidth();
    return () => {
      observer?.disconnect();
      frame?.querySelectorAll('img').forEach(image => image.removeEventListener('load', updateWidth));
      window.removeEventListener('resize', updateWidth);
    };
  }, [visible, selectedId, shownUrl, incomingUrl]);

  if (!visible || !selected || !scene) {
    if (!loading) return null;
    return (
      <section id="hoc-lighting-simulator-section" data-theme-scope="public" className="w-full px-2 py-2 sm:px-4 sm:py-3" aria-label="Interactive lighting loading">
        <div className="mx-auto aspect-[4/3] w-full max-w-5xl animate-pulse rounded-3xl border border-slate-300/60 bg-slate-200/50 sm:aspect-video" />
      </section>
    );
  }

  return (
    <section id="hoc-lighting-simulator-section" ref={sectionRef} style={touchDevice ? { height: "auto", minHeight: 0 } : undefined} className="w-full px-2 py-2 sm:px-4 sm:py-4 md:box-border md:flex md:justify-center md:h-[calc(100svh-4rem)] md:min-h-0 md:px-3 md:py-1" aria-label="HOC Lighting Simulator">
      <div ref={cardRef} data-vista-lighting-card="true" data-theme-interactive-lighting style={touchDevice ? { width: "100%", height: "auto" } : desktopCardSize ? { width: `${desktopCardSize.width}px`, height: `${desktopCardSize.height}px` } : undefined} className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
        <div className="flex shrink-0 flex-col gap-2 px-3 pt-2 pb-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:px-5 sm:pt-2 sm:pb-1">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700">
              <Lightbulb className="h-4 w-4" /> Interactive lighting
            </div>
            {selected.description && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">{selected.description}</p>}
          </div>
          {simulators.length > 1 && (
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Choose a space
              <select value={selectedId} onChange={event => setSelectedId(event.target.value)} className="min-w-52 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100">
                {simulators.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          )}
        </div>

        <div className="flex min-h-0 flex-col px-2 pb-2 sm:px-4 sm:pb-2 md:flex-1">
          <div ref={sceneFrameRef} style={touchDevice ? { flex: "none" } : undefined} className={`relative ${touchDevice ? "aspect-[4/3] md:aspect-video" : "aspect-video md:aspect-auto"} min-h-0 w-full overflow-hidden rounded-[1.25rem] bg-slate-950 md:flex-1 md:bg-white`} aria-live="polite">
            <img src={shownUrl} alt={`${selected.name} lighting scene ${shownScene}`} className={`absolute inset-0 h-full w-full ${touchDevice ? "object-cover object-center md:object-contain" : "object-contain"} opacity-100`} />
            {incomingUrl && <img src={incomingUrl} alt={`${selected.name} lighting scene ${incomingScene}`} className={`absolute inset-0 h-full w-full ${touchDevice ? "object-cover object-center md:object-contain" : "object-contain"} transition-opacity duration-[450ms] ease-in-out ${fadeIn ? 'opacity-100' : 'opacity-0'}`} />}
          </div>

          <div className={`mx-auto mt-2 flex shrink-0 justify-center gap-2 ${touchDevice ? "" : "w-full sm:mt-2 sm:gap-3 md:gap-3"}`}>
            {controls.map(control => {
              const isOn = lights[control.key];
              return (
                <button key={control.key} type="button" role="switch" aria-checked={isOn} onClick={() => { playClick(selected.clickSound); setLights(current => ({ ...current, [control.key]: !current[control.key] })); }} className={`flex min-w-0 items-center justify-center rounded-xl border font-bold transition-colors relative focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-200 ${touchDevice ? "min-h-7 w-[min(21vw,78px)] flex-none gap-1 px-1 py-0.5 text-[10px]" : "min-h-10 w-full gap-1.5 px-1.5 py-2 text-xs sm:min-h-11 sm:gap-3 sm:rounded-2xl sm:px-3 sm:py-2.5 sm:text-base md:min-h-10 md:w-36 md:flex-none md:py-1.5 md:px-3"} ${isOn ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20' : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  <span className={`relative shrink-0 overflow-hidden rounded-full transition-colors ${touchDevice ? "h-3 w-6" : "h-4 w-9 sm:h-5 sm:w-10"} ${isOn ? 'bg-amber-400' : 'bg-slate-400/70'}`}><span className={`absolute left-0.5 top-0.5 rounded-full bg-white shadow transition-transform duration-200 ${touchDevice ? "h-2 w-2" : "h-3 w-3 sm:h-4 sm:w-4"} ${isOn ? (touchDevice ? 'translate-x-3' : 'translate-x-4 sm:translate-x-5') : 'translate-x-0'}`} /></span>
                  <span className="shrink-0 whitespace-nowrap">{control.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
