import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { FileText } from 'lucide-react';

export const TermsPage: React.FC = () => {
  const { settings } = useCatalogue();

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6" id="terms-page">
      <div className="border-b border-slate-200 pb-4 space-y-2">
        <span className="text-amber-600 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
          <FileText className="w-4 h-4" />
          <span>Commercial Terms</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Terms & Conditions</h1>
        <p className="text-xs text-slate-500">Effective Date: January 1, 2026 • {settings.companyName}</p>
      </div>

      <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <p>
          Welcome to the B2B lighting catalogue website of <strong>{settings.companyName}</strong> ("{settings.tagline}"). By browsing our products or requesting trade quotations, you agree to comply with and be bound by the following terms.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">1. Technical Specifications Source of Truth</h2>
        <p>
          All product specifications, cut-out dimensions, outer diameters, heights, wattage ratings, CCT options, beam angles, CRI values, lumen efficiency ratings, and driver selections displayed on this website are faithfully derived from the official <strong>HOC Lighting Solution Catalogue</strong>. While we strive for accuracy, continuous engineering improvements may result in slight tolerance variations.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">2. Commercial Quotations & Pricing</h2>
        <p>
          Products listed in this digital catalogue do not display consumer retail prices by default. Official commercial pricing is determined based on order volumes, project specifications, driver brands (HPF, LPF, Philips, B.A.G, Fulhams, Eaglerise), and SKD component tiers. Quotations provided via WhatsApp or email are valid for the timeframe specified in the quotation document.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">3. Intellectual Property</h2>
        <p>
          All technical drawings, model designations, descriptions, and branding are the property of {settings.companyName}. Unauthorized reproduction for misleading commercial purposes is strictly prohibited.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">4. Governing Law</h2>
        <p>
          These terms and commercial transactions are governed by the laws and industrial commercial jurisdictions applicable in India.
        </p>
      </div>
    </div>
  );
};
