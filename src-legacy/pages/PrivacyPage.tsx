import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { ShieldCheck, Lock, Eye, FileText, CheckCircle2, Zap } from 'lucide-react';

export const PrivacyPage: React.FC = () => {
  const { settings } = useCatalogue();

  return (
    <div data-theme-scope="public" className="max-w-4xl mx-auto px-1.5 sm:px-4 py-10 sm:py-14 space-y-8" id="privacy-page">
      {/* Header */}
      <div className="border-b pb-6 space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-700 font-bold text-xs rounded-full uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
            <span>Commercial B2B Privacy</span>
          </span>
          <span className="px-3 py-1 bg-blue-500/10 border border-blue-500/20 text-blue-700 font-bold text-xs rounded-full uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-blue-600" />
            <span>HOC Light & Lacto Enterprise</span>
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-[var(--theme-heading)] tracking-tight">
          Privacy Policy & Trade Confidentiality
        </h1>
        <p className="text-xs sm:text-sm text-[var(--theme-muted)]">
          Last Updated: October 2026 • {settings.hocBrandName || 'HOC light'} & {settings.lactoBrandName || 'Lacto Enterprise'} ({settings.locationCity || 'Surat, Gujarat'})
        </p>
      </div>

      {/* Intro Card */}
      <div data-theme-surface-level="2" className="rounded-2xl p-6 sm:p-8 space-y-4 shadow-md border">
        <div className="flex items-center gap-3">
          <div data-theme-surface-level="3" className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--theme-heading)]">Lighting Trade Confidentiality Standard</h2>
            <p className="text-xs text-[var(--theme-muted)]">Protecting Architectural Specifications, RFQs, & OEM Partner Data</p>
          </div>
        </div>
        <p className="text-xs sm:text-sm text-[var(--theme-body)] leading-relaxed">
          At <strong>{settings.hocBrandName || 'HOC light'}</strong> and <strong>{settings.lactoBrandName || 'Lacto Enterprise'}</strong> (operated under {settings.companyName}), operating from Surat, Gujarat, we prioritize the confidentiality of our lighting trade partners, architects, interior designers, electrical contractors, OEMs, and distributors across India.
        </p>
      </div>

      {/* Sections */}
      <div className="space-y-6 text-xs sm:text-sm text-slate-700 leading-relaxed">
        
        {/* Section 1 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Eye className="w-4 h-4 text-amber-600" />
            <span>1. Information We Collect for Lighting Inquiries</span>
          </h2>
          <p>
            When you browse our digital catalogue, request PDF datasheets, submit WhatsApp inquiries, or request custom Bill of Materials (BOM) for finished luminaires or raw SKD housing kits, we collect business contact and project details including:
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
            <li data-theme-surface-level="3" className="flex items-center gap-2 p-2 rounded-lg border">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Contact Person Name & Firm / Company Name</span>
            </li>
            <li data-theme-surface-level="3" className="flex items-center gap-2 p-2 rounded-lg border">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>WhatsApp & Calling Contact Numbers</span>
            </li>
            <li data-theme-surface-level="3" className="flex items-center gap-2 p-2 rounded-lg border">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Lighting Project Location (City / State)</span>
            </li>
            <li data-theme-surface-level="3" className="flex items-center gap-2 p-2 rounded-lg border">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Model Quantities, Wattages, Driver & CCT Specs</span>
            </li>
          </ul>
          <p className="text-xs text-slate-500 pt-1">
            Note: Public visitors can freely explore all 36+ lighting models, dimensions, and specifications without mandatory registration or account creation.
          </p>
        </div>

        {/* Section 2 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>2. How Technical & Commercial Inquiry Data is Used</span>
          </h2>
          <p>
            Your inquiry data is strictly used for lighting manufacturing and commercial quotation operations:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li>Generating official commercial quotations for finished COB downlights, track lights, surface cylinders, and SKD aluminium housings.</li>
            <li>Providing technical advice regarding LED driver brands (Philips, B.A.G, Fulham, Eaglerise, LPF/HPF), surge protection (4KV), and CCT options (3000K, 4000K, 6000K, Tunable White).</li>
            <li>Dispatching sample packs, dispatch billing receipts, and GST invoices for approved orders.</li>
            <li>Providing after-sales technical support regarding driver wiring diagrams and cut-out installation dimensions.</li>
          </ul>
        </div>

        {/* Section 3 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>3. Non-Disclosure of Architectural & OEM Specifications</span>
          </h2>
          <p>
            We strictly enforce non-disclosure practices regarding your custom lighting designs, CAD files, or OEM SKD housing requirements. We never sell, lease, or distribute your firm's contact details, tender quotations, or project bill of quantities to unauthorized third parties.
          </p>
        </div>

        {/* Section 4 */}
        <div data-theme-surface-level="2" className="border rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">4. Direct Contact & Privacy Inquiries</h2>
          <p className="text-slate-700">
            For questions regarding trade privacy, project non-disclosure agreements, or updating your registered B2B partner details, please reach out directly to our Surat desk:
          </p>
          <div data-theme-surface-level="3" className="p-4 rounded-xl border space-y-2 text-xs">
            <p><strong>Brand / Firm:</strong> {settings.hocBrandName || 'HOC light'} & {settings.lactoBrandName || 'Lacto Enterprise'} ({settings.companyName})</p>
            <p><strong>Factory & Office Address:</strong> {settings.address || 'Surat, Gujarat, India'}</p>
            <p><strong>Official Email:</strong> {settings.email}</p>
            <p><strong>Office Phone:</strong> {settings.phone}</p>
            <p><strong>WhatsApp Direct Desk:</strong> {settings.whatsappNumber}</p>
          </div>
        </div>

      </div>
    </div>
  );
};
