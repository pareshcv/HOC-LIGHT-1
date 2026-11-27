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
          <div className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        );
      case 'message':
        return (
          <div className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        );
      case 'factory':
        return (
          <div className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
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
          <div className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        );
      case 'zap':
      default:
        return (
          <div className="w-10 h-10 rounded-xl border flex items-center justify-center text-[var(--theme-accent)] shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        );
    }
  };

  return (
    <footer 
      data-theme-scope="public"
      className="border-t pt-2 sm:pt-10 pb-0 overflow-visible relative" 
      id="main-footer"
      data-theme-surface-level="1"
    >
      {/* Optional Top Value Banner (if enabled in settings) */}
      {Boolean(settings.footerShowValueHighlights) && highlightsToDisplay.length > 0 && (
        <div data-theme-surface-level="2" className="border-b py-2.5 sm:py-6 px-4 mb-3 sm:mb-8" id="footer-value-highlights">
          <div className={`max-w-7xl mx-auto grid grid-cols-1 ${highlightsToDisplay.length === 2 ? 'md:grid-cols-2' : highlightsToDisplay.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-3 sm:gap-6`}>
            {highlightsToDisplay.map((item, idx) => (
              <div key={item.id || idx} className="flex items-center gap-2.5 sm:gap-3">
                {renderHighlightIcon(item.icon)}
                <div>
                  <div className="font-bold text-[var(--theme-heading)] text-xs sm:text-sm">
                    {item.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[var(--theme-muted)] mt-0.5 line-clamp-1 sm:line-clamp-none">
                    {item.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= MOBILE VIEW (< 640px): COMPACT, SLIM, ZERO-SCROLL-TRAP ================= */}
      <div className="block sm:hidden px-3 space-y-2" id="footer-mobile-container">
        {/* Compact Dual Brand Row */}
        <div className="grid grid-cols-2 gap-2">
          {/* HOC light */}
          <div data-theme-surface-level="2" className="rounded-xl p-1.5 flex items-center gap-1.5">
            <div data-brand-logo-tile className="bg-white p-1 rounded-lg shrink-0 shadow-xs">
              <DynamicBrandLogo type="hoc" className="h-5 w-auto max-w-[68px]" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[var(--theme-heading)] text-xs leading-tight">
                {settings.hocBrandName || 'HOC light'}
              </div>
              <span className="mt-0.5 block text-[9px] font-semibold leading-tight text-[var(--theme-muted)]">
                {settings.hocBrandTagline || 'Finished Luminaires'}
              </span>
            </div>
          </div>

          {/* Lacto Enterprise */}
          <div data-theme-surface-level="2" className="rounded-xl p-1.5 flex items-center gap-1.5">
            <div data-brand-logo-tile className="bg-white p-1 rounded-lg shrink-0 shadow-xs">
              <DynamicBrandLogo type="lacto" className="h-5 w-auto max-w-[68px]" showSubtitle={false} />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[var(--theme-heading)] text-xs leading-tight">
                {settings.lactoBrandName || 'Lacto Enterprise'}
              </div>
              <span className="mt-0.5 block text-[9px] font-semibold leading-tight text-[var(--theme-muted)]">
                {settings.lactoBrandTagline || 'SKD & Housings'}
              </span>
            </div>
          </div>
        </div>

        {/* 3 Quick Mobile Contact Action Tiles (3 Column Grid) */}
        <div data-dark-jewel-contact-actions="true" className="grid grid-cols-3 gap-1.5 sm:gap-2 text-left">
          {/* Call Button */}
          <a
            href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`}
            data-theme-surface-level="2" data-dark-jewel-contact-action="true" className="p-1.5 rounded-xl flex items-center gap-1 transition-all"
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg border flex items-center justify-center shrink-0 text-[var(--theme-accent)]">
              <Phone className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-normal whitespace-nowrap">Call</span>
              <span className="text-[7px] leading-tight font-bold text-[var(--theme-body)] block whitespace-nowrap">
                {settings.phone}
              </span>
            </div>
          </a>

          {/* WhatsApp Direct */}
          <a
            href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            data-theme-surface-level="2" data-dark-jewel-contact-action="true" className="p-1.5 rounded-xl flex items-center gap-1 transition-all"
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg border flex items-center justify-center shrink-0 text-[var(--theme-accent)]">
              <MessageSquare className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-normal whitespace-nowrap">WhatsApp</span>
              <span className="text-[7px] leading-tight font-bold text-[var(--theme-link)] block whitespace-nowrap">
                {settings.whatsappNumber}
              </span>
            </div>
          </a>

          {/* Email Inquiry */}
          <a
            href={`mailto:${settings.email}`}
            data-theme-surface-level="2" data-dark-jewel-contact-action="true" className="p-1.5 rounded-xl flex flex-col items-start gap-0.5 transition-all"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 text-[var(--theme-accent)]">
                <Mail className="w-3 h-3" />
              </div>
              <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] whitespace-nowrap">Email</span>
            </div>
            <span
              className="w-full text-[6px] leading-tight font-bold text-[var(--theme-body)] whitespace-nowrap tracking-[-0.04em]"
              style={{ fontSize: `${Math.min(6, 180 / Math.max(settings.email.length, 1))}px` }}
            >
              {settings.email}
            </span>
          </a>
        </div>

        {/* Operating Hours Note */}
        <div data-theme-surface-level="2" className="mt-0.5 rounded-xl border px-2 py-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[9px] leading-tight">
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <Clock className="w-3 h-3 text-[var(--theme-accent)]" />
            <span>{settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM'}</span>
          </span>
          <span className="shrink-0 text-[var(--theme-muted)]">Sun: Weekly Off</span>
        </div>
      </div>

      {/* ================= DESKTOP & TABLET VIEW (>= 640px): FULL RICH CORPORATE FOOTER ================= */}
      <div className="hidden sm:block max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* 1. Dual Brand Logos in a SINGLE Horizontal Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* HOC light Brand Card */}
          <div data-theme-surface-level="2" className="rounded-2xl p-4 flex items-center gap-4 transition-all">
            <div data-brand-logo-tile className="bg-white p-2.5 rounded-xl shrink-0 flex items-center justify-center shadow-xs">
              <DynamicBrandLogo type="hoc" className="h-8 sm:h-9 w-auto max-w-[130px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-black text-[var(--theme-heading)] tracking-tight">
                  {settings.hocBrandName || 'HOC light'}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-[var(--theme-accent)] border">
                  Finished Luminaires
                </span>
              </div>
              <p className="text-xs text-[var(--theme-muted)] mt-1 line-clamp-2">
                {settings.hocBrandTagline || 'Architectural COB downlights, track & surface cylinders ready for projects.'}
              </p>
            </div>
          </div>

          {/* Lacto Enterprise Brand Card */}
          <div data-theme-surface-level="2" className="rounded-2xl p-4 flex items-center gap-4 transition-all">
            <div data-brand-logo-tile className="bg-white p-2.5 rounded-xl shrink-0 flex items-center justify-center shadow-xs">
              <DynamicBrandLogo type="lacto" className="h-8 sm:h-9 w-auto max-w-[130px]" showSubtitle={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-black text-[var(--theme-heading)] tracking-tight">
                  {settings.lactoBrandName || 'Lacto Enterprise'}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-[var(--theme-accent)] border">
                  Complete SKD & Housing (Est. 2016)
                </span>
              </div>
              <p className="text-xs text-[var(--theme-muted)] mt-1 line-clamp-2">
                {settings.lactoBrandTagline || 'Complete raw material SKD kits, aluminium die-casting housings & components for OEMs.'}
              </p>
            </div>
          </div>
        </div>

        {/* 3. Essential Office Contact & Operational Details (Phone, WhatsApp, Email, Timing) */}
        <div className="pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">

            {/* Office Phone & WhatsApp Desk Numbers */}
            <div data-theme-surface-level="2" className="p-4 rounded-2xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 text-[var(--theme-accent)]">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-wider">Office Contact Number</span>
                  <a href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`} className="text-[var(--theme-link)] hover:underline font-bold block mt-0.5 transition-colors">
                    {settings.phone}
                  </a>
                </div>
                <div className="pt-1 border-t">
                  <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-wider">WhatsApp Direct Desk</span>
                  <a 
                    href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="text-[var(--theme-link)] hover:underline font-bold block mt-0.5 transition-colors"
                  >
                    {settings.whatsappNumber}
                  </a>
                </div>
              </div>
            </div>

            {/* Official Inquiry Email */}
            <div data-theme-surface-level="2" className="p-4 rounded-2xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 text-[var(--theme-accent)]">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-wider">Official Inquiry Email</span>
                <a href={`mailto:${settings.email}`} className="text-[var(--theme-link)] hover:underline font-bold block mt-1 truncate transition-colors">
                  {settings.email}
                </a>
                <span className="text-[11px] text-[var(--theme-muted)] block mt-1.5">
                  Direct RFQ & Commercial Specification Desk
                </span>
              </div>
            </div>

            {/* Business Working Hours */}
            <div data-theme-surface-level="2" className="p-4 rounded-2xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 text-[var(--theme-accent)]">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-[var(--theme-muted)] block tracking-wider">Office & Factory Timing</span>
                <span className="text-[var(--theme-body)] font-bold block mt-1">
                  {settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM IST'}
                </span>
                <span className="text-[11px] text-[var(--theme-muted)] block mt-1.5">
                  Sunday: Weekly Off / Plant Maintenance
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bottom Copyright & Discreet Admin Access Bar */}
      <div data-theme-surface-level="2" className="mt-2 sm:mt-10 border-t py-2 sm:py-4 px-3 sm:px-4 text-xs" id="footer-copyright-bar">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2 sm:gap-3">
          <div className="w-full whitespace-nowrap text-center text-[8px] leading-none tracking-[-0.02em] sm:text-left sm:text-xs">
            <span>
              © {new Date().getFullYear()} <strong className="text-[var(--theme-body)]">{settings.hocBrandName || 'HOC light'}</strong> & <strong className="text-[var(--theme-body)]">{settings.lactoBrandName || 'Lacto Enterprise'}</strong>. {settings.locationCity || 'Surat, Gujarat'}. All rights reserved.
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 flex-wrap justify-center sm:justify-end text-[11px]">
            <button
              onClick={() => {
                if (setCurrentView) setCurrentView('privacy');
                window.location.hash = 'privacy';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              data-dark-jewel-footer-link="true" className="text-[var(--theme-link)] hover:underline transition-colors cursor-pointer font-medium"
            >
              Privacy Policy
            </button>
            <span className="text-[var(--theme-muted)]">•</span>
            <button
              onClick={() => {
                if (setCurrentView) setCurrentView('terms');
                window.location.hash = 'terms';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              data-dark-jewel-footer-link="true" className="text-[var(--theme-link)] hover:underline transition-colors cursor-pointer font-medium"
            >
              Terms & Conditions
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
