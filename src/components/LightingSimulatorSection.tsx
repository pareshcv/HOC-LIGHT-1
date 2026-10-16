import React, { useEffect, useMemo, useState } from 'react';
import { Check, Lightbulb } from 'lucide-react';
import { getLightingSceneNumber, LightingSimulatorRecord } from '../utils/lightingSimulator';

const fetchPublicSimulators = async (): Promise<{ visible: boolean; simulators: LightingSimulatorRecord[] }> => {
  const response = await fetch('/api/lighting-simulators', { cache: 'no-store' });
  if (!response.ok) throw new Error('Simulator unavailable');
  const data = await response.json();
  return { visible: data.visible === true, simulators: Array.isArray(data.simulators) ? data.simulators : [] };
};

export const LightingSimulatorSection: React.FC = () => {
  const [simulators, setSimulators] = useState<LightingSimulatorRecord[]>([]);
  const [visible, setVisible] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [lights, setLights] = useState({ track: true, cob: true, strip: true });
  const [shownScene, setShownScene] = useState(1);
  const [incomingScene, setIncomingScene] = useState<number | null>(null);
  const [fadeIn, setFadeIn] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const data = await fetchPublicSimulators();
        if (!active) return;
        setVisible(data.visible && data.simulators.length > 0);
        setSimulators(data.simulators);
        setSelectedId(current => data.simulators.some(item => item.id === current) ? current : (data.simulators[0]?.id || ''));
      } catch {
        if (active) { setVisible(false); setSimulators([]); }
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
    let transitionTimer = 0;
    image.onload = () => {
      setIncomingScene(sceneNumber);
      setFadeIn(false);
      window.requestAnimationFrame(() => setFadeIn(true));
      transitionTimer = window.setTimeout(() => { setShownScene(sceneNumber); setIncomingScene(null); setFadeIn(false); }, 430);
    };
    image.src = next.imageUrl;
    return () => { image.onload = null; if (transitionTimer) window.clearTimeout(transitionTimer); };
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

  if (!visible || !selected || !scene) return null;
  const shownUrl = currentScene?.imageUrl || scene.imageUrl;
  const incomingUrl = selected.scenes.find(item => item.sceneNumber === incomingScene)?.imageUrl;
  const controls: Array<{ key: 'track' | 'cob' | 'strip'; label: string }> = [
    { key: 'track', label: selected.buttonNames.track },
    { key: 'cob', label: selected.buttonNames.cob },
    { key: 'strip', label: selected.buttonNames.strip },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 py-4 sm:py-8" aria-labelledby="hoc-lighting-simulator-title">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700">
              <Lightbulb className="h-4 w-4" /> Interactive lighting
            </div>
            <h2 id="hoc-lighting-simulator-title" className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">HOC Lighting Simulator</h2>
            {selected.description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{selected.description}</p>}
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

        <div className="px-4 pb-5 sm:px-7 sm:pb-7">
          <div className="relative aspect-video overflow-hidden rounded-[1.25rem] bg-slate-950" aria-live="polite">
            <img src={shownUrl} alt={`${selected.name} lighting scene ${shownScene}`} className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-[420ms] ${incomingScene === null ? 'opacity-100' : 'opacity-0'}`} />
            {incomingUrl && <img src={incomingUrl} alt="" className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-[420ms] ${fadeIn ? 'opacity-100' : 'opacity-0'}`} />}
            <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-bold text-white backdrop-blur">Scene {sceneNumber} of 8</span>
          </div>

          <div className="mx-auto mt-5 grid max-w-3xl grid-cols-3 gap-2.5 sm:gap-4">
            {controls.map(control => {
              const isOn = lights[control.key];
              return (
                <button key={control.key} type="button" role="switch" aria-checked={isOn} onClick={() => { playClick(selected.clickSound); setLights(current => ({ ...current, [control.key]: !current[control.key] })); }} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-sm font-bold transition-colors focus:outline-none focus:ring-4 focus:ring-amber-200 sm:gap-3 sm:text-base ${isOn ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20' : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  <span className={`relative h-5 w-9 rounded-full transition-colors ${isOn ? 'bg-slate-950/25' : 'bg-slate-400/70'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${isOn ? 'translate-x-4' : 'translate-x-0.5'}`} /></span>
                  <span className="truncate">{control.label}</span>
                  {isOn && <Check className="hidden h-4 w-4 sm:block" />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">Switch the three lights to compare all eight photographed scenes.</p>
        </div>
      </div>
    </section>
  );
};
