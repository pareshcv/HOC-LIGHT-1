import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { DynamicBrandLogo } from './logos/DynamicBrandLogo';
import { 
  Zap, 
  Phone, 
  Mail, 
  MapPin, 
  MessageSquare, 
  Clock, 
  Lock, 
  ShieldCheck, 
  ExternalLink,
  Factory,
  CheckCircle2,
  Star
} from 'lucide-react';
import { ValueHighlightItem } from '../types';

interface FooterProps {
  setCurrentView: (view: string) => void;
  onOpenAdmin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ setCurrentView, onOpenAdmin }) => {
  const { settings } = useCatalogue();

  const defaultValueHighlights: ValueHighlightItem[] = [
    {
      id: 'vh-1',
      title: settings.highlight1Title || 'OEM & SKD Manufacturing',
      description: settings.highlight1Desc || 'Custom driver configurations & semi-knocked-down components.',
      icon: 'zap',
      visible: true
    },
    {
      id: 'vh-2',
      title: settings.highlight2Title || '130 Lumens/Watt Standard',
      description: settings.highlight2Desc || 'High efficiency architectural chips with up to 4KV surge protection.',
      icon: 'shield',
      visible: true
    },
    {
      id: 'vh-3',
      title: settings.highlight3Title || 'Instant WhatsApp Quotations',
      description: settings.highlight3Desc || 'Direct pricing & spec sheets for architects, contractors and OEMs.',
      icon: 'message',
      visible: true
    }
  ];

  const highlightsToDisplay = (settings.valueHighlightItems && settings.valueHighlightItems.length > 0
    ? settings.valueHighlightItems
    : defaultValueHighlights).filter(item => item.visible !== false);

  const renderHighlightIcon = (iconName?: string) => {
    switch (iconName?.toLowerCase()) {
      case 'shield':
        return (
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        );
      case 'message':
        return (
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        );
      case 'factory':
        return (
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
            <Factory className="w-5 h-5" />
          </div>
        );
      case 'star':
        return (
          <div className="w-10 h-10 rounded-xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center text-yellow-400 shrink-0">
            <Star className="w-5 h-5" />
          </div>
        );
      case 'check':
        return (
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        );
      case 'zap':
      default:
        return (
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        );
    }
  };

  return (
    <footer 
      className="bg-slate-950 text-slate-300 border-t border-slate-800/80 pt-4 sm:pt-10 pb-0 overflow-visible relative" 
      id="main-footer"
    >
      {/* Optional Top Value Banner (if enabled in settings) */}
      {Boolean(settings.footerShowValueHighlights) && highlightsToDisplay.length > 0 && (
        <div className="border-b border-slate-900 bg-slate-900/60 py-2.5 sm:py-6 px-4 mb-3 sm:mb-8" id="footer-value-highlights">
          <div className={`max-w-7xl mx-auto grid grid-cols-1 ${highlightsToDisplay.length === 2 ? 'md:grid-cols-2' : highlightsToDisplay.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-3 sm:gap-6`}>
            {highlightsToDisplay.map((item, idx) => (
              <div key={item.id || idx} className="flex items-center gap-2.5 sm:gap-3">
                {renderHighlightIcon(item.icon)}
                <div>
                  <div className="font-bold text-white text-xs sm:text-sm">
                    {item.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-1 sm:line-clamp-none">
                    {item.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= MOBILE VIEW (< 640px): COMPACT, SLIM, ZERO-SCROLL-TRAP ================= */}
      <div className="block sm:hidden px-3.5 space-y-3" id="footer-mobile-container">
        {/* Compact Dual Brand Row */}
        <div className="grid grid-cols-2 gap-2">
          {/* HOC light */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between">
            <div className="bg-white p-1.5 rounded-lg w-fit shadow-xs mb-1.5">
              <DynamicBrandLogo type="hoc" className="h-5 w-auto max-w-[85px]" />
            </div>
            <div>
              <div className="font-bold text-white text-xs truncate">
                {settings.hocBrandName || 'HOC light'}
              </div>
              <span className="inline-block text-[9px] font-semibold text-blue-400 mt-0.5">
                Finished Luminaires
              </span>
            </div>
          </div>

          {/* Lacto Enterprise */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between">
            <div className="bg-white p-1.5 rounded-lg w-fit shadow-xs mb-1.5">
              <DynamicBrandLogo type="lacto" className="h-5 w-auto max-w-[85px]" showSubtitle={false} />
            </div>
            <div>
              <div className="font-bold text-white text-xs truncate">
                {settings.lactoBrandName || 'Lacto Enterprise'}
              </div>
              <span className="inline-block text-[9px] font-semibold text-amber-400 mt-0.5">
                SKD & Housings (2016)
              </span>
            </div>
          </div>
        </div>

        {/* Compact 2-Line About Text */}
        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 leading-snug">
          <p className="line-clamp-3">
            {settings.footerCustomAboutText || `Surat, Gujarat lighting manufacturer since ${settings.establishedYear || '2016'}. Architectural COB luminaires by ${settings.hocBrandName || 'HOC light'} and raw SKD housings & components by ${settings.lactoBrandName || 'Lacto Enterprise'}.`}
          </p>
        </div>

        {/* 4 Quick Mobile Contact Action Tiles (2x2 Grid) */}
        <div className="grid grid-cols-2 gap-2 text-left">
          {/* Address Button */}
          <a
            href={settings.googleMapsUrl || settings.googleMapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address || 'Surat, Gujarat')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 active:bg-slate-800 flex items-center gap-2 group transition-all"
          >
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <MapPin className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Works</span>
              <span className="text-[11px] font-bold text-slate-200 block truncate group-hover:text-amber-400">
                Surat, Gujarat
              </span>
            </div>
          </a>

          {/* Call Button */}
          <a
            href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 active:bg-slate-800 flex items-center gap-2 transition-all"
          >
            <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <Phone className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Office Call</span>
              <span className="text-[11px] font-bold text-slate-200 block truncate">
                {settings.phone}
              </span>
            </div>
          </a>

          {/* WhatsApp Direct */}
          <a
            href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 active:bg-slate-800 flex items-center gap-2 transition-all"
          >
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">WhatsApp</span>
              <span className="text-[11px] font-bold text-emerald-400 block truncate">
                {settings.whatsappNumber}
              </span>
            </div>
          </a>

          {/* Email Inquiry */}
          <a
            href={`mailto:${settings.email}`}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 active:bg-slate-800 flex items-center gap-2 transition-all"
          >
            <div className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
              <Mail className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Email</span>
              <span className="text-[11px] font-bold text-slate-200 block truncate">
                {settings.email}
              </span>
            </div>
          </a>
        </div>

        {/* Operating Hours Note */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-900">
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-500" />
            <span>{settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM'}</span>
          </span>
          <span className="text-slate-500">Sun: Weekly Off</span>
        </div>
      </div>

      {/* ================= DESKTOP & TABLET VIEW (>= 640px): FULL RICH CORPORATE FOOTER ================= */}
      <div className="hidden sm:block max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* 1. Dual Brand Logos in a SINGLE Horizontal Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* HOC light Brand Card */}
          <div className="bg-slate-900/90 border border-slate-800/90 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-4 transition-all">
            <div className="bg-white p-2.5 rounded-xl shrink-0 flex items-center justify-center shadow-xs">
              <DynamicBrandLogo type="hoc" className="h-8 sm:h-9 w-auto max-w-[130px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-black text-white tracking-tight">
                  {settings.hocBrandName || 'HOC light'}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Finished Luminaires
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                {settings.hocBrandTagline || 'Architectural COB downlights, track & surface cylinders ready for projects.'}
              </p>
            </div>
          </div>

          {/* Lacto Enterprise Brand Card */}
          <div className="bg-slate-900/90 border border-slate-800/90 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-4 transition-all">
            <div className="bg-white p-2.5 rounded-xl shrink-0 flex items-center justify-center shadow-xs">
              <DynamicBrandLogo type="lacto" className="h-8 sm:h-9 w-auto max-w-[130px]" showSubtitle={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-black text-white tracking-tight">
                  {settings.lactoBrandName || 'Lacto Enterprise'}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Complete SKD & Housing (Est. 2016)
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                {settings.lactoBrandTagline || 'Complete raw material SKD kits, aluminium die-casting housings & components for OEMs.'}
              </p>
            </div>
          </div>
        </div>

        {/* 2. Single Continuous Strip for Company Description / Details */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-xs sm:text-sm text-slate-400 leading-relaxed">
          <p>
            {settings.footerCustomAboutText || `Operating from ${settings.locationCity || 'Surat, Gujarat'} since ${settings.establishedYear || '2016'}. Delivering ready-to-use architectural COB luminaires, magnetic tracks, and surface cylinders under ${settings.hocBrandName || 'HOC light'}, alongside complete raw material SKD housings, heat dissipation bodies, and knocked-down components under ${settings.lactoBrandName || 'Lacto Enterprise'} for lighting manufacturers, OEMs, and trade partners across India.`}
          </p>
        </div>

        {/* 3. Essential Office Contact & Operational Details (Address, Phone, WhatsApp, Email, Timing) */}
        <div className="pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Surat Office & Works Address */}
            <a 
              href={settings.googleMapsUrl || settings.googleMapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address || 'Surat, Gujarat')}`}
              target="_blank" 
              rel="noopener noreferrer" 
              className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 hover:border-amber-500/50 hover:bg-slate-900 transition-all flex items-start gap-3 group"
              title="Click to open location in Google Maps"
            >
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Office & Works Address</span>
                <span className="text-slate-200 font-semibold leading-relaxed block mt-1 group-hover:text-amber-300 transition-colors">
                  {settings.address || 'Surat, Gujarat, India'}
                </span>
                <span className="text-[10px] text-amber-400 font-bold mt-1.5 inline-flex items-center gap-1">
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </span>
              </div>
            </a>

            {/* Office Phone & WhatsApp Desk Numbers */}
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Office Contact Number</span>
                  <a href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`} className="text-slate-100 hover:text-white font-bold block mt-0.5 transition-colors">
                    {settings.phone}
                  </a>
                </div>
                <div className="pt-1 border-t border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">WhatsApp Direct Desk</span>
                  <a 
                    href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="text-emerald-400 hover:text-emerald-300 font-bold block mt-0.5 transition-colors"
                  >
                    {settings.whatsappNumber}
                  </a>
                </div>
              </div>
            </div>

            {/* Official Inquiry Email */}
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0 mt-0.5">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Official Inquiry Email</span>
                <a href={`mailto:${settings.email}`} className="text-slate-100 hover:text-amber-400 font-bold block mt-1 truncate transition-colors">
                  {settings.email}
                </a>
                <span className="text-[11px] text-slate-400 block mt-1.5">
                  Direct RFQ & Commercial Specification Desk
                </span>
              </div>
            </div>

            {/* Business Working Hours */}
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Office & Factory Timing</span>
                <span className="text-slate-100 font-bold block mt-1">
                  {settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM IST'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1.5">
                  Sunday: Weekly Off / Plant Maintenance
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bottom Copyright & Discreet Admin Access Bar */}
      <div className="mt-3 sm:mt-10 border-t border-slate-900 py-3 sm:py-4 px-4 bg-black/60 text-xs text-slate-400" id="footer-copyright-bar">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2 sm:gap-3">
          <div className="text-center sm:text-left text-[11px] sm:text-xs">
            <span>
              © {new Date().getFullYear()} <strong className="text-slate-300">{settings.hocBrandName || 'HOC light'}</strong> & <strong className="text-slate-300">{settings.lactoBrandName || 'Lacto Enterprise'}</strong>. {settings.locationCity || 'Surat, Gujarat'}. All rights reserved.
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 flex-wrap justify-center sm:justify-end text-[11px]">
            <button
              onClick={() => {
                if (setCurrentView) setCurrentView('privacy');
                window.location.hash = 'privacy';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer font-medium"
            >
              Privacy Policy
            </button>
            <span className="text-slate-800">•</span>
            <button
              onClick={() => {
                if (setCurrentView) setCurrentView('terms');
                window.location.hash = 'terms';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer font-medium"
            >
              Terms & Conditions
            </button>
            <span className="text-slate-800">•</span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
              B2B Architectural & Commercial Lighting
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
