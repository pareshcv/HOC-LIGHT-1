import React from 'react';
import { DynamicBrandLogo } from './DynamicBrandLogo';

interface DualBrandLogoProps {
  layout?: 'header' | 'hero' | 'card' | 'footer';
  className?: string;
  onClickHoc?: () => void;
  onClickLacto?: () => void;
}

export const DualBrandLogo: React.FC<DualBrandLogoProps> = ({
  layout = 'header',
  className = '',
  onClickHoc,
  onClickLacto,
}) => {
  if (layout === 'header') {
    return (
      <div data-brand-logo-panel className={`grid w-[min(15rem,62vw)] sm:w-72 grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] items-center gap-x-3 sm:gap-x-4 select-none overflow-hidden rounded-xl bg-white px-3 sm:px-4 py-2 shadow-sm ${className}`} id="dual-brand-header">
        {/* Keep each logo anchored to its outside edge so zoom grows toward the divider. */}
        <div
          onClick={onClickHoc}
          className="flex min-w-0 items-center justify-start cursor-pointer group"
          title="HOC light - Finished Architectural & Commercial Lights"
        >
          <DynamicBrandLogo type="hoc" variant="compact" className="h-6 sm:h-8 w-auto object-contain transition-transform group-hover:scale-105" zoomOrigin="left" />
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold tracking-wider text-blue-700 leading-none">Finished</span>
            <span className="text-[11px] font-extrabold text-slate-800 leading-tight">Light Brand</span>
          </div>
        </div>

        <div aria-hidden="true" className="h-8 sm:h-10 w-px bg-black" />

        <div
          onClick={onClickLacto}
          className="flex min-w-0 items-center justify-end cursor-pointer group"
          title="Lacto Enterprise - Complete SKD and Housing Solution (Est. 2016)"
        >
          <DynamicBrandLogo type="lacto" variant="compact" className="h-6 sm:h-8 w-auto object-contain transition-transform group-hover:scale-105" showSubtitle={false} zoomOrigin="right" />
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600 leading-none">SKD & Housing</span>
            <span className="text-[11px] font-extrabold text-slate-800 leading-tight">Raw Materials</span>
          </div>
        </div>
      </div>
    );
  }

  if (layout === 'hero') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-4xl mx-auto ${className}`} id="dual-brand-hero">
        {/* Brand 1: HOC light */}
        <div className="bg-white/90 backdrop-blur-md rounded-2xl p-5 border border-slate-200/80 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col items-center text-center group">
          <div data-brand-logo-tile className="bg-white rounded-xl p-3 w-full flex items-center justify-center mb-3 border border-slate-200 transition-colors">
            <DynamicBrandLogo type="hoc" className="h-16 sm:h-20 w-auto" />
          </div>
          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold mb-1.5">
            Finished Lights Division
          </div>
          <h4 className="text-base font-extrabold text-slate-900 mb-1">HOC light</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Ready-to-install architectural luminaires, precision deep anti-glare COB downlights, surface cylinders, and commercial lighting.
          </p>
        </div>

        {/* Brand 2: Lacto Enterprise */}
        <div className="bg-white/90 backdrop-blur-md rounded-2xl p-5 border border-slate-200/80 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col items-center text-center group">
          <div className="bg-slate-50 rounded-xl p-3 w-full flex items-center justify-center mb-3 group-hover:bg-amber-50/50 transition-colors">
            <DynamicBrandLogo type="lacto" className="h-14 sm:h-16 w-auto" showSubtitle={true} />
          </div>
          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold mb-1.5">
            SKD & Raw Material Division • Est. 2016
          </div>
          <h4 className="text-base font-extrabold text-slate-900 mb-1">Lacto Enterprise</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            High-pressure die-cast aluminum housings, heat sinks, optics, reflectors, LED driver kits, and complete SKD supply for light manufacturers.
          </p>
        </div>
      </div>
    );
  }

  // Footer layout
  return (
    <div className={`space-y-4 ${className}`} id="dual-brand-footer">
      <div className="flex flex-wrap items-center gap-4 bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
        <div className="bg-white p-2 rounded-xl flex items-center">
          <DynamicBrandLogo type="hoc" className="h-8 w-auto" />
        </div>
        <div className="text-left">
          <div className="text-xs font-bold text-white tracking-wide">HOC light</div>
          <div className="text-[11px] text-slate-300">Finished Luminaires Division</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
        <div className="bg-white p-2 rounded-xl flex items-center">
          <DynamicBrandLogo type="lacto" className="h-8 w-auto" showSubtitle={false} />
        </div>
        <div className="text-left">
          <div className="text-xs font-bold text-white tracking-wide">Lacto Enterprise</div>
          <div className="text-[11px] text-amber-400 font-medium">Complete SKD & Housing Solution (Est. 2016)</div>
        </div>
      </div>
    </div>
  );
};
