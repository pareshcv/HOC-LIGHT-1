import { WebsiteSettings } from '../types';
import { DEFAULT_THEME_CONFIG } from '../theme/themeConfig';

export const initialSettings: WebsiteSettings = {
  themeConfig: DEFAULT_THEME_CONFIG,
  companyName: 'HOC Light • Lacto Enterprise',
  tagline: 'A Better Way of Lighting | Complete Lighting & SKD Housing Solution',
  subTagline: 'From Raw Material SKD to Ready-to-Install Luminaires',
  hocBrandName: 'HOC light',
  hocBrandTagline: 'Finished Lighting Brand',
  hocLogoUrl: '',
  lactoBrandName: 'Lacto Enterprise',
  lactoBrandTagline: 'Complete SKD & Housing (Est. 2016)',
  lactoLogoUrl: '',
  addressLabelHandleWithCareUrl: '',
  addressLabelKeepDryUrl: '',
  addressLabelFragileUrl: '',
  phone: '+91 63567 71469',
  phoneAlt: '+91 98251 00000',
  whatsappNumber: '+91 63567 71469',
  whatsappTemplate: 'Hello!  Lacto Enterprise,\n\nI am interested in your Products \n\nPlease share your Products catelogue.\n\nThank you.',
  email: 'lactoenterprise2016@gmail.com',
  emailAlt: 'info@hoclight.com',
  address: '69, Hirachand Industrial, Near Raktdan Kendra, Udhana Magdalla Road, Udhana, Surat - 395002',
  gstNumber: '24XXXXX0000X1Z5',
  establishedYear: '2016',
  locationCity: 'Surat, Gujarat, India',
  googleMapsUrl: 'https://maps.google.com/?q=69+Hirachand+Industrial+Near+Raktdan+Kendra+Udhana+Magdalla+Road+Udhana+Surat+395002',
  googleMapsLink: 'https://maps.google.com/?q=69+Hirachand+Industrial+Near+Raktdan+Kendra+Udhana+Magdalla+Road+Udhana+Surat+395002',
  businessHours: 'Monday - Saturday: 9:00 AM - 7:30 PM (IST)',
  showBusinessHours: true,
  catalogPdfUrl: '',
  catalogPdfData: '',
  catalogPdfName: 'HOC_Lighting_Brochure.pdf',
  catalogPdfSize: 'Official Catalogue',
  catalogPdfUpdatedAt: '',
  hasCustomPdf: false,
  facebookUrl: 'https://facebook.com',
  instagramUrl: 'https://instagram.com',
  linkedinUrl: 'https://linkedin.com',
  youtubeUrl: 'https://youtube.com',
  logoText: 'HOC Light • Lacto Enterprise',
  footerText: '© 2026 HOC Light & Lacto Enterprise (Est. 2016). All Rights Reserved. Surat, Gujarat, India.',

  // Header Defaults
  headerShowTopBar: true,
  headerShowTopBarText1: true,
  headerTopBarText1: 'Lacto Enterprise (Est. 2016) • SKD & Housing Division',
  headerShowTopBarText2: true,
  headerTopBarText2: 'HOC light • Ready-to-Use Finished Luminaires',
  headerShowTopBarLocation: true,
  headerTopBarLocation: 'Surat, Gujarat',
  headerShowTopBarPhone: true,
  headerTopBarPhone: '+91 63567 71469',
  headerShowTopBarEmail: true,
  headerTopBarEmail: 'lactoenterprise2016@gmail.com',
  headerShowTopBarBrochure: true,
  headerBrochureBtnText: 'PDF Catalogue',
  headerShowBrochureSize: true,

  headerShowHocLogo: true,
  headerShowHocTagline: true,
  headerShowLactoLogo: true,
  headerShowLactoTagline: true,
  headerShowSearch: true,
  headerSearchPlaceholder: 'Search model (e.g. 205C, Flamingo, Curvv, Driver)...',

  headerShowNavHome: true,
  headerNavHomeLabel: 'Home',
  headerShowNavProducts: true,
  headerNavProductsLabel: 'All Products',
  headerShowNavCategories: true,
  headerNavCategoriesLabel: 'Categories',
  headerShowNavAbout: true,
  headerNavAboutLabel: 'About Us',
  headerShowNavContact: true,
  headerNavContactLabel: 'Contact',

  headerShowWhatsApp: true,
  headerWhatsAppText: 'WhatsApp Enquiry',
  headerWhatsAppMobileText: 'WhatsApp',

  headerShowMobileCategories: true,
  headerShowMobileContact: true,
  headerMobilePhoneText: '+91 63567 71469',
  headerMobileEmailText: 'lactoenterprise2016@gmail.com',
  headerMobileAddressText: '69, Hirachand Industrial, Udhana, Surat - 395002',

  // Hero Section
  heroTitle: 'Architectural & Commercial',
  heroHighlightText: 'Lighting Solutions',
  heroDescription: 'Complete range of architectural LED downlights, COB spotlights, surface cylinders, and SKD manufacturing solutions.',
  heroExploreBtnText: 'Explore All Products',
  heroSkdSolutionText: 'Complete and SKD solution OEM available',
  heroSkdPoint1: 'Complete SKD and housing available',
  heroSkdPoint2: 'OEM available',

  // Dual Brand Section
  dualBrandBadge: 'Two Specialized Brands • Complete Lighting Solutions',
  dualBrandTitle: 'From SKD Components to Finished Luminaires',
  dualBrandDescription: 'Headquartered in Surat, Gujarat with over 8 years of manufacturing pedigree (Est. 2016). Serving OEMs, project architects, and regional lighting businesses.',

  // HOC Division Card
  hocDivisionTitle: 'HOC light: Ready-to-Use Architectural Luminaires',
  hocDivisionDescription: 'Fully assembled luminaire solutions for commercial spaces, luxury residences, hospitality, and showrooms. Engineered for superior glare control and longevity.',
  hocDivisionPoint1: 'Complete Catalogue Models ready for rapid project dispatch',
  hocDivisionPoint2: 'High-efficacy 130 lm/W luminous output standard',
  hocDivisionPoint3: '4KV surge protection with premium driver compatibility',

  // Lacto Division Card
  lactoDivisionTitle: 'Lacto Enterprise: SKD & Housing Solution',
  lactoDivisionDescription: 'Supplying lighting assemblers and OEM manufacturers with high-grade aluminium die-cast housings, thermal heat sinks, bezels, and component kits.',
  lactoDivisionPoint1: 'Heavy-duty aluminium die-cast body kits',
  lactoDivisionPoint2: 'Black, White, Gold, Copper & custom reflector trims',
  lactoDivisionPoint3: 'Bulk SKD consignments with direct Surat factory dispatch',

  // Why Choose Us / Advantage Section (Screenshots 1, 2, 3)
  advantageBadge: 'WHY CHOOSE OUR LIGHTING',
  advantageTitle: 'Quality Manufacturing & SKD Solutions',
  advantageDescription: 'We supply both finished luminaires and Semi-Knocked-Down (SKD) component kits for regional lighting manufacturers, OEM partners, and turnkey contractors.',

  // Advantage Cards
  feat1Title: 'Aluminium Die-Casting Quality',
  feat1Desc: 'Heavy-duty aluminium die-casting body designed for maximum heat dissipation, long LED lifespan, and structural durability.',

  feat2Title: 'Driver Flexibility & 4KV Surge',
  feat2Desc: 'Compatible with standard HPF/LPF drivers and top brands (Philips, Fulham, BAG). High voltage and 4KV surge protection.',

  feat3Title: 'Architectural Reflectors & Finishes',
  feat3Desc: 'Multiple reflector options: Gun Black, Copper, Gold, Matt Black, and Matt White for modern ceiling aesthetics and glare-free comfort.',

  // Quick B2B Banner (Screenshot 4)
  bannerTitle: 'Looking for OEM, SKD or Project Pricing?',
  bannerSubtitle: 'Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes.',

  // Value highlight badges (Screenshot 4 & Footer top bar)
  highlight1Title: 'OEM & SKD Manufacturing',
  highlight1Desc: 'Custom driver configurations & semi-knocked-down components.',
  highlight2Title: '130 Lumens/Watt Standard',
  highlight2Desc: 'High efficiency architectural chips with up to 4KV surge protection.',
  highlight3Title: 'Instant WhatsApp Quotations',
  highlight3Desc: 'Direct pricing & spec sheets for architects, contractors and OEMs.',

  // Homepage Section Visibility & Content Defaults
  homeShowHero: true,
  homeShowHeroTagline: true,
  homeShowHeroExploreBtn: true,
  homeShowHeroSkdOem: true,

  // Homepage Layout Version for Safe One-Time Clean Migration
  homepageLayoutVersion: 2,

  // New Amazon / Flipkart Style Top Highlight Product Slider Carousel
  homeShowHeroCarousel: true,
  homeShowHeroThumbnails: false,
  homeCarouselAutoPlay: true,
  homeCarouselInterval: 4500,
  homeCarouselBadge: 'Trending & High-Demand Models',
  homeCarouselTitle: 'Top Featured Architectural Luminaires & SKD Units',
  
  homeShowDualBrand: false,
  homeShowHocCard: false,
  homeShowLactoCard: false,

  homeShowCategories: false,
  homeCategoriesBadge: 'Explore By Category',
  homeCategoriesTitle: 'Complete Architectural Product Range',

  homeShowFeaturedProducts: true,
  homeFeaturedBadge: 'Engineered for Excellence',
  homeFeaturedTitle: 'Featured Luminaire Models',

  homeShowAdvantage: false,

  homeShowB2BBanner: false,
  bannerWhatsappBtnText: 'WhatsApp Us',
  bannerShowWhatsappBtn: true,
  bannerCallBtnText: 'Call Sales Desk',
  bannerShowCallBtn: true,
  bannerExtraNote: '',

  // Why Customer Choose Lacto Enterprise Section Defaults (Unchecked/Hidden by default per user request, can be enabled in admin)
  showWhyChooseSection: false,
  whyChooseBadge: 'B2B Reliability & Infrastructure',
  whyChooseTitle: 'Why customers choose',
  whyChooseHighlight: 'LACTO ENTERPRISE?',
  whyChooseDescription: 'Built on trust, scale, and long-term support. Supplying architectural grade LED luminaires and SKD housing solutions across India since 2016.',
  whyChooseFeatures: [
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
  ],

  // Customer Transport Arrangement & Sales Desk Strip Defaults (Default hidden per minimal homepage policy)
  showTransportCallout: false,
  transportCalloutText: 'Need custom transport arrangement or special SKD lot pricing?',
  transportCalloutExtraText: 'Dispatched safely via your preferred transport carrier across India.',
  transportCalloutBtnText: 'Contact Sales Desk',

  // Advantage Cards Defaults
  advantageCards: [
    {
      id: 'adv-1',
      title: 'Aluminium Die-Casting Quality',
      description: 'Heavy-duty aluminium die-casting body designed for maximum heat dissipation, long LED lifespan, and structural durability.',
      icon: 'factory',
      visible: true
    },
    {
      id: 'adv-2',
      title: 'Driver Flexibility & 4KV Surge',
      description: 'Compatible with standard HPF/LPF drivers and top brands (Philips, Fulham, BAG). High voltage and 4KV surge protection.',
      icon: 'cpu',
      visible: true
    },
    {
      id: 'adv-3',
      title: 'Architectural Reflectors & Finishes',
      description: 'Multiple reflector options: Gun Black, Copper, Gold, Matt Black, and Matt White for modern ceiling aesthetics and glare-free comfort.',
      icon: 'sparkles',
      visible: true
    }
  ],

  // 3-Bar Strip Value Highlights (OEM SKD, 130 Lumens/Watt, WhatsApp Quotations - unchecked/hidden by default per user request)
  footerShowValueHighlights: false,
  valueHighlightItems: [
    {
      id: 'vh-1',
      title: 'OEM & SKD Manufacturing',
      description: 'Custom driver configurations & semi-knocked-down components.',
      icon: 'zap',
      visible: true
    },
    {
      id: 'vh-2',
      title: '130 Lumens/Watt Standard',
      description: 'High efficiency architectural chips with up to 4KV surge protection.',
      icon: 'shield',
      visible: true
    },
    {
      id: 'vh-3',
      title: 'Instant WhatsApp Quotations',
      description: 'Direct pricing & spec sheets for architects, contractors and OEMs.',
      icon: 'message',
      visible: true
    }
  ],

  // Footer & Bottom Section Customization Defaults
  footerShowCompanyProfile: true,
  footerShowLogos: true,
  footerShowTagline: true,
  footerShowAboutText: true,
  footerCustomAboutText: '',
  footerShowWhatsAppBtn: true,
  footerWhatsAppBtnText: 'WhatsApp Direct Inquiry',

  footerShowCategories: true,
  footerCategoriesTitle: 'Product Categories',
  footerCategoriesCount: 7,

  footerShowNavigation: true,
  footerNavTitle: 'Navigation',
  footerNavShowHome: true,
  footerNavShowProducts: true,
  footerNavShowBrochure: true,
  footerNavShowCategories: true,
  footerNavShowAbout: true,
  footerNavShowContact: true,
  footerNavShowPrivacy: true,
  footerNavShowTerms: true,
  footerCustomLinks: [],

  footerShowContactCol: true,
  footerContactTitle: 'Surat Works & Office',
  footerShowAddress: true,
  footerShowGoogleMaps: true,
  footerShowPhone: true,
  footerShowWhatsApp: true,
  footerShowEmail: true,
  footerShowBusinessHours: true,
  footerCustomContactNotes: '',

  footerShowCopyright: true,
  footerCustomCopyright: '',
  footerShowAdminBtn: true,

  // Mobile App (PWA) Defaults
  pwaAppName: 'HOC Light • Lacto Enterprise',
  pwaAppShortName: 'HOC Light',
  pwaAppIconUrl: '/icons/icon-512.png',
  hasCustomPwaIcon: false,
  pwaIconUpdatedAt: '',
  pwaThemeColor: '#0f172a',
  pwaBgColor: '#ffffff'
};
