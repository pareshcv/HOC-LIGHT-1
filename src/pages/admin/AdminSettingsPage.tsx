import React, { useState, useEffect } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { DynamicBrandLogo } from '../../components/logos/DynamicBrandLogo';
import { SectionCustomizationManager } from '../../components/admin/SectionCustomizationManager';
import { OrderItemSuggestionsManager } from '../../components/admin/OrderItemSuggestionsManager';
import { safeSettingsValue } from '../../utils/safeSettingsValue';
import { ThemeController } from './ThemeController';
import { 
  Save, 
  Key, 
  ShieldCheck, 
  CheckCircle2, 
  Building2, 
  Image as ImageIcon, 
  Upload, 
  RefreshCw, 
  Phone, 
  Mail, 
  MapPin, 
  Sparkles,
  FileText,
  HelpCircle,
  Eye,
  Layout,
  MessageSquare,
  Zap,
  Cpu,
  Factory,
  Trash2,
  Download,
  Sliders,
  Navigation,
  EyeOff,
  Search,
  Clock,
  Check,
  Smartphone
} from 'lucide-react';

export const AdminSettingsPage: React.FC = () => {
  const { settings, updateSettings, updateAdminPassword } = useCatalogue();
  const getPwaIconStatus = (value: typeof settings): 'active' | 'needs-reupload' | 'default' => {
    const iconUrls = [value.pwaAppIcon192Url, value.pwaAppIconUrl, value.pwaAppMaskableIconUrl, value.pwaAppleTouchIconUrl];
    const allIconsArePersistent = iconUrls.every(url => typeof url === 'string' && (url.startsWith('/uploads/') || /^https?:\/\//i.test(url)));
    if (value.hasCustomPwaIcon && allIconsArePersistent) return 'active';
    return value.hasCustomPwaIcon ? 'needs-reupload' : 'default';
  };
  const [pwaIconStatus, setPwaIconStatus] = useState<'active' | 'needs-reupload' | 'default'>(() => getPwaIconStatus(settings));

  // Branding & Logos
  const [hocLogoUrl, setHocLogoUrl] = useState(settings.hocLogoUrl || '');
  const [lactoLogoUrl, setLactoLogoUrl] = useState(settings.lactoLogoUrl || '');
  const [addressLabelHandleWithCareUrl, setAddressLabelHandleWithCareUrl] = useState(settings.addressLabelHandleWithCareUrl || '');
  const [addressLabelKeepDryUrl, setAddressLabelKeepDryUrl] = useState(settings.addressLabelKeepDryUrl || '');
  const [addressLabelFragileUrl, setAddressLabelFragileUrl] = useState(settings.addressLabelFragileUrl || '');
  const [companyName, setCompanyName] = useState(settings.companyName || '');
  const [tagline, setTagline] = useState(settings.tagline || '');
  const [subTagline, setSubTagline] = useState(settings.subTagline || '');

  // Division Brand Details
  const [hocBrandName, setHocBrandName] = useState(settings.hocBrandName || 'HOC light');
  const [hocBrandTagline, setHocBrandTagline] = useState(settings.hocBrandTagline || 'Finished Lights Division');
  const [lactoBrandName, setLactoBrandName] = useState(settings.lactoBrandName || 'Lacto Enterprise');
  const [lactoBrandTagline, setLactoBrandTagline] = useState(settings.lactoBrandTagline || 'SKD & Housing (Est. 2016)');

  // Contact & Location
  const [phone, setPhone] = useState(settings.phone || '');
  const [phoneAlt, setPhoneAlt] = useState(settings.phoneAlt || '');
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber || '');
  const [adminMobile, setAdminMobile] = useState(settings.adminMobile || settings.whatsappNumber || '+91 97274 77761');
  const [email, setEmail] = useState(settings.email || '');
  const [emailAlt, setEmailAlt] = useState(settings.emailAlt || '');
  const [address, setAddress] = useState(settings.address || '');
  const [locationCity, setLocationCity] = useState(settings.locationCity || 'Surat, Gujarat');
  const [googleMapsLink, setGoogleMapsLink] = useState(settings.googleMapsUrl || settings.googleMapsLink || '');

  // Business Working Hours & Timing
  const [showBusinessHours, setShowBusinessHours] = useState(settings.showBusinessHours !== false);
  const [businessHours, setBusinessHours] = useState(settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM (IST)');

  // Homepage Section & Item Visibility Controls
  const [homeShowHero, setHomeShowHero] = useState(settings.homeShowHero !== false);
  const [homeShowHeroThumbnails, setHomeShowHeroThumbnails] = useState(settings.homeShowHeroThumbnails === true);
  const [homeShowHeroTagline, setHomeShowHeroTagline] = useState(settings.homeShowHeroTagline !== false);
  const [homeShowHeroExploreBtn, setHomeShowHeroExploreBtn] = useState(settings.homeShowHeroExploreBtn !== false);
  const [homeShowHeroSkdOem, setHomeShowHeroSkdOem] = useState(settings.homeShowHeroSkdOem !== false);

  const [homeShowDualBrand, setHomeShowDualBrand] = useState(Boolean(settings.homeShowDualBrand));
  const [homeShowHocCard, setHomeShowHocCard] = useState(Boolean(settings.homeShowHocCard));
  const [homeShowLactoCard, setHomeShowLactoCard] = useState(Boolean(settings.homeShowLactoCard));

  const [homeShowCategories, setHomeShowCategories] = useState(Boolean(settings.homeShowCategories));
  const [homeCategoriesBadge, setHomeCategoriesBadge] = useState(settings.homeCategoriesBadge || 'PRODUCT CATEGORIES');
  const [homeCategoriesTitle, setHomeCategoriesTitle] = useState(settings.homeCategoriesTitle || 'Browse by Lighting Category');

  const [homeShowFeaturedProducts, setHomeShowFeaturedProducts] = useState(settings.homeShowFeaturedProducts !== false);
  const [homeFeaturedBadge, setHomeFeaturedBadge] = useState(settings.homeFeaturedBadge || 'FEATURED MODELS');
  const [homeFeaturedTitle, setHomeFeaturedTitle] = useState(settings.homeFeaturedTitle || 'Architectural Highlights & Best Sellers');

  const [homeShowAdvantage, setHomeShowAdvantage] = useState(Boolean(settings.homeShowAdvantage));
  const [homeShowB2BBanner, setHomeShowB2BBanner] = useState(Boolean(settings.homeShowB2BBanner));
  const [bannerWhatsappBtnText, setBannerWhatsappBtnText] = useState(settings.bannerWhatsappBtnText || 'Inquire on WhatsApp');
  const [bannerCallBtnText, setBannerCallBtnText] = useState(settings.bannerCallBtnText || 'Call Sales Desk');

  // Business & Catalog details
  const [gstNumber, setGstNumber] = useState(settings.gstNumber || '');
  const [establishedYear, setEstablishedYear] = useState(settings.establishedYear || '2016');
  const [catalogPdfName, setCatalogPdfName] = useState(settings.catalogPdfName || 'HOC_Lighting_Brochure.pdf');
  const [catalogPdfSize, setCatalogPdfSize] = useState(settings.catalogPdfSize || 'Official Catalogue');
  const [catalogPdfUpdatedAt, setCatalogPdfUpdatedAt] = useState(settings.catalogPdfUpdatedAt || '');
  const [hasCustomPdf, setHasCustomPdf] = useState(settings.hasCustomPdf || false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [whatsappTemplate, setWhatsappTemplate] = useState(settings.whatsappTemplate || '');

  // Customizable Homepage Text Content State
  // Hero section
  const [heroTitle, setHeroTitle] = useState(settings.heroTitle || 'Architectural & Commercial');
  const [heroHighlightText, setHeroHighlightText] = useState(settings.heroHighlightText || 'Lighting Solutions');
  const [heroDescription, setHeroDescription] = useState(settings.heroDescription || 'Complete range of architectural LED downlights, COB spotlights, surface cylinders, and SKD manufacturing solutions.');
  const [heroExploreBtnText, setHeroExploreBtnText] = useState(settings.heroExploreBtnText || 'Explore All Products');
  const [heroSkdSolutionText, setHeroSkdSolutionText] = useState(settings.heroSkdSolutionText || 'Complete and SKD solution OEM available');
  const [heroSkdPoint1, setHeroSkdPoint1] = useState(settings.heroSkdPoint1 || 'Complete SKD and housing available');
  const [heroSkdPoint2, setHeroSkdPoint2] = useState(settings.heroSkdPoint2 || 'OEM available');

  // Dual brand section intro
  const [dualBrandBadge, setDualBrandBadge] = useState(settings.dualBrandBadge || 'Two Specialized Brands • Complete Lighting Solutions');
  const [dualBrandTitle, setDualBrandTitle] = useState(settings.dualBrandTitle || 'From SKD Components to Finished Luminaires');
  const [dualBrandDescription, setDualBrandDescription] = useState(settings.dualBrandDescription || 'Headquartered in Surat, Gujarat with over 8 years of manufacturing pedigree (Est. 2016). Serving OEMs, project architects, and regional lighting businesses.');

  // HOC division card
  const [hocDivisionTitle, setHocDivisionTitle] = useState(settings.hocDivisionTitle || 'HOC light: Ready-to-Use Architectural Luminaires');
  const [hocDivisionDescription, setHocDivisionDescription] = useState(settings.hocDivisionDescription || 'Fully assembled luminaire solutions for commercial spaces, luxury residences, hospitality, and showrooms. Engineered for superior glare control and longevity.');
  const [hocDivisionPoint1, setHocDivisionPoint1] = useState(settings.hocDivisionPoint1 || 'Complete Catalogue Models ready for rapid project dispatch');
  const [hocDivisionPoint2, setHocDivisionPoint2] = useState(settings.hocDivisionPoint2 || 'High-efficacy 130 lm/W luminous output standard');
  const [hocDivisionPoint3, setHocDivisionPoint3] = useState(settings.hocDivisionPoint3 || '4KV surge protection with premium driver compatibility');

  // Lacto division card
  const [lactoDivisionTitle, setLactoDivisionTitle] = useState(settings.lactoDivisionTitle || 'Lacto Enterprise: SKD & Housing Solution');
  const [lactoDivisionDescription, setLactoDivisionDescription] = useState(settings.lactoDivisionDescription || 'Supplying lighting assemblers and OEM manufacturers with high-grade aluminium die-cast housings, thermal heat sinks, bezels, and component kits.');
  const [lactoDivisionPoint1, setLactoDivisionPoint1] = useState(settings.lactoDivisionPoint1 || 'Heavy-duty aluminium die-cast body kits');
  const [lactoDivisionPoint2, setLactoDivisionPoint2] = useState(settings.lactoDivisionPoint2 || 'Black, White, Gold, Copper & custom reflector trims');
  const [lactoDivisionPoint3, setLactoDivisionPoint3] = useState(settings.lactoDivisionPoint3 || 'Bulk SKD consignments with direct Surat factory dispatch');

  // Why Choose Us / Advantage section (Screenshots 1, 2, 3)
  const [advantageBadge, setAdvantageBadge] = useState(settings.advantageBadge || 'WHY CHOOSE OUR LIGHTING');
  const [advantageTitle, setAdvantageTitle] = useState(settings.advantageTitle || 'Quality Manufacturing & SKD Solutions');
  const [advantageDescription, setAdvantageDescription] = useState(settings.advantageDescription || 'We supply both finished luminaires and Semi-Knocked-Down (SKD) component kits for regional lighting manufacturers, OEM partners, and turnkey contractors.');

  // Advantage Feature Card 1
  const [feat1Title, setFeat1Title] = useState(settings.feat1Title || 'Aluminium Die-Casting Quality');
  const [feat1Desc, setFeat1Desc] = useState(settings.feat1Desc || 'Heavy-duty aluminium die-casting body designed for maximum heat dissipation, long LED lifespan, and structural durability.');

  // Advantage Feature Card 2
  const [feat2Title, setFeat2Title] = useState(settings.feat2Title || 'Driver Flexibility & 4KV Surge');
  const [feat2Desc, setFeat2Desc] = useState(settings.feat2Desc || 'Compatible with standard HPF/LPF drivers and top brands (Philips, Fulham, BAG). High voltage and 4KV surge protection.');

  // Advantage Feature Card 3
  const [feat3Title, setFeat3Title] = useState(settings.feat3Title || 'Architectural Reflectors & Finishes');
  const [feat3Desc, setFeat3Desc] = useState(settings.feat3Desc || 'Multiple reflector options: Gun Black, Copper, Gold, Matt Black, and Matt White for modern ceiling aesthetics and glare-free comfort.');

  // Quick B2B Banner (Screenshot 4)
  const [bannerTitle, setBannerTitle] = useState(settings.bannerTitle || 'Looking for OEM, SKD or Project Pricing?');
  const [bannerSubtitle, setBannerSubtitle] = useState(settings.bannerSubtitle || 'Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes.');

  // Value highlight badges (Screenshot 4 & Footer top bar)
  const [highlight1Title, setHighlight1Title] = useState(settings.highlight1Title || 'OEM & SKD Manufacturing');
  const [highlight1Desc, setHighlight1Desc] = useState(settings.highlight1Desc || 'Custom driver configurations & semi-knocked-down components.');
  const [highlight2Title, setHighlight2Title] = useState(settings.highlight2Title || '130 Lumens/Watt Standard');
  const [highlight2Desc, setHighlight2Desc] = useState(settings.highlight2Desc || 'High efficiency architectural chips with up to 4KV surge protection.');
  const [highlight3Title, setHighlight3Title] = useState(settings.highlight3Title || 'Instant WhatsApp Quotations');
  const [highlight3Desc, setHighlight3Desc] = useState(settings.highlight3Desc || 'Direct pricing & spec sheets for architects, contractors and OEMs.');

  // Header Customization & Visibility Rights
  const [headerShowTopBar, setHeaderShowTopBar] = useState(settings.headerShowTopBar !== false);
  const [headerShowTopBarText1, setHeaderShowTopBarText1] = useState(settings.headerShowTopBarText1 !== false);
  const [headerTopBarText1, setHeaderTopBarText1] = useState(settings.headerTopBarText1 || 'Lacto Enterprise (Est. 2016) • SKD & Housing Division');
  const [headerShowTopBarText2, setHeaderShowTopBarText2] = useState(settings.headerShowTopBarText2 !== false);
  const [headerTopBarText2, setHeaderTopBarText2] = useState(settings.headerTopBarText2 || 'HOC light • Ready-to-Use Finished Luminaires');
  const [headerShowTopBarLocation, setHeaderShowTopBarLocation] = useState(settings.headerShowTopBarLocation !== false);
  const [headerTopBarLocation, setHeaderTopBarLocation] = useState(settings.headerTopBarLocation || 'Surat, Gujarat');
  const [headerShowTopBarPhone, setHeaderShowTopBarPhone] = useState(settings.headerShowTopBarPhone !== false);
  const [headerTopBarPhone, setHeaderTopBarPhone] = useState(settings.headerTopBarPhone || settings.phone || '+91 63567 71469');
  const [headerShowTopBarEmail, setHeaderShowTopBarEmail] = useState(settings.headerShowTopBarEmail !== false);
  const [headerTopBarEmail, setHeaderTopBarEmail] = useState(settings.headerTopBarEmail || settings.email || 'lactoenterprise2016@gmail.com');
  const [headerShowTopBarBrochure, setHeaderShowTopBarBrochure] = useState(settings.headerShowTopBarBrochure !== false);
  const [headerBrochureBtnText, setHeaderBrochureBtnText] = useState(settings.headerBrochureBtnText || 'PDF Catalogue');
  const [headerShowBrochureSize, setHeaderShowBrochureSize] = useState(settings.headerShowBrochureSize !== false);

  const [headerShowHocLogo, setHeaderShowHocLogo] = useState(settings.headerShowHocLogo !== false);
  const [headerShowHocTagline, setHeaderShowHocTagline] = useState(settings.headerShowHocTagline !== false);
  const [headerShowLactoLogo, setHeaderShowLactoLogo] = useState(settings.headerShowLactoLogo !== false);
  const [headerShowLactoTagline, setHeaderShowLactoTagline] = useState(settings.headerShowLactoTagline !== false);
  const [headerShowSearch, setHeaderShowSearch] = useState(settings.headerShowSearch !== false);
  const [headerSearchPlaceholder, setHeaderSearchPlaceholder] = useState(settings.headerSearchPlaceholder || 'Search model (e.g. 205C, Flamingo, Curvv, Driver)...');

  const [headerShowNavHome, setHeaderShowNavHome] = useState(settings.headerShowNavHome !== false);
  const [headerNavHomeLabel, setHeaderNavHomeLabel] = useState(settings.headerNavHomeLabel || 'Home');
  const [headerShowNavProducts, setHeaderShowNavProducts] = useState(settings.headerShowNavProducts !== false);
  const [headerNavProductsLabel, setHeaderNavProductsLabel] = useState(settings.headerNavProductsLabel || 'All Products');
  const [headerShowNavCategories, setHeaderShowNavCategories] = useState(settings.headerShowNavCategories !== false);
  const [headerNavCategoriesLabel, setHeaderNavCategoriesLabel] = useState(settings.headerNavCategoriesLabel || 'Categories');
  const [headerShowNavAbout, setHeaderShowNavAbout] = useState(settings.headerShowNavAbout !== false);
  const [headerNavAboutLabel, setHeaderNavAboutLabel] = useState(settings.headerNavAboutLabel || 'About Us');
  const [headerShowNavContact, setHeaderShowNavContact] = useState(settings.headerShowNavContact !== false);
  const [headerNavContactLabel, setHeaderNavContactLabel] = useState(settings.headerNavContactLabel || 'Contact');

  const [headerShowWhatsApp, setHeaderShowWhatsApp] = useState(settings.headerShowWhatsApp !== false);
  const [headerWhatsAppText, setHeaderWhatsAppText] = useState(settings.headerWhatsAppText || 'WhatsApp Enquiry');
  const [headerWhatsAppMobileText, setHeaderWhatsAppMobileText] = useState(settings.headerWhatsAppMobileText || 'WhatsApp');

  const [headerShowMobileCategories, setHeaderShowMobileCategories] = useState(settings.headerShowMobileCategories !== false);
  const [headerShowMobileContact, setHeaderShowMobileContact] = useState(settings.headerShowMobileContact !== false);
  const [headerMobilePhoneText, setHeaderMobilePhoneText] = useState(settings.headerMobilePhoneText || '+91 63567 71469');
  const [headerMobileEmailText, setHeaderMobileEmailText] = useState(settings.headerMobileEmailText || 'lactoenterprise2016@gmail.com');
  const [headerMobileAddressText, setHeaderMobileAddressText] = useState(settings.headerMobileAddressText || '69, Hirachand Industrial, Udhana, Surat - 395002');

  // Mobile App (PWA) & Custom Icon State
  const [pwaAppName, setPwaAppName] = useState(settings.pwaAppName || 'HOC Light • Lacto Enterprise');
  const [pwaAppShortName, setPwaAppShortName] = useState(settings.pwaAppShortName || 'HOC Light');
  const [pwaIconPreview, setPwaIconPreview] = useState(settings.pwaAppIconUrl || '/icons/icon-512.png');
  const [pwaIconBase64, setPwaIconBase64] = useState<string>('');
  const [isGeneratingPwa, setIsGeneratingPwa] = useState(false);
  const [pwaSuccessMsg, setPwaSuccessMsg] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passMessage, setPassMessage] = useState({ text: '', isError: false });
  const [toast, setToast] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Sync state when settings change from outside or on load
  useEffect(() => {
    setHocLogoUrl(settings.hocLogoUrl || '');
    setLactoLogoUrl(settings.lactoLogoUrl || '');
    setAddressLabelHandleWithCareUrl(settings.addressLabelHandleWithCareUrl || '');
    setAddressLabelKeepDryUrl(settings.addressLabelKeepDryUrl || '');
    setAddressLabelFragileUrl(settings.addressLabelFragileUrl || '');
    setCompanyName(settings.companyName || '');
    setTagline(settings.tagline || '');
    if (settings.pwaAppName) setPwaAppName(settings.pwaAppName);
    if (settings.pwaAppShortName) setPwaAppShortName(settings.pwaAppShortName);
    if (settings.pwaAppIconUrl) setPwaIconPreview(settings.pwaAppIconUrl);
    setPwaIconStatus(getPwaIconStatus(settings));
    setSubTagline(settings.subTagline || '');
    setHocBrandName(settings.hocBrandName || 'HOC light');
    setHocBrandTagline(settings.hocBrandTagline || 'Finished Lights Division');
    setLactoBrandName(settings.lactoBrandName || 'Lacto Enterprise');
    setLactoBrandTagline(settings.lactoBrandTagline || 'SKD & Housing (Est. 2016)');
    setPhone(settings.phone || '');
    setPhoneAlt(settings.phoneAlt || '');
    setWhatsappNumber(settings.whatsappNumber || '');
    setEmail(settings.email || '');
    setEmailAlt(settings.emailAlt || '');
    setAddress(settings.address || '');
    setLocationCity(settings.locationCity || 'Surat, Gujarat');
    setGoogleMapsLink(settings.googleMapsUrl || settings.googleMapsLink || '');
    setGstNumber(settings.gstNumber || '');
    setEstablishedYear(settings.establishedYear || '2016');
    setCatalogPdfName(settings.catalogPdfName || 'HOC_Lighting_Brochure.pdf');
    setCatalogPdfSize(settings.catalogPdfSize || 'Official Catalogue');
    setCatalogPdfUpdatedAt(settings.catalogPdfUpdatedAt || '');
    setHasCustomPdf(!!settings.hasCustomPdf);
    setWhatsappTemplate(settings.whatsappTemplate || '');

    // Check server for real brochure status
    fetch('/api/brochure/status')
      .then(res => res.json())
      .then(data => {
        if (data.fileName) setCatalogPdfName(data.fileName);
        if (data.fileSize) setCatalogPdfSize(data.fileSize);
        if (data.updatedAt) setCatalogPdfUpdatedAt(data.updatedAt);
        if (typeof data.hasCustomPdf === 'boolean') setHasCustomPdf(data.hasCustomPdf);
      })
      .catch(() => {
        // use settings fallback
      });

    // Sync homepage text content
    setHeroTitle(settings.heroTitle || 'Architectural & Commercial');
    setHeroHighlightText(settings.heroHighlightText || 'Lighting Solutions');
    setHeroDescription(settings.heroDescription || 'Complete range of architectural LED downlights, COB spotlights, surface cylinders, and SKD manufacturing solutions.');
    setHeroExploreBtnText(settings.heroExploreBtnText || 'Explore All Products');
    setHeroSkdSolutionText(settings.heroSkdSolutionText || 'Complete and SKD solution OEM available');
    setHeroSkdPoint1(settings.heroSkdPoint1 || 'Complete SKD and housing available');
    setHeroSkdPoint2(settings.heroSkdPoint2 || 'OEM available');

    setDualBrandBadge(settings.dualBrandBadge || 'Two Specialized Brands • Complete Lighting Solutions');
    setDualBrandTitle(settings.dualBrandTitle || 'From SKD Components to Finished Luminaires');
    setDualBrandDescription(settings.dualBrandDescription || 'Headquartered in Surat, Gujarat with over 8 years of manufacturing pedigree (Est. 2016). Serving OEMs, project architects, and regional lighting businesses.');

    setHocDivisionTitle(settings.hocDivisionTitle || 'HOC light: Ready-to-Use Architectural Luminaires');
    setHocDivisionDescription(settings.hocDivisionDescription || 'Fully assembled luminaire solutions for commercial spaces, luxury residences, hospitality, and showrooms. Engineered for superior glare control and longevity.');
    setHocDivisionPoint1(settings.hocDivisionPoint1 || 'Complete Catalogue Models ready for rapid project dispatch');
    setHocDivisionPoint2(settings.hocDivisionPoint2 || 'High-efficacy 130 lm/W luminous output standard');
    setHocDivisionPoint3(settings.hocDivisionPoint3 || '4KV surge protection with premium driver compatibility');

    setLactoDivisionTitle(settings.lactoDivisionTitle || 'Lacto Enterprise: SKD & Housing Solution');
    setLactoDivisionDescription(settings.lactoDivisionDescription || 'Supplying lighting assemblers and OEM manufacturers with high-grade aluminium die-cast housings, thermal heat sinks, bezels, and component kits.');
    setLactoDivisionPoint1(settings.lactoDivisionPoint1 || 'Heavy-duty aluminium die-cast body kits');
    setLactoDivisionPoint2(settings.lactoDivisionPoint2 || 'Black, White, Gold, Copper & custom reflector trims');
    setLactoDivisionPoint3(settings.lactoDivisionPoint3 || 'Bulk SKD consignments with direct Surat factory dispatch');

    setAdvantageBadge(settings.advantageBadge || 'WHY CHOOSE OUR LIGHTING');
    setAdvantageTitle(settings.advantageTitle || 'Quality Manufacturing & SKD Solutions');
    setAdvantageDescription(settings.advantageDescription || 'We supply both finished luminaires and Semi-Knocked-Down (SKD) component kits for regional lighting manufacturers, OEM partners, and turnkey contractors.');

    setFeat1Title(settings.feat1Title || 'Aluminium Die-Casting Quality');
    setFeat1Desc(settings.feat1Desc || 'Heavy-duty aluminium die-casting body designed for maximum heat dissipation, long LED lifespan, and structural durability.');

    setFeat2Title(settings.feat2Title || 'Driver Flexibility & 4KV Surge');
    setFeat2Desc(settings.feat2Desc || 'Compatible with standard HPF/LPF drivers and top brands (Philips, Fulham, BAG). High voltage and 4KV surge protection.');

    setFeat3Title(settings.feat3Title || 'Architectural Reflectors & Finishes');
    setFeat3Desc(settings.feat3Desc || 'Multiple reflector options: Gun Black, Copper, Gold, Matt Black, and Matt White for modern ceiling aesthetics and glare-free comfort.');

    setBannerTitle(settings.bannerTitle || 'Looking for OEM, SKD or Project Pricing?');
    setBannerSubtitle(settings.bannerSubtitle || 'Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes.');

    setHighlight1Title(settings.highlight1Title || 'OEM & SKD Manufacturing');
    setHighlight1Desc(settings.highlight1Desc || 'Custom driver configurations & semi-knocked-down components.');
    setHighlight2Title(settings.highlight2Title || '130 Lumens/Watt Standard');
    setHighlight2Desc(settings.highlight2Desc || 'High efficiency architectural chips with up to 4KV surge protection.');
    setHighlight3Title(settings.highlight3Title || 'Instant WhatsApp Quotations');
    setHighlight3Desc(settings.highlight3Desc || 'Direct pricing & spec sheets for architects, contractors and OEMs.');

    // Business Hours & Timings sync
    setShowBusinessHours(settings.showBusinessHours !== false);
    setBusinessHours(settings.businessHours || 'Mon - Sat: 9:00 AM - 7:30 PM (IST)');

    // Homepage Item & Section Visibility synchronization
    setHomeShowHero(settings.homeShowHero !== false);
    setHomeShowHeroThumbnails(settings.homeShowHeroThumbnails === true);
    setHomeShowHeroTagline(settings.homeShowHeroTagline !== false);
    setHomeShowHeroExploreBtn(settings.homeShowHeroExploreBtn !== false);
    setHomeShowHeroSkdOem(settings.homeShowHeroSkdOem !== false);

    setHomeShowDualBrand(Boolean(settings.homeShowDualBrand));
    setHomeShowHocCard(Boolean(settings.homeShowHocCard));
    setHomeShowLactoCard(Boolean(settings.homeShowLactoCard));

    setHomeShowCategories(Boolean(settings.homeShowCategories));
    setHomeCategoriesBadge(settings.homeCategoriesBadge || 'PRODUCT CATEGORIES');
    setHomeCategoriesTitle(settings.homeCategoriesTitle || 'Browse by Lighting Category');

    setHomeShowFeaturedProducts(settings.homeShowFeaturedProducts !== false);
    setHomeFeaturedBadge(settings.homeFeaturedBadge || 'FEATURED MODELS');
    setHomeFeaturedTitle(settings.homeFeaturedTitle || 'Architectural Highlights & Best Sellers');

    setHomeShowAdvantage(Boolean(settings.homeShowAdvantage));
    setHomeShowB2BBanner(Boolean(settings.homeShowB2BBanner));
    setBannerWhatsappBtnText(settings.bannerWhatsappBtnText || 'Inquire on WhatsApp');
    setBannerCallBtnText(settings.bannerCallBtnText || 'Call Sales Desk');

    // Header Customization synchronization
    setHeaderShowTopBar(settings.headerShowTopBar !== false);
    setHeaderShowTopBarText1(settings.headerShowTopBarText1 !== false);
    setHeaderTopBarText1(settings.headerTopBarText1 || 'Lacto Enterprise (Est. 2016) • SKD & Housing Division');
    setHeaderShowTopBarText2(settings.headerShowTopBarText2 !== false);
    setHeaderTopBarText2(settings.headerTopBarText2 || 'HOC light • Ready-to-Use Finished Luminaires');
    setHeaderShowTopBarLocation(settings.headerShowTopBarLocation !== false);
    setHeaderTopBarLocation(settings.headerTopBarLocation || 'Surat, Gujarat');
    setHeaderShowTopBarPhone(settings.headerShowTopBarPhone !== false);
    setHeaderTopBarPhone(settings.headerTopBarPhone || settings.phone || '+91 63567 71469');
    setHeaderShowTopBarEmail(settings.headerShowTopBarEmail !== false);
    setHeaderTopBarEmail(settings.headerTopBarEmail || settings.email || 'lactoenterprise2016@gmail.com');
    setHeaderShowTopBarBrochure(settings.headerShowTopBarBrochure !== false);
    setHeaderBrochureBtnText(settings.headerBrochureBtnText || 'PDF Catalogue');
    setHeaderShowBrochureSize(settings.headerShowBrochureSize !== false);

    setHeaderShowHocLogo(settings.headerShowHocLogo !== false);
    setHeaderShowHocTagline(settings.headerShowHocTagline !== false);
    setHeaderShowLactoLogo(settings.headerShowLactoLogo !== false);
    setHeaderShowLactoTagline(settings.headerShowLactoTagline !== false);
    setHeaderShowSearch(settings.headerShowSearch !== false);
    setHeaderSearchPlaceholder(settings.headerSearchPlaceholder || 'Search model (e.g. 205C, Flamingo, Curvv, Driver)...');

    setHeaderShowNavHome(settings.headerShowNavHome !== false);
    setHeaderNavHomeLabel(settings.headerNavHomeLabel || 'Home');
    setHeaderShowNavProducts(settings.headerShowNavProducts !== false);
    setHeaderNavProductsLabel(settings.headerNavProductsLabel || 'All Products');
    setHeaderShowNavCategories(settings.headerShowNavCategories !== false);
    setHeaderNavCategoriesLabel(settings.headerNavCategoriesLabel || 'Categories');
    setHeaderShowNavAbout(settings.headerShowNavAbout !== false);
    setHeaderNavAboutLabel(settings.headerNavAboutLabel || 'About Us');
    setHeaderShowNavContact(settings.headerShowNavContact !== false);
    setHeaderNavContactLabel(settings.headerNavContactLabel || 'Contact');

    setHeaderShowWhatsApp(settings.headerShowWhatsApp !== false);
    setHeaderWhatsAppText(settings.headerWhatsAppText || 'WhatsApp Enquiry');
    setHeaderWhatsAppMobileText(settings.headerWhatsAppMobileText || 'WhatsApp');

    setHeaderShowMobileCategories(settings.headerShowMobileCategories !== false);
    setHeaderShowMobileContact(settings.headerShowMobileContact !== false);
    setHeaderMobilePhoneText(settings.headerMobilePhoneText || '+91 63567 71469');
    setHeaderMobileEmailText(settings.headerMobileEmailText || 'lactoenterprise2016@gmail.com');
    setHeaderMobileAddressText(settings.headerMobileAddressText || '69, Hirachand Industrial, Udhana, Surat - 395002');
  }, [settings]);

  const triggerToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Helper for PWA app icon file selection
  const handlePwaIconFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      alert('Icon file must be under 8MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        setPwaIconBase64(event.target.result);
        setPwaIconPreview(event.target.result);
        setPwaSuccessMsg('');
      }
    };
    reader.readAsDataURL(file);
  };

  const renderPwaPng = (source: string, size: number, safePadding = 0): Promise<string> => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('This browser could not prepare the app icon.'));

      // Apply the same subtle corner radius to every generated PWA variant
      // (Android, iOS and desktop). Keep corners transparent outside the shape.
      const radius = Math.round(size * 0.20);
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(size - radius, 0);
      context.quadraticCurveTo(size, 0, size, radius);
      context.lineTo(size, size - radius);
      context.quadraticCurveTo(size, size, size - radius, size);
      context.lineTo(radius, size);
      context.quadraticCurveTo(0, size, 0, size - radius);
      context.lineTo(0, radius);
      context.quadraticCurveTo(0, 0, radius, 0);
      context.closePath();
      context.save();
      context.clip();
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size, size);
      const availableSize = size * (1 - safePadding * 2);
      const scale = Math.min(availableSize / image.naturalWidth, availableSize / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      context.restore();
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('The selected image could not be read.'));
    image.src = source;
  });

  // Helper to trigger backend PWA icon generation and manifest update
  const handleApplyPwaIcon = async (resetToDefault: boolean = false) => {
    if (resetToDefault) {
      const confirmReset = window.confirm('Are you sure you want to reset the app icon back to the official HOC Light logo?');
      if (!confirmReset) return;
    }
    setIsGeneratingPwa(true);
    setPwaSuccessMsg('');
    try {
      if (!resetToDefault && !pwaIconBase64) {
        throw new Error('Select a custom app icon first.');
      }
      const iconSet = resetToDefault ? {} : {
        icon192Base64: await renderPwaPng(pwaIconBase64, 192),
        icon512Base64: await renderPwaPng(pwaIconBase64, 512),
        // Keep 30% of the previous 18% safe-area padding (5.4% per edge).
        maskableBase64: await renderPwaPng(pwaIconBase64, 512, 0.18 * 0.3),
        appleTouchBase64: await renderPwaPng(pwaIconBase64, 180)
      };
      const res = await fetch('/api/settings/pwa-icon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...iconSet,
          appName: pwaAppName.trim(),
          appShortName: pwaAppShortName.trim(),
          resetToDefault
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPwaSuccessMsg('App icon set saved to persistent storage and linked to the install manifest.');
        triggerToast('Mobile App (PWA) Icon & Name updated!');
        if (resetToDefault) {
          setPwaIconBase64('');
          setPwaIconPreview(`/icons/icon-512.png?v=${Date.now()}`);
        setPwaIconStatus('default');
        } else if (data.settings?.pwaAppIconUrl) {
          setPwaIconPreview(data.settings.pwaAppIconUrl);
        setPwaIconStatus('active');
        }
      } else {
        throw new Error(data.message || data.error || 'Failed to save app icons.');
      }
    } catch (e: any) {
      alert('App icon save failed: ' + e.message);
    } finally {
      setIsGeneratingPwa(false);
    }
  };

  // Helper for file upload conversion to base64
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, setter: (val: string) => void, name: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Logo file must be under 5MB.');
      return;
    }

    try {
      const fileData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the image file.'));
        reader.onerror = () => reject(new Error('Could not read the image file.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: fileData, name })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.isPersistent || !result.url) {
        throw new Error(result.message || result.error || 'Persistent logo storage is unavailable.');
      }
      setter(result.url);
      triggerToast('Logo uploaded to persistent storage. Click Save All Settings to apply it across the site.');
    } catch (err: any) {
      alert(`Logo upload failed: ${err?.message || 'Please try again.'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleAddressSymbolUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>,
    name: string
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      if (!file.type.startsWith('image/')) throw new Error('Choose a PNG, JPG, or WebP image.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Symbol image must be under 5MB.');

      const ratio = await new Promise<number>((resolve, reject) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);
        image.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(image.naturalWidth / image.naturalHeight);
        };
        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not read the symbol image.'));
        };
        image.src = objectUrl;
      });
      if (!Number.isFinite(ratio) || ratio < 0.9 || ratio > 1.1) {
        throw new Error('Use a square-like image with an aspect ratio from 0.90:1 to 1.10:1.');
      }

      const fileData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the symbol image.'));
        reader.onerror = () => reject(new Error('Could not read the symbol image.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: fileData, name })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.isPersistent || !result.url) {
        throw new Error(result.message || result.error || 'Persistent symbol storage is unavailable.');
      }
      setter(result.url);
      triggerToast('Transport symbol uploaded. Click Save All Changes to apply it to address prints.');
    } catch (error: any) {
      alert(error?.message || 'Symbol image upload failed.');
    } finally {
      input.value = '';
    }
  };

  // Helper for direct PDF brochure upload from mobile gallery, phone storage, or computer
  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate PDF type
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      alert('Please select a valid PDF brochure file (.pdf)');
      return;
    }

    // Support catalogues up to 150MB
    if (file.size > 150 * 1024 * 1024) {
      alert('PDF brochure file must be under 150MB.');
      return;
    }

    setIsUploadingPdf(true);
    const sizeFormatted = file.size >= 1024 * 1024 
      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(file.size / 1024)} KB`;
    setUploadProgressText(`Preparing "${file.name}" (${sizeFormatted})...`);

    try {
      // Chunked Upload: 2MB per chunk guarantees zero memory bloat and never hits proxy limits
      const CHUNK_SIZE = 2 * 1024 * 1024;
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const uploadId = `up_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      let lastResult: any = null;

      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const chunkBlob = file.slice(start, end);
        const percent = Math.round(((i + 1) / totalChunks) * 100);

        setUploadProgressText(`Uploading ${percent}% (${i + 1}/${totalChunks}) - "${file.name}"`);

        // Convert slice to base64
        const chunkBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed reading chunk from device storage'));
          reader.readAsDataURL(chunkBlob);
        });

        const res = await fetch('/api/brochure/upload-chunk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uploadId,
            chunkIndex: i,
            totalChunks,
            fileName: file.name,
            fileSize: sizeFormatted,
            chunkData: chunkBase64
          })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Server error during upload (HTTP ${res.status})`);
        }

        const resJson = await res.json();
        if (resJson.completed) {
          lastResult = resJson;
        }
      }

      if (lastResult && lastResult.success) {
        setCatalogPdfName(lastResult.fileName);
        setCatalogPdfSize(lastResult.fileSize);
        setCatalogPdfUpdatedAt(lastResult.updatedAt);
        setHasCustomPdf(true);
        setIsUploadingPdf(false);
        setUploadProgressText('');

        // Sync with Catalogue context state
        await updateSettings({
          catalogPdfName: lastResult.fileName,
          catalogPdfSize: lastResult.fileSize,
          catalogPdfUpdatedAt: lastResult.updatedAt,
          hasCustomPdf: true
        });

        triggerToast(`PDF Catalogue "${file.name}" (${lastResult.fileSize}) successfully uploaded! Live on homepage.`);
      } else {
        throw new Error('Upload completed without server confirmation');
      }
    } catch (err: any) {
      setIsUploadingPdf(false);
      setUploadProgressText('');
      console.error('Brochure upload error:', err);
      alert(`Error uploading brochure: ${err?.message || 'Please try again'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleRemovePdf = async () => {
    if (!window.confirm('Are you sure you want to remove this uploaded PDF and restore the standard brochure?')) {
      return;
    }

    try {
      const response = await fetch('/api/brochure', { method: 'DELETE' });
      if (response.ok) {
        setHasCustomPdf(false);
        setCatalogPdfName('HOC_Lighting_Brochure.pdf');
        setCatalogPdfSize('Official Catalogue');
        setCatalogPdfUpdatedAt('');

        await updateSettings({
          catalogPdfName: 'HOC_Lighting_Brochure.pdf',
          catalogPdfSize: 'Official Catalogue',
          catalogPdfUpdatedAt: '',
          hasCustomPdf: false
        });

        triggerToast('Uploaded PDF removed. Standard catalogue restored on homepage.');
      } else {
        alert('Could not reset brochure.');
      }
    } catch (err) {
      alert('Error communicating with server.');
    }
  };

  const renderAddressSymbolCard = (
    title: string,
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>,
    uploadName: string,
    defaultUrl: string
  ) => (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
          <p className="mt-1 text-[11px] text-slate-500">Shared by both print layouts · target ratio 1:1</p>
        </div>
        {value && <button type="button" onClick={() => setter('')} className="text-xs font-bold text-rose-700 underline">Use default</button>}
      </div>
      <div className="mx-auto mt-3 w-full max-w-[220px] overflow-hidden rounded-xl border border-slate-300 bg-white" style={{ aspectRatio: '1 / 1' }}>
        <img src={value || defaultUrl} alt={title} className="h-full w-full" style={{ objectFit: 'fill' }} />
      </div>
      <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:bg-amber-50">
        <Upload className="h-4 w-4" />
        <span>{value ? 'Replace symbol image' : 'Upload symbol image'}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => handleAddressSymbolUpload(event, setter, uploadName)} className="hidden" />
      </label>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Image is scaled to the complete box without cropping. Save All Changes to apply it to address prints.</p>
    </div>
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateSettings({
        hocLogoUrl: safeSettingsValue(hocLogoUrl),
        lactoLogoUrl: safeSettingsValue(lactoLogoUrl),
        addressLabelHandleWithCareUrl: safeSettingsValue(addressLabelHandleWithCareUrl),
        addressLabelKeepDryUrl: safeSettingsValue(addressLabelKeepDryUrl),
        addressLabelFragileUrl: safeSettingsValue(addressLabelFragileUrl),
        companyName: safeSettingsValue(companyName),
        tagline: safeSettingsValue(tagline),
        subTagline: safeSettingsValue(subTagline),
        hocBrandName: safeSettingsValue(hocBrandName),
        hocBrandTagline: safeSettingsValue(hocBrandTagline),
        lactoBrandName: safeSettingsValue(lactoBrandName),
        lactoBrandTagline: safeSettingsValue(lactoBrandTagline),
        phone: safeSettingsValue(phone),
        phoneAlt: safeSettingsValue(phoneAlt),
        whatsappNumber: safeSettingsValue(whatsappNumber),
        adminMobile: safeSettingsValue(adminMobile),
        email: safeSettingsValue(email),
        emailAlt: safeSettingsValue(emailAlt),
        address: safeSettingsValue(address),
        locationCity: safeSettingsValue(locationCity),
        googleMapsUrl: safeSettingsValue(googleMapsLink),
        googleMapsLink: safeSettingsValue(googleMapsLink),
        showBusinessHours,
        businessHours: safeSettingsValue(businessHours),
        gstNumber: safeSettingsValue(gstNumber),
        establishedYear: safeSettingsValue(establishedYear),
        catalogPdfName: catalogPdfName,
        catalogPdfSize: catalogPdfSize,
        catalogPdfUpdatedAt: catalogPdfUpdatedAt || new Date().toISOString(),
        hasCustomPdf: hasCustomPdf,
        whatsappTemplate,
        pwaAppName: safeSettingsValue(pwaAppName),
        pwaAppShortName: safeSettingsValue(pwaAppShortName),

        // Homepage Sections & Item Visibility Controls
        homeShowHero,
        homeShowHeroThumbnails,
        homeShowHeroTagline,
        homeShowHeroExploreBtn,
        homeShowHeroSkdOem,
        homeShowDualBrand,
        homeShowHocCard,
        homeShowLactoCard,
        homeShowCategories,
        homeCategoriesBadge: safeSettingsValue(homeCategoriesBadge),
        homeCategoriesTitle: safeSettingsValue(homeCategoriesTitle),
        homeShowFeaturedProducts,
        homeFeaturedBadge: safeSettingsValue(homeFeaturedBadge),
        homeFeaturedTitle: safeSettingsValue(homeFeaturedTitle),
        homeShowAdvantage,
        homeShowB2BBanner,
        bannerWhatsappBtnText: safeSettingsValue(bannerWhatsappBtnText),
        bannerCallBtnText: safeSettingsValue(bannerCallBtnText),

        // Homepage Text Content
        heroTitle: safeSettingsValue(heroTitle),
        heroHighlightText: safeSettingsValue(heroHighlightText),
        heroDescription: safeSettingsValue(heroDescription),
        heroExploreBtnText: safeSettingsValue(heroExploreBtnText),
        heroSkdSolutionText: safeSettingsValue(heroSkdSolutionText),
        heroSkdPoint1: safeSettingsValue(heroSkdPoint1),
        heroSkdPoint2: safeSettingsValue(heroSkdPoint2),

        dualBrandBadge: safeSettingsValue(dualBrandBadge),
        dualBrandTitle: safeSettingsValue(dualBrandTitle),
        dualBrandDescription: safeSettingsValue(dualBrandDescription),

        hocDivisionTitle: safeSettingsValue(hocDivisionTitle),
        hocDivisionDescription: safeSettingsValue(hocDivisionDescription),
        hocDivisionPoint1: safeSettingsValue(hocDivisionPoint1),
        hocDivisionPoint2: safeSettingsValue(hocDivisionPoint2),
        hocDivisionPoint3: safeSettingsValue(hocDivisionPoint3),

        lactoDivisionTitle: safeSettingsValue(lactoDivisionTitle),
        lactoDivisionDescription: safeSettingsValue(lactoDivisionDescription),
        lactoDivisionPoint1: safeSettingsValue(lactoDivisionPoint1),
        lactoDivisionPoint2: safeSettingsValue(lactoDivisionPoint2),
        lactoDivisionPoint3: safeSettingsValue(lactoDivisionPoint3),

        advantageBadge: safeSettingsValue(advantageBadge),
        advantageTitle: safeSettingsValue(advantageTitle),
        advantageDescription: safeSettingsValue(advantageDescription),

        feat1Title: safeSettingsValue(feat1Title),
        feat1Desc: safeSettingsValue(feat1Desc),
        feat2Title: safeSettingsValue(feat2Title),
        feat2Desc: safeSettingsValue(feat2Desc),
        feat3Title: safeSettingsValue(feat3Title),
        feat3Desc: safeSettingsValue(feat3Desc),

        bannerTitle: safeSettingsValue(bannerTitle),
        bannerSubtitle: safeSettingsValue(bannerSubtitle),

        highlight1Title: safeSettingsValue(highlight1Title),
        highlight1Desc: safeSettingsValue(highlight1Desc),
        highlight2Title: safeSettingsValue(highlight2Title),
        highlight2Desc: safeSettingsValue(highlight2Desc),
        highlight3Title: safeSettingsValue(highlight3Title),
        highlight3Desc: safeSettingsValue(highlight3Desc),

        // Dynamic Section and Footer arrays preservation
        whyChooseFeatures: settings.whyChooseFeatures,
        advantageCards: settings.advantageCards,
        valueHighlightItems: settings.valueHighlightItems,
        footerCustomLinks: settings.footerCustomLinks,
        showWhyChooseSection: settings.showWhyChooseSection !== false,
        showTransportCallout: settings.showTransportCallout !== false,
        footerShowValueHighlights: settings.footerShowValueHighlights !== false,
        footerShowCompanyProfile: settings.footerShowCompanyProfile !== false,
        footerShowCategories: settings.footerShowCategories !== false,
        footerShowNavigation: settings.footerShowNavigation !== false,
        footerShowContactCol: settings.footerShowContactCol !== false,
        footerShowCopyright: settings.footerShowCopyright !== false,

        // Header Customization & Visibility Rights
        headerShowTopBar,
        headerShowTopBarText1,
        headerTopBarText1: safeSettingsValue(headerTopBarText1),
        headerShowTopBarText2,
        headerTopBarText2: safeSettingsValue(headerTopBarText2),
        headerShowTopBarLocation,
        headerTopBarLocation: safeSettingsValue(headerTopBarLocation),
        headerShowTopBarPhone,
        headerTopBarPhone: safeSettingsValue(headerTopBarPhone),
        headerShowTopBarEmail,
        headerTopBarEmail: safeSettingsValue(headerTopBarEmail),
        headerShowTopBarBrochure,
        headerBrochureBtnText: safeSettingsValue(headerBrochureBtnText),
        headerShowBrochureSize,

        headerShowHocLogo,
        headerShowHocTagline,
        headerShowLactoLogo,
        headerShowLactoTagline,
        headerShowSearch,
        headerSearchPlaceholder: safeSettingsValue(headerSearchPlaceholder),

        headerShowNavHome,
        headerNavHomeLabel: safeSettingsValue(headerNavHomeLabel),
        headerShowNavProducts,
        headerNavProductsLabel: safeSettingsValue(headerNavProductsLabel),
        headerShowNavCategories,
        headerNavCategoriesLabel: safeSettingsValue(headerNavCategoriesLabel),
        headerShowNavAbout,
        headerNavAboutLabel: safeSettingsValue(headerNavAboutLabel),
        headerShowNavContact,
        headerNavContactLabel: safeSettingsValue(headerNavContactLabel),

        headerShowWhatsApp,
        headerWhatsAppText: safeSettingsValue(headerWhatsAppText),
        headerWhatsAppMobileText: safeSettingsValue(headerWhatsAppMobileText),

        headerShowMobileCategories,
        headerShowMobileContact,
        headerMobilePhoneText: safeSettingsValue(headerMobilePhoneText),
        headerMobileEmailText: safeSettingsValue(headerMobileEmailText),
        headerMobileAddressText: safeSettingsValue(headerMobileAddressText)
      });
      triggerToast('All company details & branding updated globally!');
    } catch (err) {
      console.error(err);
      triggerToast(`Settings were not saved: ${err instanceof Error ? err.message : 'Server could not confirm the save.'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMessage({ text: '', isError: false });

    if (newPassword.length < 6) {
      setPassMessage({ text: 'New password must be at least 6 characters.', isError: true });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassMessage({ text: 'New passwords do not match.', isError: true });
      return;
    }

    const success = await updateAdminPassword(currentPassword, newPassword);
    if (!success) {
      setPassMessage({ text: 'Current password does not match.', isError: true });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPassMessage({ text: 'Password successfully updated!', isError: false });
    triggerToast('Admin password updated.');
  };

  return (
    <div className="w-full min-w-0 space-y-8 pb-16" id="admin-settings-page">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-amber-500/60 flex items-center gap-2.5 text-xs font-bold animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Company Details & Branding Settings
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Edit company logos, corporate names, brand divisions, taglines, and contact details across the website.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={isSaving}
          className="self-start sm:self-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
        >
          {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{isSaving ? 'Saving...' : 'Save All Changes'}</span>
        </button>
      </div>

      {/* Quick Navigation Quick-Jump Bar (Hidden in Mobile View, Static in Desktop View) */}
      <div className="hidden md:block p-3 bg-slate-100/90 rounded-2xl border border-slate-200 text-xs mb-6 shadow-2xs">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
          <Navigation className="w-3.5 h-3.5 text-amber-600" />
          <span>Quick Jump to Settings Section:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <a href="#theme-controller" className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-amber-600" /> Theme Controller</a>
          <a 
            href="#brand-logos-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
            <span>1. Brand Logos</span>
          </a>
          <a 
            href="#address-label-symbol-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
            <span>Address Print Symbols</span>
          </a>
          <a 
            href="#pwa-mobile-app-settings" 
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1 shadow-xs transition-colors"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Mobile App (PWA) &amp; Icon</span>
          </a>
          <a 
            href="#company-identity-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            <span>2. Company &amp; Divisions</span>
          </a>
          <a 
            href="#contact-location-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Phone className="w-3.5 h-3.5 text-emerald-600" />
            <span>3. Contact &amp; Location</span>
          </a>
          <a 
            href="#catalogue-brochure-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            <span>4. PDF Catalogue</span>
          </a>
          <a 
            href="#header-customization" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Layout className="w-3.5 h-3.5 text-blue-600" />
            <span>5. Header Customization</span>
          </a>
          <a 
            href="#homepage-text-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            <span>6. Homepage Texts</span>
          </a>
          <a 
            href="#homepage-visibility-controls" 
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>7. Homepage Visibility (Show / Hide)</span>
          </a>
          <a 
            href="#section-customization-manager" 
            className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>8. Why Choose &amp; Footer CMS</span>
          </a>
          <a 
            href="#admin-security-settings" 
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-semibold border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Key className="w-3.5 h-3.5 text-amber-600" />
            <span>9. Password &amp; OTP</span>
          </a>
        </div>
      </div>

      <ThemeController />

      <OrderItemSuggestionsManager />

      <form onSubmit={handleSaveSettings} className="space-y-8">
        {/* Section 1: Brand Logos (HOC Light & Lacto Enterprise) */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="brand-logos-settings">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <ImageIcon className="w-4 h-4 text-amber-600" />
              <span>Brand Logos (Upload or Image URL)</span>
            </div>
            <span className="text-[11px] text-slate-400">
              Leave blank to use default built-in vector logos
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Logo 1: HOC Light */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-xs text-slate-900">1. HOC Light Logo</h3>
                  <p className="text-[10px] text-blue-700 font-semibold uppercase">Finished Architectural Luminaires</p>
                </div>
                {hocLogoUrl ? (
                  <button
                    type="button"
                    onClick={() => { setHocLogoUrl(''); triggerToast('Reset HOC Light to default vector logo.'); }}
                    className="text-[10px] text-rose-600 hover:text-rose-700 font-semibold underline cursor-pointer"
                  >
                    Reset to Default
                  </button>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">
                    Default Vector Active
                  </span>
                )}
              </div>

              {/* Preview Box */}
              <div className="h-20 bg-white rounded-xl border border-slate-200 flex items-center justify-center p-3 overflow-hidden shadow-2xs">
                {hocLogoUrl ? (
                  <img
                    src={hocLogoUrl}
                    alt="HOC Light Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    onError={() => triggerToast('Could not load HOC Light image from URL. Check URL.')}
                  />
                ) : (
                  <div className="flex flex-col items-center">
                    <DynamicBrandLogo type="hoc" className="h-8 w-auto" />
                    <span className="text-[9px] text-slate-400 mt-1">Default Built-in Vector Logo</span>
                  </div>
                )}
              </div>

              {/* URL Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Image URL or Direct Link:
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/hoc-logo.png"
                  value={hocLogoUrl}
                  onChange={(e) => setHocLogoUrl(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono text-xs"
                />
              </div>

              {/* Upload Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Or Upload from Device (PNG / JPG / SVG / WebP):
                </label>
                <label className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-white border border-dashed border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-amber-500 transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>Choose File to Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, setHocLogoUrl, 'hoc_logo')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Logo 2: Lacto Enterprise */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-xs text-slate-900">2. Lacto Enterprise Logo</h3>
                  <p className="text-[10px] text-amber-700 font-semibold uppercase">SKD & Housing (Est. 2016)</p>
                </div>
                {lactoLogoUrl ? (
                  <button
                    type="button"
                    onClick={() => { setLactoLogoUrl(''); triggerToast('Reset Lacto Enterprise to default vector logo.'); }}
                    className="text-[10px] text-rose-600 hover:text-rose-700 font-semibold underline cursor-pointer"
                  >
                    Reset to Default
                  </button>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full font-bold">
                    Default Vector Active
                  </span>
                )}
              </div>

              {/* Preview Box */}
              <div className="h-20 bg-white rounded-xl border border-slate-200 flex items-center justify-center p-3 overflow-hidden shadow-2xs">
                {lactoLogoUrl ? (
                  <img
                    src={lactoLogoUrl}
                    alt="Lacto Enterprise Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    onError={() => triggerToast('Could not load Lacto Enterprise image from URL. Check URL.')}
                  />
                ) : (
                  <div className="flex flex-col items-center">
                    <DynamicBrandLogo type="lacto" className="h-8 w-auto" />
                    <span className="text-[9px] text-slate-400 mt-1">Default Built-in Vector Logo</span>
                  </div>
                )}
              </div>

              {/* URL Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Image URL or Direct Link:
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/lacto-logo.png"
                  value={lactoLogoUrl}
                  onChange={(e) => setLactoLogoUrl(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono text-xs"
                />
              </div>

              {/* Upload Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Or Upload from Device (PNG / JPG / SVG / WebP):
                </label>
                <label className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-white border border-dashed border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-amber-500 transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>Choose File to Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, setLactoLogoUrl, 'lacto_logo')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Address print symbol assets shared by both A4 layouts */}
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-8" id="address-label-symbol-settings">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><ImageIcon className="h-5 w-5 text-amber-600" />Address Print Symbols</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">Upload Handle with care, Keep dry, and Fragile artwork here. Both print layouts use square 1:1 symbol slots. Images with width-to-height ratios from 0.90:1 to 1.10:1 are accepted. Recommended canvas: 458 × 458 px (600 DPI) or 229 × 229 px (300 DPI); images are scaled without cropping.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {renderAddressSymbolCard('Handle with care', addressLabelHandleWithCareUrl, setAddressLabelHandleWithCareUrl, 'address_label_handle_with_care', '/images/address-labels/handle-with-care.jpg')}
            {renderAddressSymbolCard('Keep dry', addressLabelKeepDryUrl, setAddressLabelKeepDryUrl, 'address_label_keep_dry', '/images/address-labels/keep-dry.jpg')}
            {renderAddressSymbolCard('Fragile', addressLabelFragileUrl, setAddressLabelFragileUrl, 'address_label_fragile', '/images/address-labels/fragile.jpg')}
          </div>
        </section>

        {/* Section 1B: Progressive Web App (PWA) & Mobile Installation Icon Customization */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-xl space-y-6" id="pwa-mobile-app-settings">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
                <Smartphone className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                  <span>Mobile Application (PWA) &amp; Custom Icon Settings</span>
                  {pwaIconStatus === 'active' ? (
                    <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded-md border border-emerald-500/30">
                      Custom Icon Active
                    </span>
                  ) : pwaIconStatus === 'needs-reupload' ? (
                    <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-bold rounded-md border border-amber-500/30">
                      Re-upload Required
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-[10px] font-bold rounded-md border border-blue-500/30">
                      Default HOC Logo
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-400">
                  Configure app name and icon displayed when installed on Android, iOS, or Chrome desktop
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleApplyPwaIcon(true)}
                disabled={isGeneratingPwa}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
                title="Reset to default official HOC Light vector logo"
              >
                Reset to HOC Logo
              </button>
              <button
                type="button"
                onClick={() => handleApplyPwaIcon(false)}
                disabled={isGeneratingPwa}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold shadow-md flex items-center gap-2 transition-all cursor-pointer"
              >
                {isGeneratingPwa ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Generating Icons...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Generate &amp; Save App Icons</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {pwaSuccessMsg && (
            <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-2xl text-emerald-300 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{pwaSuccessMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: Configuration Inputs */}
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Application Full Name
                  </label>
                  <input
                    type="text"
                    value={pwaAppName}
                    onChange={(e) => setPwaAppName(e.target.value)}
                    placeholder="HOC Light • Lacto Enterprise"
                    className="w-full p-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white text-xs font-semibold focus:border-amber-400 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Shown on splash screen &amp; install prompt dialog
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Short Name (Mobile Screen App Title)
                  </label>
                  <input
                    type="text"
                    value={pwaAppShortName}
                    onChange={(e) => setPwaAppShortName(e.target.value)}
                    placeholder="HOC Light"
                    className="w-full p-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white text-xs font-semibold focus:border-amber-400 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Shown under the app icon on Android &amp; iOS home screens
                  </p>
                </div>
              </div>

              {/* Upload Custom Icon */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-200">
                    Upload Custom Mobile App Icon
                  </span>
                  <span className="text-[10px] text-amber-400 font-medium">
                    Auto-generates 192px, 512px, Maskable &amp; Apple Touch
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <label className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-slate-900 border border-dashed border-slate-600 hover:border-amber-400 rounded-xl text-xs font-bold text-slate-300 hover:text-white transition-colors cursor-pointer">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span>Choose PNG / SVG / JPG Icon File</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePwaIconFileChange}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => handleApplyPwaIcon(true)}
                    className="px-3 py-3 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition-colors"
                  >
                    Use Built-in HOC Logo
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                💡 Use a high-resolution square PNG or SVG (512×512 recommended). Generated Android, iPhone and desktop icons get the same subtle rounded corners; Android and iOS may also apply their own system shape mask.
                </p>
              </div>
            </div>

            {/* Right: Live Realistic Device Mockup Previews */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-4">
              <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider block">
                Live Home Screen Previews
              </span>

              <div className="grid grid-cols-2 gap-3 text-center">
                {/* 1. Android Adaptive Circle */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full bg-slate-950 p-2 border border-slate-700 shadow-md flex items-center justify-center overflow-hidden">
                    {pwaIconPreview && typeof pwaIconPreview === 'string' && pwaIconPreview.trim() ? (
                      <img
                        src={pwaIconPreview.trim()}
                        alt="Android Round Icon Preview"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-500 font-bold">Icon</span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-white mt-2 truncate max-w-full">
                    {pwaAppShortName || 'HOC Light'}
                  </span>
                  <span className="text-[9px] text-slate-500">Android Round</span>
                </div>

                {/* 2. iOS Squircle */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex flex-col items-center">
                  <div className="w-14 h-14 rounded-2xl bg-slate-950 p-2 border border-slate-700 shadow-md flex items-center justify-center overflow-hidden">
                    {pwaIconPreview && typeof pwaIconPreview === 'string' && pwaIconPreview.trim() ? (
                      <img
                        src={pwaIconPreview.trim()}
                        alt="iOS Squircle Preview"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-500 font-bold">Icon</span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-white mt-2 truncate max-w-full">
                    {pwaAppShortName || 'HOC Light'}
                  </span>
                  <span className="text-[9px] text-slate-500">iOS / Android Squircle</span>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 text-center pt-1 border-t border-slate-800/80">
                Active Theme: Deep Midnight Slate (#090d16) • Safe-area padded
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Company Identity & Taglines */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="company-identity-settings">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 font-bold text-sm text-slate-900">
            <Building2 className="w-4 h-4 text-amber-600" />
            <span>Company Identity & Slogans</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Main Company / Group Name *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Main Tagline / Slogan
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100">
            {/* HOC Brand Spec */}
            <div className="space-y-3 p-3 bg-blue-50/40 rounded-2xl border border-blue-100">
              <span className="text-[11px] font-extrabold uppercase text-blue-800">
                Division 1: Finished Luminaires Branding
              </span>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Brand Name:
                </label>
                <input
                  type="text"
                  value={hocBrandName}
                  onChange={(e) => setHocBrandName(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tagline / Description:
                </label>
                <input
                  type="text"
                  value={hocBrandTagline}
                  onChange={(e) => setHocBrandTagline(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden text-xs"
                />
              </div>
            </div>

            {/* Lacto Brand Spec */}
            <div className="space-y-3 p-3 bg-amber-50/40 rounded-2xl border border-amber-100">
              <span className="text-[11px] font-extrabold uppercase text-amber-800">
                Division 2: SKD & Housing Branding
              </span>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Brand Name:
                </label>
                <input
                  type="text"
                  value={lactoBrandName}
                  onChange={(e) => setLactoBrandName(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tagline / Description:
                </label>
                <input
                  type="text"
                  value={lactoBrandTagline}
                  onChange={(e) => setLactoBrandTagline(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Contact & Location */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="contact-location-settings">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 font-bold text-sm text-slate-900">
            <Phone className="w-4 h-4 text-amber-600" />
            <span>Contact Numbers, WhatsApp & Emails</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                WhatsApp Business Number * (With country code)
              </label>
              <input
                type="text"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono font-bold text-emerald-800"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">
                Every &quot;Order / Inquire via WhatsApp&quot; button opens this number.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Primary Calling Phone Number *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Alternate Phone Number (Optional)
              </label>
              <input
                type="text"
                value={phoneAlt}
                onChange={(e) => setPhoneAlt(e.target.value)}
                placeholder="+91 98765 00000"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Primary Sales Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Alternate Support Email (Optional)
              </label>
              <input
                type="email"
                value={emailAlt}
                onChange={(e) => setEmailAlt(e.target.value)}
                placeholder="support@example.com"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                City / Region
              </label>
              <input
                type="text"
                value={locationCity}
                onChange={(e) => setLocationCity(e.target.value)}
                placeholder="Surat, Gujarat"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
              />
            </div>
          </div>

          <div className="text-xs space-y-3">
            {/* Company Business Hours & Operating Timings */}
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/90 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-bold text-slate-900">
                    Company Operating Timings &amp; Business Hours
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
                  <input
                    type="checkbox"
                    checked={showBusinessHours}
                    onChange={(e) => setShowBusinessHours(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                  />
                  <span>{showBusinessHours ? 'Visible on Website (Enabled)' : 'Hidden (Disabled)'}</span>
                </label>
              </div>

              <p className="text-[11px] text-slate-600">
                Control the business hours text shown in the footer and Contact Us page. Update your working days and timings anytime.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Operating Hours Text:
                </label>
                <input
                  type="text"
                  disabled={!showBusinessHours}
                  value={businessHours}
                  onChange={(e) => setBusinessHours(e.target.value)}
                  placeholder="Mon - Sat: 9:00 AM - 7:30 PM (IST)"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold text-xs disabled:opacity-40"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Full Physical Address
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Google Maps Embed / Navigation URL
              </label>
              <input
                type="url"
                value={googleMapsLink}
                onChange={(e) => setGoogleMapsLink(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Business Legal & Catalogues */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="catalogue-brochure-settings">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 font-bold text-sm text-slate-900">
            <FileText className="w-4 h-4 text-amber-600" />
            <span>Business Credentials & Catalog PDF</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                GST Number
              </label>
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                placeholder="24AAAAA0000A1Z5"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Established Year
              </label>
              <input
                type="text"
                value={establishedYear}
                onChange={(e) => setEstablishedYear(e.target.value)}
                placeholder="2016"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
              />
            </div>

          </div>

          {/* Dedicated PDF Brochure File Upload from Mobile Gallery / File Explorer */}
          <div className="p-5 bg-gradient-to-br from-amber-50/70 to-slate-50 rounded-2xl border border-amber-200/90 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-amber-700" />
                  <span>Catalogue PDF Brochure (Direct Mobile / PC Upload)</span>
                </span>
                <p className="text-[11px] text-slate-600 mt-1 max-w-xl leading-relaxed">
                  Upload your official product catalogue PDF from your mobile phone or computer. The file is saved directly on the server and is instantly linked to the <strong>&quot;PDF Catalogue&quot;</strong> download button in the website header.
                </p>
              </div>

              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0 disabled:opacity-50">
                {isUploadingPdf ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose PDF File</span>
                  </>
                )}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfUpload}
                  disabled={isUploadingPdf}
                  className="hidden"
                />
              </label>
            </div>

            {/* Upload progress message */}
            {isUploadingPdf && (
              <div className="p-3 bg-amber-100/70 border border-amber-300 rounded-xl text-xs text-amber-900 font-semibold flex items-center gap-2.5 animate-pulse">
                <RefreshCw className="w-4 h-4 animate-spin text-amber-700" />
                <span>{uploadProgressText || 'Uploading and saving PDF brochure on server...'}</span>
              </div>
            )}

            {/* Current Active File Preview Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white rounded-xl border border-amber-200/80 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${hasCustomPdf ? 'bg-red-500 text-white shadow-xs' : 'bg-amber-500 text-slate-950 font-bold'}`}>
                  PDF
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {catalogPdfName || 'HOC_Lighting_Brochure.pdf'}
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                    <span className={`inline-flex items-center gap-1 font-semibold ${hasCustomPdf ? 'text-emerald-700' : 'text-amber-800'}`}>
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      {hasCustomPdf ? 'Custom Uploaded PDF Active' : 'Default Official Catalogue'}
                    </span>
                    <span>•</span>
                    <span className="font-mono text-slate-600 font-semibold">{catalogPdfSize || 'Official Catalogue'}</span>
                    {catalogPdfUpdatedAt && (
                      <>
                        <span>•</span>
                        <span className="text-[10px] text-slate-400">Updated: {new Date(catalogPdfUpdatedAt).toLocaleDateString('en-GB')}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/api/brochure/download"
                  download={catalogPdfName || 'HOC_Lighting_Brochure.pdf'}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title="Test download of currently active brochure"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Test Download</span>
                </a>
                {hasCustomPdf && (
                  <button
                    type="button"
                    onClick={handleRemovePdf}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-red-200"
                    title="Remove custom upload and restore standard brochure"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-bold text-slate-700 mb-1">
              WhatsApp Pre-filled Message Template
            </label>
            <textarea
              rows={3}
              value={whatsappTemplate}
              onChange={(e) => setWhatsappTemplate(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono text-[11px]"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Available dynamic tags: <code>{'{product_name}'}</code>, <code>{'{model_number}'}</code>, <code>{'{variant}'}</code>
            </p>
          </div>
        </div>

        {/* Section 3: Complete Header Customization & Visibility Rights */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-8" id="header-customization">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Sliders className="w-4 h-4 text-amber-600" />
                <span>Header Customization &amp; Visibility Rights</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Edit all details, texts, buttons, and links shown in the top header or toggle visibility on/off.
              </p>
            </div>
            <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 w-fit">
              Full Admin Rights Active
            </span>
          </div>

          {/* Part 1: Top Announcement Bar */}
          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                    Top Announcement &amp; Utility Bar
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Show or hide the entire top bar containing division info, location, contact links, and PDF download.
                  </p>
                </div>
              </div>

              {/* Master Toggle */}
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none bg-white px-3.5 py-1.5 rounded-xl border border-slate-300 shadow-2xs">
                <input
                  type="checkbox"
                  checked={headerShowTopBar}
                  onChange={(e) => setHeaderShowTopBar(e.target.checked)}
                  className="w-4 h-4 text-amber-600 rounded-sm focus:ring-amber-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  {headerShowTopBar ? 'Top Bar Visible (Enabled)' : 'Top Bar Hidden (Disabled)'}
                </span>
              </label>
            </div>

            {headerShowTopBar && (
              <div className="space-y-4 pt-1">
                {/* Top Bar Text 1 & Text 2 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Text 1: Lacto Division */}
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700">
                        Division Tag 1 (Lacto Housing / SKD)
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarText1}
                          onChange={(e) => setHeaderShowTopBarText1(e.target.checked)}
                          className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarText1 ? 'Visible (Show)' : 'Hidden (Hide)'}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      disabled={!headerShowTopBarText1}
                      value={headerTopBarText1}
                      onChange={(e) => setHeaderTopBarText1(e.target.value)}
                      placeholder="Lacto Enterprise (Est. 2016) • SKD & Housing Division"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>

                  {/* Text 2: HOC Division */}
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700">
                        Division Tag 2 (HOC Finished Luminaires)
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarText2}
                          onChange={(e) => setHeaderShowTopBarText2(e.target.checked)}
                          className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarText2 ? 'Visible (Show)' : 'Hidden (Hide)'}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      disabled={!headerShowTopBarText2}
                      value={headerTopBarText2}
                      onChange={(e) => setHeaderTopBarText2(e.target.value)}
                      placeholder="HOC light • Ready-to-Use Finished Luminaires"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>
                </div>

                {/* Location, Phone, Email */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Location badge */}
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-amber-600" />
                        <span>Location Badge</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarLocation}
                          onChange={(e) => setHeaderShowTopBarLocation(e.target.checked)}
                          className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarLocation ? 'Visible' : 'Hidden'}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      disabled={!headerShowTopBarLocation}
                      value={headerTopBarLocation}
                      onChange={(e) => setHeaderTopBarLocation(e.target.value)}
                      placeholder="Surat, Gujarat"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>

                  {/* Top Bar Phone */}
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-600" />
                        <span>Direct Calling Phone</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarPhone}
                          onChange={(e) => setHeaderShowTopBarPhone(e.target.checked)}
                          className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarPhone ? 'Visible' : 'Hidden'}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      disabled={!headerShowTopBarPhone}
                      value={headerTopBarPhone}
                      onChange={(e) => setHeaderTopBarPhone(e.target.value)}
                      placeholder="+91 63567 71469"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-medium focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>

                  {/* Top Bar Email */}
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Mail className="w-3 h-3 text-blue-600" />
                        <span>Sales Email</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarEmail}
                          onChange={(e) => setHeaderShowTopBarEmail(e.target.checked)}
                          className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarEmail ? 'Visible' : 'Hidden'}</span>
                      </label>
                    </div>
                    <input
                      type="email"
                      disabled={!headerShowTopBarEmail}
                      value={headerTopBarEmail}
                      onChange={(e) => setHeaderTopBarEmail(e.target.value)}
                      placeholder="lactoenterprise2016@gmail.com"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>
                </div>

                {/* PDF Catalogue Button in Top Bar */}
                <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-300/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-amber-700" />
                      <span className="text-xs font-bold text-slate-900">
                        PDF Catalogue Download Button
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={headerShowTopBarBrochure}
                          onChange={(e) => setHeaderShowTopBarBrochure(e.target.checked)}
                          className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                        />
                        <span>{headerShowTopBarBrochure ? 'Show Button (Visible)' : 'Hide Button (Hidden)'}</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          disabled={!headerShowTopBarBrochure}
                          checked={headerShowBrochureSize}
                          onChange={(e) => setHeaderShowBrochureSize(e.target.checked)}
                          className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                        />
                        <span>Show File Size Tag</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Button Label Text:
                      </label>
                      <input
                        type="text"
                        disabled={!headerShowTopBarBrochure}
                        value={headerBrochureBtnText}
                        onChange={(e) => setHeaderBrochureBtnText(e.target.value)}
                        placeholder="PDF Catalogue"
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                      />
                    </div>
                    <div className="flex items-center">
                      <p className="text-[11px] text-slate-500">
                        Active PDF: <strong className="text-slate-800">{catalogPdfName || 'HOC_Lighting_Brochure.pdf'}</strong> {catalogPdfSize ? `(${catalogPdfSize})` : ''}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Part 2: Main Header Branding (Logos, Taglines, and Search Bar) */}
          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-bold text-xs">
                2
              </div>
              <div>
                <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                  Brand Logos &amp; Search Bar
                </h3>
                <p className="text-[11px] text-slate-500">
                  Control which brand logos appear on the left, their taglines, and the search input.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* HOC Brand Box */}
              <div className="p-4 bg-blue-50/40 rounded-xl border border-blue-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-blue-900">
                    HOC Light (Finished Luminaires)
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-blue-900">
                    <input
                      type="checkbox"
                      checked={headerShowHocLogo}
                      onChange={(e) => setHeaderShowHocLogo(e.target.checked)}
                      className="w-3.5 h-3.5 text-blue-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowHocLogo ? 'Logo Visible' : 'Logo Hidden'}</span>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!headerShowHocLogo}
                      checked={headerShowHocTagline}
                      onChange={(e) => setHeaderShowHocTagline(e.target.checked)}
                      className="w-3.5 h-3.5 text-blue-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show Sub-Tagline below logo</span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Tagline Text:
                  </label>
                  <input
                    type="text"
                    disabled={!headerShowHocLogo || !headerShowHocTagline}
                    value={hocBrandTagline}
                    onChange={(e) => setHocBrandTagline(e.target.value)}
                    placeholder="Finished Lights Division"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs focus:border-blue-500 focus:outline-hidden disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Lacto Brand Box */}
              <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-900">
                    Lacto Enterprise (SKD &amp; Housing)
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-amber-900">
                    <input
                      type="checkbox"
                      checked={headerShowLactoLogo}
                      onChange={(e) => setHeaderShowLactoLogo(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowLactoLogo ? 'Logo Visible' : 'Logo Hidden'}</span>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!headerShowLactoLogo}
                      checked={headerShowLactoTagline}
                      onChange={(e) => setHeaderShowLactoTagline(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show Sub-Tagline below logo</span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Tagline Text:
                  </label>
                  <input
                    type="text"
                    disabled={!headerShowLactoLogo || !headerShowLactoTagline}
                    value={lactoBrandTagline}
                    onChange={(e) => setLactoBrandTagline(e.target.value)}
                    placeholder="SKD & Housing (Est. 2016)"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* Instant Search Bar Control */}
            <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-600" />
                  <span className="text-xs font-bold text-slate-900">
                    Header Live Search Bar
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={headerShowSearch}
                    onChange={(e) => setHeaderShowSearch(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                  />
                  <span>{headerShowSearch ? 'Search Bar Visible (Show)' : 'Search Bar Hidden (Hide)'}</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Search Placeholder Text:
                </label>
                <input
                  type="text"
                  disabled={!headerShowSearch}
                  value={headerSearchPlaceholder}
                  onChange={(e) => setHeaderSearchPlaceholder(e.target.value)}
                  placeholder="Search model (e.g. 205C, Flamingo, Curvv, Driver)..."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          {/* Part 3: Navigation Menu Links & Custom Labels */}
          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-bold text-xs">
                3
              </div>
              <div>
                <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                  Navigation Menu Items &amp; Custom Labels
                </h3>
                <p className="text-[11px] text-slate-500">
                  Rename menu tab labels or toggle individual links on/off to remove them from the header navigation.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Nav Item 1: Home */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">1. Home Link</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={headerShowNavHome}
                      onChange={(e) => setHeaderShowNavHome(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowNavHome ? 'Show' : 'Hide'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!headerShowNavHome}
                  value={headerNavHomeLabel}
                  onChange={(e) => setHeaderNavHomeLabel(e.target.value)}
                  placeholder="Home"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>

              {/* Nav Item 2: All Products */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">2. All Products Link</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={headerShowNavProducts}
                      onChange={(e) => setHeaderShowNavProducts(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowNavProducts ? 'Show' : 'Hide'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!headerShowNavProducts}
                  value={headerNavProductsLabel}
                  onChange={(e) => setHeaderNavProductsLabel(e.target.value)}
                  placeholder="All Products"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>

              {/* Nav Item 3: Categories */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">3. Categories Link</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={headerShowNavCategories}
                      onChange={(e) => setHeaderShowNavCategories(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowNavCategories ? 'Show' : 'Hide'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!headerShowNavCategories}
                  value={headerNavCategoriesLabel}
                  onChange={(e) => setHeaderNavCategoriesLabel(e.target.value)}
                  placeholder="Categories"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>

              {/* Nav Item 4: About Us */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">4. About Us Link</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={headerShowNavAbout}
                      onChange={(e) => setHeaderShowNavAbout(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowNavAbout ? 'Show' : 'Hide'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!headerShowNavAbout}
                  value={headerNavAboutLabel}
                  onChange={(e) => setHeaderNavAboutLabel(e.target.value)}
                  placeholder="About Us"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>

              {/* Nav Item 5: Contact */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">5. Contact Link</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={headerShowNavContact}
                      onChange={(e) => setHeaderShowNavContact(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowNavContact ? 'Show' : 'Hide'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!headerShowNavContact}
                  value={headerNavContactLabel}
                  onChange={(e) => setHeaderNavContactLabel(e.target.value)}
                  placeholder="Contact"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-amber-500 focus:outline-hidden disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          {/* Part 4: WhatsApp Button & Mobile Drawer Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* WhatsApp CTA */}
            <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-extrabold text-emerald-950">
                    Header WhatsApp CTA Button
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={headerShowWhatsApp}
                    onChange={(e) => setHeaderShowWhatsApp(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded-sm cursor-pointer"
                  />
                  <span>{headerShowWhatsApp ? 'Button Visible' : 'Button Hidden'}</span>
                </label>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Desktop Button Label:
                  </label>
                  <input
                    type="text"
                    disabled={!headerShowWhatsApp}
                    value={headerWhatsAppText}
                    onChange={(e) => setHeaderWhatsAppText(e.target.value)}
                    placeholder="WhatsApp Enquiry"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold focus:border-emerald-500 focus:outline-hidden disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Mobile Icon Button Label:
                  </label>
                  <input
                    type="text"
                    disabled={!headerShowWhatsApp}
                    value={headerWhatsAppMobileText}
                    onChange={(e) => setHeaderWhatsAppMobileText(e.target.value)}
                    placeholder="WhatsApp"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold focus:border-emerald-500 focus:outline-hidden disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Drawer Details */}
            <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-slate-600" />
                  <span className="text-xs font-extrabold text-slate-900">
                    Mobile Drawer Menu Settings
                  </span>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                  <span className="font-semibold text-slate-700">Show Popular Categories Bar</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={headerShowMobileCategories}
                      onChange={(e) => setHeaderShowMobileCategories(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowMobileCategories ? 'Active' : 'Hidden'}</span>
                  </label>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                  <span className="font-semibold text-slate-700">Show Contact Details Card</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={headerShowMobileContact}
                      onChange={(e) => setHeaderShowMobileContact(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span>{headerShowMobileContact ? 'Active' : 'Hidden'}</span>
                  </label>
                </div>

                {headerShowMobileContact && (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mobile Menu Phone:</label>
                      <input
                        type="text"
                        value={headerMobilePhoneText}
                        onChange={(e) => setHeaderMobilePhoneText(e.target.value)}
                        placeholder="+91 63567 71469"
                        className="w-full p-1.5 bg-white border border-slate-200 rounded-md text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mobile Menu Email:</label>
                      <input
                        type="email"
                        value={headerMobileEmailText}
                        onChange={(e) => setHeaderMobileEmailText(e.target.value)}
                        placeholder="lactoenterprise2016@gmail.com"
                        className="w-full p-1.5 bg-white border border-slate-200 rounded-md text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section 5: Homepage Hero & Dual Brand Section Content */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="homepage-text-settings">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Layout className="w-4 h-4 text-amber-600" />
              <span>Main Page Hero & Brand Divisions Text</span>
            </div>
            <span className="text-[11px] text-slate-400">
              Customize headlines and descriptions on the main homepage
            </span>
          </div>

          {/* Hero Section Texts */}
          <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-amber-700">
              <Sparkles className="w-3.5 h-3.5" />
              <span>1. Hero Section Headline & Subtitle</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Hero Title (First Half)
                </label>
                <input
                  type="text"
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  placeholder="Architectural & Commercial"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Hero Highlight Text (Gradient Colored)
                </label>
                <input
                  type="text"
                  value={heroHighlightText}
                  onChange={(e) => setHeroHighlightText(e.target.value)}
                  placeholder="Lighting Solutions"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold text-amber-700"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Hero Main Description
              </label>
              <textarea
                rows={2}
                value={heroDescription}
                onChange={(e) => setHeroDescription(e.target.value)}
                placeholder="Description shown below main hero headline..."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
              />
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Hero Primary Button Text
              </label>
              <input
                type="text"
                value={heroExploreBtnText}
                onChange={(e) => setHeroExploreBtnText(e.target.value)}
                placeholder="Explore All Products"
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Default: Explore All Products (e.g. Explore All Products / Explore Finished Products / All Products)
              </span>
            </div>

            <div className="pt-3 border-t border-slate-200/80 space-y-3">
              <span className="text-[11px] font-extrabold uppercase text-amber-800 flex items-center gap-1.5">
                <Factory className="w-3.5 h-3.5 text-amber-600" />
                <span>Hero SKD & OEM Solution Section</span>
              </span>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Main Headline
                </label>
                <input
                  type="text"
                  value={heroSkdSolutionText}
                  onChange={(e) => setHeroSkdSolutionText(e.target.value)}
                  placeholder="Complete and SKD solution OEM available"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Option / Bullet Point 1
                  </label>
                  <input
                    type="text"
                    value={heroSkdPoint1}
                    onChange={(e) => setHeroSkdPoint1(e.target.value)}
                    placeholder="Complete SKD and housing available"
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Option / Bullet Point 2
                  </label>
                  <input
                    type="text"
                    value={heroSkdPoint2}
                    onChange={(e) => setHeroSkdPoint2(e.target.value)}
                    placeholder="OEM available"
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dual Brand Header Intro */}
          <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-slate-800">
              <Factory className="w-3.5 h-3.5 text-amber-600" />
              <span>2. Dual Brand Overview Section Intro</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Section Badge / Tag
                </label>
                <input
                  type="text"
                  value={dualBrandBadge}
                  onChange={(e) => setDualBrandBadge(e.target.value)}
                  placeholder="Two Specialized Brands • Complete Lighting Ecosystem"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Section Main Headline
                </label>
                <input
                  type="text"
                  value={dualBrandTitle}
                  onChange={(e) => setDualBrandTitle(e.target.value)}
                  placeholder="From Raw Material SKD to Ready-to-Install Luminaires"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Section Subtitle / Description
              </label>
              <textarea
                rows={2}
                value={dualBrandDescription}
                onChange={(e) => setDualBrandDescription(e.target.value)}
                placeholder="Headquartered in Surat, Gujarat..."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
              />
            </div>
          </div>

          {/* Division Cards Detail Editing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* HOC Finished Lights Card */}
            <div className="p-4 rounded-2xl bg-blue-50/40 border border-blue-100 space-y-3">
              <span className="text-[11px] font-black uppercase text-blue-900 block">
                HOC Light Card Content (Finished Lights)
              </span>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Card Heading
                </label>
                <input
                  type="text"
                  value={hocDivisionTitle}
                  onChange={(e) => setHocDivisionTitle(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Card Description
                </label>
                <textarea
                  rows={3}
                  value={hocDivisionDescription}
                  onChange={(e) => setHocDivisionDescription(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 1</label>
                <input
                  type="text"
                  value={hocDivisionPoint1}
                  onChange={(e) => setHocDivisionPoint1(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 2</label>
                <input
                  type="text"
                  value={hocDivisionPoint2}
                  onChange={(e) => setHocDivisionPoint2(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 3</label>
                <input
                  type="text"
                  value={hocDivisionPoint3}
                  onChange={(e) => setHocDivisionPoint3(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Lacto Enterprise Card */}
            <div className="p-4 rounded-2xl bg-amber-50/40 border border-amber-100 space-y-3">
              <span className="text-[11px] font-black uppercase text-amber-900 block">
                Lacto Enterprise Card Content (SKD / Housing)
              </span>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Card Heading
                </label>
                <input
                  type="text"
                  value={lactoDivisionTitle}
                  onChange={(e) => setLactoDivisionTitle(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Card Description
                </label>
                <textarea
                  rows={3}
                  value={lactoDivisionDescription}
                  onChange={(e) => setLactoDivisionDescription(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 1</label>
                <input
                  type="text"
                  value={lactoDivisionPoint1}
                  onChange={(e) => setLactoDivisionPoint1(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 2</label>
                <input
                  type="text"
                  value={lactoDivisionPoint2}
                  onChange={(e) => setLactoDivisionPoint2(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Bullet 3</label>
                <input
                  type="text"
                  value={lactoDivisionPoint3}
                  onChange={(e) => setLactoDivisionPoint3(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 6: Why Choose Us / Advantage & B2B Inquiry Banner */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Advantage Section (Screenshots 1, 2, 3) & B2B Banner (Screenshot 4)</span>
            </div>
            <span className="text-[11px] text-slate-400">
              Edit all 3 advantage cards and bottom CTA bar text
            </span>
          </div>

          {/* Advantage Section Header */}
          <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
              Advantage Section Heading & Subtitle
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Advantage Eyebrow Badge
                </label>
                <input
                  type="text"
                  value={advantageBadge}
                  onChange={(e) => setAdvantageBadge(e.target.value)}
                  placeholder="WHY CHOOSE OUR LIGHTING"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Advantage Main Headline
                </label>
                <input
                  type="text"
                  value={advantageTitle}
                  onChange={(e) => setAdvantageTitle(e.target.value)}
                  placeholder="Quality Manufacturing & SKD Solutions"
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Advantage Subtitle Description
              </label>
              <textarea
                rows={2}
                value={advantageDescription}
                onChange={(e) => setAdvantageDescription(e.target.value)}
                placeholder="We supply both finished luminaires and Semi-Knocked-Down..."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
              />
            </div>
          </div>

          {/* 3 Advantage Feature Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Card 1 */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5 text-amber-700">
                <Factory className="w-4 h-4" />
                <span>Feature Card 1</span>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Title</label>
                <input
                  type="text"
                  value={feat1Title}
                  onChange={(e) => setFeat1Title(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Description</label>
                <textarea
                  rows={4}
                  value={feat1Desc}
                  onChange={(e) => setFeat1Desc(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
                />
              </div>
            </div>

            {/* Card 2 */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5 text-emerald-700">
                <Cpu className="w-4 h-4" />
                <span>Feature Card 2</span>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Title</label>
                <input
                  type="text"
                  value={feat2Title}
                  onChange={(e) => setFeat2Title(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Description</label>
                <textarea
                  rows={4}
                  value={feat2Desc}
                  onChange={(e) => setFeat2Desc(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
                />
              </div>
            </div>

            {/* Card 3 */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5 text-blue-700">
                <Sparkles className="w-4 h-4" />
                <span>Feature Card 3</span>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Title</label>
                <input
                  type="text"
                  value={feat3Title}
                  onChange={(e) => setFeat3Title(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Card Description</label>
                <textarea
                  rows={4}
                  value={feat3Desc}
                  onChange={(e) => setFeat3Desc(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
                />
              </div>
            </div>
          </div>

          {/* Quick B2B Banner (Screenshot 4) */}
          <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-4">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-amber-900">
              <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
              <span>B2B Project Inquiry Callout Banner (Screenshot 4)</span>
            </h3>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Banner Headline
              </label>
              <input
                type="text"
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="Looking for OEM, SKD or Project Pricing?"
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
              />
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Banner Subtitle / Instructions
              </label>
              <textarea
                rows={2}
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
              />
            </div>
          </div>

          {/* Value Highlights (Screenshot 4 & Footer Bar) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-slate-800">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>3 Bottom Value Highlights (Above Footer)</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-[11px] text-amber-700 block">Highlight 1</span>
                <input
                  type="text"
                  value={highlight1Title}
                  onChange={(e) => setHighlight1Title(e.target.value)}
                  placeholder="OEM & SKD Manufacturing"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                />
                <textarea
                  rows={2}
                  value={highlight1Desc}
                  onChange={(e) => setHighlight1Desc(e.target.value)}
                  placeholder="Custom driver configurations & semi-knocked-down components."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                />
              </div>

              <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-[11px] text-emerald-700 block">Highlight 2</span>
                <input
                  type="text"
                  value={highlight2Title}
                  onChange={(e) => setHighlight2Title(e.target.value)}
                  placeholder="130 Lumens/Watt Standard"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                />
                <textarea
                  rows={2}
                  value={highlight2Desc}
                  onChange={(e) => setHighlight2Desc(e.target.value)}
                  placeholder="High efficiency architectural chips with up to 4KV surge protection."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                />
              </div>

              <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-[11px] text-blue-700 block">Highlight 3</span>
                <input
                  type="text"
                  value={highlight3Title}
                  onChange={(e) => setHighlight3Title(e.target.value)}
                  placeholder="Instant WhatsApp Quotations"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                />
                <textarea
                  rows={2}
                  value={highlight3Desc}
                  onChange={(e) => setHighlight3Desc(e.target.value)}
                  placeholder="Direct pricing & spec sheets for architects, contractors and OEMs."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                />
              </div>
            </div>
          </div>

          {/* Section 6: HOMEPAGE ITEMS & SECTION VISIBILITY CONTROLS */}
          <div className="p-5 sm:p-6 rounded-3xl bg-amber-50/60 border-2 border-amber-300 space-y-5" id="homepage-visibility-controls">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-200">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-amber-500 text-slate-950 font-black">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900">
                    Homepage Sections &amp; Items Visibility
                  </h3>
                  <p className="text-xs text-slate-600">
                    Choose which items and sections to show or hide on the main homepage.
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-bold text-amber-900 px-3 py-1 bg-amber-100/80 rounded-lg border border-amber-300 self-start sm:self-auto">
                Live Dynamic Homepage
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* 1. Main Hero Section */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span className="font-extrabold text-slate-900">1. Hero Section</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowHero}
                      onChange={(e) => setHomeShowHero(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowHero ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowHero ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>

                <div className="pl-6 space-y-2 border-l-2 border-slate-100 text-[11px]">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowHero}
                      checked={homeShowHeroTagline}
                      onChange={(e) => setHomeShowHeroTagline(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show &quot;Dual Division Architectural Lighting&quot; Tagline Pill</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowHero}
                      checked={homeShowHeroExploreBtn}
                      onChange={(e) => setHomeShowHeroExploreBtn(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show &quot;Explore All Products&quot; Action Button</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowHero}
                      checked={homeShowHeroSkdOem}
                      onChange={(e) => setHomeShowHeroSkdOem(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show &quot;Complete &amp; SKD solution OEM available&quot; Card</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowHero}
                      checked={homeShowHeroThumbnails}
                      onChange={(e) => setHomeShowHeroThumbnails(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show &quot;Quick Select Top Highlights&quot; Mini Buttons (Hidden by default)</span>
                  </label>
                </div>
              </div>

              {/* 2. Dual Brand Division Section */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span className="font-extrabold text-slate-900">2. Dual Brand Section</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowDualBrand}
                      onChange={(e) => setHomeShowDualBrand(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowDualBrand ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowDualBrand ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>

                <div className="pl-6 space-y-2 border-l-2 border-slate-100 text-[11px]">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowDualBrand}
                      checked={homeShowHocCard}
                      onChange={(e) => setHomeShowHocCard(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show HOC light (Finished Luminaires) Card</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!homeShowDualBrand}
                      checked={homeShowLactoCard}
                      onChange={(e) => setHomeShowLactoCard(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 rounded-sm cursor-pointer disabled:opacity-40"
                    />
                    <span>Show Lacto Enterprise (SKD &amp; Housing) Card</span>
                  </label>
                </div>
              </div>

              {/* 3. Lighting Categories Grid */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-600" />
                    <span className="font-extrabold text-slate-900">3. Category Grid</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowCategories}
                      onChange={(e) => setHomeShowCategories(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowCategories ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowCategories ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Section Title:</label>
                    <input
                      type="text"
                      disabled={!homeShowCategories}
                      value={homeCategoriesTitle}
                      onChange={(e) => setHomeCategoriesTitle(e.target.value)}
                      placeholder="Browse by Lighting Category"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Featured Products Carousel / Grid */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-600" />
                    <span className="font-extrabold text-slate-900">4. Featured Products</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowFeaturedProducts}
                      onChange={(e) => setHomeShowFeaturedProducts(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowFeaturedProducts ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowFeaturedProducts ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Section Title:</label>
                    <input
                      type="text"
                      disabled={!homeShowFeaturedProducts}
                      value={homeFeaturedTitle}
                      onChange={(e) => setHomeFeaturedTitle(e.target.value)}
                      placeholder="Architectural Highlights & Best Sellers"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Engineering Advantage & SKD Advantage Section */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Factory className="w-4 h-4 text-purple-600" />
                    <span className="font-extrabold text-slate-900">5. SKD Advantage Cards</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowAdvantage}
                      onChange={(e) => setHomeShowAdvantage(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowAdvantage ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowAdvantage ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Shows the 3 cards: Aluminium Die-Casting Quality, Driver Flexibility, and Architectural Reflectors.
                </p>
              </div>

              {/* 6. Quick B2B Project Inquiry Callout Banner */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    <span className="font-extrabold text-slate-900">6. B2B Project Callout Banner</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={homeShowB2BBanner}
                      onChange={(e) => setHomeShowB2BBanner(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded-sm cursor-pointer"
                    />
                    <span className={homeShowB2BBanner ? 'text-emerald-700' : 'text-slate-400'}>
                      {homeShowB2BBanner ? 'Visible (Show)' : 'Hidden (Hide)'}
                    </span>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">WhatsApp Btn:</label>
                    <input
                      type="text"
                      disabled={!homeShowB2BBanner}
                      value={bannerWhatsappBtnText}
                      onChange={(e) => setBannerWhatsappBtnText(e.target.value)}
                      placeholder="Inquire on WhatsApp"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Call Btn:</label>
                    <input
                      type="text"
                      disabled={!homeShowB2BBanner}
                      value={bannerCallBtnText}
                      onChange={(e) => setBannerCallBtnText(e.target.value)}
                      placeholder="Call Sales Desk"
                      className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'Saving...' : 'Save All Settings & Homepage Texts'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Section: Website Sections & Bottom Footer CMS Manager */}
      <SectionCustomizationManager 
        settings={settings} 
        updateSettings={updateSettings} 
        triggerToast={triggerToast} 
      />

      {/* Section 5: Admin Password Change & Security Reset Form */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs space-y-6" id="admin-security-settings">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
            <Key className="w-4 h-4 text-amber-600" />
            <span>Administrator Password &amp; Security Mobile</span>
          </div>
          <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
            Strict Single-Admin Access
          </span>
        </div>

        {/* Security Info & Mobile Number Configuration */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 font-bold text-xs text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Registered Mobile for WhatsApp / SMS OTP Password Reset</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            In case you forget or reset your password, a 6-digit security OTP verification code will be sent to this mobile number.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center max-w-md">
            <input
              type="text"
              value={adminMobile}
              onChange={(e) => setAdminMobile(e.target.value)}
              placeholder="+91 97274 77761"
              className="flex-1 p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:border-amber-500 focus:outline-hidden"
            />
            <button
              type="button"
              onClick={async () => {
                await updateSettings({ adminMobile: adminMobile.trim() });
                triggerToast('Admin security mobile number saved! OTP reset will use this number.');
              }}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              Save Security Mobile
            </button>
          </div>
        </div>

        {passMessage.text && (
          <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            passMessage.isError ? 'bg-rose-50 border border-rose-200 text-rose-700' : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}>
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{passMessage.text}</span>
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4 text-xs max-w-md">
          <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
            Change Master Password
          </h4>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              New Password (Min 6 characters)
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Key className="w-4 h-4 text-amber-400" />
              <span>Update Password</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
