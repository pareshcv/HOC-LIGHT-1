import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { ShieldCheck } from 'lucide-react';

export const PrivacyPage: React.FC = () => {
  const { settings } = useCatalogue();

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6" id="privacy-page">
      <div className="border-b border-slate-200 pb-4 space-y-2">
        <span className="text-amber-600 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" />
          <span>B2B Commercial Trust</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Privacy Policy</h1>
        <p className="text-xs text-slate-500">Effective Date: January 1, 2026 • {settings.companyName}</p>
      </div>

      <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <p>
          At <strong>{settings.companyName}</strong> ("Company", "we", "us", or "our"), we respect the privacy of our visitors, dealers, architects, contractors, and business partners. This Privacy Policy outlines how your trade inquiries and specifications are handled.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">1. Information We Collect</h2>
        <p>
          When you request technical datasheets, quotation pricing, or initiate WhatsApp inquiries on our website, we may collect information including your name, contact phone number, email address, company or firm name, city, and product specifications. Public visitors are free to browse all catalogue models without creating an account or logging in.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">2. How We Use Your Information</h2>
        <p>
          We use the information strictly for:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Preparing and delivering technical quotations and SKD bills of material.</li>
          <li>Communicating via WhatsApp, phone, or email regarding your project requirements.</li>
          <li>Providing after-sales technical support and driver compatibility documentation.</li>
        </ul>

        <h2 className="text-base font-bold text-slate-900 pt-2">3. Non-Disclosure & Security</h2>
        <p>
          We do not sell, rent, or lease trade client details or project specifications to third parties. All inquiries are securely stored in our internal management database.
        </p>

        <h2 className="text-base font-bold text-slate-900 pt-2">4. Contact Us</h2>
        <p>
          If you have questions regarding this Privacy Policy, contact us at:
          <br />
          <strong>Email:</strong> {settings.email}
          <br />
          <strong>Phone:</strong> {settings.phone}
          <br />
          <strong>Address:</strong> {settings.address}
        </p>
      </div>
    </div>
  );
};
