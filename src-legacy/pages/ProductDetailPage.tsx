import React, { useState, useMemo, useEffect } from 'react';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { useCatalogue } from '../context/CatalogueContext';
import { Product, ProductCompatibilityRule, ComprehensiveCompatibilityLogic } from '../types';
import { 
  UNIVERSAL_WATTAGES, 
  UNIVERSAL_CCTS, 
  UNIVERSAL_DRIVERS 
} from '../constants/universalSpecs';
import {
  formatUniversalItemLine,
  normalizeSupplyType,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys
} from '../utils/universalOrderItemUtils';
import { getCompatibleCcts, getCompatibleDrivers, getValidSelectionOrFirst } from '../utils/compatibilityEngineUtils';
import { WhatsAppToggleCheckbox } from '../components/common/WhatsAppToggleCheckbox';
import { 
  ArrowLeft, 
  MessageSquare, 
  ShieldCheck, 
  Zap, 
  Layers, 
  Check, 
  CheckCircle2, 
  AlertCircle, 
  ChevronRight,
  ChevronLeft,
  Info,
  ZoomIn,
  Sliders,
  Palette,
  CircleDot,
  Plus,
  Minus,
  Phone,
  FileText,
  Share2,
  Sun,
  Cpu,
  Factory,
  Award,
  Star,
  Sparkles,
  ShoppingCart,
  AlertTriangle,
  Lock,
  Box
} from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { useWishlist, CartTargetCustomer } from '../context/WishlistContext';
import { ShareProductModal } from '../components/ShareProductModal';
import { SelectCustomerForCartModal } from '../components/SelectCustomerForCartModal';

interface ProductDetailPageProps {
  slugOrId: string;
  onBack: () => void;
  onOpenProduct: (slugOrId: string) => void;
  setCurrentView: (view: string) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ 
  slugOrId, 
  onBack, 
  onOpenProduct,
  setCurrentView 
}) => {
  const { products, settings, openGallery, setActiveCategoryFilter, openEnquiryModal, isAdminAuthenticated, adminUser } = useCatalogue();
  const { currentUser, assignedRep, salesRepUser, role, isAuthenticated, openAuthModal, isOrderingBlockedDueToRep } = useCustomerAuth();
  const { isInWishlist, toggleWishlist, addToWishlist, targetCustomer, setTargetCustomer, openWishlist, wishlistCount } = useWishlist();

  const isRepOrAdmin = Boolean(
    salesRepUser || 
    role === 'sales_rep' || 
    role === 'admin' || 
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );

  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number>(0);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState<boolean>(false);
  const [addSuccessToast, setAddSuccessToast] = useState<string>('');
  const [customInquiryInstructions, setCustomInquiryInstructions] = useState<string>('');

  // Find product
  const product = products.find(p => p.slug === slugOrId || p.id === slugOrId) || products[0];

  const allowFinished = product ? product.hasFinishedLight !== false : true;
  const allowSkd = product ? product.hasSkdKit !== false : true;
  const allowHousing = product ? product.hasHousingOnly !== false : true;
  const initialMode = allowFinished ? 'finished' : (allowSkd ? 'skd' : (allowHousing ? 'housing' : 'finished'));
  const [manufacturingMode, setManufacturingMode] = useState<'finished' | 'skd' | 'housing'>(initialMode);

  useEffect(() => {
    if (!allowFinished && manufacturingMode === 'finished') {
      setManufacturingMode(allowSkd ? 'skd' : (allowHousing ? 'housing' : 'finished'));
    } else if (!allowSkd && manufacturingMode === 'skd') {
      setManufacturingMode(allowFinished ? 'finished' : (allowHousing ? 'housing' : 'finished'));
    } else if (!allowHousing && manufacturingMode === 'housing') {
      setManufacturingMode(allowFinished ? 'finished' : (allowSkd ? 'skd' : 'finished'));
    }
  }, [allowFinished, allowSkd, allowHousing, product?.id]);

  const availableModesCount = [allowFinished, allowSkd, allowHousing].filter(Boolean).length;

  // Dynamic available options computed for this product strictly from catalogue data (no hardcoded presets)
  // Dynamic available options computed for this product strictly from catalogue data (no hardcoded presets)
  const options = useMemo(() => {
    if (!product) {
      return {
        shapes: [],
        bodyColors: [],
        reflectorColors: [],
        wattages: [],
        ccts: [],
        drivers: []
      };
    }

    const parseOptStr = (str?: string) => str ? str.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [];

    // Shapes
    const shapes = Array.from(new Set([
      ...(product.availableShapes || []),
      ...parseOptStr(product.shape)
    ]));

    // Body colors
    const bodyColors = Array.from(new Set([
      ...(product.availableBodyColors || []),
      ...parseOptStr(product.bodyColor)
    ]));

    // Reflector colors
    const reflectorColors = Array.from(new Set([
      ...(product.availableReflectorColors || []),
      ...parseOptStr(product.reflectorColor)
    ]));

    // Wattages
    const wattages = Array.from(new Set([
      ...(product.availableWattages || []),
      ...parseOptStr(product.wattage)
    ]));

    // CCTs
    const ccts = Array.from(new Set([
      ...(product.availableCcts || []),
      ...parseOptStr(product.cct)
    ]));

    // Drivers
    const drivers = Array.from(new Set([
      ...(product.availableDrivers || []),
      ...parseOptStr(product.driverOption)
    ]));

    const voltageSpecs = (product.specifications || [])
      .filter(spec => /voltage/i.test(spec.name.trim()))
      .flatMap(spec => parseOptStr(spec.value));
    const voltages = Array.from(new Set([
      ...(product.variants || []).map(variant => variant.voltage || '').filter(Boolean),
      ...voltageSpecs
    ]));

    return {
      shapes,
      bodyColors,
      reflectorColors,
      wattages,
      ccts,
      drivers,
      voltages
    };
  }, [product]);

  // Selected state for each variant dropdown
  const [selectedShape, setSelectedShape] = useState<string>('');
  const [selectedWattage, setSelectedWattage] = useState<string>('');
  const [selectedBodyColor, setSelectedBodyColor] = useState<string>('');
  const [selectedReflector, setSelectedReflector] = useState<string>('');
  const [selectedCct, setSelectedCct] = useState<string>('');
  const [selectedDriver, setSelectedDriver] = useState<string>('');
  const [selectedVoltage, setSelectedVoltage] = useState<string>('');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);

  // Dynamic Product Compatibility Rules (5-Tier Engine + Backward Compatible Legacy Rules)
  const [compatibilityRules, setCompatibilityRules] = useState<ProductCompatibilityRule[]>([]);
  const [comprehensiveLogic, setComprehensiveLogic] = useState<ComprehensiveCompatibilityLogic>({
    modelCctRules: [],
    modelDriverRules: [],
    wattageCctRules: [],
    cctDriverRules: [],
    wattageDriverRules: [],
    voltageDriverRules: []
  });


  useEffect(() => {
    // 1. Fetch Comprehensive 5-Tier Logic
    fetch('/api/products/compatibility-logic')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error('Response is not JSON');
        return res.json();
      })
      .then(data => {
        if (data && (data.modelCctRules || data.modelDriverRules || data.wattageCctRules || data.cctDriverRules || data.wattageDriverRules || data.voltageDriverRules)) {
          setComprehensiveLogic({
            modelCctRules: Array.isArray(data.modelCctRules) ? data.modelCctRules : [],
            modelDriverRules: Array.isArray(data.modelDriverRules) ? data.modelDriverRules : [],
            wattageCctRules: Array.isArray(data.wattageCctRules) ? data.wattageCctRules : [],
            cctDriverRules: Array.isArray(data.cctDriverRules) ? data.cctDriverRules : [],
            wattageDriverRules: Array.isArray(data.wattageDriverRules) ? data.wattageDriverRules : [],
            voltageDriverRules: Array.isArray(data.voltageDriverRules) ? data.voltageDriverRules : []
          });
        }
      })
      .catch(err => console.warn('Could not load comprehensive compatibility logic:', err?.message || err));

    // 2. Fetch Legacy Rules for backward compatibility
    fetch('/api/products/compatibility-rules')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error('Response is not JSON');
        return res.json();
      })
      .then(data => {
        if (Array.isArray(data)) setCompatibilityRules(data);
      })
      .catch(err => console.warn('Could not load legacy rules:', err?.message || err));
  }, []);

  // 1. Rule Check: Model Number -> CCT
  const activeModelCctRule = useMemo(() => {
    if (!product?.modelNumber || comprehensiveLogic.modelCctRules.length === 0) return null;
    const cleanModel = product.modelNumber.trim().toLowerCase();
    return comprehensiveLogic.modelCctRules.find(r => 
      r.isActive !== false && 
      (r.modelNumber.trim().toLowerCase() === cleanModel || r.id === product.id)
    ) || null;
  }, [product?.modelNumber, product?.id, comprehensiveLogic.modelCctRules]);

  // 2. Rule Check: Model Number -> Driver
  const activeModelDriverRule = useMemo(() => {
    if (!product?.modelNumber || comprehensiveLogic.modelDriverRules.length === 0) return null;
    const cleanModel = product.modelNumber.trim().toLowerCase();
    return comprehensiveLogic.modelDriverRules.find(r => 
      r.isActive !== false && 
      (r.modelNumber.trim().toLowerCase() === cleanModel || r.id === product.id)
    ) || null;
  }, [product?.modelNumber, product?.id, comprehensiveLogic.modelDriverRules]);

  // 3. Rule Check: Wattage -> CCT
  const activeWattRule = useMemo(() => {
    if (!selectedWattage) return null;
    const cleanWatt = selectedWattage.replace(/[^0-9]/g, '');

    // Check comprehensive wattage rules first
    const compMatch = comprehensiveLogic.wattageCctRules.find(r => 
      r.isActive !== false && 
      (r.wattage.replace(/[^0-9]/g, '') === cleanWatt || r.wattage.toLowerCase().trim() === selectedWattage.toLowerCase().trim())
    );
    if (compMatch) {
      return {
        id: compMatch.id,
        wattage: compMatch.wattage,
        allowedCCTs: compMatch.allowedCcts,
        notes: compMatch.notes
      } as ProductCompatibilityRule;
    }

    // Check legacy compatibility rules
    if (compatibilityRules.length > 0) {
      return compatibilityRules.find(r => {
        const rWatt = r.wattage.replace(/[^0-9]/g, '');
        return (rWatt && rWatt === cleanWatt) || r.wattage.toLowerCase().trim() === selectedWattage.toLowerCase().trim();
      }) || null;
    }

    return null;
  }, [selectedWattage, comprehensiveLogic.wattageCctRules, compatibilityRules]);

  // 4. Rule Check: CCT -> Driver
  const activeCctDriverRule = useMemo(() => {
    if (!selectedCct || comprehensiveLogic.cctDriverRules.length === 0) return null;
    const cleanCct = selectedCct.toLowerCase().trim();
    return comprehensiveLogic.cctDriverRules.find(r => 
      r.isActive !== false && 
      (r.cct.toLowerCase().trim() === cleanCct || cleanCct.includes(r.cct.toLowerCase().trim()))
    ) || null;
  }, [selectedCct, comprehensiveLogic.cctDriverRules]);

  // Cascading Available CCTs: Intersection of Product CCTs + Model Rule + Wattage Rule
  const compatibleCcts = useMemo(() => {
    return getCompatibleCcts(
      options.ccts,
      product?.modelNumber,
      selectedWattage,
      comprehensiveLogic,
      compatibilityRules
    );
  }, [options.ccts, product?.modelNumber, selectedWattage, comprehensiveLogic, compatibilityRules]);

  // Cascading Available Drivers: Intersection of Product Drivers + Model Rule + CCT Rule
  const compatibleDrivers = useMemo(() => {
    return getCompatibleDrivers(
      options.drivers,
      product?.modelNumber,
      selectedCct,
      comprehensiveLogic,
      selectedVoltage && options.voltages.includes(selectedVoltage) ? selectedVoltage : undefined,
      selectedWattage && options.wattages.includes(selectedWattage) ? selectedWattage : undefined
    );
  }, [options.drivers, options.voltages, options.wattages, product?.modelNumber, selectedCct, selectedVoltage, selectedWattage, comprehensiveLogic]);

  const handleWattageSelect = (newWatt: string) => {
    setSelectedWattage(newWatt);

    // 1. Compute new valid CCTs for this Wattage + Model
    const validCcts = getCompatibleCcts(
      options.ccts,
      product?.modelNumber,
      newWatt,
      comprehensiveLogic,
      compatibilityRules
    );

    const validCct = getValidSelectionOrFirst(selectedCct, validCcts);
    if (validCct !== selectedCct) {
      setSelectedCct(validCct);
    }

    // 2. Compute new valid Drivers for this valid CCT + Model
    const validDrivers = getCompatibleDrivers(
      options.drivers,
      product?.modelNumber,
      validCct,
      comprehensiveLogic,
      selectedVoltage && options.voltages.includes(selectedVoltage) ? selectedVoltage : undefined,
      newWatt
    );

    const validDriver = getValidSelectionOrFirst(selectedDriver, validDrivers);
    if (validDriver !== selectedDriver) {
      setSelectedDriver(validDriver);
    }
  };

  const handleCctSelect = (newCct: string) => {
    setSelectedCct(newCct);

    // Compute new valid Drivers for this new CCT + Model
    const validDrivers = getCompatibleDrivers(
      options.drivers,
      product?.modelNumber,
      newCct,
      comprehensiveLogic,
      selectedVoltage && options.voltages.includes(selectedVoltage) ? selectedVoltage : undefined,
      selectedWattage
    );

    const validDriver = getValidSelectionOrFirst(selectedDriver, validDrivers);
    if (validDriver !== selectedDriver) {
      setSelectedDriver(validDriver);
    }
  };

  // Initialize variant dropdown defaults when product or options change
  useEffect(() => {
    if (options.shapes.length > 0 && (!selectedShape || !options.shapes.includes(selectedShape))) {
      setSelectedShape(options.shapes[0] || '');
    }
    if (options.wattages.length > 0 && (!selectedWattage || !options.wattages.includes(selectedWattage))) {
      setSelectedWattage(options.wattages[0] || '');
    }
    if (options.bodyColors.length > 0 && (!selectedBodyColor || !options.bodyColors.includes(selectedBodyColor))) {
      setSelectedBodyColor(options.bodyColors[0] || '');
    }
    if (options.voltages.length > 0 && (!selectedVoltage || !options.voltages.includes(selectedVoltage))) {
      setSelectedVoltage(options.voltages[0] || '');
    }
    if (options.reflectorColors.length > 0 && (!selectedReflector || !options.reflectorColors.includes(selectedReflector))) {
      setSelectedReflector(options.reflectorColors[0] || '');
    }
    if (compatibleCcts.length > 0 && (!selectedCct || !compatibleCcts.includes(selectedCct))) {
      setSelectedCct(compatibleCcts[0] || '');
    }
    if (compatibleDrivers.length > 0 && (!selectedDriver || !compatibleDrivers.includes(selectedDriver))) {
      setSelectedDriver(compatibleDrivers[0] || '');
    }
  }, [options, compatibleCcts, compatibleDrivers, product?.id]);

  // Reset image index when switching product
  useEffect(() => {
    setActiveImageIndex(0);
    setSelectedVariantIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [slugOrId]);

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Product Not Found</h2>
        <button
          onClick={onBack}
          className="px-5 py-2.5 bg-slate-900 text-white font-bold rounded-xl text-xs hover:bg-slate-800 transition-colors"
        >
          Return to Catalogue
        </button>
      </div>
    );
  }

  // Admin visibility toggles for variant options
  const showShape = product.showShapeOption !== false && options.shapes.length > 0;
  const showBodyColor = product.showBodyColorOption !== false && options.bodyColors.length > 0;
  const showReflector = product.showReflectorOption !== false && options.reflectorColors.length > 0;
  const showWattage = product.showWattageOption !== false && options.wattages.length > 0;
  const showCct = product.showCctOption !== false && options.ccts.length > 0;
  const showDriver = product.showDriverOption !== false && options.drivers.length > 0;
  const showVoltage = options.voltages.length > 0;

  const isHousingMode = manufacturingMode === 'housing';
  const isSkdMode = manufacturingMode === 'skd';

  // Fallback values
  const activeShape = selectedShape || options.shapes[0] || '';
  const activeWatt = selectedWattage || options.wattages[0] || '';
  const activeBody = selectedBodyColor || options.bodyColors[0] || '';
  const activeReflector = selectedReflector || options.reflectorColors[0] || '';
  const activeCct = selectedCct || compatibleCcts[0] || '';
  const activeDriver = selectedDriver || compatibleDrivers[0] || '';
  const activeVoltage = selectedVoltage || options.voltages[0] || '';

  const is3In1Selected = /3in1|multi/i.test(activeCct);

  // Prefix naming: Strictly "Finish", "SKD", or "Housing"
  const supplyPrefix: 'Finish' | 'SKD' | 'Housing' = isSkdMode ? 'SKD' : (isHousingMode ? 'Housing' : 'Finish');

  const activeSupplyTitle = isSkdMode
    ? (settings.supplySkdTitle ? `${settings.supplySkdTitle} (Lacto Enterprise Surat)` : 'SKD Kit (Lacto Enterprise Surat)')
    : isHousingMode
    ? (settings.supplyHousingTitle ? `${settings.supplyHousingTitle} (Lacto Enterprise Surat)` : 'ADC12 Die-Cast Housing Only (Lacto Enterprise Surat)')
    : (settings.supplyFinishedTitle ? `${settings.supplyFinishedTitle} (HOC Light)` : 'Finish Ready Luminaire (HOC Light)');

  // Helper to ensure clean single variant without slash lists
  const cleanOption = (val?: string) => {
    if (!val) return '';
    return val.split(/[\/,]/)[0].trim();
  };

  // Build structured order line
  const configParts: string[] = [];
  if (showWattage && activeWatt) configParts.push(cleanOption(activeWatt));
  if (showVoltage && activeVoltage) configParts.push(cleanOption(activeVoltage));
  if (showShape && activeShape) configParts.push(cleanOption(activeShape));
  if (showBodyColor && activeBody) configParts.push(cleanOption(activeBody));
  if (showReflector && activeReflector) configParts.push(cleanOption(activeReflector));
  if (isHousingMode) {
    configParts.push('Housing Only (Without LED/Driver)');
  } else {
    if (showCct && activeCct) configParts.push(cleanOption(activeCct));
    if (showDriver && !is3In1Selected && activeDriver) configParts.push(cleanOption(activeDriver));
  }
  const summaryOrderLineWithoutQty = configParts.join(' · ');
  const summaryOrderLine = quantity
    ? `${summaryOrderLineWithoutQty} • ${quantity} pcs`
    : summaryOrderLineWithoutQty;
  const selectedSummaryOrderLine = [product?.modelNumber?.trim(), summaryOrderLine]
    .filter(Boolean)
    .join(' • ');


  const handleRepAddToCart = () => {
    if (!targetCustomer) {
      setIsCustomerModalOpen(true);
      return;
    }
    const numQty = typeof quantity === 'number' ? quantity : parseInt(String(quantity), 10);
    if (!numQty || isNaN(numQty) || numQty <= 0) {
      setAddSuccessToast('Please enter required quantity');
      setTimeout(() => setAddSuccessToast(''), 3000);
      return;
    }
    const cleanQty = Math.max(1, numQty);
    const noteSuffix = customInquiryInstructions.trim() ? ` · Note: ${customInquiryInstructions.trim()}` : '';
    addToWishlist(product, {
      supplyMode: manufacturingMode,
      supplyPrefix,
      quantity: cleanQty,
      configSummary: `${summaryOrderLineWithoutQty}${noteSuffix}`,
      selectedWattage: cleanOption(activeWatt),
      selectedShape: cleanOption(activeShape),
      selectedBodyColor: cleanOption(activeBody),
      selectedReflector: cleanOption(activeReflector),
      selectedCct: cleanOption(activeCct),
      selectedDriver: cleanOption(activeDriver),
      formattedLine: `${supplyPrefix} - ${product.modelNumber} - ${summaryOrderLine}${noteSuffix}`
    });
    setAddSuccessToast(`Your item added in cart`);
    setTimeout(() => setAddSuccessToast(''), 3000);
  };

  const handleSelectCustomerFromModal = (cust: CartTargetCustomer) => {
    setTargetCustomer(cust);
    const numQty = typeof quantity === 'number' ? quantity : parseInt(String(quantity), 10);
    if (!numQty || isNaN(numQty) || numQty <= 0) {
      setAddSuccessToast('Please enter required quantity');
      setTimeout(() => setAddSuccessToast(''), 3000);
      return;
    }
    const cleanQty = Math.max(1, numQty);
    addToWishlist(product, {
      supplyMode: manufacturingMode,
      supplyPrefix,
      quantity: cleanQty,
      configSummary: summaryOrderLineWithoutQty,
      selectedWattage: cleanOption(activeWatt),
      selectedShape: cleanOption(activeShape),
      selectedBodyColor: cleanOption(activeBody),
      selectedReflector: cleanOption(activeReflector),
      selectedCct: cleanOption(activeCct),
      selectedDriver: cleanOption(activeDriver),
      formattedLine: `${supplyPrefix} - ${product.modelNumber} - ${summaryOrderLine}`
    });
    setAddSuccessToast(`Your item added in cart`);
    setTimeout(() => setAddSuccessToast(''), 3000);
  };

  const handleWhatsAppEnquiry = async () => {
    // Unregistered visitors must login first before sending WhatsApp enquiry from Product Detail
    if (!isAuthenticated && !currentUser && !salesRepUser && !isRepOrAdmin) {
      openAuthModal('login');
      return;
    }

    if (isOrderingBlockedDueToRep) {
      alert(`Ordering is temporarily paused because your assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive. Please contact administration.`);
      return;
    }

    const orderItems: string[] = [];
    if (showWattage && activeWatt) orderItems.push(activeWatt);
    if (showVoltage && activeVoltage) orderItems.push(activeVoltage);
    if (showShape && activeShape) orderItems.push(activeShape);
    if (showBodyColor && activeBody) orderItems.push(activeBody);
    if (showReflector && activeReflector) orderItems.push(activeReflector);
    if (!isHousingMode) {
      if (showCct && activeCct) orderItems.push(activeCct);
      if (showDriver && !is3In1Selected && activeDriver) orderItems.push(activeDriver);
    }

    const specsText = orderItems.filter(Boolean).join(' · ');
    const specPart = specsText ? ` · ${specsText}` : '';
    const cleanModel = (product.modelNumber || '').replace(/^Model\s+/i, '').trim();

    const numQty = typeof quantity === 'number' ? quantity : parseInt(String(quantity), 10);
    if (!numQty || isNaN(numQty) || numQty <= 0) {
      setAddSuccessToast('Please enter required quantity');
      setTimeout(() => setAddSuccessToast(''), 3000);
      return;
    }
    const cleanQty = Math.max(1, numQty);

    // Clean single product line: Format A (Standard Catalog)
    // [#]. [Supply Type] [Model No] [Watts] [Voltage] [Shape] [Body Color] [Reflector] [CCT Color] [Driver] [Quantity][Unit]
    const singleProductLine = formatUniversalItemLine(
      {
        modelNumber: cleanModel,
        wattage: showWattage ? activeWatt : undefined,
        shape: showShape ? activeShape : undefined,
        bodyColor: showBodyColor ? activeBody : undefined,
        reflectorColor: showReflector ? activeReflector : undefined,
        cct: !isHousingMode && showCct ? activeCct : undefined,
        driverType: !isHousingMode && showDriver && !is3In1Selected ? activeDriver : undefined,
        supplyType: supplyPrefix,
        quantity: cleanQty,
        unit: 'PCS'
      },
      {
        index: 1,
        includeIndex: true,
        includeQuantity: true
      }
    );

    // Routing sales rep phone
    const routingRepMobile = 
      assignedRep?.whatsappNumber || 
      assignedRep?.mobile || 
      currentUser?.assignedSalesRepWhatsApp || 
      currentUser?.assignedSalesRepMobile || 
      settings.whatsappNumber || 
      '';
    const cleanDigits = routingRepMobile.replace(/[^0-9]/g, '').slice(-10);
    const cleanPhone = cleanDigits ? `91${cleanDigits}` : '';

    const instructionNotes = customInquiryInstructions.trim();

    // Record into leads & CRM database
    try {
      await fetch('/api/crm/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser?.id,
          name: currentUser?.fullName || 'Website Client',
          shopName: currentUser?.shopName || 'Trade Client',
          phone: currentUser?.mobile || '',
          email: currentUser?.email || '',
          city: currentUser?.city || '',
          productName: product.name,
          modelNumber: product.modelNumber,
          productId: product.id,
          selectedVariant: `${supplyPrefix}: ${cleanModel}${specPart}`,
          quantity: cleanQty,
          inquiryItems: [{
            id: `item-${Date.now()}-1`,
            isCustom: false,
            supplyType: supplyPrefix,
            itemType: supplyPrefix,
            modelNumber: cleanModel,
            wattage: showWattage ? cleanOption(activeWatt) : undefined,
            shape: showShape ? cleanOption(activeShape) : undefined,
            bodyColor: showBodyColor ? cleanOption(activeBody) : undefined,
            reflectorColor: showReflector ? cleanOption(activeReflector) : undefined,
            cct: !isHousingMode && showCct ? cleanOption(activeCct) : undefined,
            driverType: !isHousingMode && showDriver && !is3In1Selected ? cleanOption(activeDriver) : undefined,
            productName: product.name,
            variant: formatUniversalItemLine({
              supplyType: supplyPrefix,
              modelNumber: cleanModel,
              wattage: showWattage ? cleanOption(activeWatt) : undefined,
              shape: showShape ? cleanOption(activeShape) : undefined,
              bodyColor: showBodyColor ? cleanOption(activeBody) : undefined,
              reflectorColor: showReflector ? cleanOption(activeReflector) : undefined,
              cct: !isHousingMode && showCct ? cleanOption(activeCct) : undefined,
              driverType: !isHousingMode && showDriver && !is3In1Selected ? cleanOption(activeDriver) : undefined,
              quantity: cleanQty,
              unit: 'PCS'
            }, { includeIndex: false, includeQuantity: false }),
            quantity: cleanQty,
            unit: 'PCS',
            status: 'active'
          }],
          items: [{
            id: `item-${Date.now()}-1`,
            isCustom: false,
            supplyType: supplyPrefix,
            itemType: supplyPrefix,
            modelNumber: cleanModel,
            wattage: showWattage ? cleanOption(activeWatt) : undefined,
            shape: showShape ? cleanOption(activeShape) : undefined,
            bodyColor: showBodyColor ? cleanOption(activeBody) : undefined,
            reflectorColor: showReflector ? cleanOption(activeReflector) : undefined,
            cct: !isHousingMode && showCct ? cleanOption(activeCct) : undefined,
            driverType: !isHousingMode && showDriver && !is3In1Selected ? cleanOption(activeDriver) : undefined,
            productName: product.name,
            variant: formatUniversalItemLine({
              supplyType: supplyPrefix,
              modelNumber: cleanModel,
              wattage: showWattage ? cleanOption(activeWatt) : undefined,
              shape: showShape ? cleanOption(activeShape) : undefined,
              bodyColor: showBodyColor ? cleanOption(activeBody) : undefined,
              reflectorColor: showReflector ? cleanOption(activeReflector) : undefined,
              cct: !isHousingMode && showCct ? cleanOption(activeCct) : undefined,
              driverType: !isHousingMode && showDriver && !is3In1Selected ? cleanOption(activeDriver) : undefined,
              quantity: cleanQty,
              unit: 'PCS'
            }, { includeIndex: false, includeQuantity: false }),
            quantity: cleanQty,
            unit: 'PCS',
            status: 'active'
          }],
          message: `Product Detail Direct Order: ${singleProductLine}${instructionNotes ? ` · Instructions: ${instructionNotes}` : ''}`,
          source: 'Product Detail Variant Order'
        })
      });
    } catch (e) {
      console.error('Failed to log CRM enquiry:', e);
    }

    const msgLines = [
      `🏢 *Shop:* ${currentUser?.shopName || 'B2B Client'}`,
      `📍 *City:* ${currentUser?.city || 'Surat'}`,
      singleProductLine
    ];
    if (instructionNotes) {
      msgLines.push(`📝 *Order Instructions:* ${instructionNotes}`);
    }

    const msg = msgLines.join('\n');

    if (sendWhatsapp) {
      const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
      void shareWhatsAppUrl(url, 'Share product inquiry');
    }

    // Auto-reset configuration after submission
    setQuantity('');
    setCustomInquiryInstructions('');
    setAddSuccessToast(`Order inquiry successfully registered into CRM for Model ${product.modelNumber}!`);
    setTimeout(() => setAddSuccessToast(''), 4000);
  };

  const renderSealIcon = (iconName?: string, fallbackIcon?: React.ReactNode) => {
    switch (iconName?.toLowerCase()) {
      case 'zap': return <Zap className="w-5 h-5 text-amber-600 shrink-0" />;
      case 'shield': return <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />;
      case 'cpu': return <Cpu className="w-5 h-5 text-blue-600 shrink-0" />;
      case 'sun': return <Sun className="w-5 h-5 text-amber-500 shrink-0" />;
      case 'sparkles': return <Sparkles className="w-5 h-5 text-purple-600 shrink-0" />;
      case 'factory': return <Factory className="w-5 h-5 text-slate-700 shrink-0" />;
      case 'award': return <Award className="w-5 h-5 text-emerald-600 shrink-0" />;
      case 'check': return <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />;
      case 'star': return <Star className="w-5 h-5 text-amber-500 shrink-0" />;
      default: return fallbackIcon || <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />;
    }
  };

  // Related products in the same category
  const relatedProducts = products
    .filter(p => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, 4);

  return (
    <div data-theme-scope="public" className="max-w-7xl mx-auto px-1.5 sm:px-6 py-3 sm:py-6 space-y-4 sm:space-y-6" id="product-detail-page">
      
      {/* 1. Global Breadcrumb & Back Navigation */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-2.5">
        <button
          onClick={onBack}
          data-theme-button="primary"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-950 transition-colors py-1 px-2 rounded-lg hover:bg-slate-100 cursor-pointer"
          title="Back to products list"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalogue</span>
        </button>

        <nav className="flex items-center gap-1.5 text-xs text-slate-500 truncate" aria-label="Breadcrumb">
          <button 
            onClick={() => setCurrentView('home')} 
            className="hover:text-amber-700 transition-colors cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <button 
            onClick={() => { setActiveCategoryFilter(product.categoryId); setCurrentView('products'); }} 
            className="hover:text-amber-700 transition-colors truncate max-w-[110px] sm:max-w-none cursor-pointer"
          >
            {product.categoryName}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-bold text-slate-900 truncate max-w-[130px] sm:max-w-xs">{product.modelNumber}</span>
        </nav>
      </div>

      {/* ========================================================================= */}
      {/* 2. DESKTOP VIEW (Visible on lg:block - Balanced 2-Column Showcase)         */}
      {/* ========================================================================= */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-8 items-start" id="desktop-product-view">
        
        {/* ================= LEFT COLUMN: Visual Presentation Stage ================= */}
        <div className="lg:col-span-5 space-y-4 sticky top-20">
          
          {/* Main Visual Image Card */}
          <div data-theme-surface-level="2" className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
            <div 
              onClick={() => openGallery(product, activeImageIndex)}
              className="group/detailImg relative overflow-hidden flex items-center justify-center h-[360px] cursor-zoom-in bg-slate-50/70 rounded-2xl border border-slate-100"
              title="Click photo to open full zoom viewer"
              id="desktop-main-image-box"
            >
              {/* Zoom Trigger Button */}
              <div className="absolute top-3 right-3 z-10">
                <span className="p-2 rounded-xl bg-slate-900/80 text-amber-400 backdrop-blur-xs flex items-center gap-1 text-[11px] font-bold shadow-xs group-hover/detailImg:scale-105 transition-transform">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Zoom</span>
                </span>
              </div>

              {/* Inline Chevrons for switching photos */}
              {product.images && product.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev - 1 + product.images!.length) % product.images!.length);
                    }}
                    className="absolute left-2.5 z-20 p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white backdrop-blur-xs transition-all shadow-md hover:scale-105 cursor-pointer"
                    title="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev + 1) % product.images!.length);
                    }}
                    className="absolute right-2.5 z-20 p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white backdrop-blur-xs transition-all shadow-md hover:scale-105 cursor-pointer"
                    title="Next photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* Main Visual Image */}
              {((product.images?.[activeImageIndex] || product.mainImage) || '').trim() ? (
                <img
                  src={((product.images?.[activeImageIndex] || product.mainImage) || '').trim()}
                  alt={`${product.modelNumber} - ${product.name}`}
                  className="w-full h-full object-contain rounded-xl p-3 transition-all duration-300 group-hover/detailImg:scale-105"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-300">
                  <Box className="w-16 h-16 stroke-[1.2]" />
                </div>
              )}
            </div>

            {/* Gallery Thumbnails */}
            {product.images && product.images.filter(img => Boolean(img && img.trim())).length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pt-1">
                {product.images.filter(img => Boolean(img && img.trim())).map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`w-14 h-14 rounded-xl border p-1 bg-white cursor-pointer transition-all shrink-0 ${
                      activeImageIndex === idx 
                        ? 'border-amber-500 ring-2 ring-amber-500/30 shadow-xs scale-105' 
                        : 'border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-300'
                    }`}
                    title={`Photo ${idx + 1}`}
                  >
                    <img src={img.trim()} alt={`thumb-${idx}`} loading="lazy" decoding="async" className="w-full h-full object-contain rounded-lg" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quality Seals (surges, lumens) directly under the image */}
          {product.showQualitySeals !== false && product.showHighlightsCards !== false && (product.showQualitySeal1 !== false || product.showQualitySeal2 !== false) && (
            <div className={`grid ${product.showQualitySeal1 !== false && product.showQualitySeal2 !== false ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
              {product.showQualitySeal1 !== false && (
                <div data-theme-surface-level="2" className="p-3 bg-white border border-slate-200/90 rounded-2xl flex items-center gap-2.5 shadow-2xs">
                  {renderSealIcon(product.qualitySealIcon1, <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />)}
                  <div className="text-[11px] leading-tight min-w-0">
                    <span className="font-bold text-slate-900 block truncate">{product.qualitySealText1 || settings.productPageDefaultSeal1Text || 'Up to 4KV Surge'}</span>
                    <span className="text-slate-500 truncate block">{product.qualitySealSubtext1 || settings.productPageDefaultSeal1Subtext || 'High voltage protection'}</span>
                  </div>
                </div>
              )}

              {product.showQualitySeal2 !== false && (
                <div data-theme-surface-level="2" className="p-3 bg-white border border-slate-200/90 rounded-2xl flex items-center gap-2.5 shadow-2xs">
                  {renderSealIcon(product.qualitySealIcon2, <Zap className="w-5 h-5 text-amber-600 shrink-0" />)}
                  <div className="text-[11px] leading-tight min-w-0">
                    <span className="font-bold text-slate-900 block truncate">{product.qualitySealText2 || settings.productPageDefaultSeal2Text || '130 Lumens/Watt'}</span>
                    <span className="text-slate-500 truncate block">{product.qualitySealSubtext2 || settings.productPageDefaultSeal2Subtext || 'High efficiency output'}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Architectural Construction Highlights Card */}
          <div data-theme-surface-level="2" className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 space-y-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Factory className="w-3.5 h-3.5 text-amber-600" />
              <span>Manufacturing & Engineering Specs</span>
            </h3>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div data-theme-surface-level="3" className="p-2 bg-white rounded-xl border border-slate-100 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-slate-700 font-medium">ADC12 Die-Cast Housing</span>
              </div>
              <div data-theme-surface-level="3" className="p-2 bg-white rounded-xl border border-slate-100 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-slate-700 font-medium">Optical Grade Reflector</span>
              </div>
              <div data-theme-surface-level="3" className="p-2 bg-white rounded-xl border border-slate-100 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-slate-700 font-medium">Heavy Duty Heatsink</span>
              </div>
              <div data-theme-surface-level="3" className="p-2 bg-white rounded-xl border border-slate-100 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-slate-700 font-medium">Easy OEM Assembly</span>
              </div>
            </div>
          </div>

          {/* 4. TECHNICAL SPECIFICATIONS DATASHEET TABLE (Placed on Left Column below Manufacturing & Engineering Specs) */}
          {product.showSpecificationsTable !== false && product.showTechSpecsTable !== false && (
            <div data-theme-surface-level="2" className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-3" id="desktop-technical-specs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    Engineering Datasheet
                  </span>
                  <h2 className="text-base font-bold text-slate-900">
                    {product.techSpecsTitle || 'Specifications & Materials'}
                  </h2>
                </div>
                <span className="text-xs text-slate-400 font-mono">B2B Datasheet</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {product.shape && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Shape</span>
                    <span className="font-bold text-slate-900">{product.shape}</span>
                  </div>
                )}
                {product.ledType && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">LED Type</span>
                    <span className="font-bold text-slate-900">{product.ledType}</span>
                  </div>
                )}
                {product.bodyColor && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Body Finish</span>
                    <span className="font-bold text-slate-900">{product.bodyColor}</span>
                  </div>
                )}
                {product.reflectorColor && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Reflector</span>
                    <span className="font-bold text-slate-900">{product.reflectorColor}</span>
                  </div>
                )}
                {product.beamAngle && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Beam Angle</span>
                    <span className="font-bold text-slate-900">{product.beamAngle}</span>
                  </div>
                )}
                {product.cri && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">CRI</span>
                    <span className="font-bold text-slate-900">{product.cri}</span>
                  </div>
                )}
                {product.driverOption && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Driver</span>
                    <span className="font-bold text-slate-900 text-right">{product.driverOption}</span>
                  </div>
                )}
                {product.brightness && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Luminous Efficacy</span>
                    <span className="font-bold text-slate-900">{product.brightness}</span>
                  </div>
                )}
                {product.bodyMaterial && (
                  <div data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">Body Material</span>
                    <span className="font-bold text-slate-900">{product.bodyMaterial}</span>
                  </div>
                )}
                {product.specifications?.filter(spec => {
                  const n = (spec.name || '').toLowerCase().trim();
                  return !['shape', 'body color', 'body colour', 'driver', 'driver option', 'use driver', 'cri', 'cct', 'wattage', 'reflector', 'reflector color', 'beam angle', 'brightness', 'led type', 'body material'].includes(n);
                }).map((spec, sIdx) => (
                  <div key={sIdx} data-theme-surface-level="3" className="p-2.5 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                    <span className="text-slate-500 font-medium">{spec.name}</span>
                    <span className="font-bold text-slate-900 text-right">{spec.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ================= RIGHT COLUMN: Identity, Customization, CTAs & Datasheet ================= */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* 1. Header Card: Model Number & Product Title */}
          <div data-theme-surface-level="2" className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3.5 py-1 bg-slate-950 text-amber-400 font-mono font-black text-sm rounded-xl tracking-wider shadow-2xs">
                  {product.modelNumber}
                </span>
                <span className="px-3 py-1 bg-amber-50 text-amber-900 border border-amber-200/80 font-bold text-xs rounded-xl">
                  {product.categoryName}
                </span>
                {product.wattage && (
                  <span className="px-3 py-1 bg-slate-100 text-slate-800 border border-slate-200 font-bold text-xs rounded-xl flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500" />
                    <span>{product.wattage}</span>
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-500 font-medium">
                Surat, Gujarat • OEM SKD & Housing
              </div>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight leading-tight">
                {product.name}
              </h1>
              {product.showShortDescription !== false && (product.shortDescription || product.description) && (
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                  {product.shortDescription || product.description}
                </p>
              )}
            </div>

            {/* Quick Spec Badges */}
            {product.showSpecBadges !== false && (
              <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                {product.wattage && (
                  <span className="px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 font-bold text-xs rounded-xl flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    <span>{product.wattage}</span>
                  </span>
                )}
                {product.cct && (
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-800 border border-slate-200 font-semibold text-xs rounded-xl">
                    CCT: {product.cct}
                  </span>
                )}
                {product.brightness && (
                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 font-semibold text-xs rounded-xl">
                    {product.brightness}
                  </span>
                )}
                {product.cri && (
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-800 border border-slate-200 font-semibold text-xs rounded-xl">
                    CRI: {product.cri}
                  </span>
                )}
                {product.beamAngle && (
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-800 border border-slate-200 font-semibold text-xs rounded-xl">
                    Beam: {product.beamAngle}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 2. SUPPLY METHOD & SPECIFICATIONS CARD */}
          <div data-theme-surface-level="2" className="bg-white border-2 border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600">
                  <Sliders className="w-4 h-4" />
                </span>
                <span className="font-extrabold text-sm text-slate-900">
                  Select Supply Method & Configuration
                </span>
              </div>

              <span className="px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 text-xs font-black rounded-xl flex items-center gap-1.5 shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Format: {supplyPrefix}</span>
              </span>
            </div>

            {/* Supply Method Option Buttons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>Supply Format</span>
                </span>
                <span className="text-slate-400 text-[11px]">Select manufacturing option</span>
              </div>

              <div className={`grid gap-2.5 ${
                availableModesCount === 1 ? 'grid-cols-1' : (availableModesCount === 2 ? 'grid-cols-2' : 'grid-cols-3')
              }`}>
                {/* 1. Finish */}
                {allowFinished && (
                  <button
                    type="button"
                    onClick={() => setManufacturingMode('finished')}
                    aria-pressed={manufacturingMode === 'finished'}
                    data-theme-stage-tab="true"
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      manufacturingMode === 'finished'
                        ? 'bg-blue-50/90 border-blue-600 text-blue-950 ring-2 ring-blue-500/20 shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold text-xs">Finish Ready</span>
                      <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                        manufacturingMode === 'finished' ? 'bg-blue-600 text-white' : 'border border-slate-300'
                      }`}>
                        {manufacturingMode === 'finished' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 leading-tight line-clamp-1">
                      {settings.hocBrandName || 'HOC Light'} (Ready)
                    </span>
                  </button>
                )}

                {/* 2. Complete SKD */}
                {allowSkd && (
                  <button
                    type="button"
                    onClick={() => setManufacturingMode('skd')}
                    aria-pressed={manufacturingMode === 'skd'}
                    data-theme-stage-tab="true"
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      manufacturingMode === 'skd'
                        ? 'bg-amber-50/90 border-amber-600 text-amber-950 ring-2 ring-amber-500/20 shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold text-xs">SKD</span>
                      <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                        manufacturingMode === 'skd' ? 'bg-amber-600 text-white' : 'border border-slate-300'
                      }`}>
                        {manufacturingMode === 'skd' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 leading-tight line-clamp-1">
                      {settings.lactoBrandName || 'Lacto'} (Kit)
                    </span>
                  </button>
                )}

                {/* 3. Housing */}
                {allowHousing && (
                  <button
                    type="button"
                    onClick={() => setManufacturingMode('housing')}
                    aria-pressed={manufacturingMode === 'housing'}
                    data-theme-stage-tab="true"
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      manufacturingMode === 'housing'
                        ? 'bg-slate-900 border-slate-900 text-white ring-2 ring-slate-700 shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold text-xs">Housing Body</span>
                      <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                        manufacturingMode === 'housing' ? 'bg-amber-400 text-slate-950' : 'border border-slate-300'
                      }`}>
                        {manufacturingMode === 'housing' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <span className={`text-[10px] mt-1 leading-tight line-clamp-1 ${
                      manufacturingMode === 'housing' ? 'text-slate-300' : 'text-slate-500'
                    }`}>
                      {settings.lactoBrandName || 'Lacto'} (Body)
                    </span>
                  </button>
                )}
              </div>

              {/* Mode Context Description */}
              {manufacturingMode === 'skd' && (
                <div className="text-xs text-amber-900 bg-amber-50/90 p-2.5 rounded-xl border border-amber-200/80 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Complete Knocked-Down SKD kit with housing, optics & mounting clips for OEM assembly.</span>
                </div>
              )}
              {manufacturingMode === 'housing' && (
                <div className="text-xs text-slate-700 bg-slate-100 p-2.5 rounded-xl border border-slate-200 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>ADC12 die-cast housing & heatsink body only (supplied without LED chip and driver).</span>
                </div>
              )}
            </div>

            {/* Specifications Dropdowns Grid */}
            {product.showVariantCustomizer !== false && (showShape || showBodyColor || showReflector || showWattage || showCct || showDriver) && (
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-slate-600" />
                  <span>Product Attributes & Options</span>
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {/* Shape */}
                  {showShape && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <CircleDot className="w-3 h-3 text-indigo-600" />
                        <span>Shape</span>
                      </label>
                      <div className="relative">
                        <select
                          value={selectedShape}
                          onChange={(e) => setSelectedShape(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-200 hover:border-amber-400 rounded-xl font-semibold text-slate-900 focus:outline-hidden cursor-pointer appearance-none pr-6 text-xs"
                        >
                          {options.shapes.map((shp, idx) => (
                            <option key={idx} value={shp}>{shp}</option>
                          ))}
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                      </div>
                    </div>
                  )}

                  {/* Body Color */}
                  {showBodyColor && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <Palette className="w-3 h-3 text-slate-500" />
                        <span>Body Color</span>
                      </label>
                      <div className="relative">
                        <select
                          value={selectedBodyColor}
                          onChange={(e) => setSelectedBodyColor(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-200 hover:border-amber-400 rounded-xl font-semibold text-slate-900 focus:outline-hidden cursor-pointer appearance-none pr-6 text-xs"
                        >
                          {options.bodyColors.map((color, idx) => (
                            <option key={idx} value={color}>{color}</option>
                          ))}
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                      </div>
                    </div>
                  )}

                  {/* Reflector */}
                  {showReflector && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <Layers className="w-3 h-3 text-amber-600" />
                        <span>Reflector</span>
                      </label>
                      <div className="relative">
                        <select
                          value={selectedReflector}
                          onChange={(e) => setSelectedReflector(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-200 hover:border-amber-400 rounded-xl font-semibold text-slate-900 focus:outline-hidden cursor-pointer appearance-none pr-6 text-xs"
                        >
                          {options.reflectorColors.map((reflector, idx) => (
                            <option key={idx} value={reflector}>{reflector}</option>
                          ))}
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                      </div>
                    </div>
                  )}

                  {/* Wattage */}
                  {showWattage && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-600" />
                        <span>Wattage</span>
                      </label>
                      <div className="relative">
                        <select
                          value={selectedWattage}
                          onChange={(e) => handleWattageSelect(e.target.value)}
                          className="w-full p-2 bg-slate-50 border border-slate-200 hover:border-amber-400 rounded-xl font-semibold text-slate-900 focus:outline-hidden cursor-pointer appearance-none pr-6 text-xs"
                        >
                          {options.wattages.map((watt, idx) => (
                            <option key={idx} value={watt}>{watt}</option>
                
          ))}
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                      </div>
                    </div>
                  )}

                  {/* Voltage */}
                  {showVoltage && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1"><Zap className="w-3 h-3 text-blue-600" /><span>Voltage</span></label>
                      <select
                        value={selectedVoltage}
                        onChange={event => {
                          const voltage = event.target.value;
                          setSelectedVoltage(voltage);
                          const validDrivers = getCompatibleDrivers(options.drivers, product?.modelNumber, selectedCct, comprehensiveLogic, voltage, selectedWattage);
                          setSelectedDriver(getValidSelectionOrFirst(selectedDriver, validDrivers));
                        }}
                        className="w-full p-2 bg-slate-50 border border-slate-200 hover:border-amber-400 rounded-xl font-semibold text-slate-900 focus:outline-hidden cursor-pointer text-xs"
                      >
                        {options.voltages.map((voltage, index) => <option key={index} value={voltage}>{voltage}</option>)}
                      </select>
                    </div>
                  )}

                  {/* CCT */}
                  {showCct && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <Sun className="w-3 h-3 text-amber-500" />
                        <span>Color Temp</span>
                      </label>
                      <div className="relative">
                        <select
                          value={isHousingMode ? 'Housing Only' : (compatibleCcts.length === 0 ? '' : selectedCct)}
                          disabled={isHousingMode || compatibleCcts.length === 0}
                          onChange={(e) => handleCctSelect(e.target.value)}
                          className={`w-full p-2 border rounded-xl font-semibold text-xs appearance-none pr-6 ${
                            isHousingMode || compatibleCcts.length === 0
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                              : (!selectedCct ? 'bg-amber-50/50 border-amber-400 text-slate-900 cursor-pointer hover:border-amber-400' : 'bg-slate-50 border-slate-200 text-slate-900 cursor-pointer hover:border-amber-400')
                          }`}
                        >
                          {isHousingMode ? (
                            <option value="Housing Only">Without LED</option>
                          ) : compatibleCcts.length === 0 ? (
                            <option value="" disabled>Blocked by Rule (Not Available)</option>
                          ) : (
                            <>
                              {!selectedCct && <option value="">-- Choose Compatible CCT --</option>}
                              {compatibleCcts.map((cct, idx) => (
                                <option key={idx} value={cct}>{cct}</option>
                              ))}
                            </>
                          )}
                        </select>
                        {!isHousingMode && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Driver */}
                  {showDriver && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 flex items-center gap-1">
                        <Cpu className="w-3 h-3 text-blue-600" />
                        <span>LED Driver</span>
                      </label>
                      <div className="relative">
                        <select
                          value={isHousingMode ? 'Without Driver' : (compatibleDrivers.length === 0 ? '' : selectedDriver)}
                          disabled={isHousingMode || compatibleDrivers.length === 0}
                          onChange={(e) => setSelectedDriver(e.target.value)}
                          className={`w-full p-2 border rounded-xl font-semibold text-xs appearance-none pr-6 ${
                            isHousingMode || compatibleDrivers.length === 0
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                              : 'bg-slate-50 border-slate-200 text-slate-900 cursor-pointer hover:border-amber-400'
                          }`}
                        >
                          {isHousingMode ? (
                            <option value="Without Driver">Without Driver</option>
                          ) : compatibleDrivers.length === 0 ? (
                            <option value="" disabled>Blocked by Rule (Not Available)</option>
                          ) : (
                            compatibleDrivers.map((drv, idx) => (
                              <option key={idx} value={drv}>{drv}</option>
                            ))
                          )}
                        </select>
                        {!isHousingMode && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[10px]">▼</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Quantity Stepper & Order Config Row */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-800">
                  Enter Your Quantity
                </label>
                <div className="text-[11px] text-slate-500">
                  Selected: [{supplyPrefix}] • {selectedSummaryOrderLine}
                </div>
              </div>

              <div className="flex items-center shrink-0">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  placeholder="Qty"
                  value={quantity}
                  onKeyDown={blockNonIntegerQuantityKeys}
                  onChange={(e) => {
                    const digits = sanitizeIntegerQuantityInput(e.target.value);
                    setQuantity(digits === '' ? '' : parseInt(digits, 10));
                  }}
                  className="w-24 text-center py-1.5 bg-slate-50 border border-slate-300 font-extrabold text-sm rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
            </div>
          </div>

          {/* 3. CUSTOM INQUIRY & ORDER INSTRUCTIONS TEXT BOX (Above WhatsApp & RFQ buttons for all users) */}
          <div data-theme-surface-level="2" className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-700" />
                <span>Custom Inquiry & Order Instructions</span>
              </label>
              <span className="text-[10px] text-amber-700 font-semibold bg-amber-100/70 px-2 py-0.5 rounded-full">
                Included in Single Share & RFQ
              </span>
            </div>
            <textarea
              value={customInquiryInstructions}
              onChange={(e) => setCustomInquiryInstructions(e.target.value)}
              placeholder="Enter custom specifications, preferred driver/CCT, urgent delivery timeline, packaging, or notes for this model..."
              rows={2}
              className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:ring-1 focus:ring-amber-500 outline-none resize-none transition-all shadow-2xs"
            />
          </div>

          {/* 4. PRIMARY ACTION BLOCK */}
          <div className="space-y-3" id="desktop-action-buttons">
            {isRepOrAdmin ? (
              /* For Sales Reps & Admins: "Share with Client" and "Add to Customer Cart" */
              <div data-theme-surface-level="2" className="border rounded-3xl p-5 space-y-3.5 shadow-xl">
                <div>
                  <div className="font-extrabold text-sm sm:text-base text-[var(--theme-accent)] flex items-center gap-2">
                    <Share2 className="w-5 h-5 text-[var(--theme-accent)]" />
                    <span>Trade Model Dispatch & Single / Multi-Model Share</span>
                  </div>
                  <div className="text-xs text-[var(--theme-muted)] mt-1">
                    Share single model blueprint with your notes or compile multi-fixture wholesale cart for your customer
                  </div>
                </div>

                {targetCustomer && (
                  <div data-theme-surface-level="3" className="flex items-center justify-between px-3.5 py-2 border rounded-xl text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                      <span data-theme-foreground="secondary" className="truncate">
                        Active Cart for: <strong data-theme-foreground="accent">{targetCustomer.shopName}</strong> ({targetCustomer.city})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {wishlistCount === 0 && <button type="button" onClick={() => setTargetCustomer(null)} data-theme-button="ghost" className="font-bold underline cursor-pointer">Clear</button>}
                      <button type="button" onClick={() => setIsCustomerModalOpen(true)} data-theme-button="ghost" className="font-bold underline cursor-pointer">Change</button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsShareModalOpen(true)}
                    data-theme-button="secondary"
                    className="py-3.5 px-4 font-black text-sm rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all cursor-pointer"
                    title="Share single product recommendation with instructions"
                  >
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>Share with Client</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRepAddToCart}
                    data-theme-button="primary" className="py-3.5 px-4 font-black text-sm rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4 text-[var(--theme-button-text,#fff)] shrink-0" />
                    <span>Add to Cart</span>
                  </button>
                </div>

                {addSuccessToast && (
                  <div className="p-3 bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 rounded-xl text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
                    <span>✓ {addSuccessToast}</span>
                    <button
                      type="button"
                      onClick={openWishlist}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-black cursor-pointer shrink-0"
                    >
                      Open Cart ({wishlistCount})
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* For Customers & Visitors: WhatsApp Enquiry + Add to Cart RFQ */
              <div className="space-y-3">
                {isOrderingBlockedDueToRep && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-1 text-xs text-amber-950">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Ordering Temporarily Paused</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Your shop is linked to Sales Representative <strong>{assignedRep?.name || 'Representative'}</strong>, whose account is currently inactive. You can continue viewing products, but order placement is held.
                    </p>
                  </div>
                )}

                {/* WhatsApp Notification Option */}
                <WhatsAppToggleCheckbox
                  checked={sendWhatsapp}
                  onChange={setSendWhatsapp}
                  label="Send WhatsApp Notification"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Send WhatsApp / CRM Enquiry */}
                  {product.showWhatsAppButton !== false && (
                    <button
                      type="button"
                      disabled={isOrderingBlockedDueToRep}
                      onClick={handleWhatsAppEnquiry}
                      data-theme-button={!isOrderingBlockedDueToRep && sendWhatsapp ? 'whatsapp' : (!isOrderingBlockedDueToRep ? 'secondary' : undefined)}
                      className={`py-3.5 px-5 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-md transition-all ${
                        isOrderingBlockedDueToRep
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
                          : sendWhatsapp
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer hover:scale-[1.01]'
                            : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer hover:scale-[1.01]'
                      }`}
                      title={isOrderingBlockedDueToRep ? "Ordering paused due to inactive representative" : "Submit trade inquiry with selected configuration"}
                    >
                      {isOrderingBlockedDueToRep ? (
                        <>
                          <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>Ordering Paused</span>
                        </>
                      ) : (
                        <>
                          {sendWhatsapp ? <MessageSquare className="w-5 h-5 fill-white shrink-0" /> : <FileText className="w-5 h-5 text-amber-400 shrink-0" />}
                          <span>{sendWhatsapp ? 'Send Inquiry on WhatsApp' : 'Submit Inquiry to CRM'}</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Add to Cart / RFQ */}
                  <button
                    type="button"
                    disabled={isOrderingBlockedDueToRep}
                    data-theme-button={!isOrderingBlockedDueToRep ? 'primary' : undefined}
                    onClick={() => {
                      if (isOrderingBlockedDueToRep) {
                        alert(`Ordering is temporarily paused because your assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive.`);
                        return;
                      }
                      const numQty = typeof quantity === 'number' ? quantity : parseInt(String(quantity), 10);
                      if (!numQty || isNaN(numQty) || numQty <= 0) {
                        setAddSuccessToast('Please enter required quantity');
                        setTimeout(() => setAddSuccessToast(''), 3000);
                        return;
                      }
                      const cleanQty = Math.max(1, numQty);
                      const noteSuffix = customInquiryInstructions.trim() ? ` · Note: ${customInquiryInstructions.trim()}` : '';
                      addToWishlist(product, {
                        supplyMode: manufacturingMode,
                        supplyPrefix,
                        quantity: cleanQty,
                        configSummary: `${summaryOrderLineWithoutQty}${noteSuffix}`,
                        selectedWattage: cleanOption(activeWatt),
                        selectedShape: cleanOption(activeShape),
                        selectedBodyColor: cleanOption(activeBody),
                        selectedReflector: cleanOption(activeReflector),
                        selectedCct: cleanOption(activeCct),
                        selectedDriver: cleanOption(activeDriver),
                        formattedLine: `${supplyPrefix} - ${product.modelNumber} - ${summaryOrderLine}${noteSuffix}`
                      });
                      setAddSuccessToast(`Your item added in cart`);
                      setTimeout(() => setAddSuccessToast(''), 3000);
                    }}
                    className={`py-3.5 px-5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-md ${
                      isOrderingBlockedDueToRep
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
                        : 'bg-blue-600 hover:bg-blue-500 text-white hover:scale-[1.01] cursor-pointer'
                    }`}
                  >
                    {isOrderingBlockedDueToRep ? (
                      <>
                        <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>Ordering Paused</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-4 h-4 shrink-0" />
                        <span>Add to Cart / RFQ{quantity ? ` (${quantity} pcs)` : ''}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Optional Direct Phone & Formal Written Quote */}
            {!isRepOrAdmin && ((product.showDirectPhoneButton === true) || (product.showEmailQuoteButton === true)) && (
              <div className="grid grid-cols-2 gap-3">
                {product.showDirectPhoneButton === true && (
                  <a
                    href={`tel:${(settings.phone || '').replace(/[^0-9+]/g, '')}`}
                    data-theme-button="call"
                    className="flex items-center justify-center gap-2 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-300 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Call Factory</span>
                  </a>
                )}
                {product.showEmailQuoteButton === true && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated && !currentUser && !salesRepUser && !isRepOrAdmin) {
                        openAuthModal('login');
                        return;
                      }
                      openEnquiryModal(product, `${summaryOrderLine}`);
                    }}
                    data-theme-button="secondary"
                    className="flex items-center justify-center gap-2 py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-xl text-xs font-bold border border-amber-300 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="truncate">Request Written Quote</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 5. Features & Description */}
          {product.showFeatures !== false && product.features && product.features.length > 0 && (
            <div data-theme-surface-level="2" className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {product.featuresTitle || 'Key Architectural Features'}
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                {product.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MOBILE VIEW (Visible on block lg:hidden - Optimized for Zero Blank Space)*/}
      {/* ========================================================================= */}
      <div className="block lg:hidden space-y-3.5" id="mobile-product-view">
        
        {/* Mobile Product Visual Card */}
        <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3 border border-slate-200 shadow-2xs space-y-2">
          <div 
            onClick={() => openGallery(product, activeImageIndex)}
            className="relative overflow-hidden flex items-center justify-center h-[260px] bg-slate-50 rounded-xl border border-slate-100 cursor-zoom-in"
          >
            {/* Zoom Badge */}
            <div className="absolute top-2.5 right-2.5 z-10">
              <span className="p-1.5 px-2 rounded-lg bg-slate-900/80 text-amber-400 text-[10px] font-bold flex items-center gap-1">
                <ZoomIn className="w-3 h-3" />
                <span>Zoom</span>
              </span>
            </div>

            {/* Model Badge Overlay on Image */}
            <div className="absolute top-2.5 left-2.5 z-10">
              <span className="px-2.5 py-0.5 bg-slate-950/90 text-amber-400 font-mono font-black text-[11px] rounded-lg shadow-xs">
                {product.modelNumber}
              </span>
            </div>

            {/* Inline Navigation Chevrons */}
            {product.images && product.images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImageIndex((prev) => (prev - 1 + product.images!.length) % product.images!.length);
                  }}
                  className="absolute left-2 z-20 p-1.5 rounded-full bg-slate-900/60 text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImageIndex((prev) => (prev + 1) % product.images!.length);
                  }}
                  className="absolute right-2 z-20 p-1.5 rounded-full bg-slate-900/60 text-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {((product.images?.[activeImageIndex] || product.mainImage) || '').trim() ? (
              <img
                src={((product.images?.[activeImageIndex] || product.mainImage) || '').trim()}
                alt={product.name}
                className="w-full h-full object-contain rounded-xl p-2"
              />
            ) : null}
          </div>

          {/* Mini-Thumbnails Strip */}
          {product.images && product.images.filter(img => Boolean(img && img.trim())).length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {product.images.filter(img => Boolean(img && img.trim())).map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  className={`w-11 h-11 rounded-lg border p-0.5 bg-white shrink-0 ${
                    activeImageIndex === idx ? 'border-amber-500 ring-2 ring-amber-500/30' : 'border-slate-200 opacity-60'
                  }`}
                >
                  <img src={img.trim()} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain rounded-md" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mobile Product Header & Title */}
        <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 font-bold text-[11px] rounded-lg">
              {product.categoryName}
            </span>
            {product.wattage && (
              <span className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-200 font-bold text-[11px] rounded-lg flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-500" />
                <span>{product.wattage}</span>
              </span>
            )}
            <span className="ml-auto text-[10px] text-slate-400 font-medium">B2B Catalogue</span>
          </div>

          <div>
            <h1 className="text-lg font-black text-slate-950 leading-snug">
              {product.name}
            </h1>
            {product.showShortDescription !== false && (product.shortDescription || product.description) && (
              <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                {product.shortDescription || product.description}
              </p>
            )}
          </div>
        </div>

        {/* Mobile Supply Method - Compact 3-way Segmented Control (Zero wasted vertical space) */}
        <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-amber-600" />
              <span>Supply Method</span>
            </span>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
              Selected: {supplyPrefix}
            </span>
          </div>

          {/* Segmented 3-tab bar */}
          <div data-theme-supply-method-tabs data-theme-surface-level="3" className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {allowFinished && (
              <button
                type="button"
                onClick={() => setManufacturingMode('finished')}
                aria-pressed={manufacturingMode === 'finished'}
                data-theme-stage-tab="true"
                className={`py-2 px-1 text-center rounded-lg text-xs font-black transition-all cursor-pointer ${
                  manufacturingMode === 'finished'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Finish
              </button>
            )}
            {allowSkd && (
              <button
                type="button"
                onClick={() => setManufacturingMode('skd')}
                aria-pressed={manufacturingMode === 'skd'}
                data-theme-stage-tab="true"
                className={`py-2 px-1 text-center rounded-lg text-xs font-black transition-all cursor-pointer ${
                  manufacturingMode === 'skd'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                SKD
              </button>
            )}
            {allowHousing && (
              <button
                type="button"
                onClick={() => setManufacturingMode('housing')}
                aria-pressed={manufacturingMode === 'housing'}
                data-theme-stage-tab="true"
                className={`py-2 px-1 text-center rounded-lg text-xs font-black transition-all cursor-pointer ${
                  manufacturingMode === 'housing'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Housing
              </button>
            )}
          </div>

          <div className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-xl border border-slate-100 leading-tight">
            {manufacturingMode === 'finished' && `Supplied fully assembled & factory tested as ${settings.hocBrandName || 'HOC Light'}.`}
            {manufacturingMode === 'skd' && `Supplied as complete knocked-down SKD kit by ${settings.lactoBrandName || 'Lacto Enterprise'}.`}
            {manufacturingMode === 'housing' && `Supplied as ADC12 die-cast housing & heatsink body only.`}
          </div>
        </div>

        {/* Mobile Product Specifications (Compact 2-Column Grid) */}
        {product.showVariantCustomizer !== false && (
          <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2">
            <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1">
              <Sliders className="w-3.5 h-3.5 text-slate-600" />
              <span>Specifications & Options</span>
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {showShape && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Shape</label>
                  <select
                    value={selectedShape}
                    onChange={(e) => setSelectedShape(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs"
                  >
                    {options.shapes.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              {showBodyColor && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Body Color</label>
                  <select
                    value={selectedBodyColor}
                    onChange={(e) => setSelectedBodyColor(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs"
                  >
                    {options.bodyColors.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              {showReflector && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Reflector</label>
                  <select
                    value={selectedReflector}
                    onChange={(e) => setSelectedReflector(e.target.value)}
                    className="w-full p-2 bg-slate-50 border bord
er-slate-200 rounded-xl font-semibold text-slate-900 text-xs"
                  >
                    {options.reflectorColors.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              {showWattage && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Wattage</label>
                  <select
                    value={selectedWattage}
                    onChange={(e) => handleWattageSelect(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs"
                  >
                    {options.wattages.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
                </div>
              )}

              {showVoltage && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Voltage</label>
                  <select
                    value={selectedVoltage}
                    onChange={(e) => {
                      const voltage = e.target.value;
                      setSelectedVoltage(voltage);
                      const validDrivers = getCompatibleDrivers(options.drivers, product?.modelNumber, selectedCct, comprehensiveLogic, voltage, selectedWattage);
                      setSelectedDriver(getValidSelectionOrFirst(selectedDriver, validDrivers));
                    }}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs"
                  >
                    {options.voltages.map((voltage, index) => <option key={index} value={voltage}>{voltage}</option>)}
                  </select>
                </div>
              )}

              {showCct && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Color Temp</label>
                  <select
                    value={isHousingMode ? 'Housing' : selectedCct}
                    disabled={isHousingMode}
                    onChange={(e) => handleCctSelect(e.target.value)}
                    className={`w-full p-2 bg-slate-50 border rounded-xl font-semibold text-slate-900 text-xs disabled:opacity-50 ${
                      !selectedCct ? 'border-amber-400 bg-amber-50/50' : 'border-slate-200'
                    }`}
                  >
                    {isHousingMode ? (
                      <option value="Housing">No LED</option>
                    ) : (
                      <>
                        {!selectedCct && <option value="">-- Choose Compatible CCT --</option>}
                        {compatibleCcts.map((s, i) => <option key={i} value={s}>{s}</option>)}
                      </>
                    )}
                  </select>
                </div>
              )}



              {showDriver && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Driver</label>
                  <select
                    value={isHousingMode ? 'No Driver' : selectedDriver}
                    disabled={isHousingMode}
                    onChange={(e) => setSelectedDriver(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs disabled:opacity-50"
                  >
                    {isHousingMode ? (
                      <option value="No Driver">No Driver</option>
                    ) : (
                      compatibleDrivers.map((s, i) => <option key={i} value={s}>{s}</option>)
                    )}
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Quantity & Actions Block */}
        <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3.5 border-2 border-amber-500/40 shadow-xs space-y-3">
          
          {/* Stepper Quantity */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              Enter Your Quantity
            </span>
            <div className="flex items-center">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="Qty"
                value={quantity}
                onKeyDown={blockNonIntegerQuantityKeys}
                onChange={(e) => {
                  const digits = sanitizeIntegerQuantityInput(e.target.value);
                  setQuantity(digits === '' ? '' : parseInt(digits, 10));
                }}
                className="w-20 text-center py-1 bg-slate-50 border border-slate-300 font-bold text-xs rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          {/* Primary Action Button */}
          {isRepOrAdmin ? (
            <div className="space-y-2">
              {targetCustomer && (
                <div data-theme-surface-level="3" className="flex items-center justify-between px-3 py-1.5 border rounded-xl text-[11px]">
                  <span data-theme-foreground="secondary" className="truncate">
                    Cart for: <strong data-theme-foreground="accent">{targetCustomer.shopName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCustomerModalOpen(true)}
                    data-theme-button="ghost"
                    className="font-bold underline shrink-0 ml-1 cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(true)}
                  data-theme-button="primary" className="w-full py-3 px-2 font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md cursor-pointer truncate"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Share Single</span>
                </button>

                <button
                  type="button"
                  onClick={handleRepAddToCart}
                  data-theme-button="secondary"
                  data-product-add-to-cart="true"
                  className="w-full py-3 px-2 font-black text-xs rounded-xl border flex items-center justify-center gap-1.5 shadow-md cursor-pointer truncate transition-all"
                >
                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Add to Cart</span>
                </button>
              </div>

              {addSuccessToast && (
                <div className="p-2.5 bg-emerald-950 text-emerald-200 border border-emerald-500/50 rounded-xl text-[11px] font-bold flex items-center justify-between gap-1">
                  <span className="truncate">✓ {addSuccessToast}</span>
                  <button
                    type="button"
                    onClick={openWishlist}
                    className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-black cursor-pointer shrink-0"
                  >
                    Cart ({wishlistCount})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {isOrderingBlockedDueToRep ? (
                <div className="p-2 bg-amber-500/10 border border-amber-500/40 rounded-xl flex items-center justify-center gap-1.5 text-xs text-amber-800 font-bold">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Ordering Paused: Rep Inactive</span>
                </div>
              ) : (
                <>
                  {product.showWhatsAppButton !== false && (
                    <button
                      type="button"
                      onClick={handleWhatsAppEnquiry}
                      data-theme-button="whatsapp"
                      className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 fill-white shrink-0" />
                      <span>Send Inquiry on WhatsApp</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-theme-button="primary"
                    onClick={() => {
                      const numQty = typeof quantity === 'number' ? quantity : parseInt(String(quantity), 10);
                      if (!numQty || isNaN(numQty) || numQty <= 0) {
                        setAddSuccessToast('Please enter required quantity');
                        setTimeout(() => setAddSuccessToast(''), 3000);
                        return;
                      }
                      const cleanQty = Math.max(1, numQty);
                      const noteSuffix = customInquiryInstructions.trim() ? ` · Note: ${customInquiryInstructions.trim()}` : '';
                      addToWishlist(product, {
                        supplyMode: manufacturingMode,
                        supplyPrefix,
                        quantity: cleanQty,
                        configSummary: `${summaryOrderLineWithoutQty}${noteSuffix}`,
                        selectedWattage: cleanOption(activeWatt),
                        selectedShape: cleanOption(activeShape),
                        selectedBodyColor: cleanOption(activeBody),
                        selectedReflector: cleanOption(activeReflector),
                        selectedCct: cleanOption(activeCct),
                        selectedDriver: cleanOption(activeDriver),
                        formattedLine: `${supplyPrefix} - ${product.modelNumber} - ${summaryOrderLine}${noteSuffix}`
                      });
                      setAddSuccessToast(`Your item added in cart`);
                      setTimeout(() => setAddSuccessToast(''), 3000);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer bg-blue-600 hover:bg-blue-500 text-white shadow-xs"
                  >
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    <span>Add to Cart{quantity ? ` (${quantity} pcs)` : ''}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mobile Quality Badges (Compact 2-card row) */}
        {product.showQualitySeals !== false && (
          <div className="grid grid-cols-2 gap-2">
            <div data-theme-surface-level="2" className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="text-[10px] leading-tight min-w-0">
                <span className="font-bold text-slate-900 block truncate">Up to 4KV Surge</span>
                <span className="text-slate-400 block truncate">Protected</span>
              </div>
            </div>
            <div data-theme-surface-level="2" className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-600 shrink-0" />
              <div className="text-[10px] leading-tight min-w-0">
                <span className="font-bold text-slate-900 block truncate">130 Lumens/Watt</span>
                <span className="text-slate-400 block truncate">High Efficiency</span>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Technical Specifications Sheet */}
        {product.showSpecificationsTable !== false && product.showTechSpecsTable !== false && (
          <div data-theme-surface-level="2" className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2">
            <div className="text-xs font-extrabold text-slate-900 border-b border-slate-100 pb-1.5">
              Technical Datasheet
            </div>
            <div className="space-y-1.5 text-xs divide-y divide-slate-100">
              {product.shape && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Shape</span>
                  <span className="font-bold text-slate-900">{product.shape}</span>
                </div>
              )}
              {product.ledType && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">LED Type</span>
                  <span className="font-bold text-slate-900">{product.ledType}</span>
                </div>
              )}
              {product.bodyColor && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Body Finish</span>
                  <span className="font-bold text-slate-900">{product.bodyColor}</span>
                </div>
              )}
              {product.reflectorColor && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Reflector</span>
                  <span className="font-bold text-slate-900">{product.reflectorColor}</span>
                </div>
              )}
              {product.beamAngle && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Beam Angle</span>
                  <span className="font-bold text-slate-900">{product.beamAngle}</span>
                </div>
              )}
              {product.cri && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">CRI</span>
                  <span className="font-bold text-slate-900">{product.cri}</span>
                </div>
              )}
              {product.driverOption && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Driver</span>
                  <span className="font-bold text-slate-900 text-right">{product.driverOption}</span>
                </div>
              )}
              {product.bodyMaterial && (
                <div className="pt-1.5 flex justify-between">
                  <span className="text-slate-500">Material</span>
                  <span className="font-bold text-slate-900">{product.bodyMaterial}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. TABULAR MATRIX VARIANTS (Responsive - Desktop & Mobile)                 */}
      {/* ========================================================================= */}
      {product.showVariantsTable !== false && product.variants && product.variants.length > 0 && (
        <div data-theme-variant-matrix data-theme-surface-level="2" className="theme-token-surface bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-3" id="variants-matrix">
          <div>
            <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
              Variant Matrix
            </div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {product.variantsTableTitle || 'Available Wattage & Dimension Configurations'}
            </h2>
          </div>

          <MatrixScrollContainer minWidth="min-w-[480px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <th className="py-2 px-2.5 rounded-l-xl font-bold">#</th>
                  {(() => {
                    const hasVariantCct = product.variants.some(variant => Boolean(variant.cct?.trim()));
                    const matrixColumns = product.variantColumns
                      ? [...product.variantColumns]
                      : Object.keys(product.variants[0] || {}).map(k => ({ key: k, label: k }));
                    if (hasVariantCct && !matrixColumns.some(column => column.key.toLowerCase() === 'cct')) {
                      const wattIndex = matrixColumns.findIndex(column => column.key.toLowerCase() === 'watt');
                      matrixColumns.splice(wattIndex >= 0 ? wattIndex + 1 : 0, 0, { key: 'cct', label: 'CCT' });
                    }
                    return matrixColumns.map((col) => (
                      <th key={col.key} className="py-2 px-2.5 font-bold uppercase tracking-wider text-[10px] sm:text-[11px]">
                        {col.label}
                      </th>
                    ));
                  })()}
                  <th className="py-2 px-2.5 rounded-r-xl font-bold text-right">Select</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {product.variants.map((variant, idx) => {
                  const isSelected = selectedVariantIndex === idx;
                  const columns = product.variantColumns
                    ? [...product.variantColumns]
                    : Object.keys(variant).map(k => ({ key: k, label: k }));
                  if (product.variants.some(row => Boolean(row.cct?.trim())) && !columns.some(column => column.key.toLowerCase() === 'cct')) {
                    const wattIndex = columns.findIndex(column => column.key.toLowerCase() === 'watt');
                    columns.splice(wattIndex >= 0 ? wattIndex + 1 : 0, 0, { key: 'cct', label: 'CCT' });
                  }

                  return (
                    <tr
                      key={idx}
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedVariantIndex(idx);
                        const vObj = variant as any;
                        if (vObj.watt) {
                          const matchingWatt = options.wattages.find((w): w is string => typeof w === 'string' && w.toLowerCase().includes(String(vObj.watt).toLowerCase())) || String(vObj.watt);
                          setSelectedWattage(matchingWatt);
                        }
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-50/90 font-bold text-slate-950' : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <td className="py-2 px-2.5 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                      {columns.map((col) => (
                        <td key={col.key} className="py-2 px-2.5">
                          {(variant as any)[col.key] || '-'}
                        </td>
                      ))}
                      <td className="py-2 px-2.5 text-right">
                        <span className={`inline-flex items-center text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md ${
                          isSelected ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {isSelected ? 'Selected' : 'Pick'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </MatrixScrollContainer>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. RELATED PRODUCTS IN SAME CATEGORY                                      */}
      {/* ========================================================================= */}
      {product.showRelatedProducts !== false && relatedProducts.length > 0 && (
        <div className="space-y-3 pt-3 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {product.relatedProductsTitle || `More Models in ${product.categoryName}`}
            </h2>
            <button
              onClick={() => {
                setActiveCategoryFilter(product.categoryId);
                setCurrentView('products');
              }}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
            >
              View Category →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {relatedProducts.map((rel) => (
              <div
                key={rel.id}
                onClick={() => onOpenProduct(rel.slug)}
                data-theme-surface-level="2"
                className="bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-200 hover:border-amber-400 shadow-2xs hover:shadow-xs transition-all cursor-pointer space-y-1.5"
              >
                {rel.mainImage && rel.mainImage.trim() ? (
                  <img
                    src={rel.mainImage.trim()}
                    alt={rel.name}
                    className="w-full h-24 sm:h-28 object-contain rounded-xl bg-slate-50 p-1.5"
                    loading="lazy" decoding="async"
                  />
                ) : (
                  <div className="w-full h-24 sm:h-28 flex items-center justify-center bg-slate-50 rounded-xl text-slate-300">
                    <Box className="w-8 h-8 stroke-[1.2]" />
                  </div>
                )}
                <div>
                  <span className="text-[10px] font-extrabold text-amber-800 bg-amber-50 border border-amber-200/60 px-1.5 py-0.5 rounded">
                    {rel.modelNumber}
                  </span>
                  <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">{rel.name}</div>
                  <div className="text-[11px] text-slate-500">{rel.wattage}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Share Product Modal */}
      <ShareProductModal
        product={product}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        selectedConfig={{
          supplyMode: manufacturingMode,
          supplyPrefix,
          configSummary: summaryOrderLine,
          quantity: typeof quantity === 'number' && quantity > 0 ? quantity : (parseInt(String(quantity), 10) || undefined),
          instructions: customInquiryInstructions.trim()
        }}
      />

      {/* Select Customer For Cart Modal (Sales Rep / Admin) */}
      <SelectCustomerForCartModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onSelectCustomer={handleSelectCustomerFromModal}
        currentSelected={targetCustomer}
      />
    </div>
  );
};

