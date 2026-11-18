import React, { useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { 
  Phone, 
  Mail, 
  MapPin, 
  MessageSquare, 
  Clock, 
  Send, 
  CheckCircle2, 
  Building2, 
  ExternalLink,
  Factory
} from 'lucide-react';

export const ContactPage: React.FC = () => {
  const { settings, recordEnquiry, openEnquiryModal } = useCatalogue();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [subject, setSubject] = useState('Trade Quotation & SKD Inquiry');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    await recordEnquiry({
      productName: `Contact Form: ${subject}`,
      modelNumber: 'CONTACT-DIRECT',
      customerName: name,
      customerPhone: phone,
      customerEmail: email,
      companyName: company,
      city,
      message,
      source: 'Contact Page Form'
    });

    setSubmitting(false);
    setSubmitted(true);
  };

  return (
    <div data-theme-scope="public" className="max-w-7xl mx-auto px-1.5 sm:px-4 py-8 space-y-12" id="contact-page">
      {/* Header */}
      <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-10 border shadow-xl space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-extrabold text-xs tracking-wider uppercase inline-flex items-center gap-1.5 text-[var(--theme-accent)]">
            <Factory className="w-3.5 h-3.5" />
            <span>{settings.locationCity || 'Surat'} Works & Corporate Desk</span>
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-xs text-[var(--theme-muted)] font-semibold">
            {settings.hocBrandName || 'HOC Light'} & {settings.lactoBrandName || 'Lacto Enterprise'}
          </span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--theme-heading)]">
          Contact Our Engineering & Sales Desk
        </h1>
        <p className="text-xs sm:text-sm text-[var(--theme-muted)] max-w-2xl leading-relaxed">
          For project quotations, OEM luminaire manufacturing, bulk SKD aluminium housing kits, or architectural sample dispatches, connect directly with our technical team in {settings.locationCity || 'Surat, Gujarat'}.
        </p>

        {/* Dual Brand Mini Badges */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <div className="bg-white/95 px-3 py-1.5 rounded-xl flex items-center gap-2 text-slate-900 min-h-[36px]">
            <DynamicBrandLogo type="hoc" className="h-6 w-auto max-w-[110px]" />
            <span className="text-[10px] font-bold text-[var(--theme-accent)] uppercase">
              {settings.hocBrandTagline || 'Finished Lights'}
            </span>
          </div>
          <div className="bg-white/95 px-3 py-1.5 rounded-xl flex items-center gap-2 text-slate-900 min-h-[36px]">
            <DynamicBrandLogo type="lacto" className="h-5 w-auto max-w-[110px]" showSubtitle={false} />
            <span className="text-[10px] font-bold text-[var(--theme-accent)] uppercase">
              {settings.lactoBrandTagline || 'SKD & Housing'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Contact Cards & Map (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Quick Action Buttons */}
          <div data-theme-surface-level="2" className="rounded-3xl p-6 border shadow-xs space-y-4">
            <h2 className="text-base font-bold text-[var(--theme-heading)]">Direct Communication</h2>
            
            <a
              href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hello HOC Light & Lacto Enterprise, I would like to inquire about your product catalogue.')}`}
              target="_blank"
              rel="noopener noreferrer"
              data-theme-button="primary" className="w-full py-3 px-4 font-bold text-xs sm:text-sm rounded-xl flex items-center justify-between shadow-md transition-all cursor-pointer"
              id="contact-whatsapp-btn"
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 fill-white" />
                <span>WhatsApp: {settings.whatsappNumber}</span>
              </span>
              <span className="text-[var(--theme-button-text)] opacity-80 text-xs">Chat Now →</span>
            </a>

            <a
              href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`}
              data-theme-button="secondary" className="w-full py-3 px-4 font-bold text-xs sm:text-sm rounded-xl flex items-center justify-between transition-colors cursor-pointer"
              id="contact-call-btn"
            >
              <span className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[var(--theme-accent)]" />
                <span>Office: {settings.phone}</span>
              </span>
              <span className="text-[var(--theme-button-secondary-text)] opacity-70 text-xs">Call Now →</span>
            </a>

            <div className="pt-2 border-t border-slate-100 space-y-3 text-xs text-slate-600">
              <a
                href={settings.googleMapsUrl || settings.googleMapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address || 'Surat, Gujarat')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 group p-2 -ml-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                title="Click to open Google Maps navigation"
              >
                <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                <div>
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <span>Works & Corporate Address</span>
                    <span className="text-[10px] text-amber-600 font-semibold">(Open Maps)</span>
                  </div>
                  <div className="mt-0.5 leading-relaxed text-slate-700 group-hover:text-amber-800 transition-colors">{settings.address}</div>
                </div>
              </a>

              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-bold text-slate-900">Email Inquiry</div>
                  <a href={`mailto:${settings.email}`} className="text-amber-700 hover:underline">
                    {settings.email}
                  </a>
                </div>
              </div>

              {settings.showBusinessHours !== false && (
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">Business Hours</div>
                    <div className="text-slate-500">{settings.businessHours || 'Monday - Saturday: 9:00 AM - 7:30 PM (IST)'}</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Google Map Embed */}
          <div data-theme-surface-level="2" className="rounded-3xl border overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-600" />
                <span>Location Map</span>
              </span>
              <a
                href={settings.googleMapsUrl || settings.googleMapsLink || 'https://maps.google.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-amber-700 hover:underline flex items-center gap-1 font-semibold"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="w-full h-60 bg-slate-100">
              <iframe
                title="HOC Lighting Location"
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d119066.41709425405!2d72.73989445889814!3d21.159340299999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be04e59411d1563%3A0xfe4558290938b042!2sSurat%2C%20Gujarat!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={false}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Interactive B2B Quotation Form (7 Cols) */}
        <div data-theme-surface-level="2" className="lg:col-span-7 rounded-3xl p-6 sm:p-8 border shadow-xs space-y-6">
          <div>
            <span className="text-amber-600 font-bold text-xs uppercase tracking-wider">
              Project & Wholesale Inquiry
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-1">
              Request Technical Spec Sheet & Price List
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Fill out your company requirements. We respond with technical drawings, driver certifications, and trade pricing.
            </p>
          </div>

          {submitted ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Inquiry Received!</h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">
                Thank you. Your quotation request has been recorded into our sales engineering database. We will contact you via WhatsApp / Phone shortly.
              </p>
              <button
                onClick={() => setSubmitted(false)}
                className="mt-2 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Contact Person Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Vikram Mehta"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    WhatsApp Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Company / Firm Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Lumens Architecture"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    City / State
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Ahmedabad, Gujarat"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="vikram@firm.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Inquiry Type
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  >
                    <option value="Trade Quotation & SKD Inquiry">Complete SKD Supply</option>
                    <option value="Architectural Project Lighting">Architectural Project Luminaire</option>
                    <option value="COB Drivers & Smart Tuning">Flicker-Free / Smart Drivers</option>
                    <option value="LED Strip & Power Supply">LED Strips & SMPS Power</option>
                    <option value="General Distributor Dealership">Distributorship / OEM Inquiry</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Product Models / Requirements Details *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Specify model numbers (e.g. 205C 12W Gun Black, 208 Trimless 18W, 503 Track Light 30W), driver requirements, and expected quantity..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  data-theme-button="primary"
                  className="w-full py-3.5 px-6 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                  id="contact-submit-btn"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Inquiry to Sales Desk</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
