import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { FileText, ShieldCheck, Zap, Factory, CheckCircle2, AlertCircle } from 'lucide-react';

export const TermsPage: React.FC = () => {
  const { settings } = useCatalogue();

  return (
    <div data-theme-scope="public" className="max-w-4xl mx-auto px-1.5 sm:px-4 py-10 sm:py-14 space-y-8" id="terms-page">
      {/* Header */}
      <div className="border-b pb-6 space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-700 font-bold text-xs rounded-full uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-amber-600" />
            <span>Commercial Lighting Terms</span>
          </span>
          <span className="px-3 py-1 bg-blue-500/10 border border-blue-500/20 text-blue-700 font-bold text-xs rounded-full uppercase tracking-wider flex items-center gap-1.5">
            <Factory className="w-3.5 h-3.5 text-blue-600" />
            <span>Surat Works • Est. 2016</span>
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-[var(--theme-heading)] tracking-tight">
          Terms & Conditions of Trade
        </h1>
        <p className="text-xs sm:text-sm text-[var(--theme-muted)]">
          Effective Date: October 2026 • {settings.hocBrandName || 'HOC light'} & {settings.lactoBrandName || 'Lacto Enterprise'}
        </p>
      </div>

      {/* Intro Card */}
      <div data-theme-surface-level="2" className="rounded-2xl p-6 sm:p-8 space-y-4 shadow-md border">
        <div className="flex items-center gap-3">
          <div data-theme-surface-level="3" className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--theme-heading)]">B2B Architectural & Commercial Terms</h2>
            <p className="text-xs text-[var(--theme-muted)]">Finished Luminaires & Raw SKD Housing Components</p>
          </div>
        </div>
        <p className="text-xs sm:text-sm text-[var(--theme-body)] leading-relaxed">
          Welcome to the official B2B trade catalogue of <strong>{settings.hocBrandName || 'HOC light'}</strong> and <strong>{settings.lactoBrandName || 'Lacto Enterprise'}</strong>. By browsing our catalogue models, downloading technical specifications, or requesting quotations, you agree to the commercial terms set forth below.
        </p>
      </div>

      {/* Terms Sections */}
      <div className="space-y-6 text-xs sm:text-sm text-slate-700 leading-relaxed">

        {/* Section 1 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-600" />
            <span>1. Technical Specifications Source of Truth</span>
          </h2>
          <p>
            All product parameters displayed in this catalogue—including outer dimensions (OD), cut-out sizes (CO), heights (H), wattage options, CCT color temperatures (3000K Warm White, 4000K Natural White, 6000K Cool White), beam angles, and lumen efficacy ratings (up to 130 Lumens/Watt)—are directly derived from our engineering manufacturing standards in Surat, Gujarat.
          </p>
          <div data-theme-surface-level="3" className="p-3.5 rounded-xl border text-xs space-y-1">
            <p><strong>Cut-out Dimensions:</strong> Always confirm ceiling cut-out hole dimensions on-site prior to mass drywall cutting.</p>
            <p><strong>Tolerance:</strong> Due to precision die-casting and powder-coating processes, physical dimensions maintain an industry-standard manufacturing tolerance of ±1-2mm.</p>
          </div>
        </div>

        {/* Section 2 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-600" />
            <span>2. Commercial Quotations, Driver Options & Pricing</span>
          </h2>
          <p>
            Our catalogue displays model engineering details. Official commercial pricing is calculated based on:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li><strong>Finished Fixture vs SKD Housing:</strong> Complete ready-to-install luminaires under {settings.hocBrandName || 'HOC light'} or raw semi-knocked-down housing kits under {settings.lactoBrandName || 'Lacto Enterprise'}.</li>
            <li><strong>LED Driver Selection:</strong> High Power Factor (HPF) vs Low Power Factor (LPF), and driver brand options including Philips, B.A.G, Fulham, Eaglerise, and dimmable drivers (TRIAC, 0-10V, DALI).</li>
            <li><strong>Order Quantities:</strong> Project volumes, wholesale dealer packs, and factory direct dispatches.</li>
          </ul>
        </div>

        {/* Section 3 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>3. Warranty Standards & Technical Compliance</span>
          </h2>
          <p>
            We adhere to strict quality benchmarks for architectural and commercial lighting reliability:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80">
              <span className="font-bold text-emerald-900 block">Driver Surge Protection</span>
              <span className="text-emerald-700">Equipped with up to 4KV surge protection for voltage fluctuation resistance (180V–280V AC).</span>
            </div>
            <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200/80">
              <span className="font-bold text-blue-900 block">Heat Sink Thermal Management</span>
              <span className="text-blue-700">Pure aluminium die-cast heat sinks ensuring junction temperature control and long COB lifespan.</span>
            </div>
          </div>
        </div>

        {/* Section 4 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            <span>4. Dispatch Testing, Claims & Replacement Policy</span>
          </h2>
          <p>
            All finished luminaires undergo rigorous 100% burn-in testing prior to packing and transport dispatch:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li><strong>Transit Inspection:</strong> Goods must be inspected upon delivery from Bilty/transport hub.</li>
            <li><strong>Defect Claims:</strong> Any manufacturing defect or transit damage claim must be reported within 7 days of consignment receipt with unboxing video/photo proof via WhatsApp.</li>
            <li><strong>Hassle-Free Replacement:</strong> Verified defective driver modules or COB assemblies will be repaired or replaced promptly under manufacturer warranty guidelines.</li>
          </ul>
        </div>

        {/* Section 5 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900">5. Intellectual Property & Model Designations</h2>
          <p>
            All model designations, product photography, 3D renders, vector logo assets, and technical documentation are the property of {settings.companyName}. Unauthorized copy-pasting for deceptive trading practices is strictly prohibited.
          </p>
        </div>

        {/* Section 6 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-2">
          <h2 className="text-base font-bold text-[var(--theme-accent)]">6. Governing Jurisdiction</h2>
          <p className="text-xs text-[var(--theme-muted)] leading-relaxed">
            All commercial transactions, quotations, and agreements are subject to the commercial laws and legal jurisdictions applicable in <strong>Surat, Gujarat, India</strong>.
          </p>
        </div>

      </div>
    </div>
  );
};
