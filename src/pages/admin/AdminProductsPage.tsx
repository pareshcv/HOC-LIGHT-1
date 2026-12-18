import React, { useState, useMemo, useEffect } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { Product, ProductSpec, ProductVariant, ProductCustomBlock } from '../../types';
import { ProductImageUploader } from '../../components/admin/ProductImageUploader';
import { ProductCompatibilityLogicManager } from '../../components/admin/ProductCompatibilityLogicManager';
import { 
  UNIVERSAL_WATTAGES, 
  UNIVERSAL_CCTS, 
  UNIVERSAL_DRIVERS 
} from '../../constants/universalSpecs';
import { 
  Plus, 
  Search, 
  Edit3, 
  Copy, 
  Trash2, 
  Eye, 
  EyeOff, 
  Check, 
  X, 
  Layers, 
  Sliders, 
  Upload, 
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Save,
  CheckCircle2,
  AlertCircle,
  FileText,
  MessageSquare,
  Phone,
  Info,
  ShieldCheck,
  Tag,
  LayoutTemplate,
  Factory,
  Box
} from 'lucide-react';

interface AdminProductsPageProps {
  isAddModalOpenInitially?: boolean;
  onModalClosed?: () => void;
}

export const AdminProductsPage: React.FC<AdminProductsPageProps> = ({ 
  isAddModalOpenInitially = false,
  onModalClosed 
}) => {
  const { 
    products, 
    categories, 
    addProduct, 
    updateProduct, 
    deleteProduct, 
    duplicateProduct,
    openGallery,
    clearAllProductConfigurations
  } = useCatalogue();

  const [catalogueSubTab, setCatalogueSubTab] = useState<'products' | 'compatibility_logic'>('products');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [adminDivisionFilter, setAdminDivisionFilter] = useState<'all' | 'finished' | 'skd'>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(isAddModalOpenInitially);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Form State for Create/Edit Modal
  const [formData, setFormData] = useState<Partial<Product>>({});
  const [specsList, setSpecsList] = useState<ProductSpec[]>([]);
  const [variantsList, setVariantsList] = useState<ProductVariant[]>([]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (adminDivisionFilter === 'finished' && p.division === 'skd') return false;
      if (adminDivisionFilter === 'skd' && p.division === 'finished') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const inModel = p.modelNumber?.toLowerCase().includes(q);
        const inName = p.name?.toLowerCase().includes(q);
        const inWatt = p.wattage?.toLowerCase().includes(q);
        if (!inModel && !inName && !inWatt) return false;
      }
      return true;
    }).sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
  }, [products, categoryFilter, adminDivisionFilter, search]);

  const handleStartEdit = (product: Product) => {
    setEditingProduct(product);
    setIsCreatingNew(false);
    const initialImages = (product.images && product.images.length > 0)
      ? [...product.images]
      : (product.mainImage ? [product.mainImage] : []);
    setFormData({ 
      ...product,
      images: initialImages,
      mainImage: product.mainImage || initialImages[0] || '',
      shape: (product.availableShapes && product.availableShapes.length > 0) ? product.availableShapes.join(', ') : (product.shape || ''),
      bodyColor: (product.availableBodyColors && product.availableBodyColors.length > 0) ? product.availableBodyColors.join(', ') : (product.bodyColor || ''),
      reflectorColor: (product.availableReflectorColors && product.availableReflectorColors.length > 0) ? product.availableReflectorColors.join(', ') : (product.reflectorColor || ''),
      wattage: (product.availableWattages && product.availableWattages.length > 0) ? product.availableWattages.join(', ') : (product.wattage || ''),
      cct: (product.availableCcts && product.availableCcts.length > 0) ? product.availableCcts.join(', ') : (product.cct || ''),
      driverOption: (product.availableDrivers && product.availableDrivers.length > 0) ? product.availableDrivers.join(', ') : (product.driverOption || ''),
      availableShapes: product.availableShapes || [],
      availableBodyColors: product.availableBodyColors || [],
      availableReflectorColors: product.availableReflectorColors || [],
      availableWattages: product.availableWattages || [],
      availableCcts: product.availableCcts || [],
      availableDrivers: product.availableDrivers || [],
      showShapeOption: product.showShapeOption !== undefined ? product.showShapeOption : true,
      showBodyColorOption: product.showBodyColorOption !== undefined ? product.showBodyColorOption : true,
      showReflectorOption: product.showReflectorOption !== undefined ? product.showReflectorOption : true,
      showWattageOption: product.showWattageOption !== undefined ? product.showWattageOption : true,
      showCctOption: product.showCctOption !== undefined ? product.showCctOption : true,
      showDriverOption: product.showDriverOption !== undefined ? product.showDriverOption : true,
      shortDescription: product.shortDescription || '',
      description: product.description || '',
      showShortDescription: product.showShortDescription !== false,
      showDescription: product.showDescription !== false,
      showVariantsTable: product.showVariantsTable !== false,
      showTechSpecsTable: product.showTechSpecsTable !== false,
      showHighlightsCards: product.showHighlightsCards !== false,
      showWhatsAppButton: product.showWhatsAppButton !== false,
      showDirectPhoneButton: product.showDirectPhoneButton !== false,
      showEmailQuoteButton: product.showEmailQuoteButton !== false,
      showFactorySupplyNotice: product.showFactorySupplyNotice !== false,
      factorySupplyNoticeText: product.factorySupplyNoticeText || 'We manufacture in Surat and supply architectural & commercial LED luminaires across India. Custom finishes, OEM laser marking, and SKD knocked-down supply available on request.',
      showQualitySeals: product.showQualitySeals !== false,
      showQualitySeal1: product.showQualitySeal1 !== false,
      qualitySealText1: product.qualitySealText1 || 'Up to 4KV Surge',
      qualitySealSubtext1: product.qualitySealSubtext1 || 'High voltage protection',
      qualitySealIcon1: product.qualitySealIcon1 || 'shield',
      showQualitySeal2: product.showQualitySeal2 !== false,
      qualitySealText2: product.qualitySealText2 || '130 Lumens/Watt',
      qualitySealSubtext2: product.qualitySealSubtext2 || 'High efficiency output',
      qualitySealIcon2: product.qualitySealIcon2 || 'zap',
      showVariantCustomizer: product.showVariantCustomizer !== false,
      showQuantitySelector: product.showQuantitySelector !== false,
      whatsAppButtonText: product.whatsAppButtonText || '',
      directPhoneButtonText: product.directPhoneButtonText || '',
      emailQuoteButtonText: product.emailQuoteButtonText || '',
      descriptionTitle: product.descriptionTitle || 'Product Overview & Description',
      factorySupplyNoticeTitle: product.factorySupplyNoticeTitle || 'Factory Direct Supply & OEM SKD Advantage',
      featuresTitle: product.featuresTitle || 'Key Technical Features',
      applicationsTitle: product.applicationsTitle || 'Recommended Applications',
      variantsTableTitle: product.variantsTableTitle || 'Model Dimensions & Available Variants',
      variantsTableSubtitle: product.variantsTableSubtitle || 'Catalogue Matrix',
      techSpecsTitle: product.techSpecsTitle || 'Specifications & Materials',
      showSkdNotice: product.showSkdNotice !== false,
      skdNoticeTitle: product.skdNoticeTitle || 'Factory Direct Supply & OEM Customization',
      skdNoticeText: product.skdNoticeText || '',
      showRelatedProducts: product.showRelatedProducts !== false,
      relatedProductsTitle: product.relatedProductsTitle || '',
      customBlocks: product.customBlocks ? JSON.parse(JSON.stringify(product.customBlocks)) : [],
      division: product.division || 'both',
      hasFinishedLight: product.hasFinishedLight !== false,
      hasSkdKit: product.hasSkdKit !== false,
      hasHousingOnly: product.hasHousingOnly !== false,
      skdMoq: product.skdMoq || '50 Sets',
      housingMoq: product.housingMoq || '50 Pcs',
      isTopSearched: product.isTopSearched || false,
      isCustomerPick: product.isCustomerPick || false,
      isTopInquired: product.isTopInquired || false,
      isTopMoving: product.isTopMoving || false,
    });
    setSpecsList(product.specifications ? [...product.specifications] : []);
    setVariantsList(product.variants ? JSON.parse(JSON.stringify(product.variants)) : []);
  };

  const handleStartCreate = () => {
    const defaultCat = categories[0]?.id || 'cat-cob-lights';
    setEditingProduct(null);
    setIsCreatingNew(true);
    setFormData({
      modelNumber: '',
      name: '',
      slug: '',
      categoryId: defaultCat,
      categoryName: categories[0]?.name || 'COB Lights',
      shortDescription: '',
      description: '',
      division: 'both',
      hasFinishedLight: true,
      hasSkdKit: true,
      hasHousingOnly: true,
      skdMoq: '50 Sets',
      housingMoq: '50 Pcs',
      isTopSearched: false,
      isCustomerPick: false,
      isTopInquired: false,
      isTopMoving: false,
      showShortDescription: true,
      showDescription: true,
      showVariantsTable: true,
      showTechSpecsTable: true,
      showHighlightsCards: true,
      showWhatsAppButton: true,
      showDirectPhoneButton: true,
      showEmailQuoteButton: true,
      showFactorySupplyNotice: true,
      factorySupplyNoticeText: 'We manufacture in Surat and supply architectural & commercial LED luminaires across India. Custom finishes, OEM laser marking, and SKD knocked-down supply available on request.',
      showQualitySeals: true,
      showQualitySeal1: true,
      qualitySealText1: 'Up to 4KV Surge',
      qualitySealSubtext1: 'High voltage protection',
      qualitySealIcon1: 'shield',
      showQualitySeal2: true,
      qualitySealText2: '130 Lumens/Watt',
      qualitySealSubtext2: 'High efficiency output',
      qualitySealIcon2: 'zap',
      showVariantCustomizer: true,
      showQuantitySelector: true,
      whatsAppButtonText: '',
      directPhoneButtonText: '',
      emailQuoteButtonText: '',
      descriptionTitle: 'Product Overview & Description',
      factorySupplyNoticeTitle: 'Factory Direct Supply & OEM SKD Advantage',
      featuresTitle: 'Key Technical Features',
      applicationsTitle: 'Recommended Applications',
      variantsTableTitle: 'Model Dimensions & Available Variants',
      variantsTableSubtitle: 'Catalogue Matrix',
      techSpecsTitle: 'Specifications & Materials',
      showSkdNotice: true,
      skdNoticeTitle: 'Factory Direct Supply & OEM Customization',
      skdNoticeText: '',
      showRelatedProducts: true,
      relatedProductsTitle: '',
      customBlocks: [],
      wattage: '',
      shape: '',
      cct: '',
      showShapeOption: true,
      showBodyColorOption: true,
      showReflectorOption: true,
      showWattageOption: true,
      showCctOption: true,
      showDriverOption: true,
      ledType: 'COB Bridgelux/Cree',
      bodyColor: '',
      reflectorColor: '',
      beamAngle: '24° / 36°',
      cri: '≥ 80',
      driverOption: '',
      brightness: '130 Lumens Per Watt',
      bodyMaterial: 'Aluminium Die-Casting',
      mainImage: '',
      images: [],
      status: 'active',
      featured: false,
      displayOrder: products.length + 1
    });
    setSpecsList([]);
    setVariantsList([]);
  };

  useEffect(() => {
    if (isAddModalOpenInitially) {
      handleStartCreate();
    }
  }, [isAddModalOpenInitially]);

  const handleToggleStatus = async (product: Product) => {
    const newStatus = product.status === 'active' ? 'hidden' : 'active';
    await updateProduct({ ...product, status: newStatus });
    showToast(`Model ${product.modelNumber} marked as ${newStatus}`);
  };

  const handleDuplicate = async (product: Product) => {
    await duplicateProduct(product.id);
    showToast(`Model ${product.modelNumber} duplicated successfully!`);
  };

  const handleDelete = async (id: string, model: string) => {
    if (window.confirm(`Are you sure you want to permanently delete model ${model}?`)) {
      await deleteProduct(id);
      showToast(`Model ${model} deleted.`);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.modelNumber) {
      alert('Product Name and Model Number are required.');
      return;
    }

    const cat = categories.find(c => c.id === formData.categoryId);
    const categoryName = cat ? cat.name : (formData.categoryName || 'General');
    const slug = formData.slug?.trim() || formData.modelNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const finalImages = (formData.images && formData.images.length > 0)
      ? formData.images
      : (formData.mainImage ? [formData.mainImage] : []);
    const finalMainImage = formData.mainImage || finalImages[0] || '';

    const productPayload: Product = {
      id: editingProduct ? editingProduct.id : `prod-${Date.now()}`,
      modelNumber: formData.modelNumber!,
      name: formData.name!,
      slug,
      categoryId: formData.categoryId || 'cat-cob-lights',
      categoryName,
      shortDescription: formData.shortDescription || '',
      description: formData.description || '',
      showShortDescription: formData.showShortDescription !== false,
      showDescription: formData.showDescription !== false,
      showVariantsTable: formData.showVariantsTable !== false,
      showTechSpecsTable: formData.showTechSpecsTable !== false,
      showHighlightsCards: formData.showHighlightsCards !== false,
      showWhatsAppButton: formData.showWhatsAppButton !== false,
      showDirectPhoneButton: formData.showDirectPhoneButton !== false,
      showEmailQuoteButton: formData.showEmailQuoteButton !== false,
      showFactorySupplyNotice: formData.showFactorySupplyNotice !== false,
      factorySupplyNoticeText: formData.factorySupplyNoticeText || '',
      showQualitySeals: formData.showQualitySeals !== false,
      showQualitySeal1: formData.showQualitySeal1 !== false,
      qualitySealText1: formData.qualitySealText1 || '',
      qualitySealSubtext1: formData.qualitySealSubtext1 || '',
      qualitySealIcon1: formData.qualitySealIcon1 || 'shield',
      showQualitySeal2: formData.showQualitySeal2 !== false,
      qualitySealText2: formData.qualitySealText2 || '',
      qualitySealSubtext2: formData.qualitySealSubtext2 || '',
      qualitySealIcon2: formData.qualitySealIcon2 || 'zap',
      showVariantCustomizer: formData.showVariantCustomizer !== false,
      showQuantitySelector: formData.showQuantitySelector !== false,
      whatsAppButtonText: formData.whatsAppButtonText || '',
      directPhoneButtonText: formData.directPhoneButtonText || '',
      emailQuoteButtonText: formData.emailQuoteButtonText || '',
      descriptionTitle: formData.descriptionTitle || '',
      factorySupplyNoticeTitle: formData.factorySupplyNoticeTitle || '',
      featuresTitle: formData.featuresTitle || '',
      applicationsTitle: formData.applicationsTitle || '',
      variantsTableTitle: formData.variantsTableTitle || '',
      variantsTableSubtitle: formData.variantsTableSubtitle || '',
      techSpecsTitle: formData.techSpecsTitle || '',
      showSkdNotice: formData.showSkdNotice !== false,
      skdNoticeTitle: formData.skdNoticeTitle || '',
      skdNoticeText: formData.skdNoticeText || '',
      showRelatedProducts: formData.showRelatedProducts !== false,
      relatedProductsTitle: formData.relatedProductsTitle || '',
      customBlocks: formData.customBlocks || [],
      division: formData.division || 'both',
      hasFinishedLight: formData.hasFinishedLight !== false,
      hasSkdKit: formData.hasSkdKit !== false,
      hasHousingOnly: formData.hasHousingOnly !== false,
      skdMoq: formData.skdMoq || '50 Sets',
      housingMoq: formData.housingMoq || '50 Pcs',
      isTopSearched: formData.isTopSearched || false,
      isCustomerPick: formData.isCustomerPick || false,
      isTopInquired: formData.isTopInquired || false,
      isTopMoving: formData.isTopMoving || false,
      wattage: formData.wattage || '',
      availableWattages: formData.wattage ? formData.wattage.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      shape: formData.shape || '',
      availableShapes: formData.shape ? formData.shape.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      bodyColor: formData.bodyColor || '',
      availableBodyColors: formData.bodyColor ? formData.bodyColor.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      reflectorColor: formData.reflectorColor || '',
      availableReflectorColors: formData.reflectorColor ? formData.reflectorColor.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      cct: formData.cct || '',
      availableCcts: formData.cct ? formData.cct.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      driverOption: formData.driverOption || '',
      availableDrivers: formData.driverOption ? formData.driverOption.split(/[\/,\n\r;]+/).map(s => s.trim()).filter(Boolean) : [],
      showShapeOption: formData.showShapeOption !== undefined ? formData.showShapeOption : true,
      showBodyColorOption: formData.showBodyColorOption !== undefined ? formData.showBodyColorOption : true,
      showReflectorOption: formData.showReflectorOption !== undefined ? formData.showReflectorOption : true,
      showWattageOption: formData.showWattageOption !== undefined ? formData.showWattageOption : true,
      showCctOption: formData.showCctOption !== undefined ? formData.showCctOption : true,
      showDriverOption: formData.showDriverOption !== undefined ? formData.showDriverOption : true,
      ledType: formData.ledType || '',
      beamAngle: formData.beamAngle || '',
      cri: formData.cri || '',
      brightness: formData.brightness || '130 Lumens Per Watt',
      bodyMaterial: formData.bodyMaterial || 'Aluminium Die-Casting',
      mainImage: finalMainImage,
      images: finalImages,
      specifications: specsList,
      variants: variantsList,
      status: formData.status || 'active',
      featured: formData.featured || false,
      displayOrder: Number(formData.displayOrder) || 99,
      createdAt: editingProduct?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (editingProduct) {
      await updateProduct(productPayload);
      showToast(`Your data saved successfully! Model ${productPayload.modelNumber} updated.`);
    } else {
      await addProduct(productPayload);
      showToast(`Your data saved successfully! Created new model ${productPayload.modelNumber}.`);
    }

    setEditingProduct(null);
    setIsCreatingNew(false);
    if (onModalClosed) onModalClosed();
  };

  // Custom Content Blocks Helpers
  const handleAddCustomBlock = () => {
    const current = formData.customBlocks || [];
    setFormData({
      ...formData,
      customBlocks: [
        ...current,
        {
          id: `block-${Date.now()}`,
          title: 'Special Project Note / Warranty',
          content: 'Architectural grade finish with high thermal dissipation.',
          type: 'notice',
          visible: true
        }
      ]
    });
  };

  const handleUpdateCustomBlock = (index: number, field: keyof ProductCustomBlock, val: any) => {
    const current = [...(formData.customBlocks || [])];
    current[index] = { ...current[index], [field]: val };
    setFormData({ ...formData, customBlocks: current });
  };

  const handleRemoveCustomBlock = (index: number) => {
    const current = (formData.customBlocks || []).filter((_, idx) => idx !== index);
    setFormData({ ...formData, customBlocks: current });
  };

  // Specification helpers
  const handleAddSpec = () => {
    setSpecsList([...specsList, { name: '', value: '' }]);
  };

  const handleUpdateSpec = (index: number, field: 'name' | 'value', val: string) => {
    const updated = [...specsList];
    updated[index][field] = val;
    setSpecsList(updated);
  };

  const handleRemoveSpec = (index: number) => {
    setSpecsList(specsList.filter((_, idx) => idx !== index));
  };

  // Variant helpers
  const handleAddVariant = () => {
    setVariantsList([...variantsList, { watt: '', cct: '' }]);
  };

  const handleUpdateVariantField = (index: number, field: string, val: string) => {
    const updated = [...variantsList];
    updated[index] = { ...updated[index], [field]: val };
    setVariantsList(updated);
  };

  const handleRemoveVariant = (index: number) => {
    setVariantsList(variantsList.filter((_, idx) => idx !== index));
  };

  // Helper to append quick preset chips to comma-separated variant fields
  const handleAppendOption = (
    field: 'shape' | 'bodyColor' | 'reflectorColor' | 'wattage' | 'cct' | 'driverOption',
    value: string
  ) => {
    setFormData((prev) => {
      const current = (prev[field] as string) || '';
      if (!current.trim()) {
        return { ...prev, [field]: value };
      }
      const items = current.split(/[,/]/).map((s) => s.trim().toLowerCase());
      if (!items.includes(value.toLowerCase())) {
        return { ...prev, [field]: `${current}, ${value}` };
      }
      return prev;
    });
  };

  return (
    <div className="space-y-6" id="admin-products-page">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-slate-950 text-white px-4 py-2.5 rounded-xl shadow-xl border border-amber-500/50 flex items-center gap-2 text-xs font-bold animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Product Catalogue Manager
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage all products ({products.length} models), upload visuals, adjust technical specifications, and reorder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              if (window.confirm('Are you sure you want to remove all preset values for Shape, Body Color, Reflector, Wattage, CCT, and LED Driver across ALL models? All 6 configuration boxes will become completely blank so you can enter your custom options.')) {
                if (clearAllProductConfigurations) {
                  await clearAllProductConfigurations();
                  showToast('All 6 preset configurations cleared across all products! All boxes are now blank.');
                }
              }
            }}
            className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Clear all 6 configurations across all listed products"
          >
            <Trash2 className="w-4 h-4 text-rose-600" />
            <span>Clear Preset Configurations</span>
          </button>

          <button
            onClick={handleStartCreate}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer"
            id="btn-add-new-product"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Luminaire</span>
          </button>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div data-theme-product-catalogue-tabs className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setCatalogueSubTab('products')}
          data-theme-product-tab="catalogue"
          aria-pressed={catalogueSubTab === 'products'}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            catalogueSubTab === 'products'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Box className="w-4 h-4 text-amber-400" />
          <span>Product Catalogue ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setCatalogueSubTab('compatibility_logic')}
          data-theme-product-tab="logic"
          aria-pressed={catalogueSubTab === 'compatibility_logic'}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            catalogueSubTab === 'compatibility_logic'
              ? 'bg-amber-500 text-slate-950 shadow-xs font-black'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Product Logic & Compatibility Rules</span>
        </button>
      </div>

      {catalogueSubTab === 'compatibility_logic' ? (
        <ProductCompatibilityLogicManager />
      ) : (
        <>
          {/* Filter and Search Bar — single compact horizontally scrollable row */}
          <div data-theme-surface-level="2" data-scroll-container="true" className="crm-scroll-row bg-white p-2.5 sm:p-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-nowrap items-center gap-2 overflow-x-auto">
        <div className="relative shrink-0 w-[185px] sm:w-[230px] lg:flex-1 lg:min-w-[210px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by model, name, wattage..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-amber-500"
          />
        </div>

        {/* Division Filter Tabs */}
        <div data-theme-product-division-tabs className="flex shrink-0 flex-nowrap items-center p-1 bg-slate-100 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setAdminDivisionFilter('all')}
            data-theme-product-division-tab="all"
            aria-pressed={adminDivisionFilter === 'all'}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              adminDivisionFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminDivisionFilter('finished')}
            data-theme-product-division-tab="finished"
            aria-pressed={adminDivisionFilter === 'finished'}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
              adminDivisionFilter === 'finished'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>HOC Finished</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminDivisionFilter('skd')}
            data-theme-product-division-tab="skd"
            aria-pressed={adminDivisionFilter === 'skd'}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
              adminDivisionFilter === 'skd'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Factory className="w-3 h-3 shrink-0" />
            <span>Lacto SKD &amp; Housing</span>
          </button>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="shrink-0 min-w-[148px] text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 outline-hidden cursor-pointer"
        >
          <option value="all">All Categories ({products.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div data-admin-product-catalogue-scroll className="overflow-x-auto">
          <table data-admin-product-catalogue-table className="w-max min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-4">Order</th>
                <th className="py-3.5 px-4">Visual</th>
                <th className="py-3.5 px-4">Model &amp; Name</th>
                <th className="py-3.5 px-4">Division &amp; Supply</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Specs Summary</th>
                <th className="py-3.5 px-4">Status</th>
                <th data-theme-product-actions className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((product) => (
                <tr key={product.id} className="hover:bg-slate-50/80 transition-colors">
                  {/* Order */}
                  <td className="py-3 px-4 text-slate-400 font-mono font-bold text-xs">
                    #{product.displayOrder || 99}
                  </td>

                  {/* Image */}
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => openGallery(product)}
                      className="cursor-pointer g
roup relative block"
                      title="Click to view high-res product photo in gallery viewer"
                    >
                      {product.mainImage && product.mainImage.trim() ? (
                        <img
                          src={product.mainImage.trim()}
                          alt={product.name}
                          className="w-12 h-12 object-contain bg-slate-50 rounded-lg border border-slate-200 p-0.5 group-hover:scale-105 group-hover:border-amber-400 transition-all shadow-2xs"
                        />
                      ) : (
                        <div className="w-12 h-12 flex items-center justify-center bg-slate-100 rounded-lg border border-slate-200 text-slate-400">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                      )}
                    </button>
                  </td>

                  {/* Model & Name */}
                  <td className="py-3 px-4">
                    <div className="font-extrabold text-amber-700 text-xs">
                      Model: {product.modelNumber}
                    </div>
                    <div className="font-bold text-slate-900 text-xs mt-0.5 line-clamp-1">
                      {product.name}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      slug: {product.slug}
                    </div>
                  </td>

                  {/* Division & Supply */}
                  <td className="py-3 px-4">
                    <div className="flex flex-col gap-1">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold self-start ${
                        product.division === 'skd'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : product.division === 'finished'
                          ? 'bg-blue-100 text-blue-900 border border-blue-300'
                          : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}>
                        {product.division === 'skd' ? 'Lacto SKD' : product.division === 'finished' ? 'HOC Ready' : 'Both (Ready+SKD)'}
                      </span>
                      <div className="flex flex-wrap gap-1 text-[9px] text-slate-500 font-mono">
                        {product.hasSkdKit !== false && <span className="text-amber-700 font-semibold">SKD Kit</span>}
                        {product.hasHousingOnly !== false && <span className="text-slate-600 font-semibold">• Housing</span>}
                      </div>
                    </div>
                  </td>

                  {/* Category */}
                  <td className="py-3 px-4 text-slate-600 font-medium">
                    <span className="px-2 py-0.5 bg-slate-100 rounded-md text-[11px]">
                      {product.categoryName}
                    </span>
                  </td>

                  {/* Specs */}
                  <td className="py-3 px-4 text-slate-500 text-[11px]">
                    <div>
                      {product.wattage || product.shape ? (
                        <span>{[product.wattage, product.shape].filter(Boolean).join(' • ')}</span>
                      ) : (
                        <span className="text-slate-400 italic text-[10px]">No presets set (Blank)</span>
                      )}
                    </div>
                    <div className="text-emerald-700">{product.brightness}</div>
                  </td>

                  {/* Status Toggle */}
                  <td className="py-3 px-4">
                    <button
                      onClick={() => handleToggleStatus(product)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        product.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      }`}
                    >
                      {product.status === 'active' ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Hidden</span>
                        </>
                      )}
                    </button>
                  </td>

                  {/* Actions */}
                  <td data-theme-product-actions className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5 pr-1">
                      <button
                        onClick={() => handleStartEdit(product)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 p-0 text-slate-700 transition-colors hover:bg-amber-100 hover:text-amber-900"
                        title="Edit Product"
                        aria-label={`Edit product ${product.modelNumber}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => handleDuplicate(product)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 p-0 text-slate-700 transition-colors hover:bg-blue-100 hover:text-blue-900"
                        title="Duplicate Product"
                        aria-label={`Duplicate product ${product.modelNumber}`}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => handleDelete(product.id, product.modelNumber)}
                        data-theme-danger-action="true"
                        aria-label={`Delete product ${product.modelNumber}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-700 bg-red-600 p-0 text-white transition-colors hover:bg-red-700"
                        title="Delete Product"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* CREATE / EDIT PRODUCT MODAL */}
      {(editingProduct || isCreatingNew) && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div data-theme-product-edit data-theme-surface-level="2" className="theme-token-surface rounded-3xl shadow-2xl max-w-4xl w-full max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] my-auto sm:my-0 flex flex-col border overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div data-theme-product-edit-header data-theme-navigation className="p-4 sm:p-5 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5" />
                <h3 className="font-bold text-base">
                  {editingProduct ? `Edit Model ${editingProduct.modelNumber}` : 'Create New Catalogue Luminaire'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setIsCreatingNew(false);
                }}
                data-theme-button="close"
                aria-label="Close product editor"
                className="p-1.5 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Form */}
            <form onSubmit={handleSaveModal} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Model Number * (Catalogue Code)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 205C, 101, FF-DRIVER"
                    value={formData.modelNumber || ''}
                    onChange={(e) => setFormData({ ...formData, modelNumber: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Product Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 205C COB Spotlight"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.categoryId || categories[0]?.id}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-medium"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* URL Slug, Status & Display Order */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 205c-cob-light"
                    value={formData.slug || ''}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Display Order (Sorting)
                  </label>
                  <input
                    type="number"
                    value={formData.displayOrder || 1}
                    onChange={(e) => setFormData({ ...formData, displayOrder: Number(e.target.value) })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
                  />
                </div>

                <div className="flex items-center gap-4 pt-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.status === 'active'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.checked ? 'active' : 'hidden' })}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span className="font-bold text-slate-700">Active on Public Site</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!formData.featured}
                      onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span className="font-bold text-slate-700">Featured</span>
                  </label>
                </div>
              </div>

              {/* Product Direct Multiple Photo Uploader */}
              <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200">
                <ProductImageUploader
                  images={formData.images || []}
                  mainImage={formData.mainImage || ''}
                  onChange={(newImages, newMain) => {
                    setFormData((prev) => ({
                      ...prev,
                      images: newImages,
                      mainImage: newMain
                    }));
                  }}
                />
              </div>

              {/* ============================================================== */}
              {/* DUAL MANUFACTURING DIVISION & SKD / HOUSING ARCHITECTURE       */}
              {/* (Lacto Enterprise Surat SKD & Housing vs HOC Finished Light)   */}
              {/* ============================================================== */}
              <div data-theme-surface-level="2" className="theme-token-surface p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white border border-slate-800 space-y-4 shadow-md" id="admin-skd-architecture-section">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-xl bg-amber-500 text-slate-950 font-black shadow-xs">
                      <Factory className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs sm:text-sm text-white uppercase tracking-wide flex items-center gap-2">
                        <span>Dual Manufacturing &amp; SKD / Housing Setup</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 normal-case">
                          Lacto Enterprise (Surat) &amp; HOC Light
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Configure manufacturing division, Knocked-Down SKD kits, Aluminium Die-Casting housing availability, and MOQ.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-amber-300 bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-500/40 self-start sm:self-auto">
                    Factory B2B Controls
                  </span>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Division Selection: Both, Finished, or SKD Only */}
                  <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700/80 space-y-2">
                    <label className="block font-bold text-slate-200">
                      Product Manufacturing Track (Division Model)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, division: 'both' })}
                        data-theme-toggle-selected={(formData.division === 'both' || !formData.division)} className={`theme-toggle-card p-2.5 rounded-lg text-left border transition-all cursor-pointer ${(formData.division === 'both' || !formData.division) ? 'font-bold' : ''}`}
                      >
                        <div className="text-xs font-black">Both Divisions (Default)</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Available in Finished &amp; SKD/Housing</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, division: 'finished' })}
                        data-theme-toggle-selected={formData.division === 'finished'} className={`theme-toggle-card p-2.5 rounded-lg text-left border transition-all cursor-pointer ${formData.division === 'finished' ? 'font-bold' : ''}`}
                      >
                        <div className="text-xs font-black">HOC Light Only</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Finished Luminaire Only</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, division: 'skd' })}
                        data-theme-toggle-selected={formData.division === 'skd'} className={`theme-toggle-card p-2.5 rounded-lg text-left border transition-all cursor-pointer ${formData.division === 'skd' ? 'font-bold' : ''}`}
                      >
                        <div className="text-xs font-black">Lacto Enterprise Only</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Raw SKD / Housing Only</div>
                      </button>
                    </div>
                  </div>

                  {/* 3 Supply Formats Checkboxes */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.hasFinishedLight !== false}
                        onChange={(e) => setFormData({ ...formData, hasFinishedLight: e.target.checked })}
                        className="w-4 h-4 mt-0.5 text-blue-600 rounded border-slate-600 focus:ring-blue-500"
                      />
                      <div>
                        <div className="font-bold text-white text-xs">Finished Ready Luminaire</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">HOC Light branded complete fixture</div>
                      </div>
                    </label>

                    <label className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.hasSkdKit !== false}
                        onChange={(e) => setFormData({ ...formData, hasSkdKit: e.target.checked })}
                        className="w-4 h-4 mt-0.5 text-amber-500 rounded border-slate-600 focus:ring-amber-500"
                      />
                      <div>
                        <div className="font-bold text-white text-xs">Complete SKD Kit</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Housing + LED + harness + driver box</div>
                      </div>
                    </label>

                    <label className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.hasHousingOnly !== false}
                        onChange={(e) => setFormData({ ...formData, hasHousingOnly: e.target.checked })}
                        className="w-4 h-4 mt-0.5 text-amber-500 rounded border-slate-600 focus:ring-amber-500"
                      />
                      <div>
                        <div className="font-bold text-white text-xs">Aluminium Die-Casting Housing Only</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Body casting + reflector + heatsink</div>
                      </div>
                    </label>
                  </div>

                  {/* MOQ Settings */}
                  <div data-theme-product-edit-card data-theme-surface-level="3" className="theme-token-surface grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border">
                    <div>
                      <label className="block font-semibold mb-1">
                        Complete SKD Kit MOQ (Minimum Order Quantity)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 50 Sets"
                        value={formData.skdMoq || ''}
                        onChange={(e) => setFormData({ ...formData, skdMoq: e.target.value })}
                        className="w-full p-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 font-semibold focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Housing Only MOQ (Housing Minimum Order)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 50 Pcs"
                        value={formData.housingMoq || ''}
                        onChange={(e) => setFormData({ ...formData, housingMoq: e.target.value })}
                        className="w-full p-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 font-semibold focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Top Highlight Carousel Badges Selection */}
                  <div data-theme-product-edit-card data-theme-surface-level="3" className="theme-token-surface p-3.5 rounded-xl border space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Homepage Highlight Slider Badges</span>
                      </span>
                      <span className="text-[10px]">Mark to feature in Top 3-5 Hero Slider</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <label data-theme-surface-level="4" className="theme-token-surface flex items-center gap-2 p-2 rounded-lg border cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formData.isTopSearched}
                          onChange={(e) => setFormData({ ...formData, isTopSearched: e.target.checked })}
                          className="w-3.5 h-3.5 text-amber-500 rounded border-slate-600 focus:ring-amber-500"
                        />
                        <span className="text-[11px] font-semibold">Top Searched</span>
                      </label>

                      <label data-theme-surface-level="4" className="theme-token-surface flex items-center gap-2 p-2 rounded-lg border cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formData.isCustomerPick}
                          onChange={(e) => setFormData({ ...formData, isCustomerPick: e.target.checked })}
                          className="w-3.5 h-3.5 text-emerald-500 rounded border-slate-600 focus:ring-emerald-500"
                        />
                        <span className="text-[11px] font-semibold text-slate-300">Customer Pick</span>
                      </label>

                      <label data-theme-surface-level="4" className="theme-token-surface flex items-center gap-2 p-2 rounded-lg border cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formData.isTopInquired}
                          onChange={(e) => setFormData({ ...formData, isTopInquired: e.target.checked })}
                          className="w-3.5 h-3.5 text-blue-500 rounded border-slate-600 focus:ring-blue-500"
                        />
                        <span className="text-[11px] font-semibold text-slate-300">Top Inquired</span>
                      </label>

                      <label data-theme-surface-level="4" className="theme-token-surface flex items-center gap-2 p-2 rounded-lg border cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formData.isTopMoving}
                          onChange={(e) => setFormData({ ...formData, isTopMoving: e.target.checked })}
                          className="w-3.5 h-3.5 text-purple-500 rounded border-slate-600 focus:ring-purple-500"
                        />
                        <span className="text-[11px] font-semibold text-slate-300">Best Moving</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* B2B Product Variant Management Section (Shape, Body Color, Reflector, Wattage, CCT, Driver) */}
              <div data-theme-surface-level="2" className="theme-token-surface p-4 sm:p-5 rounded-2xl bg-amber-50/70 border-2 border-amber-300/80 space-y-4 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-200">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-amber-500 text-slate-950 font-black shadow-xs">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 uppercase tracking-wide">
                        Product Variant Options &amp; Visibility Toggles (Shape, Body Color, Reflector, Wattage, CCT, Driver)
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Check/uncheck dropdown options to decide which options to display or hide on the customer product page.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          shape: '',
                          bodyColor: '',
                          reflectorColor: '',
                          wattage: '',
                          cct: '',
                          driverOption: '',
                          availableShapes: [],
                          availableBodyColors: [],
                          availableReflectorColors: [],
                          availableWattages: [],
                          availableCcts: [],
                          availableDrivers: []
                        }));
                        showToast('All 6 configuration boxes cleared to blank.');
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 hover:text-rose-800 border border-rose-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
                      title="Clear all 6 boxes to blank"
                    >
                      <Trash2 className="w-3 h-3 text-rose-600" />
                      <span>Clear All 6 Fields</span>
                    </button>
                    <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2.5 py-1 rounded-full border border-amber-300 whitespace-nowrap">
                      Live Customer Dropdown Controls
                    </span>
                  </div>
                </div>

                <div className="space-y-4 text-xs">
                  {/* 1. Shape Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showShapeOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.showShapeOption !== false}
                          onChange={(e) => setFormData({ ...formData, showShapeOption: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0"></span>
                        <span className="text-xs sm:text-sm">Shape Dropdown (Round / Square)</span>
                      </label>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        formData.showShapeOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showShapeOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showShapeOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-
100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available Shapes (comma-separated):</span>
                          <span className="text-[10px] text-slate-400">e.g. Round, Square</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter shapes (e.g. Round, Square)"
                          value={formData.shape || ''}
                          onChange={(e) => setFormData({ ...formData, shape: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Quick Presets:</span>
                          {['Round', 'Square', 'Rectangular', 'Linear', 'Cylindrical', 'Oval'].map((shp) => (
                            <button
                              key={shp}
                              type="button"
                              onClick={() => handleAppendOption('shape', shp)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {shp}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. Body Color Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showBodyColorOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.showBodyColorOption !== false}
                          onChange={(e) => setFormData({ ...formData, showBodyColorOption: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-900 shrink-0"></span>
                        <span className="text-xs sm:text-sm">Body Color Dropdown</span>
                      </label>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        formData.showBodyColorOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showBodyColorOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showBodyColorOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available Body Colors (comma-separated):</span>
                          <span className="text-[10px] text-slate-400">Comma-separated</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter body colors (e.g. White, Black, Gun Black)"
                          value={formData.bodyColor || ''}
                          onChange={(e) => setFormData({ ...formData, bodyColor: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Quick Presets:</span>
                          {['White', 'Black', 'Gun Black', 'Matt Silver', 'Rose Gold', 'Customized'].map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => handleAppendOption('bodyColor', color)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {color}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Reflector Color Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showReflectorOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={formData.showReflectorOption !== false}
                            onChange={(e) => setFormData({ ...formData, showReflectorOption: e.target.checked })}
                            className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                          <span className="text-xs sm:text-sm">Reflector Color Dropdown</span>
                        </label>
                        <p className="text-[10px] text-slate-500 pl-6 pt-0.5">
                          Uncheck if this product does not have a reflector so the reflector dropdown is hidden on the product page.
                        </p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border self-start sm:self-auto ${
                        formData.showReflectorOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showReflectorOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showReflectorOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available Reflector Finishes (comma-separated):</span>
                          <span className="text-[10px] text-slate-400">Comma-separated</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter reflector finishes (e.g. Gun Black, Copper, Gold)"
                          value={formData.reflectorColor || ''}
                          onChange={(e) => setFormData({ ...formData, reflectorColor: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Quick Presets:</span>
                          {['Gun Black', 'Copper', 'Gold', 'Matt Black', 'Matt White', 'Rose Gold', 'Specular Chrome'].map((ref) => (
                            <button
                              key={ref}
                              type="button"
                              onClick={() => handleAppendOption('reflectorColor', ref)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {ref}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 4. Wattage Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showWattageOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.showWattageOption !== false}
                          onChange={(e) => setFormData({ ...formData, showWattageOption: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                        <span className="text-xs sm:text-sm">Wattage Dropdown</span>
                      </label>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        formData.showWattageOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showWattageOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showWattageOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available Wattages (comma or slash separated):</span>
                          <span className="text-[10px] text-slate-400">e.g. 7W / 12W / 18W</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter wattages (e.g. 3W / 7W / 12W / 18W / 24W)"
                          value={formData.wattage || ''}
                          onChange={(e) => setFormData({ ...formData, wattage: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Standard Wattages:</span>
                          {UNIVERSAL_WATTAGES.map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() => handleAppendOption('wattage', w)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {w}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 5. CCT / Color Temperature Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showCctOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.showCctOption !== false}
                          onChange={(e) => setFormData({ ...formData, showCctOption: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
                        <span className="text-xs sm:text-sm">CCT / Color Temp Dropdown</span>
                      </label>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        formData.showCctOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showCctOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showCctOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available CCT Temperatures (comma-separated):</span>
                          <span className="text-[10px] text-slate-400">e.g. 3K, 4K, 6K, 3in1, D&T Eco</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter CCT temperatures (e.g. 3K, 4K, 5K, 6K, 3in1, D&T Eco, D&T Prm)"
                          value={formData.cct || ''}
                          onChange={(e) => setFormData({ ...formData, cct: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Standard CCTs:</span>
                          {UNIVERSAL_CCTS.map((temp) => (
                            <button
                              key={temp}
                              type="button"
                              onClick={() => handleAppendOption('cct', temp)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {temp}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 6. Driver Options */}
                  <div className={`p-3.5 rounded-xl border transition-all ${
                    formData.showDriverOption !== false
                      ? 'bg-white border-amber-300 shadow-2xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  } space-y-2.5`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.showDriverOption !== false}
                          onChange={(e) => setFormData({ ...formData, showDriverOption: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0"></span>
                        <span className="text-xs sm:text-sm">Driver Option Dropdown</span>
                      </label>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        formData.showDriverOption !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {formData.showDriverOption !== false ? '✓ Visible on Product Page' : '✕ Hidden on Product Page'}
                      </span>
                    </div>
                    {formData.showDriverOption !== false && (
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-600 font-medium">Available Driver Options (comma or slash separated):</span>
                          <span className="text-[10px] text-slate-400">e.g. HPF, LPF, Philips, B.A.G</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Leave blank or enter driver options (e.g. HPF, LPF, Common, B.A.G, Philips, Fulham, EagleRise)"
                          value={formData.driverOption || ''}
                          onChange={(e) => setFormData({ ...formData, driverOption: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:border-amber-500 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-slate-500 font-bold">Standard Drivers:</span>
                          {UNIVERSAL_DRIVERS.map((drv) => (
                            <button
                              key={drv}
                              type="button"
                              onClick={() => handleAppendOption('driverOption', drv)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-amber-100 hover:border-amber-300 border border-slate-200 text-slate-700 text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                            >
                              + {drv}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Customer Preview Box */}
                <div data-theme-surface-level="3" className="theme-token-surface p-3.5 bg-slate-900 text-slate-200 rounded-xl space-y-2 text-[11px]">
                  <div className="flex items-center justify-between text-amber-400 font-bold uppercase tracking-wider text-[10px]">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Live Customizer Preview (Dropdowns Visible on Product Page)
                    </span>
                    <span className="text-emerald-400 font-mono text-[10px]">
                      {[
                        formData.showShapeOption !== false,
                        formData.showBodyColorOption !== false,
                        formData.showReflectorOption !== false,
                        formData.showWattageOption !== false,
                        formData.showCctOption !== false,
                        formData.showDriverOption !== false
                      ].filter(Boolean).length} of 6 Enabled
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-[10px] pt-1">
                    {/* Shape preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showShapeOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">Shape:</span>
                        <span className={formData.showShapeOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showShapeOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showShapeOption !== false
                          ? (formData.shape?.trim() ? `${formData.shape.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>

                    {/* Body Color preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showBodyColorOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">Body Color:</span>
                        <span className={formData.showBodyColorOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showBodyColorOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showBodyColorOption !== false
                          ? (formData.bodyColor?.trim() ? `${formData.bodyColor.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>

                    {/* Reflector preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showReflectorOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">Reflector:</span>
                        <span className={formData.showReflectorOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showReflectorOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showReflectorOption !== false
                          ? (formData.reflectorColor?.trim() ? `${formData.reflectorColor.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>

                    {/* Wattages preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showWattageOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">Wattages:</span>
                        <span className={formData.showWattageOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showWattageOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showWattageOption !== false
                          ? (formData.wattage?.trim() ? `${formData.wattage.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>

                    {/* CCT preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showCctOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">CCT:</span>
                        <span className={formData.showCctOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showCctOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showCctOption !== false
                          ? (formData.cct?.trim() ? `${formData.cct.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>

                    {/* Drivers preview */}
                    <div className={`p-2 rounded-lg border ${
                      formData.showDriverOption !== false
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-slate-900/60 border-slate-800/80 opacity-50'
                    }`}>
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-slate-400 font-medium">Drivers:</span>
                        <span className={formData.showDriverOption !== false ? 'text-emerald-400' : 'text-slate-500'}>
                          {formData.showDriverOption !== false ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <span className="font-bold text-white truncate block">
                        {formData.showDriverOption !== false
                          ? (formData.driverOption?.trim() ? `${formData.driverOption.split(/[,/]/).filter(s => s.trim()).length} options` : 'Blank (No preset)')
                          : 'Hidden'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Product Full Page Description & Display Settings Section */}
              <div data-theme-surface-level="2" className="theme-token-surface p-4 sm:p-5 rounded-2xl bg-slate-50/90 border-2 border-slate-300 space-y-5 shadow-xs" id="product-page-description-settings">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-xl bg-blue-600 text-white font-black shadow-xs">
                      <LayoutTemplate className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 uppercase tracking-wide">
                        Product Full Page Description &amp; Display Settings
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Customize model short/long description, factory notices, and display blocks.
                      </p>
                    </div>
                  </div>
                  <span data-theme-product-config-badge className="text-[10px] font-bold text-blue-900 bg-blue-100 px-2.5 py-1 rounded-full border border-blue-200 whitespace-nowrap self-start sm:self-auto">
                    Full Detail Page Config
                
  </span>
                </div>

                {/* 1. Short Tagline / Short Description */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none text-xs">
                      <input
                        type="checkbox"
                        checked={formData.showShortDescription !== false}
                        onChange={(e) => setFormData({ ...formData, showShortDescription: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Short Description / Model Subtitle</span>
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      formData.showShortDescription !== false
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      {formData.showShortDescription !== false ? '✓ Enabled' : '✕ Hidden'}
                    </span>
                  </div>
                  {formData.showShortDescription !== false && (
                    <div>
                      <input
                        type="text"
                        placeholder="e.g. Architectural Deep Recessed COB Spotlight with High Efficiency Die-Cast Housing"
                        value={formData.shortDescription || ''}
                        onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:border-blue-500 focus:outline-hidden"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Display location: Right below the model number and title badge on the product page.
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. Detailed Long Description */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none text-xs">
                      <input
                        type="checkbox"
                        checked={formData.showDescription !== false}
                        onChange={(e) => setFormData({ ...formData, showDescription: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Detailed Description Block</span>
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      formData.showDescription !== false
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      {formData.showDescription !== false ? '✓ Enabled' : '✕ Hidden'}
                    </span>
                  </div>
                  {formData.showDescription !== false && (
                    <div>
                      <textarea
                        rows={3}
                        placeholder="e.g. Engineered for luxury residential, high-end retail, and architectural gallery ceilings with anti-glare reflector and thermal dissipation."
                        value={formData.description || ''}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs leading-relaxed focus:border-blue-500 focus:outline-hidden"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Display location: In the &quot;Product Overview &amp; Features&quot; card on the product page.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. Factory Direct Supply & OEM Notice */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer select-none text-xs">
                      <input
                        type="checkbox"
                        checked={formData.showFactorySupplyNotice !== false}
                        onChange={(e) => setFormData({ ...formData, showFactorySupplyNotice: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Factory Direct Supply &amp; OEM SKD Notice</span>
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      formData.showFactorySupplyNotice !== false
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      {formData.showFactorySupplyNotice !== false ? '✓ Enabled' : '✕ Hidden'}
                    </span>
                  </div>
                  {formData.showFactorySupplyNotice !== false && (
                    <div className="space-y-1.5">
                      <textarea
                        rows={2}
                        placeholder="Custom factory notice text displayed prominently..."
                        value={formData.factorySupplyNoticeText || ''}
                        onChange={(e) => setFormData({ ...formData, factorySupplyNoticeText: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-blue-500 focus:outline-hidden"
                      />
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-500">Banner displayed above product inquiry actions.</span>
                        <button
                          type="button"
                          onClick={() => setFormData({
                            ...formData,
                            factorySupplyNoticeText: 'We manufacture in Surat and supply architectural & commercial LED luminaires across India. Custom finishes, OEM laser marking, and SKD knocked-down supply available on request.'
                          })}
                          className="text-blue-600 hover:underline font-bold cursor-pointer"
                        >
                          Reset to default text
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Action Buttons & Major Sections Visibility Toggles */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800 text-xs flex items-center justify-between">
                    <span>Page Elements & Inquiry Buttons Visibility:</span>
                    <span className="text-[10px] text-slate-500 font-normal">Toggle on/off as needed for this model</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                    {/* WhatsApp Button */}
                    <label data-theme-toggle-selected={formData.showWhatsAppButton !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showWhatsAppButton !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showWhatsAppButton !== false}
                          onChange={(e) => setFormData({ ...formData, showWhatsAppButton: e.target.checked })}
                          className="rounded text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-[11px]">WhatsApp Button</span>
                      </div>
                      <span className="text-[10px]">{formData.showWhatsAppButton !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Direct Call Button */}
                    <label data-theme-toggle-selected={formData.showDirectPhoneButton !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showDirectPhoneButton !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showDirectPhoneButton !== false}
                          onChange={(e) => setFormData({ ...formData, showDirectPhoneButton: e.target.checked })}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-[11px]">Direct Call Button</span>
                      </div>
                      <span className="text-[10px]">{formData.showDirectPhoneButton !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Web Quote Button */}
                    <label data-theme-toggle-selected={formData.showEmailQuoteButton !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showEmailQuoteButton !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showEmailQuoteButton !== false}
                          onChange={(e) => setFormData({ ...formData, showEmailQuoteButton: e.target.checked })}
                          className="rounded text-amber-600 focus:ring-amber-500"
                        />
                        <span className="text-[11px]">Email / Web Quote</span>
                      </div>
                      <span className="text-[10px]">{formData.showEmailQuoteButton !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Variants Table */}
                    <label data-theme-toggle-selected={formData.showVariantsTable !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showVariantsTable !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showVariantsTable !== false}
                          onChange={(e) => setFormData({ ...formData, showVariantsTable: e.target.checked })}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px]">Cutout/Dimensions Table</span>
                      </div>
                      <span className="text-[10px]">{formData.showVariantsTable !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Technical Specs Table */}
                    <label data-theme-toggle-selected={formData.showTechSpecsTable !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showTechSpecsTable !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showTechSpecsTable !== false}
                          onChange={(e) => setFormData({ ...formData, showTechSpecsTable: e.target.checked })}
                          className="rounded text-purple-600 focus:ring-purple-500"
                        />
                        <span className="text-[11px]">Tech Specs Table</span>
                      </div>
                      <span className="text-[10px]">{formData.showTechSpecsTable !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Quality Highlights Cards */}
                    <label data-theme-toggle-selected={formData.showHighlightsCards !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showHighlightsCards !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showHighlightsCards !== false}
                          onChange={(e) => setFormData({ ...formData, showHighlightsCards: e.target.checked })}
                          className="rounded text-cyan-600 focus:ring-cyan-500"
                        />
                        <span className="text-[11px]">Two Highlight Panels</span>
                      </div>
                      <span className="text-[10px]">{formData.showHighlightsCards !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Variant Customizer Box */}
                    <label data-theme-toggle-selected={formData.showVariantCustomizer !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showVariantCustomizer !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showVariantCustomizer !== false}
                          onChange={(e) => setFormData({ ...formData, showVariantCustomizer: e.target.checked })}
                          className="rounded text-amber-600 focus:ring-amber-500"
                        />
                        <span className="text-[11px]">Variant Customizer Box</span>
                      </div>
                      <span className="text-[10px]">{formData.showVariantCustomizer !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Quantity Selector */}
                    <label data-theme-toggle-selected={formData.showQuantitySelector !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showQuantitySelector !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showQuantitySelector !== false}
                          onChange={(e) => setFormData({ ...formData, showQuantitySelector: e.target.checked })}
                          className="rounded text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-[11px]">Quantity Selector</span>
                      </div>
                      <span className="text-[10px]">{formData.showQuantitySelector !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* SKD / OEM Banner */}
                    <label data-theme-toggle-selected={formData.showSkdNotice !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showSkdNotice !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showSkdNotice !== false}
                          onChange={(e) => setFormData({ ...formData, showSkdNotice: e.target.checked })}
                          className="rounded text-amber-500 focus:ring-amber-400"
                        />
                        <span className="text-[11px]">SKD / OEM Banner</span>
                      </div>
                      <span className="text-[10px]">{formData.showSkdNotice !== false ? 'ON' : 'OFF'}</span>
                    </label>

                    {/* Related Products */}
                    <label data-theme-toggle-selected={formData.showRelatedProducts !== false} className={`theme-toggle-card p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${formData.showRelatedProducts !== false ? 'font-bold' : ''}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.showRelatedProducts !== false}
                          onChange={(e) => setFormData({ ...formData, showRelatedProducts: e.target.checked })}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px]">Related Products</span>
                      </div>
                      <span className="text-[10px]">{formData.showRelatedProducts !== false ? 'ON' : 'OFF'}</span>
                    </label>
                  </div>
                </div>

                {/* 4B. The Two Highlight Panels Under Product Photo */}
                <div data-theme-surface-level="3" className="theme-token-surface bg-white p-4 rounded-xl border border-cyan-200 bg-gradient-to-br from-cyan-50/20 to-white space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 text-xs block">
                        Two Highlight Panels Under Image (e.g. 4KV Surge / 130 Lumens)
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Customize title, subtext, icon, and visibility for the two badges under the product photo.
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.showQualitySeals !== false}
                        onChange={(e) => setFormData({ ...formData, showQualitySeals: e.target.checked })}
                        className="rounded text-cyan-600 focus:ring-cyan-500"
                      />
                      <span>Show Panels Area</span>
                    </label>
                  </div>

                  {formData.showQualitySeals !== false && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                      {/* Panel 1 */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] flex items-center justify-center font-bold">1</span>
                            <span>Left Panel</span>
                          </span>
                          <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.showQualitySeal1 !== false}
                              onChange={(e) => setFormData({ ...formData, showQualitySeal1: e.target.checked })}
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="font-semibold">{formData.showQualitySeal1 !== false ? 'Show' : 'Hide'}</span>
                          </label>
                        </div>

                        {formData.showQualitySeal1 !== false && (
                          <div className="space-y-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Title Text</label>
                              <input
                                type="text"
                                placeholder="e.g. Up to 4KV Surge"
                                value={formData.qualitySealText1 ?? 'Up to 4KV Surge'}
                                onChange={(e) => setFormData({ ...formData, qualitySealText1: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold focus:border-cyan-500 focus:outline-hidden"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Subtext</label>
                              <input
                                type="text"
                                placeholder="e.g. High voltage protection"
                                value={formData.qualitySealSubtext1 ?? 'High voltage protection'}
                                onChange={(e) => setFormData({ ...formData, qualitySealSubtext1: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs focus:border-cyan-500 focus:outline-hidden"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Icon</label>
                              <select
                                value={formData.qualitySealIcon1 || 'shield'}
                                onChange={(e) => setFormData({ ...formData, qualitySealIcon1: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:border-cyan-500 focus:outline-hidden"
                              >
                                <option value="shield">Shield (Surge / Safety)</option>
                                <option value="zap">Zap (Power / Lightning)</option>
                                <option value="cpu">CPU (Driver / Chipset)</option>
                                <option value="sun">Sun (Light / Lumens)</option>
                                <option value="sparkles">Sparkles (Premium)</option>
                                <option value="award">Award (Quality)</option>
                                <option value="star">Star (Rating)</option>
                                <option value="check">Check (Certified)</option>
                                <option value="factory">Factory</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Panel 2 */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[10px] flex items-center justify-center font-bold">2</span>
                            <span>Right Panel</span>
                          </span>
                          <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.showQualitySeal2 !== false}
                              onChange={(e) => setFormData({ ...formData, showQualitySeal2: e.target.checked })}
                              className="rounded text-amber-600 focus:ring-amber-500"
                            />
                            <span className="font-semibold">{formData.showQualitySeal2 !== false ? 'Show' : 'Hide'}</span>
                          </label>
                        </div>

                        {formData.showQualitySeal2 !== false && (
                          <div className="space-y-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Title Text</label>
                              <input
                                type="text"
                                placeholder="e.g. 130 Lumens/Watt"
                                value={formData.qualitySealText2 ?? '130 Lumens/Watt'}
                                onChange={(e) => setFormData({ ...formData, qualitySealText2: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold focus:border-cyan-500 focus:outline-hidden"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Subtext</label>
                              <input
                                type="text"
                                placeholder="e.g. High efficiency output"
                                value={formData.qualitySealSubtext2 ?? 'High efficiency output'}
                                onChange={(e) => setFormData({ ...formData, qualitySealSubtext2: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs focus:border-cyan-500 focus:outline-hidden"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Icon</label>
                              <select
                                value={formData.qualitySealIcon2 || 'zap'}
                                onChange={(e) => setFormData({ ...formData, qualitySealIcon2: e.target.value })}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:border-cyan-500 focus:outline-hidden"
                              >
                                <option value="zap">Zap (130 Lumens)</option>
                                <option value="shield">Shield (Safety)</option>
                                <option value="sun">Sun (Brightness)</option>
                                <option value="cpu">CPU (Chipset)</option>
                                <option value="sparkles">Sparkles (Premium)</option>
                                <option value="award">Award (Quality)</option>
                                <option value="star">Star (Rating)</option>
                                <option value="check">Check (Certified)</option>
                                <option value="factory">Factory</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 4C. Action Buttons Custom Text */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800 text-xs">
                    Custom Button Labels (Inquiry Buttons Text):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">WhatsApp Button Text</label>
                      <input
                        type="text"
                        placeholder="e.g. WhatsApp Inquiry"
                        value={formData.whatsAppButtonText || ''}
                        onChange={(e) => setFormData({ ...formData, whatsAppButtonText: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 focus:outline-hidden"
                      />
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Leave empty for auto quantity label</span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Call Button Text</label>
                      <input
                        type="text"
                        placeholder="e.g. Direct Factory Call"
                        value={formData.directPhoneButtonText || ''}
                        onChange={(e) => setFormData({ ...formData, directPhoneButtonText: e.target.value })}
                        className="w-full
 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-blue-500 focus:outline-hidden"
                      />
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Leave empty for &quot;Call: +91 ...&quot;</span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Quote Button Text</label>
                      <input
                        type="text"
                        placeholder="e.g. Request Written Quote"
                        value={formData.emailQuoteButtonText || ''}
                        onChange={(e) => setFormData({ ...formData, emailQuoteButtonText: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-amber-500 focus:outline-hidden"
                      />
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Leave empty for default label</span>
                    </div>
                  </div>
                </div>

                {/* 4D. Section Headings & Titles Customization */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800 text-xs">
                    Section Headings Customization (Page Section Titles):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Overview Heading</label>
                      <input
                        type="text"
                        placeholder="Product Overview & Description"
                        value={formData.descriptionTitle || ''}
                        onChange={(e) => setFormData({ ...formData, descriptionTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Factory Notice Heading</label>
                      <input
                        type="text"
                        placeholder="Factory Direct Supply & OEM SKD Advantage"
                        value={formData.factorySupplyNoticeTitle || ''}
                        onChange={(e) => setFormData({ ...formData, factorySupplyNoticeTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-blue-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Features Heading</label>
                      <input
                        type="text"
                        placeholder="Key Technical Features"
                        value={formData.featuresTitle || ''}
                        onChange={(e) => setFormData({ ...formData, featuresTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Applications Heading</label>
                      <input
                        type="text"
                        placeholder="Recommended Applications"
                        value={formData.applicationsTitle || ''}
                        onChange={(e) => setFormData({ ...formData, applicationsTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Variants Table Title</label>
                      <input
                        type="text"
                        placeholder="Model Dimensions & Available Variants"
                        value={formData.variantsTableTitle || ''}
                        onChange={(e) => setFormData({ ...formData, variantsTableTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Tech Datasheet Title</label>
                      <input
                        type="text"
                        placeholder="Specifications & Materials"
                        value={formData.techSpecsTitle || ''}
                        onChange={(e) => setFormData({ ...formData, techSpecsTitle: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:border-purple-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Custom Content Blocks */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 text-xs block">
                        Custom Content Blocks &amp; Badges
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Add special warranty, project discounts, or custom notices for this model.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCustomBlock}
                      className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Block</span>
                    </button>
                  </div>

                  {(!formData.customBlocks || formData.customBlocks.length === 0) ? (
                    <div className="text-center py-3 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-slate-400 text-xs">
                      No custom blocks added yet for this model.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {formData.customBlocks.map((blk, bIdx) => (
                        <div key={blk.id || bIdx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1">
                              <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center">
                                #{bIdx + 1}
                              </span>
                              <input
                                type="text"
                                placeholder="Block Title (e.g. Project 5-Year Warranty)"
                                value={blk.title}
                                onChange={(e) => handleUpdateCustomBlock(bIdx, 'title', e.target.value)}
                                className="w-full max-w-xs p-1.5 bg-white border border-slate-200 rounded text-xs font-bold focus:border-blue-500 focus:outline-hidden"
                              />
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={blk.type || 'notice'}
                                onChange={(e) => handleUpdateCustomBlock(bIdx, 'type', e.target.value as any)}
                                className="text-[11px] p-1 bg-white border border-slate-200 rounded"
                              >
                                <option value="notice">Notice Box</option>
                                <option value="badge">Badge Pill</option>
                                <option value="card">Info Card</option>
                              </select>
                              <label className="flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={blk.visible !== false}
                                  onChange={(e) => handleUpdateCustomBlock(bIdx, 'visible', e.target.checked)}
                                  className="rounded text-blue-600"
                                />
                                <span>Show</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomBlock(bIdx)}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                                title="Delete block"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            placeholder="Block content or description text..."
                            value={blk.content}
                            onChange={(e) => handleUpdateCustomBlock(bIdx, 'content', e.target.value)}
                            className="w-full p-2 bg-white border border-slate-200 rounded text-xs leading-relaxed focus:border-blue-500 focus:outline-hidden"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Catalogue Technical Specifications */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px] text-amber-700">
                  Additional Physical Dimensions & Specs
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">Shape</label>
                    <input
                      type="text"
                      placeholder="e.g. Round / Square"
                      value={formData.shape || ''}
                      onChange={(e) => setFormData({ ...formData, shape: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">LED Diode Type</label>
                    <input
                      type="text"
                      placeholder="e.g. COB / Bridgelux / Cree"
                      value={formData.ledType || ''}
                      onChange={(e) => setFormData({ ...formData, ledType: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">Beam Angle</label>
                    <input
                      type="text"
                      placeholder="e.g. 24° / 36° / 15°"
                      value={formData.beamAngle || ''}
                      onChange={(e) => setFormData({ ...formData, beamAngle: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">CRI</label>
                    <input
                      type="text"
                      placeholder="e.g. ≥ 80 / ≥ 90"
                      value={formData.cri || ''}
                      onChange={(e) => setFormData({ ...formData, cri: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">Brightness Efficiency</label>
                    <input
                      type="text"
                      placeholder="e.g. 130 Lumens Per Watt"
                      value={formData.brightness || '130 Lumens Per Watt'}
                      onChange={(e) => setFormData({ ...formData, brightness: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">Body Material</label>
                    <input
                      type="text"
                      placeholder="e.g. Aluminium Die-Casting"
                      value={formData.bodyMaterial || 'Aluminium Die-Casting'}
                      onChange={(e) => setFormData({ ...formData, bodyMaterial: e.target.value })}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Specifications Key/Value Pairs */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Additional Custom Specifications
                    </span>
                    <p className="text-[10px] text-slate-400">
                      Add any flexible technical specification fields without enforcing empty values.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSpec}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold"
                  >
                    + Add Field
                  </button>
                </div>

                {specsList.map((spec, sIdx) => (
                  <div key={sIdx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Spec Name (e.g. Surge Protection)"
                      value={spec.name}
                      onChange={(e) => handleUpdateSpec(sIdx, 'name', e.target.value)}
                      className="w-1/2 p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Value (e.g. 4KV Withstand)"
                      value={spec.value}
                      onChange={(e) => handleUpdateSpec(sIdx, 'value', e.target.value)}
                      className="w-1/2 p-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveSpec(sIdx)}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Dynamic Variants Matrix */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Model Dimension & Wattage Variants ({variantsList.length})
                    </span>
                    <p className="text-[10px] text-slate-400">
                      Configure the variant matrix table matching the catalogue.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold"
                  >
                    + Add Variant Row
                  </button>
                </div>

                {variantsList.map((variant, vIdx) => (
                  <div key={vIdx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                      <span>Variant #{vIdx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(vIdx)}
                        data-theme-button="danger"
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                      <label className="block">Watt<input
                        type="text"
                        placeholder="Watt (e.g. 12W)"
                        value={variant.watt || ''}
                        onChange={(e) => handleUpdateVariantField(vIdx, 'watt', e.target.value)}
                        aria-label={`Variant ${vIdx + 1} wattage`}
                        className="mt-1 w-full p-1.5 bg-white border border-slate-200 rounded"
                      /></label>
                      <label className="block">CCT / Light colour<input
                        type="text"
                        placeholder="e.g. 3000K / 3K,4K,6K"
                        value={variant.cct || ''}
                        onChange={(e) => handleUpdateVariantField(vIdx, 'cct', e.target.value)}
                        aria-label={`Variant ${vIdx + 1} CCT / Light colour`}
                        className="mt-1 w-full p-1.5 bg-white border border-slate-200 rounded"
                      /></label>
                      <label className="block">Cut-out<input
                        type="text"
                        placeholder="Cut-out (e.g. Ø75mm)"
                        value={variant.cutout || ''}
                        onChange={(e) => handleUpdateVariantField(vIdx, 'cutout', e.target.value)}
                        aria-label={`Variant ${vIdx + 1} cut-out`}
                        className="mt-1 w-full p-1.5 bg-white border border-slate-200 rounded"
                      /></label>
                      <label className="block">Outer<input
                        type="text"
                        placeholder="Outer (e.g. Ø85mm)"
                        value={variant.outer || ''}
                        onChange={(e) => handleUpdateVariantField(vIdx, 'outer', e.target.value)}
                        aria-label={`Variant ${vIdx + 1} outer`}
                        className="mt-1 w-full p-1.5 bg-white border border-slate-200 rounded"
                      /></label>
                      <label className="block">Height<input
                        type="text"
                        placeholder="Height (e.g. 90mm)"
                        value={variant.height || ''}
                        onChange={(e) => handleUpdateVariantField(vIdx, 'height', e.target.value)}
                        aria-label={`Variant ${vIdx + 1} height`}
                        className="mt-1 w-full p-1.5 bg-white border border-slate-200 rounded"
                      /></label>
                    </div>
                  </div>
                ))}
              </div>

              {/* Form Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setIsCreatingNew(false);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-theme-button="primary"
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Luminaire</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

