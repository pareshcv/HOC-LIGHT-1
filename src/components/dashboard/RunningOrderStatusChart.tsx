import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { OrderStatusDistributionItem } from '../../utils/crmOrderStatusUtils';

interface Props {
  tab: 'running' | 'completed' | 'cancelled_rejected';
  data: OrderStatusDistributionItem[];
  selectedStatus: string;
  onStatusChange: (status: string) => void;
}

type SliceGeometry = { start: number; end: number; entry: OrderStatusDistributionItem; index: number; percent: number };
const TAU = Math.PI * 2;
const point = (cx: number, cy: number, rx: number, ry: number, angle: number) =>
  [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)] as const;
const wedgePath = (cx: number, cy: number, rx: number, ry: number, start: number, end: number) => {
  if (end - start >= TAU - 0.001) {
    const mid = start + Math.PI;
    const a = point(cx, cy, rx, ry, start), b = point(cx, cy, rx, ry, mid);
    return `M ${cx} ${cy} L ${a[0]} ${a[1]} A ${rx} ${ry} 0 1 1 ${b[0]} ${b[1]} A ${rx} ${ry} 0 1 1 ${a[0]} ${a[1]} Z`;
  }
  const a = point(cx, cy, rx, ry, start), b = point(cx, cy, rx, ry, end);
  return `M ${cx} ${cy} L ${a[0]} ${a[1]} A ${rx} ${ry} 0 ${end - start > Math.PI ? 1 : 0} 1 ${b[0]} ${b[1]} Z`;
};
function frontSegments(start: number, end: number): Array<[number, number]> {
  const segments: Array<[number, number]> = [];
  for (let turn = -2; turn <= 2; turn++) {
    const low = turn * TAU, high = turn * TAU + Math.PI;
    const a = Math.max(start, low), b = Math.min(end, high);
    if (b - a > 0.0001) segments.push([a, b]);
  }
  return segments;
}
function sidePath(cx: number, cy: number, rx: number, ry: number, depth: number, start: number, end: number) {
  const a = point(cx, cy, rx, ry, start), b = point(cx, cy, rx, ry, end);
  return `M ${a[0]} ${a[1]} L ${a[0]} ${a[1] + depth} A ${rx} ${ry} 0 0 1 ${b[0]} ${b[1] + depth} L ${b[0]} ${b[1]} A ${rx} ${ry} 0 0 0 ${a[0]} ${a[1]} Z`;
}
function sweepWedgePath(cx: number, cy: number, rx: number, ry: number, depth: number, progress: number) {
  if (progress >= .999) return null;
  const start = -Math.PI / 2;
  const end = start + TAU * Math.max(.001, Math.min(1, progress));
  const a = point(cx, cy, rx, ry, start), b = point(cx, cy, rx, ry, end);
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${a[0]} ${a[1]} L ${a[0]} ${a[1] + depth} A ${rx} ${ry} 0 ${largeArc} 1 ${b[0]} ${b[1] + depth} L ${b[0]} ${b[1]} Z`;
}
function GeminiVistaPie({ data, selectedStatus, onStatusChange }: Pick<Props, 'data' | 'selectedStatus' | 'onStatusChange'>) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [animationProgress, setAnimationProgress] = useState(0);
  const clipId = `gemini-pie-sweep-${useId().replace(/:/g, '')}`;
  const chartRootRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let frame = 0;
    let active = true;
    let wasVisible = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const play = () => {
      if (!active) return;
      cancelAnimationFrame(frame);
      if (reducedMotion) { setAnimationProgress(1); return; }
      setAnimationProgress(0);
      const startedAt = performance.now();
      const animate = (now: number) => {
        if (!active) return;
        const raw = Math.min(1, (now - startedAt) / 820);
        setAnimationProgress(1 - Math.pow(1 - raw, 3));
        if (raw < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    };
    if (typeof IntersectionObserver === 'undefined') {
      play();
      return () => { active = false; cancelAnimationFrame(frame); };
    }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting);
      if (visible && !wasVisible) play();
      wasVisible = visible;
    }, { threshold: .12 });
    if (chartRootRef.current) observer.observe(chartRootRef.current);
    return () => { active = false; observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const total = data.reduce((sum, entry) => sum + Math.max(0, Number(entry.value) || 0), 0);
  const geometry = useMemo(() => {
    if (!total) return [] as SliceGeometry[];
    let cursor = -Math.PI / 2;
    return data.map((entry, index) => {
      const value = Math.max(0, Number(entry.value) || 0);
      const start = cursor;
      cursor += value / total * TAU;
      return { start, end: cursor, entry, index, percent: value / total };
    }).filter(slice => slice.end - slice.start > 0.0001);
  }, [data, total]);
  const active = geometry.find(slice => slice.entry.statusKey === hovered) || geometry.find(slice => slice.entry.statusKey === selectedStatus);
  const cx = 160, cy = 96, rx = 132, ry = 76, depth = 30;
  const toggle = (key: string) => onStatusChange(selectedStatus === key ? 'ALL' : key);
  return (
    <section ref={chartRootRef} data-running-order-status-chart data-running-order-chart-3d data-theme-surface-level="2"
      className="rounded-2xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-2)] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--theme-surface-heading-2)] sm:text-base">My Running Order Status</h3>
        {selectedStatus !== 'ALL' && <button type="button" onClick={() => onStatusChange('ALL')}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--theme-surface-text-2)] underline">Clear filter</button>}
      </div>
      {!total ? <div className="flex h-52 items-center justify-center text-sm text-[var(--theme-surface-text-2)]">No running orders to display.</div> : <>
        <div data-running-order-chart-plot className="relative mx-auto h-56 w-full max-w-[420px] sm:h-64">
          <svg viewBox="0 0 320 235" role="img" aria-label="Interactive three-dimensional running order status pie chart" className="h-full w-full overflow-visible" data-chart-animation-progress={animationProgress.toFixed(2)}>
            <defs>
              <radialGradient id="gemini-pie-ground-shadow"><stop offset="0" stopColor="#0f172a" stopOpacity=".30"/><stop offset="1" stopColor="#0f172a" stopOpacity="0"/></radialGradient>
              <filter id="gemini-pie-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
              <filter id="gemini-pie-label-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.1" floodColor="#07111f" floodOpacity=".8"/></filter>
              <clipPath id={clipId}>{sweepWedgePath(cx, cy, rx + 2, ry + 2, depth + 2, animationProgress) ? <path d={sweepWedgePath(cx, cy, rx + 2, ry + 2, depth + 2, animationProgress)!}/> : <rect x="0" y="0" width="320" height="235"/>}</clipPath>
              {geometry.map(slice => <React.Fragment key={slice.entry.statusKey}>
                <linearGradient id={`gemini-pie-face-${slice.index}`} x1="0" y1="0" x2=".15" y2="1">
                  <stop offset="0" stopColor={slice.entry.color} stopOpacity="1"/>
                  <stop offset=".52" stopColor={slice.entry.color} stopOpacity=".94"/>
                  <stop offset="1" stopColor={slice.entry.color} stopOpacity=".78"/>
                </linearGradient>
                <linearGradient id={`gemini-pie-side-${slice.index}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={slice.entry.color}/>
                  <stop offset="1" stopColor="#101827" stopOpacity=".88"/>
                </linearGradient>
              </React.Fragment>)}
            </defs>
            <ellipse cx={cx} cy={cy + ry + depth + 5} rx="130" ry="17" fill="url(#gemini-pie-ground-shadow)"/>
            <g clipPath={`url(#${clipId})`} style={{ transform: `translateY(${(1 - animationProgress) * 8}px) scale(${.96 + animationProgress * .04})`, transformOrigin: "160px 100px" }}>
            {geometry.flatMap(slice => frontSegments(slice.start, slice.end).map(([start, end], segmentIndex) => {
              const isActive = selectedStatus === slice.entry.statusKey || hovered === slice.entry.statusKey;
              const angle = (start + end) / 2;
              const lift = isActive ? 7 : 0;
              const ox = isActive ? Math.cos(angle) * 5 : 0;
              const oy = isActive ? Math.sin(angle) * 4 - lift : 0;
              return <path key={`side-${slice.index}-${segmentIndex}`}
                d={sidePath(cx + ox, cy + oy, rx, ry, depth, start, end)}
                fill={`url(#gemini-pie-side-${slice.index})`} stroke="rgba(15,23,42,.24)" strokeWidth=".65"
                opacity={selectedStatus !== 'ALL' && selectedStatus !== slice.entry.statusKey ? .62 : 1}/>;
            }))}
            {geometry.map(slice => {
              const angle = (slice.start + slice.end) / 2;
              const isActive = selectedStatus === slice.entry.statusKey || hovered === slice.entry.statusKey;
              const ox = isActive ? Math.cos(angle) * 5 : 0;
              const oy = isActive ? Math.sin(angle) * 4 - 7 : 0;
              const percent = Math.round(slice.percent * 100);
              return <g key={slice.entry.statusKey} role="button" tabIndex={0}
                aria-label={`${slice.entry.name}: ${slice.entry.value} orders, ${percent}%`}
                onClick={() => toggle(slice.entry.statusKey)}
                onMouseEnter={() => setHovered(slice.entry.statusKey)} onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(slice.entry.statusKey)} onBlur={() => setHovered(null)}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(slice.entry.statusKey); } }}>
                <path d={wedgePath(cx + ox, cy + oy, rx, ry, slice.start, slice.end)}
                  fill={`url(#gemini-pie-face-${slice.index})`} stroke={isActive ? '#fff' : 'rgba(255,255,255,.52)'}
                  strokeWidth={isActive ? 2.8 : 1.05} opacity={selectedStatus !== 'ALL' && selectedStatus !== slice.entry.statusKey ? .62 : 1}
                  filter={isActive ? 'url(#gemini-pie-glow)' : undefined}/>

              </g>;
            })}
            </g>
            <g className="gemini-pie-labels" pointerEvents="none">
              {geometry.filter(slice => slice.percent >= .12 && slice.end - slice.start >= (42 * Math.PI / 180)).map(slice => {
                const angle = (slice.start + slice.end) / 2;
                const isActive = selectedStatus === slice.entry.statusKey || hovered === slice.entry.statusKey;
                const ox = isActive ? Math.cos(angle) * 5 : 0;
                const oy = isActive ? Math.sin(angle) * 4 - 7 : 0;
                const [lx, ly] = point(cx + ox, cy + oy, rx * .60, ry * .60, angle);
                const words = String(slice.entry.name).trim().split(/\s+/);
                const splitAt = Math.ceil(words.length / 2);
                const firstLine = words.slice(0, splitAt).join(' ');
                const secondLine = words.slice(splitAt).join(' ');
                const percent = Math.round(slice.percent * 100);
                return <g key={slice.entry.statusKey} opacity={Math.max(0, Math.min(1, (animationProgress - .65 - slice.index * .025) / .25)) * (selectedStatus !== 'ALL' && selectedStatus !== slice.entry.statusKey ? .58 : 1)}>
                  <text x={lx} y={ly - 7} textAnchor="middle" fill="#fff" fontSize="8" fontWeight="800" filter="url(#gemini-pie-label-shadow)"><tspan x={lx}>{firstLine}</tspan>{secondLine && <tspan x={lx} dy="9">{secondLine}</tspan>}</text>
                  <text x={lx} y={ly + (secondLine ? 13 : 5)} textAnchor="middle" fill="#fff" fontSize="8" fontWeight="900" filter="url(#gemini-pie-label-shadow)">{slice.entry.value} · {percent}%</text>
                </g>;
              })}
            </g>
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="rgba(255,255,255,.62)" strokeWidth="1.15" pointerEvents="none"/>
          </svg>
          {active && <div role="status" data-running-chart-tooltip
            className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-1)]/95 px-3 py-1.5 text-center text-xs shadow-lg backdrop-blur">
            <strong className="text-[var(--theme-surface-heading-2)]">{active.entry.name}</strong>
            <span className="ml-2 tabular-nums text-[var(--theme-surface-text-2)]">{active.entry.value} orders · {Math.round(active.percent * 100)}%</span>
          </div>}
        </div>
        <div className="flex flex-wrap justify-center gap-2" data-running-chart-legend>
          {data.map((entry, legendIndex) => {
            const pressed = selectedStatus === entry.statusKey;
            return <button key={entry.statusKey} type="button" aria-pressed={pressed}
              onClick={() => toggle(entry.statusKey)} onMouseEnter={() => setHovered(entry.statusKey)} onMouseLeave={() => setHovered(null)}
              style={{ opacity: Math.max(0, Math.min(1, (animationProgress - legendIndex * .045) / .28)), transform: `translateY(${(1 - animationProgress) * 5}px)` }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-1)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--theme-surface-text-2)] shadow-[inset_0_1px_0_rgba(255,255,255,.42),inset_0_-5px_8px_-7px_rgba(15,23,42,.4),0_1px_3px_rgba(15,23,42,.12)] transition-all aria-pressed:-translate-y-px aria-pressed:ring-1 aria-pressed:ring-[var(--theme-accent)]">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60 shadow-inner" style={{ backgroundColor: entry.color }}/>
              <span>{entry.name} · <span className="tabular-nums">{entry.value} ({Math.round((Number(entry.value) || 0) / total * 100)}%)</span></span>
            </button>;
          })}
        </div>
      </>}
    </section>
  );
}

export function RunningOrderStatusChart({ tab, data, selectedStatus, onStatusChange }: Props) {
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  const [uiView, setUiView] = useState<'old' | 'new' | 'gemini'>(() => {
    if (typeof document === 'undefined') return 'old';
    const view = document.documentElement.dataset.uiView;
    return view === 'gemini' || view === 'new' ? view : 'old';
  });
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const view = root.dataset.uiView;
      setUiView(view === 'gemini' || view === 'new' ? view : 'old');
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-ui-view'] });
    return () => observer.disconnect();
  }, []);
  if (tab !== 'running') return null;
  if (uiView === 'gemini') return <GeminiVistaPie data={data} selectedStatus={selectedStatus} onStatusChange={onStatusChange}/>;
  if (data.length === 0) return null;

  return (
    <section data-running-order-status-chart data-theme-surface-level="2"
      className="rounded-2xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-2)] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--theme-surface-heading-2)] sm:text-base">My Running Order Status</h3>
        {selectedStatus !== 'ALL' && (
          <button type="button" onClick={() => onStatusChange('ALL')}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--theme-surface-text-2)] underline">
            Clear filter
          </button>
        )}
      </div>
      <div data-running-order-chart-plot className="h-52 w-full sm:h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={0}
              outerRadius={desktop ? 105 : '86%'} paddingAngle={desktop ? 1.5 : 1} labelLine={false}
              label={({ cx, cy, midAngle, outerRadius, percent, name, value }: any) => {
                if (!value || !percent) return null;
                const angle = -midAngle * Math.PI / 180;
                const x = cx + outerRadius * (desktop ? 0.58 : 0.65) * Math.cos(angle);
                const y = cy + outerRadius * (desktop ? 0.58 : 0.65) * Math.sin(angle);
                const percentage = `${Math.round(percent * 100)}%`;
                const words = String(name).split(' ');
                if (!desktop && words.length > 1) return <text data-running-chart-label x={x} y={y} textAnchor="middle"
                  dominantBaseline="central" fill="#fff" style={{ fontSize: 8.5, fontWeight: 800, pointerEvents: 'none' }}>
                  <tspan x={x} dy="-1em">{words.slice(0, -1).join(' ')}</tspan>
                  <tspan x={x} dy="1.1em">{words.at(-1)}</tspan>
                  <tspan x={x} dy="1.1em">{value} ({percentage})</tspan>
                </text>;
                return <text data-running-chart-label x={x} y={y} textAnchor="middle" dominantBaseline="central"
                  fill="#fff" style={{ fontSize: desktop ? 11 : 9, fontWeight: 800, pointerEvents: 'none' }}>
                  {percent >= 0.06 && <tspan x={x} dy="-0.5em">{name}</tspan>}
                  <tspan x={x} dy={percent >= 0.06 ? '1.2em' : '0'}>{value} ({percentage})</tspan>
                </text>;
              }}
              onClick={(entry: any, index) => {
                const key = entry?.statusKey || entry?.payload?.statusKey || data[index]?.statusKey;
                if (key) onStatusChange(key);
              }}>
              {data.map(entry => <Cell key={entry.statusKey} fill={entry.color} stroke={desktop ? '#fff' : undefined} strokeWidth={desktop ? 1.5 : undefined} />)}
            </Pie>
            <Tooltip formatter={(value: number) => [`${value} orders`, '']} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {data.map(entry => (
          <button key={entry.statusKey} type="button" aria-pressed={selectedStatus === entry.statusKey}
            onClick={() => onStatusChange(selectedStatus === entry.statusKey ? 'ALL' : entry.statusKey)}
            className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-xs text-[var(--theme-surface-text-2)] aria-pressed:underline">
            <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: entry.color }} />
            <span>{entry.name} · {entry.value}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
