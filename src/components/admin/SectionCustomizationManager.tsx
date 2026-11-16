import React, { useState } from 'react';
import { 
  Eye, 
  EyeOff, 
  Plus, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Calendar, 
  Truck, 
  ShieldCheck, 
  Headphones, 
  Briefcase, 
  Receipt, 
  Factory, 
  Sparkles, 
  Zap, 
  Award, 
  Star, 
  Layers, 
  ExternalLink, 
  Link as LinkIcon, 
  MessageSquare, 
  Phone, 
  Clock, 
  MapPin, 
  Mail, 
  FileText,
  Sliders,
  HelpCircle,
  CheckCircle2
} from 'lucide-react';
import { 
  WebsiteSettings, 
  WhyChooseFeatureItem, 
  AdvantageCardItem, 
  ValueHighlightItem, 
  FooterCustomLink 
} from '../../types';

interface SectionCustomizationManagerProps {
  settings: WebsiteSettings;
  updateSettings: (newSettings: Partial<WebsiteSettings>) => Promise<WebsiteSettings | void> | any;
  triggerToast: (msg: string) => void;
}

export const SectionCustomizationManager: React.FC<SectionCustomizationManagerProps> = ({
  settings,
  updateSettings,
  triggerToast
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'whyChoose' | 'advantage' | 'footer'>('whyChoose');

  // --- 1. Why Choose Us Section State ---
  const [showWhyChooseSection, setShowWhyChooseSection] = useState(Boolean(settings.showWhyChooseSection));
  const [whyChooseBadge, setWhyChooseBadge] = useState(settings.whyChooseBadge || 'B2B Reliability & Infrastructure');
  const [whyChooseTitle, setWhyChooseTitle] = useState(settings.whyChooseTitle || 'Why customers choose');
  const [whyChooseHighlight, setWhyChooseHighlight] = useState(settings.whyChooseHighlight || 'LACTO ENTERPRISE?');
  const [whyChooseDescription, setWhyChooseDescription] = useState(
    settings.whyChooseDescription || 
    'Built on trust, scale, and long-term support. Supplying architectural grade LED luminaires and SKD housing solutions across India since 2016.'
  );

  const defaultWhyChooseFeatures: WhyChooseFeatureItem[] = [
    {
      id: 'feat-1',
      title: 'Trusted Since 2016',
      badge: 'Est. 2016',
      description: 'Over 8+ years of dedicated manufacturing pedigree in Surat. Established as a reliable pillar in architectural LED lighting, commercial housings & SKD engineering.',
      highlight: '8+ Years Market Presence',
      icon: 'calendar',
      visible: true
    },
    {
      id: 'feat-2',
      title: 'Pan India Delivery',
      badge: 'All States & Cities',
      description: 'Reliable dispatch across all states and union territories. We offer flexible transport options, dispatching orders through your preferred transport carrier or logistics partner.',
      highlight: 'Customer Choice Transport',
      icon: 'truck',
      visible: true
    },
    {
      id: 'feat-3',
      title: 'Genuine Products',
      badge: '100% Quality Assured',
      description: 'Engineered using high-grade aluminium die-casting, precision reflectors, and genuine high-lumen optical components with stringent QA testing before dispatch.',
      highlight: 'Aluminium Die-Casting',
      icon: 'shield',
      visible: true
    },
    {
      id: 'feat-4',
      title: 'Dedicated Support',
      badge: 'Direct Engineering Desk',
      description: 'Fast technical consultation, CAD dimension clarification, and quick quotation turnarounds directly from our Surat factory desk via phone or WhatsApp.',
      highlight: 'Instant WhatsApp Assistance',
      icon: 'headphones',
      visible: true
    },
    {
      id: 'feat-5',
      title: 'Business Features',
      badge: 'OEM & Wholesale',
      description: 'Flexible tiered pricing for electrical dealers, contractors, and luminaire assemblers. Complete SKD raw housings or pre-assembled finished luminaires.',
      highlight: 'SKD & Finished Luminaires',
      icon: 'briefcase',
      visible: true
    },
    {
      id: 'feat-6',
      title: 'GST Invoice',
      badge: '100% Tax Compliant',
      description: 'Clear B2B billing with verified 18% GST tax invoices, official e-way bills, and commercial documentation for seamless tax credit and institutional audits.',
      highlight: '18% Input Tax Credit Ready',
      icon: 'receipt',
      visible: true
    }
  ];

  const [features, setFeatures] = useState<WhyChooseFeatureItem[]>(
    settings.whyChooseFeatures && settings.whyChooseFeatures.length > 0 
      ? settings.whyChooseFeatures 
      : defaultWhyChooseFeatures
  );

  // New feature card inline form
  const [isAddingFeature, setIsAddingFeature] = useState(false);
  const [newFeature, setNewFeature] = useState<Partial<WhyChooseFeatureItem>>({
    title: '',
    badge: '',
    description: '',
    highlight: '',
    icon: 'shield',
    visible: true
  });

  // Editing existing card
  const [editingFeatureId, setEditingFeatureId] = useState<string | null>(null);

  // Transport Callout
  const [showTransportCallout, setShowTransportCallout] = useState(Boolean(settings.showTransportCallout));
  const [transportCalloutText, setTransportCalloutText] = useState(
    settings.transportCalloutText || 'Need custom transport arrangement or special SKD lot pricing?'
  );
  const [transportCalloutExtraText, setTransportCalloutExtraText] = useState(
    settings.transportCalloutExtraText || 'Dispatched safely via your preferred transport carrier across India.'
  );
  const [transportCalloutBtnText, setTransportCalloutBtnText] = useState(
    settings.transportCalloutBtnText || 'Contact Sales Desk'
  );

  // --- 2. Advantage / Manufacturing Section State ---
  const [homeShowAdvantage, setHomeShowAdvantage] = useState(Boolean(settings.homeShowAdvantage));
  const [advantageBadge, setAdvantageBadge] = useState(settings.advantageBadge || 'Why HOC Lighting Solution');
  const [advantageTitle, setAdvantageTitle] = useState(settings.advantageTitle || 'Engineering Rigor & Complete SKD Solutions');
  const [advantageDescription, setAdvantageDescription] = useState(
    settings.advantageDescription || 
    'We supply both finished luminaires and Semi-Knocked-Down (SKD) component kits for regional lighting manufacturers, OEM partners, and turnkey contractors.'
  );

  const defaultAdvantageCards: AdvantageCardItem[] = [
    {
      id: 'adv-1',
      title: settings.feat1Title || 'Aluminium Die-Casting Quality',
      description: settings.feat1Desc || 'Precision high-pressure aluminium die-casting for maximum thermal dissipation, long LED diode lifespan, and structural stability across all downlights and surface cylinders.',
      icon: 'factory',
      visible: true
    },
    {
      id: 'adv-2',
      title: settings.feat2Title || 'Driver Flexibility & 4KV Surge',
      description: settings.feat2Desc || 'Driver compatibility across HPF, LPF, Philips, B.A.G, Fulhams, and Eaglerise. Industrial 100-440V high-voltage protection and true ripple-free flicker suppression.',
      icon: 'cpu',
      visible: true
    },
    {
      id: 'adv-3',
      title: settings.feat3Title || 'Luxury Architectural Reflectors',
      description: settings.feat3Desc || 'Available in 5 high-spec reflector options: Gun Black, Copper, Gold, Matt Black, and Matt White, providing glare control and seamless ceiling integration.',
      icon: 'sparkles',
      visible: true
    }
  ];

  const [advantageCards, setAdvantageCards] = useState<AdvantageCardItem[]>(
    settings.advantageCards && settings.advantageCards.length > 0 
      ? settings.advantageCards 
      : defaultAdvantageCards
  );
  const [isAddingAdvantage, setIsAddingAdvantage] = useState(false);
  const [newAdvantage, setNewAdvantage] = useState<Partial<AdvantageCardItem>>({
    title: '',
    description: '',
    icon: 'factory',
    visible: true
  });
  const [editingAdvantageId, setEditingAdvantageId] = useState<string | null>(null);

  // Quick B2B Banner
  const [homeShowB2BBanner, setHomeShowB2BBanner] = useState(settings.homeShowB2BBanner !== false);
  const [bannerTitle, setBannerTitle] = useState(settings.bannerTitle || 'Looking for OEM, SKD or Project Pricing?');
  const [bannerSubtitle, setBannerSubtitle] = useState(
    settings.bannerSubtitle || 'Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes.'
  );
  const [bannerExtraNote, setBannerExtraNote] = useState(settings.bannerExtraNote || 'Direct factory dispatch from Surat with verified GST tax invoice.');
  const [bannerShowWhatsappBtn, setBannerShowWhatsappBtn] = useState(settings.bannerShowWhatsappBtn !== false);
  const [bannerWhatsappBtnText, setBannerWhatsappBtnText] = useState(settings.bannerWhatsappBtnText || 'WhatsApp Us');
  const [bannerShowCallBtn, setBannerShowCallBtn] = useState(settings.bannerShowCallBtn !== false);
  const [bannerCallBtnText, setBannerCallBtnText] = useState(settings.bannerCallBtnText || 'Call');

  // --- 3. Bottom Footer & Navigation Links State ---
  const [footerShowValueHighlights, setFooterShowValueHighlights] = useState(Boolean(settings.footerShowValueHighlights));
  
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

  const [valueHighlights, setValueHighlights] = useState<ValueHighlightItem[]>(
    settings.valueHighlightItems && settings.valueHighlightItems.length > 0 
      ? settings.valueHighlightItems 
      : defaultValueHighlights
  );

  // Footer Column 1: Company Profile
  const [footerShowCompanyProfile, setFooterShowCompanyProfile] = useState(settings.footerShowCompanyProfile !== false);
  const [footerShowLogos, setFooterShowLogos] = useState(settings.footerShowLogos !== false);
  const [footerShowTagline, setFooterShowTagline] = useState(settings.footerShowTagline !== false);
  const [footerShowAboutText, setFooterShowAboutText] = useState(settings.footerShowAboutText !== false);
  const [footerCustomAboutText, setFooterCustomAboutText] = useState(settings.footerCustomAboutText || '');
  const [footerShowWhatsAppBtn, setFooterShowWhatsAppBtn] = useState(settings.footerShowWhatsAppBtn !== false);
  const [footerWhatsAppBtnText, setFooterWhatsAppBtnText] = useState(settings.footerWhatsAppBtnText || 'WhatsApp Direct Inquiry');

  // Footer Column 2: Categories
  const [footerShowCategories, setFooterShowCategories] = useState(settings.footerShowCategories !== false);
  const [footerCategoriesTitle, setFooterCategoriesTitle] = useState(settings.footerCategoriesTitle || 'Product Categories');
  const [footerCategoriesCount, setFooterCategoriesCount] = useState(settings.footerCategoriesCount || 7);

  // Footer Column 3: Navigation Links
  const [footerShowNavigation, setFooterShowNavigation] = useState(settings.footerShowNavigation !== false);
  const [footerNavTitle, setFooterNavTitle] = useState(settings.footerNavTitle || 'Navigation');
  const [footerNavShowHome, setFooterNavShowHome] = useState(settings.footerNavShowHome !== false);
  const [footerNavShowProducts, setFooterNavShowProducts] = useState(settings.footerNavShowProducts !== false);
  const [footerNavShowBrochure, setFooterNavShowBrochure] = useState(settings.footerNavShowBrochure !== false);
  const [footerNavShowCategories, setFooterNavShowCategories] = useState(settings.footerNavShowCategories !== false);
  const [footerNavShowAbout, setFooterNavShowAbout] = useState(settings.footerNavShowAbout !== false);
  const [footerNavShowContact, setFooterNavShowContact] = useState(settings.footerNavShowContact !== false);
  const [footerNavShowPrivacy, setFooterNavShowPrivacy] = useState(settings.footerNavShowPrivacy !== false);
  const [footerNavShowTerms, setFooterNavShowTerms] = useState(settings.footerNavShowTerms !== false);

  // Custom Links in footer
  const [customLinks, setCustomLinks] = useState<FooterCustomLink[]>(settings.footerCustomLinks || []);
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [newLink, setNewLink] = useState<Partial<FooterCustomLink>>({
    label: '',
    url: '',
    isExternal: false,
    visible: true
  });

  // Footer Column 4: Contact & Factory Details
  const [footerShowContactCol, setFooterShowContactCol] = useState(settings.footerShowContactCol !== false);
  const [footerContactTitle, setFooterContactTitle] = useState(settings.footerContactTitle || 'Surat Works & Office');
  const [footerShowAddress, setFooterShowAddress] = useState(settings.footerShowAddress !== false);
  const [footerShowGoogleMaps, setFooterShowGoogleMaps] = useState(settings.footerShowGoogleMaps !== false);
  const [footerShowPhone, setFooterShowPhone] = useState(settings.footerShowPhone !== false);
  const [footerShowWhatsApp, setFooterShowWhatsApp] = useState(settings.footerShowWhatsApp !== false);
  const [footerShowEmail, setFooterShowEmail] = useState(settings.footerShowEmail !== false);
  const [footerShowBusinessHours, setFooterShowBusinessHours] = useState(settings.footerShowBusinessHours !== false);
  const [footerCustomContactNotes, setFooterCustomContactNotes] = useState(settings.footerCustomContactNotes || '');

  // Footer Bottom Copyright
  const [footerShowCopyright, setFooterShowCopyright] = useState(settings.footerShowCopyright !== false);
  const [footerCustomCopyright, setFooterCustomCopyright] = useState(settings.footerCustomCopyright || '');
  const [footerShowAdminBtn, setFooterShowAdminBtn] = useState(settings.footerShowAdminBtn !== false);

  const [isSaving, setIsSaving] = useState(false);

  // Helper icon renderer for previews
  const renderIcon = (name?: string) => {
    switch (name?.toLowerCase()) {
      case 'calendar': return <Calendar className="w-4 h-4 text-blue-600" />;
      case 'truck': return <Truck className="w-4 h-4 text-emerald-600" />;
      case 'shield': return <ShieldCheck className="w-4 h-4 text-amber-600" />;
      case 'headphones': return <Headphones className="w-4 h-4 text-purple-600" />;
      case 'briefcase': return <Briefcase className="w-4 h-4 text-indigo-600" />;
      case 'receipt': return <Receipt className="w-4 h-4 text-rose-600" />;
      case 'factory': return <Factory className="w-4 h-4 text-amber-600" />;
      case 'sparkles': return <Sparkles className="w-4 h-4 text-blue-600" />;
      case 'zap': return <Zap className="w-4 h-4 text-yellow-600" />;
      case 'award': return <Award className="w-4 h-4 text-emerald-600" />;
      case 'star': return <Star className="w-4 h-4 text-amber-500" />;
      default: return <ShieldCheck className="w-4 h-4 text-slate-600" />;
    }
  };

  // --- Handlers for Why Choose Us Features ---
  const handleToggleFeatureVisibility = (id: string) => {
    setFeatures(prev => prev.map(f => f.id === id ? { ...f, visible: !f.visible } : f));
  };

  const handleDeleteFeature = (id: string) => {
    if (confirm('Are you sure you want to delete this feature card?')) {
      setFeatures(prev => prev.filter(f => f.id !== id));
      triggerToast('Card removed from Why Choose Us.');
    }
  };

  const handleSaveFeatureEdit = (id: string, updated: Partial<WhyChooseFeatureItem>) => {
    setFeatures(prev => prev.map(f => f.id === id ? { ...f, ...updated } : f));
    setEditingFeatureId(null);
    triggerToast('Feature card updated.');
  };

  const handleAddNewFeature = () => {
    if (!newFeature.title?.trim()) {
      alert('Please enter a card title.');
      return;
    }
    const created: WhyChooseFeatureItem = {
      id: `feat-${Date.now()}`,
      title: newFeature.title.trim(),
      badge: newFeature.badge?.trim() || '',
      description: newFeature.description?.trim() || '',
      highlight: newFeature.highlight?.trim() || '',
      icon: newFeature.icon || 'shield',
      visible: true
    };
    setFeatures(prev => [...prev, created]);
    setNewFeature({ title: '', badge: '', description: '', highlight: '', icon: 'shield', visible: true });
    setIsAddingFeature(false);
    triggerToast('New feature card added to "Why Customers Choose"!');
  };

  // --- Handlers for Advantage Cards ---
  const handleToggleAdvantageVisibility = (id: string) => {
    setAdvantageCards(prev => prev.map(c => c.id === id ? { ...c, visible: !c.visible } : c));
  };

  const handleDeleteAdvantage = (id: string) => {
    if (confirm('Are you sure you want to delete this advantage card?')) {
      setAdvantageCards(prev => prev.filter(c => c.id !== id));
      triggerToast('Advantage card deleted.');
    }
  };

  const handleSaveAdvantageEdit = (id: string, updated: Partial<AdvantageCardItem>) => {
    setAdvantageCards(prev => prev.map(c => c.id === id ? { ...c, ...updated } : c));
    setEditingAdvantageId(null);
    triggerToast('Advantage card updated.');
  };

  const handleAddNewAdvantage = () => {
    if (!newAdvantage.title?.trim()) {
      alert('Please enter a card title.');
      return;
    }
    const created: AdvantageCardItem = {
      id: `adv-${Date.now()}`,
      title: newAdvantage.title.trim(),
      description: newAdvantage.description?.trim() || '',
      icon: newAdvantage.icon || 'factory',
      visible: true
    };
    setAdvantageCards(prev => [...prev, created]);
    setNewAdvantage({ title: '', description: '', icon: 'factory', visible: true });
    setIsAddingAdvantage(false);
    triggerToast('New advantage card added!');
  };

  // --- Handlers for Custom Footer Links ---
  const handleToggleCustomLinkVisibility = (id: string) => {
    setCustomLinks(prev => prev.map(l => l.id === id ? { ...l, visible: !l.visible } : l));
  };

  const handleDeleteCustomLink = (id: string) => {
    setCustomLinks(prev => prev.filter(l => l.id !== id));
    triggerToast('Custom link removed.');
  };

  const handleAddNewCustomLink = () => {
    if (!newLink.label?.trim() || !newLink.url?.trim()) {
      alert('Please enter both Link Label and URL.');
      return;
    }
    const created: FooterCustomLink = {
      id: `link-${Date.now()}`,
      label: newLink.label.trim(),
      url: newLink.url.trim(),
      isExternal: !!newLink.isExternal,
      visible: true
    };
    setCustomLinks(prev => [...prev, created]);
    setNewLink({ label: '', url: '', isExternal: false, visible: true });
    setIsAddingLink(false);
    triggerToast('New footer link added!');
  };

  // --- Save All Customization Changes ---
  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      await updateSettings({
        // Why Choose Us
        showWhyChooseSection,
        whyChooseBadge: whyChooseBadge.trim(),
        whyChooseTitle: whyChooseTitle.trim(),
        whyChooseHighlight: whyChooseHighlight.trim(),
        whyChooseDescription: whyChooseDescription.trim(),
        whyChooseFeatures: features,

        // Transport Callout
        showTransportCallout,
        transportCalloutText: transportCalloutText.trim(),
        transportCalloutExtraText: transportCalloutExtraText.trim(),
        transportCalloutBtnText: transportCalloutBtnText.trim(),

        // Advantage Section
        homeShowAdvantage,
        advantageBadge: advantageBadge.trim(),
        advantageTitle: advantageTitle.trim(),
        advantageDescription: advantageDescription.trim(),
        advantageCards: advantageCards,

        // B2B Inquiry Banner
        homeShowB2BBanner,
        bannerTitle: bannerTitle.trim(),
        bannerSubtitle: bannerSubtitle.trim(),
        bannerExtraNote: bannerExtraNote.trim(),
        bannerShowWhatsappBtn,
        bannerWhatsappBtnText: bannerWhatsappBtnText.trim(),
        bannerShowCallBtn,
        bannerCallBtnText: bannerCallBtnText.trim(),

        // Footer Top Value Highlights
        footerShowValueHighlights,
        valueHighlightItems: valueHighlights,

        // Footer Column 1
        footerShowCompanyProfile,
        footerShowLogos,
        footerShowTagline,
        footerShowAboutText,
        footerCustomAboutText: footerCustomAboutText.trim(),
        footerShowWhatsAppBtn,
        footerWhatsAppBtnText: footerWhatsAppBtnText.trim(),

        // Footer Column 2
        footerShowCategories,
        footerCategoriesTitle: footerCategoriesTitle.trim(),
        footerCategoriesCount: Number(footerCategoriesCount) || 7,

        // Footer Column 3 & Links
        footerShowNavigation,
        footerNavTitle: footerNavTitle.trim(),
        footerNavShowHome,
        footerNavShowProducts,
        footerNavShowBrochure,
        footerNavShowCategories,
        footerNavShowAbout,
        footerNavShowContact,
        footerNavShowPrivacy,
        footerNavShowTerms,
        footerCustomLinks: customLinks,

        // Footer Column 4 & Contact Details
        footerShowContactCol,
        footerContactTitle: footerContactTitle.trim(),
        footerShowAddress,
        footerShowGoogleMaps,
        footerShowPhone,
        footerShowWhatsApp,
        footerShowEmail,
        footerShowBusinessHours,
        footerCustomContactNotes: footerCustomContactNotes.trim(),

        // Footer Bottom Copyright
        footerShowCopyright,
        footerCustomCopyright: footerCustomCopyright.trim(),
        footerShowAdminBtn
      });
      triggerToast('All section & footer customizations saved successfully!');
    } catch (err) {
      console.error(err);
      triggerToast('Error saving changes. Saved locally.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="section-customization-manager">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 font-bold text-base text-slate-900">
            <Sliders className="w-5 h-5 text-amber-600" />
            <span>Website Sections &amp; Bottom Footer Full Customization</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            &quot;Why Customer Choose Lacto Enterprise&quot;, Manufacturing Advantage, and Bottom Footer links full control. Add new cards, edit text, or toggle visibility.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={isSaving}
          className="self-start sm:self-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
        >
          {isSaving ? <span className="animate-spin">⏳</span> : <CheckCircle2 className="w-4 h-4 text-slate-950" />}
          <span>{isSaving ? 'Saving...' : 'Save Section Settings'}</span>
        </button>
      </div>

      {/* Sub-Tabs Selector */}
      <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('whyChoose')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'whyChoose'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>1. Why Customers Choose (Lacto Enterprise)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('advantage')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'advantage'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <Factory className="w-3.5 h-3.5" />
          <span>2. SKD Advantage &amp; B2B Callout Strip</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('footer')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'footer'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>3. Bottom Footer &amp; All Links Management</span>
        </button>
      </div>

      {/* TAB 1: WHY CUSTOMER CHOOSE LACTO ENTERPRISE */}
      {activeSubTab === 'whyChoose' && (
        <div className="space-y-6">
          {/* Master Section Toggle */}
          <div data-theme-section-visibility data-theme-surface-level="3" className="theme-token-surface p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider">
                Section Visibility Control
              </h3>
              <p className="text-[11px] mt-0.5">
                Turn the entire &quot;Why customers choose LACTO ENTERPRISE?&quot; section on or off.
              </p>
            </div>

            <label data-theme-surface-level="4" className="theme-token-surface inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-1.5 rounded-xl border shadow-2xs">
              <input
                type="checkbox"
                checked={showWhyChooseSection}
                onChange={(e) => setShowWhyChooseSection(e.target.checked)}
                className="w-4 h-4 rounded-sm cursor-pointer accent-[var(--theme-accent)]"
              />
              <span className="text-xs font-bold">
                {showWhyChooseSection ? 'Section Visible (On)' : 'Section Hidden (Off)'}
              </span>
            </label>
          </div>

          {showWhyChooseSection && (
            <>
              {/* Header texts */}
              <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Header Headings &amp; Text Content
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Badge Tagline:</label>
                    <input
                      type="text"
                      value={whyChooseBadge}
                      onChange={(e) => setWhyChooseBadge(e.target.value)}
                      placeholder="B2B Reliability & Infrastructure"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title Prefix:</label>
                    <input
                      type="text"
                      value={whyChooseTitle}
                      onChange={(e) => setWhyChooseTitle(e.target.value)}
                      placeholder="Why customers choose"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Highlighted Brand:</label>
                    <input
                      type="text"
                      value={whyChooseHighlight}
                      onChange={(e) => setWhyChooseHighlight(e.target.value)}
                      placeholder="LACTO ENTERPRISE?"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-blue-700"
                    />
                  </div>
                </div>
                <div className="text-xs">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section Subtitle / Description:</label>
                  <textarea
                    rows={2}
                    value={whyChooseDescription}
                    onChange={(e) => setWhyChooseDescription(e.target.value)}
                    placeholder="Built on trust, scale, and long-term support..."
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* Cards List & Management */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                      Feature Cards Management ({features.length} Cards)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Add, edit, re-order, or hide/show individual feature cards.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddingFeature(true)}
                    className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Card</span>
                  </button>
                </div>

                {/* Inline Add Card Modal / Box */}
                {isAddingFeature && (
                  <div className="p-4 bg-blue-50/60 border-2 border-blue-400 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-blue-200">
                      <span className="font-bold text-xs text-blue-900">Add New Feature Card</span>
                      <button
                        type="button"
                        onClick={() => setIsAddingFeature(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Card Title *:</label>
                        <input
                          type="text"
                          value={newFeature.title}
                          onChange={(e) => setNewFeature({ ...newFeature, title: e.target.value })}
                          placeholder="e.g. In-House CNC Tooling"
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Badge Tag:</label>
                        <input
                          type="text"
                          value={newFeature.badge}
                          onChange={(e) => setNewFeature({ ...newFeature, badge: e.target.value })}
                          placeholder="e.g. Surat Facility"
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Icon:</label>
                        <select
                          value={newFeature.icon}
                          onChange={(e) => setNewFeature({ ...newFeature, icon: e.target.value })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="calendar">Calendar (Year/Est.)</option>
                          <option value="truck">Truck (Pan India Dispatch)</option>
                          <option value="shield">Shield (Genuine QA)</option>
                          <option value="headphones">Headphones (Dedicated Support)</option>
                          <option value="briefcase">Briefcase (Business / OEM)</option>
                          <option value="receipt">Receipt (GST Invoice)</option>
                          <option value="factory">Factory (Manufacturing)</option>
                          <option value="sparkles">Sparkles (Premium Optics)</option>
                          <option value="zap">Zap (Speed & Surge)</option>
                          <option value="star">Star (Rating/Trust)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Description:</label>
                        <textarea
                          rows={2}
                          value={newFeature.description}
                          onChange={(e) => setNewFeature({ ...newFeature, description: e.target.value })}
                          placeholder="Card detailed text..."
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Bottom Highlight Checklist Text:</label>
                        <input
                          type="text"
                          value={newFeature.highlight}
                          onChange={(e) => setNewFeature({ ...newFeature, highlight: e.target.value })}
                          placeholder="e.g. 100% Tested Optical Grade"
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingFeature(false)}
                        className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddNewFeature}
                        className="px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Save Card
                      </button>
                    </div>
                  </div>
                )}

                {/* Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {features.map((feature) => (
                    <div
                      key={feature.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        feature.visible !== false
                          ? 'bg-white border-slate-200 shadow-2xs'
                          : 'bg-slate-100/70 border-slate-300 opacity-60'
                      }`}
                    >
                      {editingFeatureId === feature.id ? (
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between pb-1 border-b border-slate-200 font-bold text-slate-800">
                            <span>Editing Card: {feature.title}</span>
                            <button
                              type="button"
                              onClick={() => setEditingFeatureId(null)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              defaultValue={feature.title}
                              id={`edit-title-${feature.id}`}
                              placeholder="Title"
                              className="p-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                            />
                            <input
                              type="text"
                              defaultValue={feature.badge}
                              id={`edit-badge-${feature.id}`}
                              placeholder="Badge"
                              className="p-1.5 bg-white border border-slate-300 rounded text-xs"
                            />
                          </div>
                          <textarea
                            defaultValue={feature.description}
                            id={`edit-desc-${feature.id}`}
                            rows={2}
                            placeholder="Description"
                            className="w-full p-1.5 bg-white border border-slate-300 rounded text-xs"
                          />
                          <input
                            type="text"
                            defaultValue={feature.highlight}
                            id={`edit-hl-${feature.id}`}
                            placeholder="Highlight (Bottom check)"
                            className="w-full p-1.5 bg-white border border-slate-300 rounded text-xs"
                          />
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingFeatureId(null)}
                              className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const titleEl = document.getElementById(`edit-title-${feature.id}`) as HTMLInputElement;
                                const badgeEl = document.getElementById(`edit-badge-${feature.id}`) as HTMLInputElement;
                                const descEl = document.getElementById(`edit-desc-${feature.id}`) as HTMLTextAreaElement;
                                const hlEl = document.getElementById(`edit-hl-${feature.id}`) as HTMLInputElement;
                                handleSaveFeatureEdit(feature.id, {
                                  title: titleEl?.value || feature.title,
                                  badge: badgeEl?.value || feature.badge,
                                  description: descEl?.value || feature.description,
                                  highlight: hlEl?.value || feature.highlight
                                });
                              }}
                              className="px-3 py-1 bg-blue-700 text-white rounded text-xs font-bold"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-lg bg-blue-50 border border-blue-200">
                                {renderIcon(feature.icon)}
                              </div>
                              <div>
                                <h5 className="font-bold text-xs text-slate-900 leading-tight">
                                  {feature.title}
                                </h5>
                                {feature.badge && (
                                  <span className="text-[10px] font-semibold text-blue-700">
                                    {feature.badge}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {/* Visibility Toggle */}
                              <button
                                type="button"
                                onClick={() => handleToggleFeatureVisibility(feature.id)}
                                className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                                  feature.visible !== false
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                                }`}
                                title={feature.visible !== false ? 'Hide card' : 'Show card'}
                              >
                                {feature.visible !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => setEditingFeatureId(feature.id)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Edit Card"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() => handleDeleteFeature(feature.id)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Delete Card"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            {feature.description}
                          </p>

                          {feature.highlight && (
                            <div className="text-[10px] font-semibold text-blue-900 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{feature.highlight}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Transport Callout Strip Management */}
              <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                      Transport Arrangement &amp; Sales Desk Callout Bar
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Located right below the &quot;Why customers choose&quot; cards grid.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs">
                    <input
                      type="checkbox"
                      checked={showTransportCallout}
                      onChange={(e) => setShowTransportCallout(e.target.checked)}
                      className="w-4 h-4 text-blue-700 rounded-sm cursor-pointer"
                    />
                    <span className={showTransportCallout ? 'text-emerald-700' : 'text-slate-400'}>
                      {showTransportCallout ? 'Callout Visible' : 'Callout Hidden'}
                    </span>
                  </label>
                </div>

                {showTransportCallout && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Callout Message / Question:
                      </label>
                      <input
                        type="text"
                        value={transportCalloutText}
                        onChange={(e) => setTransportCalloutText(e.target.value)}
                        placeholder="Need custom transport arrangement or special SKD lot pricing?"
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Button Label:
                      </label>
                      <input
                        type="text"
                        value={transportCalloutBtnText}
                        onChange={(e) => setTransportCalloutBtnText(e.target.value)}
                        placeholder="Contact Sales Desk"
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Extra Transport Note / Message:
                      </label>
                      <input
                        type="text"
                        value={transportCalloutExtraText}
                        onChange={(e) => setTransportCalloutExtraText(e.target.value)}
                        placeholder="Dispatched safely via your preferred transport carrier across India."
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SKD ADVANTAGE & B2B CALLOUT STRIP */}
      {activeSubTab === 'advantage' && (
        <div className="space-y-6">
          {/* Advantage Section Toggle */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-xs text-amber-950 uppercase tracking-wider">
                Advantage Section Visibility
              </h3>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Turn the dark background engineering rigor &amp; SKD advantage section on or off.
              </p>
            </div>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none bg-white px-3.5 py-1.5 rounded-xl border border-amber-200 shadow-2xs">
              <input
                type="checkbox"
                checked={homeShowAdvantage}
                onChange={(e) => setHomeShowAdvantage(e.target.checked)}
                className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-800">
                {homeShowAdvantage ? 'Section Visible (On)' : 'Section Hidden (Off)'}
              </span>
            </label>
          </div>

          {homeShowAdvantage && (
            <>
              {/* Header texts */}
              <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Section Headings
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Badge Tagline:</label>
                    <input
                      type="text"
                      value={advantageBadge}
                      onChange={(e) => setAdvantageBadge(e.target.value)}
                      placeholder="Why HOC Lighting Solution"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title:</label>
                    <input
                      type="text"
                      value={advantageTitle}
                      onChange={(e) => setAdvantageTitle(e.target.value)}
                      placeholder="Engineering Rigor & Complete SKD Solutions"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                    />
                  </div>
                </div>
                <div className="text-xs">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description:</label>
                  <textarea
                    rows={2}
                    value={advantageDescription}
                    onChange={(e) => setAdvantageDescription(e.target.value)}
                    placeholder="We supply both finished luminaires and Semi-Knocked-Down..."
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* Advantage Cards Manager */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                      Advantage Cards List ({advantageCards.length} Cards)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Customize cards like Aluminium Die-Casting Quality, Driver Flexibility, Reflector options.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddingAdvantage(true)}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Card</span>
                  </button>
                </div>

                {/* Add Card Inline Box */}
                {isAddingAdvantage && (
                  <div className="p-4 bg-amber-50/60 border-2 border-amber-400 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                      <span className="font-bold text-xs text-amber-900">Add New Advantage Card</span>
                      <button
                        type="button"
                        onClick={() => setIsAddingAdvantage(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Card Title *:</label>
                        <input
                          type="text"
                          value={newAdvantage.title}
                          onChange={(e) => setNewAdvantage({ ...newAdvantage, title: e.target.value })}
                          placeholder="e.g. 5-Year Thermal Reliability"
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Icon:</label>
                        <select
                          value={newAdvantage.icon}
                          onChange={(e) => setNewAdvantage({ ...newAdvantage, icon: e.target.value })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="factory">Factory (Die-Casting/Plant)</option>
                          <option value="cpu">CPU (Driver / Electronics)</option>
                          <option value="sparkles">Sparkles (Reflectors / Aesthetics)</option>
                          <option value="zap">Zap (Surge Protection / Wattage)</option>
                          <option value="shield">Shield (Quality Assured)</option>
                        </select>
                      </div>
                    </div>

                    <div className="text-xs">
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">Card Description:</label>
                      <textarea
                        rows={2}
                        value={newAdvantage.description}
                        onChange={(e) => setNewAdvantage({ ...newAdvantage, description: e.target.value })}
                        placeholder="Detailed technical explanation..."
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingAdvantage(false)}
                        className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddNewAdvantage}
                        className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Save Card
                      </button>
                    </div>
                  </div>
                )}

                {/* Advantage Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {advantageCards.map((card) => (
                    <div
                      key={card.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        card.visible !== false
                          ? 'bg-slate-900 text-white border-slate-700 shadow-2xs'
                          : 'bg-slate-800/60 text-slate-400 border-slate-800 opacity-60'
                      }`}
                    >
                      {editingAdvantageId === card.id ? (
                        <div className="space-y-2 text-xs text-slate-900">
                          <input
                            type="text"
                            defaultValue={card.title}
                            id={`edit-adv-title-${card.id}`}
                            className="w-full p-1.5 bg-white border border-slate-300 rounded font-bold"
                          />
                          <textarea
                            defaultValue={card.description}
                            id={`edit-adv-desc-${card.id}`}
                            rows={3}
                            className="w-full p-1.5 bg-white border border-slate-300 rounded text-xs"
                          />
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingAdvantageId(null)}
                              className="px-2 py-1 bg-slate-600 text-white rounded text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const titleEl = document.getElementById(`edit-adv-title-${card.id}`) as HTMLInputElement;
                                const descEl = document.getElementById(`edit-adv-desc-${card.id}`) as HTMLTextAreaElement;
                                handleSaveAdvantageEdit(card.id, {
                                  title: titleEl?.value || card.title,
                                  description: descEl?.value || card.description
                                });
                              }}
                              className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded text-xs"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="p-1 rounded-lg bg-slate-800 border border-slate-700 text-amber-400">
                                {renderIcon(card.icon)}
                              </div>
                              <h5 className="font-bold text-xs text-white">
                                {card.title}
                              </h5>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleToggleAdvantageVisibility(card.id)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                title={card.visible !== false ? 'Hide' : 'Show'}
                              >
                                {card.visible !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAdvantageId(card.id)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                title="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAdvantage(card.id)}
                                className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-400 line-clamp-3">
                            {card.description}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* B2B Project Inquiry Callout Banner */}
              <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                      Quick B2B Project Inquiry Bar
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      The high-contrast amber banner with WhatsApp &amp; Call buttons.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs">
                    <input
                      type="checkbox"
                      checked={homeShowB2BBanner}
                      onChange={(e) => setHomeShowB2BBanner(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowB2BBanner ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowB2BBanner ? 'Banner Visible' : 'Banner Hidden'}
                    </span>
                  </label>
                </div>

                {homeShowB2BBanner && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Banner Title:</label>
                      <input
                        type="text"
                        value={bannerTitle}
                        onChange={(e) => setBannerTitle(e.target.value)}
                        placeholder="Looking for OEM, SKD or Project Pricing?"
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Banner Subtitle:</label>
                      <textarea
                        rows={2}
                        value={bannerSubtitle}
                        onChange={(e) => setBannerSubtitle(e.target.value)}
                        placeholder="Contact our sales desk directly..."
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Extra Custom Message / Note:
                      </label>
                      <input
                        type="text"
                        value={bannerExtraNote}
                        onChange={(e) => setBannerExtraNote(e.target.value)}
                        placeholder="Direct factory dispatch from Surat with verified GST tax invoice."
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[11px] text-slate-700">WhatsApp Button</span>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                            <input
                              type="checkbox"
                              checked={bannerShowWhatsappBtn}
                              onChange={(e) => setBannerShowWhatsappBtn(e.target.checked)}
                              className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                            />
                            <span>{bannerShowWhatsappBtn ? 'Visible' : 'Hidden'}</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={bannerWhatsappBtnText}
                          onChange={(e) => setBannerWhatsappBtnText(e.target.value)}
                          placeholder="WhatsApp Us"
                          className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-xs"
                        />
                      </div>

                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[11px] text-slate-700">Phone Call Button</span>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                            <input
                              type="checkbox"
                              checked={bannerShowCallBtn}
                              onChange={(e) => setBannerShowCallBtn(e.target.checked)}
                              className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                            />
                            <span>{bannerShowCallBtn ? 'Visible' : 'Hidden'}</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={bannerCallBtnText}
                          onChange={(e) => setBannerCallBtnText(e.target.value)}
                          placeholder="Call"
                          className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: BOTTOM FOOTER & ALL LINKS MANAGEMENT */}
      {activeSubTab === 'footer' && (
        <div data-theme-surface-level="2" className="space-y-6 min-w-0">
          {/* 1. Value Highlights Strip (Above 4 Columns) */}
          <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                  1. Top Value Highlights Strip
                </h4>
                <p className="text-[11px] text-slate-500">
                  Displays 3 badges: OEM &amp; SKD Manufacturing, 130 Lumens/Watt Standard, WhatsApp Quotations.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs">
                <input
                  type="checkbox"
                  checked={footerShowValueHighlights}
                  onChange={(e) => setFooterShowValueHighlights(e.target.checked)}
                  className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                />
                <span className={footerShowValueHighlights ? 'text-emerald-700' : 'text-slate-400'}>
                  {footerShowValueHighlights ? 'Strip Visible' : 'Strip Hidden'}
                </span>
              </label>
            </div>

            {footerShowValueHighlights && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {valueHighlights.map((vh, idx) => (
                  <div key={vh.id} className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[11px] text-slate-700">Highlight #{idx + 1}</span>
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[10px]">
                        <input
                          type="checkbox"
                          checked={vh.visible !== false}
                          onChange={(e) => {
                            setValueHighlights(prev => prev.map((item, i) => i === idx ? { ...item, visible: e.target.checked } : item));
                          }}
                          className="w-3 h-3 text-amber-600 rounded-sm"
                        />
                        <span>{vh.visible !== false ? 'Show' : 'Hide'}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={vh.title}
                      onChange={(e) => {
                        setValueHighlights(prev => prev.map((item, i) => i === idx ? { ...item, title: e.target.value } : item));
                      }}
                      placeholder="Title"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-semibold"
                    />
                    <textarea
                      rows={2}
                      value={vh.description}
                      onChange={(e) => {
                        setValueHighlights(prev => prev.map((item, i) => i === idx ? { ...item, description: e.target.value } : item));
                      }}
                      placeholder="Description"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4 Main Footer Columns Control */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Col 1: Company Profile */}
            <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex flex-col items-start gap-2 pb-2 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-bold text-xs text-slate-900 uppercase">
                  Column 1: Company Profile &amp; Dual Brand
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={footerShowCompanyProfile}
                    onChange={(e) => setFooterShowCompanyProfile(e.target.checked)}
                    className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                  />
                  <span>{footerShowCompanyProfile ? 'Col Visible' : 'Col Hidden'}</span>
                </label>
              </div>

              {footerShowCompanyProfile && (
                <div className="space-y-2.5 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowLogos}
                      onChange={(e) => setFooterShowLogos(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show HOC light &amp; Lacto Enterprise Brand Logos</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowTagline}
                      onChange={(e) => setFooterShowTagline(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Tagline Pill</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowAboutText}
                      onChange={(e) => setFooterShowAboutText(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show About Text Paragraph</span>
                  </label>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      Custom About Text (Optional):
                    </label>
                    <textarea
                      rows={2}
                      value={footerCustomAboutText}
                      onChange={(e) => setFooterCustomAboutText(e.target.value)}
                      placeholder="Leave blank to use automatic city & established year..."
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerShowWhatsAppBtn}
                        onChange={(e) => setFooterShowWhatsAppBtn(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Show WhatsApp Inquiry Button</span>
                    </label>
                  </div>
                  {footerShowWhatsAppBtn && (
                    <input
                      type="text"
                      value={footerWhatsAppBtnText}
                      onChange={(e) => setFooterWhatsAppBtnText(e.target.value)}
                      placeholder="WhatsApp Direct Inquiry"
                      className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Col 2: Categories Column */}
            <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex flex-col items-start gap-2 pb-2 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-bold text-xs text-slate-900 uppercase">
                  Column 2: Product Categories List
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={footerShowCategories}
                    onChange={(e) => setFooterShowCategories(e.target.checked)}
                    className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                  />
                  <span>{footerShowCategories ? 'Col Visible' : 'Col Hidden'}</span>
                </label>
              </div>

              {footerShowCategories && (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Column Title:</label>
                    <input
                      type="text"
                      value={footerCategoriesTitle}
                      onChange={(e) => setFooterCategoriesTitle(e.target.value)}
                      placeholder="Product Categories"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Categories Count to Display:</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={footerCategoriesCount}
                      onChange={(e) => setFooterCategoriesCount(Number(e.target.value))}
                      className="w-24 p-2 bg-white border border-slate-200 rounded-lg font-bold"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Col 3: NAVIGATION LINKS CUSTOMIZATION */}
          <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <LinkIcon className="w-3.5 h-3.5 text-blue-600" />
                  <span>Column 3: Navigation Links Management</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Select which default pages are linked, or add your own custom links and external URLs.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingLink(true)}
                  className="px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Link</span>
                </button>

                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={footerShowNavigation}
                    onChange={(e) => setFooterShowNavigation(e.target.checked)}
                    className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                  />
                  <span>{footerShowNavigation ? 'Col Visible' : 'Col Hidden'}</span>
                </label>
              </div>
            </div>

            {footerShowNavigation && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Column Title:</label>
                  <input
                    type="text"
                    value={footerNavTitle}
                    onChange={(e) => setFooterNavTitle(e.target.value)}
                    placeholder="Navigation"
                    className="w-full sm:w-64 p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>

                {/* Built-in Navigation Checkbox Matrix */}
                <div data-theme-surface-level="4" className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <span className="font-bold text-xs text-slate-800 block pb-1 border-b border-slate-100">
                    Standard Pages Links (Check/uncheck to show or hide):
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs pt-1">
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowHome}
                        onChange={(e) => setFooterNavShowHome(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Home Overview</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowProducts}
                        onChange={(e) => setFooterNavShowProducts(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>All Products Catalogue</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowBrochure}
                        onChange={(e) => setFooterNavShowBrochure(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Download PDF Brochure</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowCategories}
                        onChange={(e) => setFooterNavShowCategories(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Browse by Category</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowAbout}
                        onChange={(e) => setFooterNavShowAbout(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>About Our Manufacturing</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowContact}
                        onChange={(e) => setFooterNavShowContact(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Contact &amp; Project Inquiry</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowPrivacy}
                        onChange={(e) => setFooterNavShowPrivacy(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Privacy Policy</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={footerNavShowTerms}
                        onChange={(e) => setFooterNavShowTerms(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                      />
                      <span>Terms &amp; Conditions</span>
                    </label>
                  </div>
                </div>

                {/* Add Custom Link Box */}
                {isAddingLink && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-2 text-xs">
                    <span className="font-bold text-blue-900 block">Add New Custom Footer Link</span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newLink.label}
                        onChange={(e) => setNewLink({ ...newLink, label: e.target.value })}
                        placeholder="Link Label (e.g. Surat Showroom)"
                        className="p-1.5 bg-white border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        value={newLink.url}
                        onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                        placeholder="URL or Page Path (e.g. /showroom or https://...)"
                        className="p-1.5 bg-white border border-slate-300 rounded text-xs"
                      />
                      <label className="flex items-center gap-2 font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={newLink.isExternal}
                          onChange={(e) => setNewLink({ ...newLink, isExternal: e.target.checked })}
                          className="w-3.5 h-3.5 text-blue-700 rounded-sm"
                        />
                        <span>Open in New Tab</span>
                      </label>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsAddingLink(false)}
                        className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddNewCustomLink}
                        className="px-3 py-1 bg-blue-700 text-white rounded text-xs font-bold"
                      >
                        Add Link
                      </button>
                    </div>
                  </div>
                )}

                {/* Custom Links List */}
                {customLinks.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-slate-600 block">
                      Custom Links Added by Admin ({customLinks.length}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {customLinks.map((link) => (
                        <div key={link.id} className="p-2 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                          <div className="truncate">
                            <span className="font-bold text-slate-800 block truncate">{link.label}</span>
                            <span className="text-[10px] text-slate-400 block truncate">{link.url}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleCustomLinkVisibility(link.id)}
                              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                              title={link.visible !== false ? 'Hide' : 'Show'}
                            >
                              {link.visible !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomLink(link.id)}
                              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                              title="Delete Link"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Col 4: Surat Works & Office Contact */}
          <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex flex-col items-start gap-2 pb-2 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-bold text-xs text-slate-900 uppercase">
                Column 4: Surat Works &amp; Office Contact Details
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={footerShowContactCol}
                  onChange={(e) => setFooterShowContactCol(e.target.checked)}
                  className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                />
                <span>{footerShowContactCol ? 'Col Visible' : 'Col Hidden'}</span>
              </label>
            </div>

            {footerShowContactCol && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Column Title:</label>
                  <input
                    type="text"
                    value={footerContactTitle}
                    onChange={(e) => setFooterContactTitle(e.target.value)}
                    placeholder="Surat Works & Office"
                    className="w-full sm:w-64 p-2 bg-white border border-slate-200 rounded-lg font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-white p-3 rounded-xl border border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowAddress}
                      onChange={(e) => setFooterShowAddress(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Address</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowGoogleMaps}
                      onChange={(e) => setFooterShowGoogleMaps(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Google Maps Link</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowPhone}
                      onChange={(e) => setFooterShowPhone(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Calling Phone</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowWhatsApp}
                      onChange={(e) => setFooterShowWhatsApp(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show WhatsApp Direct</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowEmail}
                      onChange={(e) => setFooterShowEmail(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Official Email</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={footerShowBusinessHours}
                      onChange={(e) => setFooterShowBusinessHours(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                    />
                    <span>Show Operating Hours</span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Extra Message / Special Note at bottom of Contact:
                  </label>
                  <textarea
                    rows={2}
                    value={footerCustomContactNotes}
                    onChange={(e) => setFooterCustomContactNotes(e.target.value)}
                    placeholder="e.g. Factory visits strictly by prior appointment for bulk dealers & project OEM partners."
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs leading-relaxed"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Copyright Bar */}
          <div data-theme-surface-level="3" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex flex-col items-start gap-2 pb-2 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-bold text-xs text-slate-900 uppercase">
                Bottom Copyright &amp; Admin Access Bar
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={footerShowCopyright}
                  onChange={(e) => setFooterShowCopyright(e.target.checked)}
                  className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                />
                <span>{footerShowCopyright ? 'Bar Visible' : 'Bar Hidden'}</span>
              </label>
            </div>

            {footerShowCopyright && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Custom Copyright Text (Leave blank for default):
                  </label>
                  <input
                    type="text"
                    value={footerCustomCopyright}
                    onChange={(e) => setFooterCustomCopyright(e.target.value)}
                    placeholder="© 2026 HOC light & Lacto Enterprise. All rights reserved."
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={footerShowAdminBtn}
                    onChange={(e) => setFooterShowAdminBtn(e.target.checked)}
                    className="w-3.5 h-3.5 text-amber-600 rounded-sm"
                  />
                  <span>Show &quot;Admin Access&quot; link button in bottom footer</span>
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
