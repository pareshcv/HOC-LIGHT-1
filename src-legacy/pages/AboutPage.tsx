import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { 
  Building2, 
  Factory, 
  Cpu, 
  ShieldCheck, 
  Sparkles, 
  Zap, 
  CheckCircle2, 
  Users, 
  MessageSquare,
  Award,
  Globe2,
  PackageCheck
} from 'lucide-react';

interface AboutPageProps {
  setCurrentView: (view: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ setCurrentView }) => {
  const { settings, openEnquiryModal } = useCatalogue();

  return (
    <div data-theme-scope="public" className="max-w-7xl mx-auto px-1.5 sm:px-4 py-8 space-y-12" id="about-page">
      {/* Hero */}
      <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-12 border shadow-xl space-y-4">
        <span className="font-extrabold text-xs tracking-wider uppercase inline-flex items-center gap-1.5 text-[var(--theme-accent)]">
          <Factory className="w-3.5 h-3.5" />
          <span>{settings.locationCity || 'Surat'} Manufacturing & Engineering Pedigree • Est. {settings.establishedYear || '2016'}</span>
        </span>
        <h1 className="text-2xl sm:text-5xl font-black tracking-tight text-[var(--theme-heading)]">
          Two Unified Brands. One Lighting Standard.
        </h1>
        <p className="text-xs sm:text-base text-[var(--theme-muted)] max-w-3xl leading-relaxed">
          Operating out of {settings.locationCity || 'Surat, Gujarat'}, our facility unites two specialized divisions: <strong className="text-[var(--theme-heading)]">{settings.lactoBrandName || 'Lacto Enterprise'}</strong> (our dedicated SKD and Raw Material division established in {settings.establishedYear || '2016'}) and <strong className="text-[var(--theme-heading)]">{settings.hocBrandName || 'HOC light'}</strong> (our premium finished architectural luminaire brand).
        </p>
      </div>

      {/* Dual Brand Division Showcase */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-8 border shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 min-h-[44px] flex items-center">
              <DynamicBrandLogo type="hoc" className="h-9 w-auto max-w-[150px]" />
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-100 text-[var(--theme-accent)] text-xs font-bold uppercase">
              {settings.hocBrandTagline || 'Finished Luminaire Brand'}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{settings.hocBrandName || 'HOC light'}: Ready-To-Use Luminaires</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {settings.hocBrandName || 'HOC light'} caters to architectural projects, lighting consultants, commercial interiors, and retail spaces. Every unit is 100% factory-assembled, tested for flicker-free operation, 130 lm/W efficiency, CRI ≥ 80, and up to 4KV surge tolerance.
          </p>
          <ul className="text-xs text-slate-700 space-y-1.5 pt-2 border-t border-slate-100">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>COB Downlights, Deep Recessed & Trimless Spotlights</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Surface Cylinders, Pendants & Adjustable Track Lights</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Commercial High-Bay & LED Drivers</span>
            </li>
          </ul>
        </div>

        <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-8 border shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 min-h-[44px] flex items-center">
              <DynamicBrandLogo type="lacto" className="h-8 w-auto max-w-[150px]" showSubtitle={false} />
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-100 text-[var(--theme-accent)] text-xs font-bold uppercase">
              {settings.lactoBrandTagline || 'SKD & Raw Material • Est. 2016'}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{settings.lactoBrandName || 'Lacto Enterprise'}: SKD & Housing</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Founded in {settings.establishedYear || '2016'} in {settings.locationCity || 'Surat'}, {settings.lactoBrandName || 'Lacto Enterprise'} is the raw material and SKD backbone for regional lighting brands and assemblers. We deliver high-pressure aluminium die-casting housings, precision reflectors, heat sinks, and PCB plates.
          </p>
          <ul className="text-xs text-slate-700 space-y-1.5 pt-2 border-t border-slate-100">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Aluminium Die-Casting Housings & Radial Heat Sinks</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Custom Reflector Trims (Rose Gold, Matte Black, Specular)</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Driver Components & High-Yield SKD Consignments</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Core Capabilities */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div data-theme-surface-level="2" className="rounded-3xl p-6 border shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Factory className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Aluminium Die-Casting</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            All our downlights and cylinder housings are manufactured using high-pressure aluminium die-casting alloy with optimized radial thermal sink fins, ensuring junction temperatures remain below 65°C for 50,000+ burning hours.
          </p>
        </div>

        <div data-theme-surface-level="2" className="rounded-3xl p-6 border shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Cpu className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Complete SKD Solution</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            For local lighting assemblers and regional brands, we supply Semi-Knocked-Down (SKD) kits including bare die-cast bodies, reflector trims, optical collimators, PCB plates, and customized driver solutions.
          </p>
        </div>

        <div data-theme-surface-level="2" className="rounded-3xl p-6 border shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Driver Testing & 4KV Surge</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            We partner with global driver innovators like Philips, B.A.G, Fulhams, and Eaglerise, while manufacturing high-end proprietary flicker-free drivers with 100-440V high-voltage withstand capability.
          </p>
        </div>
      </div>

      {/* Quality Standards */}
      <div data-theme-surface-level="2" className="border rounded-3xl p-8 space-y-6">
        <div>
          <span className="text-[var(--theme-accent)] font-bold text-xs uppercase tracking-wider">
            Quality Assurance Protocol
          </span>
          <h2 className="text-2xl font-bold text-[var(--theme-heading)] tracking-tight mt-1">
            Standardized Testing in Every Production Batch
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div data-theme-surface-level="3" className="p-4 rounded-2xl border space-y-1.5">
            <Award className="w-5 h-5 text-amber-500" />
            <div className="font-bold text-slate-900">Integrating Sphere</div>
            <div className="text-slate-500">Photometric test verifying 130 lm/W luminous flux and CRI ≥ 80.</div>
          </div>

          <div data-theme-surface-level="3" className="p-4 rounded-2xl border space-y-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            <div className="font-bold text-slate-900">High Voltage 440V</div>
            <div className="text-slate-500">Ensures drivers endure electrical grid spikes and voltage fluctuations.</div>
          </div>

          <div data-theme-surface-level="3" className="p-4 rounded-2xl border space-y-1.5">
            <Sparkles className="w-5 h-5 text-purple-500" />
            <div className="font-bold text-slate-900">Optical Glare Control</div>
            <div className="text-slate-500">Dark-light reflector certification for UGR &lt; 19 visual comfort.</div>
          </div>

          <div data-theme-surface-level="3" className="p-4 rounded-2xl border space-y-1.5">
            <Globe2 className="w-5 h-5 text-blue-500" />
            <div className="font-bold text-slate-900">Full Copper PCB</div>
            <div className="text-slate-500">Double-layer 3oz copper strip tape ensuring minimal voltage drop.</div>
          </div>
        </div>
      </div>

      {/* Direct Contact CTA */}
      <div className="text-center py-6 space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Partner with HOC Lighting Solution</h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Whether you are an architect detailing a luxury residence or a manufacturer seeking reliable SKD components, our technical sales engineers are ready to support.
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <button
            onClick={() => openEnquiryModal(null)}
            data-theme-button="primary" className="px-6 py-3 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-md"
          >
            <MessageSquare className="w-4 h-4 fill-white" />
            <span>Connect on WhatsApp</span>
          </button>
          <button
            onClick={() => setCurrentView('contact')}
            data-theme-button="secondary" className="px-6 py-3 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Contact Sales Desk
          </button>
        </div>
      </div>
    </div>
  );
};
