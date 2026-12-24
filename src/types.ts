import type { ThemeConfig } from './theme/themeConfig';

export interface ProductSpec {
  name: string;
  value: string;
  order?: number;
}

export interface ProductVariant {
  watt?: string;
  cct?: string;
  outer?: string;
  cutout?: string;
  height?: string;
  length?: string;
  voltage?: string;
  vdc?: string;
  pf?: string;
  cc?: string;
  surge?: string;
  amp?: string;
  smd?: string;
  ledCount?: string;
  size?: string;
  color?: string;
}

export interface ProductCustomBlock {
  id: string;
  title: string;
  content: string;
  type?: 'card' | 'badge' | 'notice' | 'button';
  buttonUrl?: string;
  buttonLabel?: string;
  visible?: boolean;
}

export interface Product {
  id: string;
  modelNumber: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  shortDescription: string;
  description: string;
  mainImage: string;
  images: string[];
  status: 'active' | 'inactive' | 'hidden';
  featured: boolean;
  displayOrder: number;
  
  // Highlight specs for listing badges
  wattage: string;
  cct?: string;
  beamAngle?: string;
  brightness?: string;
  shape?: string;
  ledType?: string;
  bodyColor?: string;
  reflectorColor?: string;
  cri?: string;
  driverOption?: string;
  bodyMaterial?: string;
  
  // Tabular variants if applicable
  variants?: ProductVariant[];
  variantColumns?: { key: string; label: string }[];
  
  // Driver / Strip specific fields
  features?: string[];
  applications?: string[];
  remoteControl?: string;
  mobileApp?: string;
  pairingTechnology?: string;
  functionDesc?: string;
  settingDesc?: string;

  // Flexible key-value specifications
  specifications: ProductSpec[];

  // Configurable options for Product Variant Generator & Customer Dropdown Selection
  showShapeOption?: boolean;
  showBodyColorOption?: boolean;
  showReflectorOption?: boolean;
  showWattageOption?: boolean;
  showCctOption?: boolean;
  showDriverOption?: boolean;
  availableShapes?: string[];
  availableBodyColors?: string[];
  availableReflectorColors?: string[];
  availableWattages?: string[];
  availableCcts?: string[];
  availableDrivers?: string[];
  generatedVariantsCount?: number;

  // Dual Division & Manufacturing Supply Fields (HOC Light Finished vs Lacto Enterprise SKD & Housing)
  division?: 'all' | 'finished' | 'skd' | 'both';
  hasFinishedLight?: boolean;
  hasSkdKit?: boolean;
  hasHousingOnly?: boolean;
  skdComponents?: string[];
  housingComponents?: string[];
  skdMoq?: string;
  housingMoq?: string;
  finishedMoq?: string;
  skdPriceNote?: string;
  housingPriceNote?: string;
  isTopSearched?: boolean;
  isCustomerPick?: boolean;
  isTopInquired?: boolean;
  isTopMoving?: boolean;
  highlightBadge?: string;
  
  // Product Page Visibility & Description Controls (Admin Panel Product Page Settings)
  showShortDescription?: boolean;
  showDescription?: boolean;
  descriptionTitle?: string;
  showFullDescription?: boolean;
  showSpecBadges?: boolean;
  showQualitySeals?: boolean;
  showHighlightsCards?: boolean;
  
  // Detailed 2 Panels under Product Image (130 Lumens & 4KV Surge panels)
  showQualitySeal1?: boolean;
  qualitySealText1?: string;
  qualitySealSubtext1?: string;
  qualitySealIcon1?: string;
  showQualitySeal2?: boolean;
  qualitySealText2?: string;
  qualitySealSubtext2?: string;
  qualitySealIcon2?: string;

  showVariantCustomizer?: boolean;
  showQuantitySelector?: boolean;
  showWhatsAppButton?: boolean;
  showDirectPhoneButton?: boolean;
  showEmailQuoteButton?: boolean;
  whatsAppButtonText?: string;
  directPhoneButtonText?: string;
  emailQuoteButtonText?: string;

  showFeatures?: boolean;
  featuresTitle?: string;
  showApplications?: boolean;
  applicationsTitle?: string;
  showVariantsTable?: boolean;
  variantsTableTitle?: string;
  variantsTableSubtitle?: string;
  showSpecificationsTable?: boolean;
  showTechSpecsTable?: boolean;
  techSpecsTitle?: string;
  showFactorySupplyNotice?: boolean;
  factorySupplyNoticeTitle?: string;
  factorySupplyNoticeText?: string;
  showSkdNotice?: boolean;
  skdNoticeTitle?: string;
  skdNoticeText?: string;
  showRelatedProducts?: boolean;
  relatedProductsTitle?: string;
  customBlocks?: ProductCustomBlock[];
  
  // SEO
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  
  viewsCount?: number;
  enquiriesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconName?: string;
  displayOrder: number;
}

export type ProductCategory = Category;

export interface WhyChooseFeatureItem {
  id: string;
  title: string;
  badge?: string;
  description: string;
  highlight?: string;
  icon?: string;
  visible?: boolean;
}

export interface AdvantageCardItem {
  id: string;
  title: string;
  description: string;
  icon?: string;
  visible?: boolean;
}

export interface ValueHighlightItem {
  id: string;
  title: string;
  description: string;
  icon?: string;
  visible?: boolean;
}

export interface CustomerReview {
  id: string;
  name: string;
  role: string; // e.g., 'Architect & Interior Designer', 'Lighting Dealer & OEM Partner', 'Electrical Contractor'
  location: string; // e.g., 'Surat, Gujarat', 'Mumbai, Maharashtra', 'Ahmedabad', 'Delhi NCR'
  avatarUrl: string;
  rating: number; // 1 to 5
  reviewText: string;
  projectName?: string; // e.g., 'Commercial Complex', 'Luxury Residence', 'Hotel Banquets'
  verifiedCustomer?: boolean;
  displayOrder?: number;
  visible?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FooterCustomLink {
  id: string;
  label: string;
  url: string;
  isExternal?: boolean;
  visible?: boolean;
}

export interface StartupPreviewScene {
  id: string;
  productId?: string;
  imageUrl?: string;
  title: string;
  description: string;
}

export interface StartupPreviewConfig {
  animationPattern: string;
  lookPreset: string;
  orbitAnimation?: string;
  orbitMotion?: string;
  backgroundAnimation?: string;
  durationMs: number;
  noSkip: boolean;
  loopWhileLoading: boolean;
  networkNoticeAfterMs: number;
  pullRefreshHoldMs: number;
  scenes: StartupPreviewScene[];
}

export interface WebsiteSettings {
  websiteView?: 'old' | 'new' | 'gemini';
  companyName: string;
  tagline: string;
  subTagline?: string;
  hocBrandName?: string;
  hocBrandTagline?: string;
  hocLogoUrl?: string;
  hocLogoScale?: number;
  lactoBrandName?: string;
  lactoBrandTagline?: string;
  lactoLogoUrl?: string;
  lactoLogoScale?: number;
  addressLabelHandleWithCareUrl?: string;
  addressLabelKeepDryUrl?: string;
  addressLabelFragileUrl?: string;
  phone: string;
  phoneAlt?: string;
  whatsappNumber: string;
  whatsappTemplate: string;
  email: string;
  emailAlt?: string;
  address: string;
  gstNumber?: string;
  establishedYear?: string;
  locationCity?: string;
  googleMapsUrl: string;
  googleMapsLink?: string;
  adminPassword?: string;
  adminMobile?: string;
  businessHours: string;
  customerFinancialDataEnabled?: boolean;
  showBusinessHours?: boolean;
  catalogPdfUrl?: string;
  catalogPdfData?: string; // base64 encoded PDF data or URL
  catalogPdfName?: string; // e.g., 'HOC_Lighting_Brochure_2026.pdf'
  catalogPdfSize?: string; // e.g., '2.4 MB'
  catalogPdfUpdatedAt?: string;
  hasCustomPdf?: boolean;
  facebookUrl?: string;
  instagramUrl?: string;
  linkedinUrl?: string;
  youtubeUrl?: string;
  logoText: string;
  footerText: string;

  // Header Customization & Visibility Controls (Header Customization & Rights)
  // 1. Top Announcement Bar
  headerShowTopBar?: boolean;
  headerShowTopBarText1?: boolean;
  headerTopBarText1?: string;
  headerShowTopBarText2?: boolean;
  headerTopBarText2?: string;
  headerShowTopBarLocation?: boolean;
  headerTopBarLocation?: string;
  headerShowTopBarPhone?: boolean;
  headerTopBarPhone?: string;
  headerShowTopBarEmail?: boolean;
  headerTopBarEmail?: string;
  headerShowTopBarBrochure?: boolean;
  headerBrochureBtnText?: string;
  headerShowBrochureSize?: boolean;

  // 2. Main Navigation Bar & Brand Division
  headerShowHocLogo?: boolean;
  headerShowHocTagline?: boolean;
  headerShowLactoLogo?: boolean;
  headerShowLactoTagline?: boolean;
  headerShowSearch?: boolean;
  headerSearchPlaceholder?: string;

  // 3. Navigation Menu Links & Labels
  headerShowNavHome?: boolean;
  headerNavHomeLabel?: string;
  headerShowNavProducts?: boolean;
  headerNavProductsLabel?: string;
  headerShowNavCategories?: boolean;
  headerNavCategoriesLabel?: string;
  headerShowNavAbout?: boolean;
  headerNavAboutLabel?: string;
  headerShowNavContact?: boolean;
  headerNavContactLabel?: string;

  // 4. WhatsApp CTA Button
  headerShowWhatsApp?: boolean;
  headerWhatsAppText?: string;
  headerWhatsAppMobileText?: string;

  // 5. Mobile Drawer Specifics
  headerShowMobileCategories?: boolean;
  headerShowMobileContact?: boolean;
  headerMobilePhoneText?: string;
  headerMobileEmailText?: string;
  headerMobileAddressText?: string;

  // Customizable Homepage Text Content
  // Hero section
  heroTitle?: string;
  heroHighlightText?: string;
  heroDescription?: string;
  heroExploreBtnText?: string;
  heroSkdSolutionText?: string;
  heroSkdPoint1?: string;
  heroSkdPoint2?: string;

  // Dual brand section intro
  dualBrandBadge?: string;
  dualBrandTitle?: string;
  dualBrandDescription?: string;

  // HOC division card
  hocDivisionTitle?: string;
  hocDivisionDescription?: string;
  hocDivisionPoint1?: string;
  hocDivisionPoint2?: string;
  hocDivisionPoint3?: string;

  // Lacto division card
  lactoDivisionTitle?: string;
  lactoDivisionDescription?: string;
  lactoDivisionPoint1?: string;
  lactoDivisionPoint2?: string;
  lactoDivisionPoint3?: string;

  // Why Choose Us / Advantage section (Screenshots 1, 2, 3)
  advantageBadge?: string;
  advantageTitle?: string;
  advantageDescription?: string;

  // Advantage Feature Card 1
  feat1Title?: string;
  feat1Desc?: string;

  // Advantage Feature Card 2
  feat2Title?: string;
  feat2Desc?: string;

  // Advantage Feature Card 3
  feat3Title?: string;
  feat3Desc?: string;

  // Quick B2B Banner (Screenshot 4)
  bannerTitle?: string;
  bannerSubtitle?: string;

  // Value highlight badges (Screenshot 4 & Footer top bar)
  highlight1Title?: string;
  highlight1Desc?: string;
  highlight2Title?: string;
  highlight2Desc?: string;
  highlight3Title?: string;
  highlight3Desc?: string;

  // Homepage Section Visibility & Content Toggles (Section Check/Uncheck Controls)
  homeShowHero?: boolean;
  homeShowHeroTagline?: boolean;
  homeShowHeroExploreBtn?: boolean;
  homeShowHeroSkdOem?: boolean;

  // Homepage Layout Version for Safe One-Time Clean Migration
  homepageLayoutVersion?: number;

  // New Amazon / Flipkart Style Top Highlight Product Slider Carousel
  homeShowHeroCarousel?: boolean;
  homeShowHeroThumbnails?: boolean;
  homeCarouselAutoPlay?: boolean;
  homeCarouselInterval?: number;
  homeCarouselBadge?: string;
  homeCarouselTitle?: string;
  
  homeShowDualBrand?: boolean;
  homeShowHocCard?: boolean;
  homeShowLactoCard?: boolean;

  homeShowCategories?: boolean;
  homeCategoriesBadge?: string;
  homeCategoriesTitle?: string;

  homeShowFeaturedProducts?: boolean;
  homeFeaturedBadge?: string;
  homeFeaturedTitle?: string;

  // Happy Customer Reviews Section Customization
  homeShowReviews?: boolean;
  reviewsBadge?: string;
  reviewsTitle?: string;
  reviewsDescription?: string;

  homeShowAdvantage?: boolean;

  homeShowB2BBanner?: boolean;
  bannerWhatsappBtnText?: string;
  bannerShowWhatsappBtn?: boolean;
  bannerCallBtnText?: string;
  bannerShowCallBtn?: boolean;
  bannerExtraNote?: string;

  // Why Customer Choose Lacto Enterprise Section Customization
  showWhyChooseSection?: boolean;
  whyChooseBadge?: string;
  whyChooseTitle?: string;
  whyChooseHighlight?: string;
  whyChooseDescription?: string;
  whyChooseFeatures?: WhyChooseFeatureItem[];

  // Customer Transport Arrangement & Sales Desk Strip Customization
  showTransportCallout?: boolean;
  transportCalloutText?: string;
  transportCalloutExtraText?: string;
  transportCalloutBtnText?: string;

  // Technical Engineering / Quality Manufacturing & SKD Advantage Customization
  advantageCards?: AdvantageCardItem[];

  // Value highlight badges (3-bar strip: OEM SKD, 130 Lumens/Watt, WhatsApp Quotations)
  footerShowValueHighlights?: boolean;
  valueHighlightItems?: ValueHighlightItem[];

  // Footer & Bottom Section Customization (Website Bottom Section Controls)
  footerShowCompanyProfile?: boolean;
  footerShowLogos?: boolean;
  footerShowTagline?: boolean;
  footerShowAboutText?: boolean;
  footerCustomAboutText?: string;
  footerShowWhatsAppBtn?: boolean;
  footerWhatsAppBtnText?: string;

  footerShowCategories?: boolean;
  footerCategoriesTitle?: string;
  footerCategoriesCount?: number;

  footerShowNavigation?: boolean;
  footerNavTitle?: string;
  footerNavShowHome?: boolean;
  footerNavShowProducts?: boolean;
  footerNavShowBrochure?: boolean;
  footerNavShowCategories?: boolean;
  footerNavShowAbout?: boolean;
  footerNavShowContact?: boolean;
  footerNavShowPrivacy?: boolean;
  footerNavShowTerms?: boolean;
  footerCustomLinks?: FooterCustomLink[];

  footerShowContactCol?: boolean;
  footerContactTitle?: string;
  footerShowAddress?: boolean;
  footerShowGoogleMaps?: boolean;
  footerShowPhone?: boolean;
  footerShowWhatsApp?: boolean;
  footerShowEmail?: boolean;
  footerShowBusinessHours?: boolean;
  footerCustomContactNotes?: string;

  footerShowCopyright?: boolean;
  footerCustomCopyright?: string;
  footerShowAdminBtn?: boolean;

  // Global Product Detail Page Display Controls (Website Settings - Product Page Controls)
  productPageShowQualitySeals?: boolean;
  productPageDefaultSeal1Text?: string;
  productPageDefaultSeal1Subtext?: string;
  productPageDefaultSeal2Text?: string;
  productPageDefaultSeal2Subtext?: string;
  productPageShowVariantCustomizer?: boolean;
  productPageShowQuantitySelector?: boolean;
  productPageShowWhatsAppBtn?: boolean;
  productPageShowPhoneBtn?: boolean;
  productPageShowQuoteBtn?: boolean;
  productPageShowDescription?: boolean;
  productPageShowFactoryNotice?: boolean;
  productPageShowTechSpecs?: boolean;
  productPageShowVariantsTable?: boolean;
  productPageShowRelatedProducts?: boolean;

  // Dual Manufacturing & Supply System Card Customization
  productPageShowSupplySystem?: boolean;
  supplySystemTitle?: string;
  supplySystemSubtitle?: string;
  supplyShowFinishedOption?: boolean;
  supplyFinishedTitle?: string;
  supplyFinishedDesc?: string;
  supplyFinishedMoq?: string;
  supplyShowSkdOption?: boolean;
  supplySkdTitle?: string;
  supplySkdDesc?: string;
  supplySkdMoq?: string;
  supplyShowHousingOption?: boolean;
  supplyHousingTitle?: string;
  supplyHousingDesc?: string;
  supplyHousingMoq?: string;

  // Mobile App (PWA) & Icon Customization Settings
  pwaAppName?: string;
  pwaAppShortName?: string;
  pwaAppIconUrl?: string;
  pwaAppIcon192Url?: string;
  pwaAppMaskableIconUrl?: string;
  pwaAppleTouchIconUrl?: string;
  hasCustomPwaIcon?: boolean;
  pwaIconUpdatedAt?: string;
  pwaThemeColor?: string;
  pwaBgColor?: string;

  // Versioned global website theme; PWA manifest colors above remain separate.
  themeConfig?: ThemeConfig;
  startupPreview?: StartupPreviewConfig;
}

export type EnquiryStatus = 
  | 'pending'           // New / Pending
  | 'contacted'         // 1st Contact Made
  | 'pricing_shared'    // Discussion & Pricing / Catalogue Shared
  | 'followup_1'        // Follow-up 1
  | 'followup_2'        // Follow-up 2
  | 'followup_3'        // Follow-up 3
  | 'converted'         // Converted to Order
  | 'rejected';         // Rejected / Lost

export interface InstructionHistoryEntry {
  id: string;
  sourceId?: string;
  sourceType?: 'ENQUIRY' | 'ORDER';
  stage: string;
  stageLabel: string;
  instruction: string;
  createdBy: string;
  createdRole: string;
  createdAt: string;
}

export interface InquiryPiHistoryRecord {
  id: string;
  fileUrl: string;
  fileName: string;
  notes?: string;
  issuedAt: string;
  issuedBy?: string;
  status: 'GENERATED' | 'VERIFIED' | 'ACCEPTED' | 'REJECTED';
  verifiedAt?: string;
  verifiedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  previousRevisionId?: string;
  createdById?: string;
  createdByRole?: string;
  snapshot?: Record<string, any>;
  paymentBreakdown?: Record<string, any>;
}

export interface InquiryTimelineEvent {
  id: string;
  stage: string;
  title: string;
  description: string;
  timestamp: string;
  actorName?: string;
  actorRole?: string;
  metadata?: Record<string, unknown>;
}

export interface EnquiryRecord {
  id: string;
  productId?: string;
  productModel?: string;
  modelNumber?: string;
  productName?: string;
  selectedVariant?: string;
  date?: string;
  time?: string;
  createdAt: string;
  source: string; // 'whatsapp_button' | 'quote_form' | 'contact_page' | 'order_request'
  device?: string; // 'mobile' | 'desktop' | 'tablet'
  visitorName?: string;
  createdByName?: string;
  createdByRole?: string;
  createdById?: string;
  customerName?: string;
  name?: string;
  customerShopName?: string;
  shopName?: string;
  visitorPhone?: string;
  customerPhone?: string;
  customerMobile?: string;
  phone?: string;
  visitorEmail?: string;
  customerEmail?: string;
  companyName?: string;
  city?: string;
  message?: string;
  quantity?: string | number;
  status: EnquiryStatus;
  rejectionReason?: string;
  rejectionNotes?: string;
  followupCount?: number;
  lastFollowupDate?: string;
  shareInstructions?: string;
  inquiryPiRequired?: boolean;
  inquiryPiInstructions?: string;
  inquiryPiStatus?: 'NONE' | 'PENDING' | 'GENERATED' | 'VERIFIED' | 'ACCEPTED' | 'REJECTED';
  inquiryPiHistory?: InquiryPiHistoryRecord[];
  timelineEvents?: InquiryTimelineEvent[];
  convertedAt?: string;
  convertedBy?: string;
  convertedOrderItems?: (OrderItem | InquiryItemRow)[];
  inquiryPiFileUrl?: string;
  inquiryPiFileName?: string;
  inquiryPiDate?: string;
  inquiryPiNotes?: string;
  inquiryPiVerifiedAt?: string;
  inquiryPiVerifiedBy?: string;
  inquiryPiRejectionReason?: string;
  inquiryPiRejectedAt?: string;
  inquiryPiRejectedBy?: string;
  orderInstructions?: string;
  instructionHistory?: InstructionHistoryEntry[];
  inquiryItems?: (OrderItem | InquiryItemRow)[];
  
  // Routing & Assignment Fields
  customerId?: string;
  salesRepId?: string;
  salesRepName?: string;
  salesRepMobile?: string;
  salesRepWhatsApp?: string;
  referenceId?: string;
  wonOrderId?: string;
  convertedOrderId?: string;

  // Follow-up Alarm & Scheduled Reminder Fields
  reminderDate?: string; // YYYY-MM-DD
  reminderDescription?: string; // Details of conversation and instructions
  reminderCreatedAt?: string;
  reminderStatus?: 'pending' | 'completed' | 'dismissed';
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  token?: string;
  role?: 'super_admin';
}

export interface SalesRepresentative {
  salesHeadId?: string;
  id: string;
  name: string;
  employeeId: string;
  mobile: string; // Used as the Reference ID
  assignedCustomerCount?: number; // Server-calculated from all customer records for admin CRM.
  whatsappNumber: string;
  email: string;
  city: string;
  status: 'active' | 'inactive';
  role?: 'SALES_REPRESENTATIVE' | 'SALES_HEAD';
  passwordHash?: string;
  plainPassword?: string;
  monthlyTarget: number;
  monthlyVisitTarget?: number;
  monthlyInquiryTarget?: number;
  monthlyOrderTarget?: number;
  monthlyAmountTarget?: number;
  photoUrl?: string;
  avatarUrl?: string;
  canPlaceDirectFactoryOrder?: boolean;
  canPlaceCustomOrder?: boolean;
  canViewOrderHistoryTimeline?: boolean;
  canViewAccountingData?: boolean;
  canEditOrders?: boolean;
  createdAt: string;
}

export interface CustomerDeliveryAddress {
  id: string;
  shopName: string;
  useMainShopName?: boolean;
  contactPerson: string;
  mobile: string;
  address: string;
  area?: string;
  pincode?: string;
  city: string;
  state: string;
}

export interface Customer {
  id: string;
  fullName: string;
  shopName: string;
  mobile: string;
  email: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  gstNumber?: string;
  businessType?: string;
  username: string;
  passwordHash: string;
  referenceId: string; // Sales Rep's mobile
  assignedSalesRepId: string;
  assignedSalesRepName: string;
  assignedSalesHeadId?: string;
  assignedSalesHeadName?: string;
  assignedSalesRepMobile: string;
  assignedSalesRepWhatsApp: string;
  isVerified: boolean;
  status: 'active' | 'inactive' | 'pending';
  deliveryAddresses?: CustomerDeliveryAddress[];
  /** 'main' or 'delivery:<address id>' for the default address used by address printing. */
  defaultDeliveryAddressKey?: string;
  photoUrl?: string;
  shopLogoUrl?: string;
  avatarUrl?: string;
  createdAt: string;
  lastLogin?: string;
  isTestAccount?: boolean;
  encryptedPassword?: string;
  passwordVersion?: number;
  passwordUpdatedAt?: string;
  plainPassword?: string;
}

export type OrderType = 'FINISHED' | 'SKD' | 'HOUSING';

export interface QCRecord {
  verifiedBy: string;
  verifiedAt: string;
  ledTypeMatch: boolean;
  actualLedType?: string;
  ledColorMatch: boolean;
  actualLedColor?: string;
  driverTypeMatch: boolean;
  actualDriverType?: string;
  threeInOneMatch: boolean;
  actualThreeInOne?: string;
  quantityMatch: boolean;
  actualQuantity?: number;
  status: 'MATCH' | 'MISMATCH';
  mismatchReason?: string;
}

export interface OrderItem {
  id?: string;
  /** Mixed Line routing keeps each master order line on exactly one operational part. */
  workflowDivision?: 'RAW_MATERIAL' | 'PRODUCTION_LINE';
  productId?: string;
  productName: string;
  name?: string;
  modelNumber: string;
  variant?: string;
  /** Latest authorized specification edit, shared across order dashboards. */
  orderLine?: string;
  description?: string;
  isCustom?: boolean;
  itemType?: 'Finish' | 'SKD' | 'Housing' | string;
  supplyType?: string;
  supply_type?: string;
  supplyPrefix?: string;
  quantity: string | number;
  unit?: string;
  /** Item tax rate captured when the order/inquiry line is created. */
  taxPercentage?: 0 | 5 | 12 | 18 | 28;
  /** Sales/Accounting reference quote; informational only, never used in totals. */
  quotedPrice?: string;
  notes?: string;
  // Universal Item Attributes
  wattage?: string;
  shape?: string;
  bodyColor?: string;
  reflectorColor?: string;
  cct?: string;
  driverType?: string;
  // Item-Level Checklists & Quantity Ledger
  checked?: boolean;
  onHold?: boolean;
  holdReason?: string;
  currentStage?: string;
  orderedQuantity?: number;
  issuedQuantity?: number;
  actualIssuedQty?: number;
  actualQuantity?: number;
  readyStockQty?: number;
  toManufactureQty?: number;
  /** Server-classified Production Line item; true for Finish and Finish Driver lines only. */
  requiresProduction?: boolean;
  /** Quantity requested from Store Keeper for this order line. */
  materialRequestQty?: number;
  acceptedQuantity?: number;
  producedQuantity?: number;
  qcPassedQuantity?: number;
  packedQuantity?: number;
  dispatchedQuantity?: number;
  billedQuantity?: number;
  balanceQuantity?: number;
  qcRecord?: QCRecord;
  isRejected?: boolean;
  rejected?: boolean;
  originalQty?: number;
  status?: 'active' | 'rejected' | string;
  rejectionReason?: string;
}

export interface InquiryItemRow {
  id: string;
  modelNumber: string;
  productName?: string;
  variant?: string;
  description?: string;
  isCustom?: boolean;
  itemType?: 'Finish' | 'SKD' | string;
  quantity: number | string;
  unit?: string;
  /** Sales/Accounting reference quote; informational only, never used in totals. */
  quotedPrice?: string;
  // Universal Item Attributes
  wattage?: string;
  shape?: string;
  bodyColor?: string;
  reflectorColor?: string;
  cct?: string;
  driverType?: string;
  status?: 'active' | 'rejected';
  rejected?: boolean;
  rejectionReason?: string;
  notes?: string;
}

export interface OrderRecord {
  quantityRevision?: import('./utils/orderQuantityRevision').OrderQuantityRevision;
  id: string;
  /** Monotonic optimistic-concurrency token; legacy records are treated as version 1. */
  version?: number;
  /** Recovery placeholders require item details before operational stage transitions. */
  recoveryIncomplete?: boolean;
  recoveryIncompleteAt?: string;
  customerId: string;
  customerName: string;
  customerShopName: string;
  shopName?: string;
  customerMobile: string;
  customerCity?: string;
  customerAddress?: string;
  city?: string;
  salesRepId: string;
  salesRepName: string;
  salesRepMobile?: string;
  referenceId: string;
  items: OrderItem[];
  totalQuantity?: string;
  orderStatus: 'pending' | 'confirmed' | 'processing' | 'dispatched' | 'completed' | 'cancelled' | 'HOLD';
  isCancelled?: boolean;
  cancelledAt?: string;
  date: string;
  time: string;
  notes?: string;
  shareInstructions?: string;
  piInstructions?: string;
  factoryInstructions?: string;
  instructionHistory?: InstructionHistoryEntry[];
  productionRequisitionNotes?: string;
  productionRequisitionNoteBy?: string;
  finishedStockChangeRequest?: FinishedStockChangeRequest;
  assemblyNotes?: string;
  totalOrderedQty?: number;
  readyStockQty?: number;
  toManufactureQty?: number;
  materialRequestedQty?: number;
  materialIssuedQty?: number;
  /** Store-issued quantity belonging to manufactured Production Line items. */
  manufacturingIssuedQty?: number;
  /** Store-issued quantity belonging to ready-made Production Line items. */
  readyMadeIssuedQty?: number;
  producedQty?: number;
  /** Supervisor-observed quantity, informational only; existing billing/stock quantities remain issued-based. */
  productionReportedQty?: number;
  totalDeliverableQty?: number;
  /** Opt-in Option B read-only workflow context, not a factory status. */
  orderEntrySource?: 'INQUIRY_CONVERSION' | 'DIRECT_FACTORY' | 'WON';
  orderEntryAt?: string;
  piReviewRecommendedAt?: string;
  piReviewReason?: string;
  responsibleMemberId?: string;
  responsibleMemberName?: string;
  responsibleDepartment?: string;
  /** Store Keeper selected for a Production Line material request; independent of the originating production operator. */
  materialStoreKeeperId?: string;
  materialStoreKeeperName?: string;
  /** Snapshot of the Production Line operator who requested the material. */
  materialRequestOriginMemberId?: string;
  materialRequestOriginMemberName?: string;
  /** Non-destructive Admin archive; no change to orderStatus or factoryStage. */
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  /** Independent proof-of-delivery overlay, not a replacement for completed. */
  packingPhotoUrl?: string;
  packingPhotoUrls?: string[];
  parcelPhotoUrl?: string;
  parcelPhotoUrls?: string[];
  biltyPhotoUrl?: string;
  biltyNumber?: string;
  orderSource?: 'PRODUCTION' | 'DIRECT_SKD';
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  /** Operational dispatch has been submitted; accounting may still be pending. */
  dispatchSubmittedAt?: string;
  dispatchCompletedAt?: string;

  // Enterprise Workflow Extensions
  masterOrderId?: string;
  inquiryId?: string;
  /** Read-only snapshot of the source inquiry lifecycle and estimate PI versions. */
  sourceInquiryTimeline?: InquiryTimelineEvent[];
  sourceInquiryPiHistory?: InquiryPiHistoryRecord[];
  sourceInquiryItems?: (OrderItem | InquiryItemRow)[];
  orderType?: OrderType;
  amount?: number;
  piRequired?: boolean;
  piStatus?: 'PI_NOT_REQUIRED' | 'PI_PENDING' | 'PI_CREATED' | 'PI_VERIFICATION_PENDING' | 'PI_APPROVED' | 'PI_REVISION_REQUIRED' | 'PI_SUPERSEDED';
  piRevisions?: PIRevision[];
  piPaymentBreakdown?: Record<string, any>;
  currentApprovedPi?: PIRevision;
  customerVisiblePi?: { revisionNumber: number; piFileUrl: string; createdAt?: string };
  piFileUrl?: string;
  piFileName?: string;
  inquiryPiFileUrl?: string;
  inquiryPiFileName?: string;
  inquiryPiStatus?: 'NONE' | 'PENDING' | 'GENERATED' | 'VERIFIED' | 'ACCEPTED' | 'REJECTED';
  inquiryPiPaymentBreakdown?: Record<string, any>;
  factoryStage?: 'new_order' | 'order_confirmed' | 'material_skd' | 'material_requested' | 'material_issued' | 'in_production' | 'qc' | 'qc_inspection' | 'packing' | 'packed' | 'parcel_packed' | 'billing' | 'dispatch' | 'completed' | 'cancelled' | 'mixed_line' | 'merged';
  factoryPhotos?: FactoryPhoto[];
  billingStatus?: 'NOT_TRIGGERED' | 'BILLING_PENDING' | 'BILLING_IN_PROGRESS' | 'BILLING_COMPLETED';
  billingDisplayState?: OrderRecord['billingStatus'];
  billingPaymentAmounts?: { cashAmount: number; bankAmount: number };
  readyStockIssue?: boolean;
  billingReconciliationProgress?: { pending: boolean; billedQuantity: number; totalQuantity: number; cumulativeInvoiceAmount: number; partCount: number; updatedAt: string };
  billingReconciliation?: { expectedPiAmount: number; finalInvoiceAmount: number; difference: number; matched: boolean; checkedAt: string; invoiceNumber: string; splitDelivery?: boolean; billedQuantity?: number; totalQuantity?: number };
  invoiceNumber?: string;
  isModifiedByAdmin?: boolean;
  isModifiedBySalesRep?: boolean;
  modifiedAt?: string;
  billingHistory?: { invoiceNumber: string; invoiceAmount: number; billingPaymentAmounts?: { cashAmount: number; bankAmount: number }; invoicePdfUrl?: string; approvedPiReference: any; recordedAt: string; actorId?: string }[];
  invoiceAmount?: number;
  finalInvoiceAmount?: number;
  billedAmount?: number;
  totalAmount?: number;
  invoicePdfUrl?: string;
  invoiceDate?: string;
  billingNotes?: string;
  deliveryParts?: DeliveryPart[];
  cancellationStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  cancellationReason?: string;
  modificationRequests?: OrderRequestRecord[];
  auditTrail?: AuditLogRecord[];
  
  // Hold & SLA Priority Tracking
  isHold?: boolean;
  holdStatus?: 'ACTIVE' | 'ON_HOLD' | 'RESUMED';
  holdReason?: string;
  holdBy?: string;
  heldBy?: string;
  holdAt?: string;
  heldAt?: string;
  dueDate?: string;
  deliveryTimeline?: number;
  emergencyProduction?: boolean;
  shopLogoUrl?: string;
  customerPhotoUrl?: string;
  priorityStatus?: 'NORMAL' | 'PRIORITY' | 'URGENT' | 'DELAYED';
  materialStatus?: 'PENDING' | 'REQUESTED' | 'PARTIALLY_ISSUED' | 'PARTIAL_ISSUED' | 'ISSUED' | 'FULL_ISSUED' | 'SHORTAGE' | 'NOT_APPLICABLE';

  // Multi-Division Factory Workflow Fields
  factoryDivision?: 'RAW_MATERIAL' | 'PRODUCTION_LINE' | 'MIXED';
  /** Internal child task linked to a single master order for Mixed Line processing. */
  mixedParentOrderId?: string;
  mixedPartCode?: 'A' | 'B';
  mixedPartStatus?: 'ACTIVE' | 'MERGED' | 'COMPLETED';
  mixedPartOrderIds?: { A?: string; B?: string };
  mixedChildren?: OrderRecord[];
  mixedPartBilling?: { A?: boolean; B?: boolean };
  mixedPartStatuses?: Partial<Record<'A' | 'B', { factoryDivision?: string; factoryStage?: string; orderStatus?: string }>>;
  mixedPackingReady?: boolean;
  mixedBothPacked?: boolean;
  mixedCounterpartPackingReady?: boolean;
  mixedCounterpartReadyForPacking?: boolean;
  mixedParentBillingReady?: boolean;
  mixedParentBillingStatus?: string;
  mixedParentStockJournalStatus?: string;
  mixedPackingConfirmedByRole?: string;
  mixedPackingConfirmedAt?: string;
  mixedBillingReady?: boolean;
  mixedBillingGateMessage?: string;
  factoryAcceptanceStatus?: 'PENDING' | 'FULL_ACCEPTED' | 'PARTIAL_ACCEPTED' | 'REJECTED';
  acceptedQuantity?: number;
  balanceQuantity?: number;
  materialIssuedByName?: string;
  storeKeeperName?: string;
  materialIssuedBy?: string;
  materialIssuedPhoto?: string;
  materialIssuedPhotos?: string[];
  materialPhotoUrls?: string[];
  materialNotes?: string;
  productionStatus?: 'PENDING' | 'STARTED' | 'COMPLETED' | 'MATERIAL_ISSUED';
  qcStatus?: 'PENDING' | 'PASSED' | 'REJECTED';
  stockJournalStatus?: 'PENDING' | 'POSTED' | 'NOT_APPLICABLE' | 'NONE';
  stockJournalQuantity?: number;
  parcelLabelPhoto?: string;
  biltyPhoto?: string;
  lrNumber?: string;
  transporterName?: string;
  isLocalDelivery?: boolean;
  noBiltyRequired?: boolean;

  // Governance, Admin Approvals & Audit Trail
  approvalPendingStatus?: 'NONE' | 'PENDING_PARTIAL' | 'PENDING_REJECTION' | 'PENDING_CANCELLATION';
  pendingApproval?: OrderApprovalRequest;
  approvalHistory?: OrderApprovalRequest[];
  orderAuditTrail?: OrderAuditTrailItem[];
  holdHistory?: HoldRecord[];
  stockJvRecords?: StockJvRecord[];
  lastJvNumber?: string;
  modelNumber?: string;
  customerProductTitle?: string;
  piRevisionNotes?: string;
  piRejectionReason?: string;
}

export interface OrderApprovalRequest {
  id: string;
  orderId: string;
  masterOrderId?: string;
  type: 'PARTIAL_ACCEPT' | 'REJECT' | 'CANCEL';
  requestedBy: string;
  requestedByRole: string;
  requestedAt: string;
  requestedQuantity?: number;
  totalQuantity?: number;
  division?: 'RAW_MATERIAL' | 'PRODUCTION_LINE';
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'REJECTED';
  adminDecisionBy?: string;
  adminDecisionAt?: string;
  adminNotes?: string;
}

export interface OrderAuditTrailItem {
  actorId?: string;
  actorDepartment?: string;
  date?: string;
  time?: string;
  timeZone?: string;
  id: string;
  stage: string;
  title: string;
  description: string;
  timestamp: string;
  formattedDate: string;
  actorName: string;
  actorRole: string;
  actorPhotoUrl?: string;
  metadata?: Record<string, any>;
}

export interface FinishedStockChangeRequest {
  status: 'PENDING' | 'POSTED' | 'CANCELLED';
  readyStockQty: number;
  /** Total pieces that actually require a finish/specification change. */
  changeQuantity?: number;
  notes: string;
  /** quantity is the ready stock per item; changeQuantity is the affected subset. */
  items?: { id?: string; modelNumber: string; productName: string; variant?: string; quantity: number; changeQuantity?: number }[];
  requestedAt: string;
  requestedBy: string;
  jvNumber?: string;
  postedAt?: string;
  postedBy?: string;
}

export interface StockJvRecord {
  recordType?: 'MATERIAL_ISSUE' | 'FINISHED_STOCK_CHANGE' | 'FINISHED_STOCK_RECEIPT' | 'MATERIAL_RETURN_CORRECTION' | 'PCB_MOUNTING_USAGE';
  status?: string;
  orderRevisionReviewRequired?: boolean;
  orderRevisionReviewResolvedAt?: string;
  originalJv?: string;
  finishedStockChangeNotes?: string;
  finishedStockChangeNoteBy?: string;
  productionRequisitionNoteBy?: string;
  approvedPiReference?: { id: string; revisionNumber: number; piFileUrl: string; verifiedAt?: string; linePrices?: PiLinePrice[] } | null;
  id: string;
  jvNumber: string;
  orderId: string;
  masterOrderId: string;
  customerShopName: string;
  customerCity?: string;
  date: string;
  timestamp: string;
  formattedDate: string;
  postedBy: string;
  issuedBy?: string;
  notes?: string;
  productionRequisitionNotes?: string;
  items: {
    id?: string;
    modelNumber: string;
    productName: string;
    quantity: number;
    orderedQuantity?: number;
    issuedQuantity?: number;
    actualIssuedQty?: number;
    unit?: string;
    materialType?: string;
    description?: string;
    checked?: boolean;
    isRejected?: boolean;
  }[];
  totalQuantity: number;
  checkedCount?: number;
}

export interface HoldRecord {
  id: string;
  heldAt: string;
  heldBy: string;
  heldByRole?: string;
  reason: string;
  stageAtHold?: string;
  resumedAt?: string;
  resumedBy?: string;
  resumedByRole?: string;
  resumeNotes?: string;
}

export interface MaterialRequest {
  id: string;
  masterOrderId: string;
  productModel: string;
  materialType: 'SKD' | 'HOUSING' | 'RAW_MATERIAL';
  requiredMaterial: string;
  requestedQuantity: number;
  availableQuantity: number;
  issuedQuantity: number;
  balanceQuantity: number;
  status: 'PENDING' | 'PARTIALLY_ISSUED' | 'PARTIAL_ISSUED' | 'ISSUED' | 'FULL_ISSUED' | 'SHORTAGE' | 'NOT_APPLICABLE' | 'CANCELLED';
  resolutionReason?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  requesterId: string;
  requesterName: string;
  storeKeeperId?: string;
  storeKeeperName?: string;
  originMemberId?: string;
  originMemberName?: string;
  issuedBy?: string;
  issuedAt?: string;
  productionRequisitionNotes?: string;
  productionRequisitionNoteBy?: string;
  shortageNotes?: string;
  shortageQuantity?: number;
  createdAt: string;
}

export interface StockGeneralItem {
  id: string;
  masterOrderId: string;
  orderId?: string;
  mixedPartCode?: 'A' | 'B';
  materialName: string;
  materialType: string;
  requiredQuantity: number;
  issuedQuantity: number;
  consumedQuantity: number;
  balanceQuantity: number;
  productionRequisitionNotes?: string;
  productionRequisitionNoteBy?: string;
  updatedAt: string;
  quantity?: number;
  readyStockQty?: number;
  status?: string;
  date?: string;
  createdAt?: string;
  productModel?: string;
  recordType?: 'MATERIAL_ISSUE' | 'FINISHED_STOCK_CHANGE' | 'FINISHED_STOCK_RECEIPT' | 'MATERIAL_RETURN_CORRECTION' | 'PCB_MOUNTING_USAGE';
  finishedStockChangeNotes?: string;
  jvNumber?: string;
  postedBy?: string;
  postedAt?: string;
  terminationReason?: string;
  terminatedBy?: string;
  terminatedAt?: string;
}

export type MemberRole = 
  | 'MAIN_ADMIN' 
  | 'SALES_REPRESENTATIVE' 
  | 'SALES_HEAD'
  | 'FACTORY_MANAGER' 
  | 'STORE_KEEPER_WAREHOUSE' 
  | 'PRODUCTION_TEAM' 
  | 'ACCOUNTING'
  | 'PCB_JOB_WORK_PARTY';

export interface MemberUser {
  id: string;
  memberId: string; // Identifier used for login (mobile / username / code)
  name: string;
  role: MemberRole;
  mobile: string;
  email?: string;
  department?: string;
  status: 'active' | 'inactive';
  passwordHash?: string;
  plainPassword?: string;
  photoUrl?: string;
  avatarUrl?: string;
  canPlaceDirectFactoryOrder?: boolean;
  canPlaceCustomOrder?: boolean;
  canViewOrderHistoryTimeline?: boolean;
  canViewAccountingData?: boolean;
  canUploadExternalPi?: boolean;
  canEditOrders?: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface PiLinePrice {
  itemId: string;
  specification: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PIRevision {
  linePrices?: PiLinePrice[];
  id: string;
  revisionNumber: number;
  piFileUrl: string;
  accountingMessage: string;
  createdBy: string;
  createdAt: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  isCurrentApproved: boolean;
  visibleToCustomer?: boolean;
  changeReason?: string;
  previousRevisionId?: string;
  createdById?: string;
  createdByRole?: string;
  createdDate?: string;
  createdTime?: string;
  snapshot?: Record<string, any>;
  paymentBreakdown?: Record<string, any>;
}

export interface DeliveryPart {
  billingPaymentAmounts?: { cashAmount: number; bankAmount: number };
  id: string;
  partNumber: number;
  quantity: number;
  invoiceNumber: string;
  invoiceAmount: number;
  invoicePdfUrl?: string;
  status: 'pending' | 'billed' | 'dispatched';
  createdAt: string;
}

export interface FactoryPhoto {
  id: string;
  stage: 'SKD_HOUSING' | 'PARCEL' | 'BILTY' | 'BILTY_RECEIPT' | 'PACKING' | 'FINAL_PARCEL' | 'MATERIAL' | 'MATERIAL_ISSUE' | 'QC' | 'GENERAL' | string;
  photoUrl: string;
  thumbnailUrl?: string;
  thumbUrl?: string;
  uploadedBy: string;
  uploadedAt: string;
  notes?: string;
}

export interface OrderRequestRecord {
  id: string;
  masterOrderId: string;
  requestType: 'MODIFICATION' | 'CANCELLATION';
  requesterId: string;
  requesterName: string;
  requesterRole: MemberRole | 'CUSTOMER';
  currentData: any;
  requestedData: any;
  reason: string;
  priority: 'NORMAL' | 'URGENT';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminDecisionBy?: string;
  adminDecisionAt?: string;
  adminNotes?: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  date: string;
  time: string;
  timestamp?: string;
  user: string;
  userName?: string;
  role: string;
  action: string;
  details: string;
  ip: string;
  ipAddress?: string;
  metadata?: any;
}

export interface OtpLogRecord {
  id: string;
  identifier: string; // mobile or email
  type: string;
  code: string;
  channel: 'sms' | 'whatsapp' | 'email';
  expiresAt: number;
  verified: boolean;
  createdAt: string;
}

export interface RepPerformanceStats {
  repId: string;
  repName: string;
  employeeId: string;
  mobile: string;
  city: string;
  status: 'active' | 'inactive';
  customerCount: number;
  inquiryCount: number;
  orderCount: number;
  convertedCount: number;
  conversionRate: number;
  monthlyTarget: number;
  targetAchievementRate: number;
}

export interface CrmStats {
  totalCustomers: number;
  activeCustomers: number;
  totalSalesReps: number;
  totalInquiries: number;
  totalOrders: number;
  currentMonthOrderCount?: number;
  totalAuditLogs?: number;
  totalConverted: number;
  totalConvertedInquiries?: number;
  overallConversionRate: number;
  repPerformance: RepPerformanceStats[];
}

export interface WishlistItem extends Product {
  wishlistId?: string;
  supplyMode?: 'finished' | 'skd' | 'housing';
  supplyPrefix?: string; // 'Finish' | 'SKD' | 'Housing'
  supplyType?: string;
  supply_type?: string;
  itemType?: string;
  orderQuantity?: number;
  configSummary?: string;
  formattedLine?: string;
  selectedWattage?: string;
  selectedShape?: string;
  selectedBodyColor?: string;
  selectedReflector?: string;
  selectedCct?: string;
  selectedDriver?: string;
  customUnit?: string;
}

export interface ProductCompatibilityRule {
  id: string;
  wattage: string; // e.g. "18W" or "24W"
  allowedCCTs: string[];
  allowedDrivers?: string[];
  cctDriverMap?: Record<string, string[]>;
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ModelCctRule {
  id: string;
  modelNumber: string; // e.g. "101"
  allowedCcts: string[]; // e.g. ["3K", "4K", "6K"]
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ModelDriverRule {
  id: string;
  modelNumber: string; // e.g. "105"
  allowedDrivers: string[]; // e.g. ["HPF Driver", "LPF Driver"]
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WattageCctRule {
  id: string;
  wattage: string; // e.g. "18W"
  allowedCcts: string[]; // e.g. ["3K", "4K", "6K"]
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CctDriverRule {
  id: string;
  cct: string; // e.g. "3 in 1"
  allowedDrivers: string[]; // e.g. ["3 In 1 DRIVER"]
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WattageDriverRule {
  id: string;
  wattage: string; // values from UNIVERSAL_WATTAGES
  allowedDrivers: string[];
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ComprehensiveCompatibilityLogic {
  modelCctRules: ModelCctRule[];
  modelDriverRules: ModelDriverRule[];
  wattageCctRules: WattageCctRule[];
  cctDriverRules: CctDriverRule[];
  wattageDriverRules: WattageDriverRule[];
  /** Preserved for older saved configurations; new rules use wattageDriverRules. */
  voltageDriverRules?: { id: string; voltage: string; allowedDrivers: string[]; notes?: string; isActive?: boolean; createdAt?: string; updatedAt?: string }[];
}



