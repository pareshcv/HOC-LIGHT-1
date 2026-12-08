import React, { useState, useMemo } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { ProductCard } from '../components/ProductCard';
import { 
  Search, 
  Filter, 
  X, 
  SlidersHorizontal, 
  Grid, 
  List, 
  Zap, 
  Check, 
  Layers,
  ArrowUpDown,
  RotateCcw,
  Factory,
  Sparkles,
  CheckCircle2,
  Box,
  Cpu
} from 'lucide-react';

interface ProductsPageProps {
  onOpenProduct: (slugOrId: string) => void;
  setCurrentView?: (view: string, slug?: string) => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ onOpenProduct, setCurrentView }) => {
  const { 
    products, 
    categories, 
    searchQuery, 
    setSearchQuery, 
    activeCategoryFilter, 
    setActiveCategoryFilter,
    activeDivisionFilter,
    setActiveDivisionFilter,
    openEnquiryModal 
  } = useCatalogue();

  // Filters State
  const [selectedWattage, setSelectedWattage] = useState<string>('all');
  const [selectedShape, setSelectedShape] = useState<string>('all');
  const [selectedCct, setSelectedCct] = useState<string>('all');
  const [selectedBodyColor, setSelectedBodyColor] = useState<string>('all');
  const [selectedReflector, setSelectedReflector] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('order'); // order, name, wattage, enquired
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Extract unique filter options dynamically strictly from active products entered by admin
  const activeProducts = useMemo(() => products.filter(p => p.status === 'active'), [products]);

  const uniqueWattages = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach(p => {
      if (p.availableWattages && p.availableWattages.length > 0) {
        p.availableWattages.forEach(w => w && set.add(w.trim()));
      } else if (p.wattage) {
        p.wattage.split(/[\/,]/).map(s => s.trim()).filter(Boolean).forEach(w => set.add(w));
      }
    });
    return Array.from(set);
  }, [activeProducts]);

  const uniqueShapes = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach(p => {
      if (p.availableShapes && p.availableShapes.length > 0) {
        p.availableShapes.forEach(s => s && set.add(s.trim()));
      } else if (p.shape) {
        p.shape.split(/[\/,]/).map(s => s.trim()).filter(Boolean).forEach(s => set.add(s));
      }
    });
    return Array.from(set);
  }, [activeProducts]);

  const uniqueCcts = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach(p => {
      if (p.availableCcts && p.availableCcts.length > 0) {
        p.availableCcts.forEach(c => c && set.add(c.trim()));
      } else if (p.cct) {
        p.cct.split(/[\/,]/).map(s => s.trim()).filter(Boolean).forEach(c => set.add(c));
      }
    });
    return Array.from(set);
  }, [activeProducts]);

  const uniqueBodyColors = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach(p => {
      if (p.availableBodyColors && p.availableBodyColors.length > 0) {
        p.availableBodyColors.forEach(c => c && set.add(c.trim()));
      } else if (p.bodyColor) {
        p.bodyColor.split(/[\/,]/).map(s => s.trim()).filter(Boolean).forEach(c => set.add(c));
      }
    });
    return Array.from(set);
  }, [activeProducts]);

  const uniqueReflectors = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach(p => {
      if (p.availableReflectorColors && p.availableReflectorColors.length > 0) {
        p.availableReflectorColors.forEach(c => c && set.add(c.trim()));
      } else if (p.reflectorColor) {
        p.reflectorColor.split(/[\/,]/).map(s => s.trim()).filter(Boolean).forEach(c => set.add(c));
      }
    });
    return Array.from(set);
  }, [activeProducts]);

  // Filtered and Sorted products
  const filteredProducts = useMemo(() => {
    return activeProducts
      .filter((p) => {
        // Category Filter
        if (activeCategoryFilter !== 'all' && p.categoryId !== activeCategoryFilter) {
          return false;
        }

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const inModel = p.modelNumber?.toLowerCase().includes(q);
          const inName = p.name?.toLowerCase().includes(q);
          const inCat = p.categoryName?.toLowerCase().includes(q);
          const inWatt = p.wattage?.toLowerCase().includes(q);
          const inDesc = p.description?.toLowerCase().includes(q);
          const inSpecs = p.specifications?.some(s => s.value.toLowerCase().includes(q));
          if (!inModel && !inName && !inCat && !inWatt && !inDesc && !inSpecs) {
            return false;
          }
        }

        // Wattage Filter (strictly from admin-configured wattages)
        if (selectedWattage !== 'all') {
          const hasWatt = (p.availableWattages && p.availableWattages.some(w => w.toUpperCase() === selectedWattage.toUpperCase())) ||
            (p.wattage && p.wattage.toUpperCase().includes(selectedWattage.toUpperCase()));
          if (!hasWatt) return false;
        }

        // Shape Filter
        if (selectedShape !== 'all') {
          const hasShape = (p.availableShapes && p.availableShapes.some(s => s.toLowerCase() === selectedShape.toLowerCase())) ||
            (p.shape && p.shape.toLowerCase().includes(selectedShape.toLowerCase()));
          if (!hasShape) return false;
        }

        // CCT Filter
        if (selectedCct !== 'all') {
          const hasCct = (p.availableCcts && p.availableCcts.some(c => c.toUpperCase() === selectedCct.toUpperCase())) ||
            (p.cct && p.cct.toUpperCase().includes(selectedCct.toUpperCase()));
          if (!hasCct) return false;
        }

        // Body Color Filter
        if (selectedBodyColor !== 'all') {
          if (!p.bodyColor?.toLowerCase().includes(selectedBodyColor.toLowerCase())) {
            return false;
          }
        }

        // Reflector Color Filter
        if (selectedReflector !== 'all') {
          if (!p.reflectorColor?.toLowerCase().includes(selectedReflector.toLowerCase())) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'model') return a.modelNumber.localeCompare(b.modelNumber);
        if (sortBy === 'enquired') return (b.enquiriesCount || 0) - (a.enquiriesCount || 0);
        return (a.displayOrder || 99) - (b.displayOrder || 99);
      });
  }, [
    activeProducts,
    activeCategoryFilter,
    searchQuery,
    selectedWattage,
    selectedShape,
    selectedCct,
    selectedBodyColor,
    selectedReflector,
    sortBy
  ]);

  const handleResetFilters = () => {
    setActiveCategoryFilter('all');
    setSelectedWattage('all');
    setSelectedShape('all');
    setSelectedCct('all');
    setSelectedBodyColor('all');
    setSelectedReflector('all');
    setSearchQuery('');
  };

  const hasActiveFilters = 
    activeCategoryFilter !== 'all' || 
    selectedWattage !== 'all' || 
    selectedShape !== 'all' || 
    selectedCct !== 'all' || 
    selectedBodyColor !== 'all' || 
    selectedReflector !== 'all' || 
    searchQuery !== '';

  return (
    <div data-theme-scope="public" className="max-w-7xl mx-auto px-1.5 sm:px-4 py-8 space-y-6" id="products-page">
      {/* Page Header */}
      <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-10 border shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-3">
          <span className="font-extrabold text-xs tracking-wider uppercase inline-flex items-center gap-1.5 text-[var(--theme-accent)]">
            <Layers className="w-3.5 h-3.5" />
            <span>Master Catalogue Collection</span>
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--theme-heading)]">
            Explore All Products
          </h1>
          <p className="text-xs sm:text-sm text-[var(--theme-muted)] leading-relaxed">
            Browse our complete range of architectural lighting fixtures, commercial downlights, cylinders, and SKD solutions. Every model is engineered in Surat and available in Finished Luminaire, Complete SKD Kit, or Aluminium Die-Casting Housing Only.
          </p>
        </div>
      </div>

      {/* Main Content Layout (Sidebar + Results) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        {/* Left Filter Sidebar (Desktop) */}
        <div data-theme-surface-level="2" className="hidden lg:block bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-6 sticky top-24">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <SlidersHorizontal className="w-4 h-4 text-amber-600" />
              <span>Filters</span>
            </div>
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="text-xs text-amber-700 hover:text-amber-800 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Category
            </label>
            <div className="space-y-1 max-h-56 overflow-y-auto pr-1 text-xs">
              <button
                onClick={() => setActiveCategoryFilter('all')}
                aria-pressed={activeCategoryFilter === 'all'}
                data-theme-stage-tab="true"
                className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between font-medium cursor-pointer ${
                  activeCategoryFilter === 'all'
                    ? 'bg-amber-100/80 text-amber-900 font-bold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>All Categories</span>
                <span className="text-[10px] text-slate-400 pipeline-stage-tab-count px-1.5 py-0.5 rounded-full">{activeProducts.length}</span>
              </button>
              {categories.map((cat) => {
                const count = activeProducts.filter(p => p.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategoryFilter(cat.id)}
                    aria-pressed={activeCategoryFilter === cat.id}
                    data-theme-stage-tab="true"
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between font-medium cursor-pointer ${
                      activeCategoryFilter === cat.id
                        ? 'bg-amber-100/80 text-amber-900 font-bold'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className="text-[10px] text-slate-400 ml-1 pipeline-stage-tab-count px-1.5 py-0.5 rounded-full">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wattage Filter (only shown if admin configured wattages) */}
          {uniqueWattages.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Wattage
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedWattage('all')}
                  aria-pressed={selectedWattage === 'all'}
                  data-theme-stage-tab="true"
                  className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    selectedWattage === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {uniqueWattages.map(watt => (
                  <button
                    key={watt}
                    onClick={() => setSelectedWattage(watt === selectedWattage ? 'all' : watt)}
                    aria-pressed={selectedWattage === watt}
                    data-theme-stage-tab="true"
                    className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                      selectedWattage === watt
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {watt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Shape Filter (only shown if admin configured shapes) */}
          {uniqueShapes.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Shape
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedShape('all')}
                  aria-pressed={selectedShape === 'all'}
                  data-theme-stage-tab="true"
                  className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    selectedShape === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {uniqueShapes.map(sh => (
                  <button
                    key={sh}
                    onClick={() => setSelectedShape(sh === selectedShape ? 'all' : sh)}
                    aria-pressed={selectedShape === sh}
                    data-theme-stage-tab="true"
                    className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                      selectedShape === sh
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {sh}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* CCT Filter (only shown if admin configured CCTs) */}
          {uniqueCcts.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Color Temperature (CCT)
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedCct('all')}
                  aria-pressed={selectedCct === 'all'}
                  data-theme-stage-tab="true"
                  className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    selectedCct === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {uniqueCcts.map(cct => (
                  <button
                    key={cct}
                    onClick={() => setSelectedCct(cct === selectedCct ? 'all' : cct)}
                    aria-pressed={selectedCct === cct}
                    data-theme-stage-tab="true"
                    className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                      selectedCct === cct
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cct}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reflector Color Filter (only shown if admin configured reflectors) */}
          {uniqueReflectors.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Reflector Color
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedReflector('all')}
                  aria-pressed={selectedReflector === 'all'}
                  data-theme-stage-tab="true"
                  className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    selectedReflector === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {uniqueReflectors.map(ref => (
                  <button
                    key={ref}
                    onClick={() => setSelectedReflector(ref === selectedReflector ? 'all' : ref)}
                    aria-pressed={selectedReflector === ref}
                    data-theme-stage-tab="true"
                    className={`text-[11px] px-2 py-1 rounded-md border font-medium cursor-pointer ${
                      selectedReflector === ref
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {ref}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Body Color Filter (only shown if admin configured body colors) */}
          {uniqueBodyColors.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Body Color
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedBodyColor('all')}
                  aria-pressed={selectedBodyColor === 'all'}
                  data-theme-stage-tab="true"
                  className={`text-[11px] px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    selectedBodyColor === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All
                </button>
                {uniqueBodyColors.map(bc => (
                  <button
                    key={bc}
                    onClick={() => setSelectedBodyColor(bc === selectedBodyColor ? 'all' : bc)}
                    aria-pressed={selectedBodyColor === bc}
                    data-theme-stage-tab="true"
                    className={`text-[11px] px-2 py-1 rounded-md border font-medium cursor-pointer ${
                      selectedBodyColor === bc
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {bc}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Product Grid Area */}
        <div className="lg:col-span-3 space-y-4">
          {/* Top Control Bar — Single-row horizontal scrollable bar on mobile & desktop */}
          <div data-theme-surface-level="2" className="crm-scroll-row bg-white p-2.5 sm:p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-row items-center gap-2 overflow-x-auto flex-nowrap">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[148px] sm:min-w-[220px]">
              <Search data-theme-product-search-icon="true" className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search models, wattage..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 sm:pl-9 pr-7 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:border-amber-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  data-search-clear="true"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Toggle */}
            <button
              onClick={() => setIsMobileFilterOpen(true)}
              className="lg:hidden shrink-0 px-2.5 py-1.5 sm:px-3 sm:py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              id="mobile-filter-open-btn"
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span>Filters {hasActiveFilters && '•'}</span>
            </button>

            {/* Sort Selector */}
            <div className="shrink-0 flex items-center gap-1 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 sm:py-2 whitespace-nowrap">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 outline-hidden cursor-pointer pr-1"
              >
                <option value="order">Catalogue Order</option>
                <option value="name">Name (A-Z)</option>
                <option value="model">Model Number</option>
                <option value="enquired">Most Enquired</option>
              </select>
            </div>

            {/* View toggle (Grid / List) */}
            <div data-theme-surface-level="3" className="hidden sm:flex shrink-0 items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 gap-0.5">
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                data-theme-stage-tab="true"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'grid' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}
                title="Grid View"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                data-theme-stage-tab="true"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'list' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Results Count & Active Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
            <div className="text-slate-600 font-medium">
              Showing <strong className="text-slate-900 font-bold">{filteredProducts.length}</strong> of {activeProducts.length} products
            </div>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeCategoryFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                    Category: {categories.find(c => c.id === activeCategoryFilter)?.name}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setActiveCategoryFilter('all')} />
                  </span>
                )}
                {selectedWattage !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                    Watt: {selectedWattage}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setSelectedWattage('all')} />
                  </span>
                )}
                {selectedShape !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                    Shape: {selectedShape}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setSelectedShape('all')} />
                  </span>
                )}
                {selectedCct !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                    CCT: {selectedCct}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setSelectedCct('all')} />
                  </span>
                )}
                <button
                  onClick={handleResetFilters}
                  className="text-[11px] text-amber-700 hover:text-amber-800 font-bold ml-1 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          {/* Products View */}
          {filteredProducts.length === 0 ? (
            <div data-theme-surface-level="2" className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-4">
              <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-800">No products match your filter criteria</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try clearing selected filters, search terms, or explore our complete catalogue from the category menu.
              </p>
              <div>
                <button
                  onClick={handleResetFilters}
                  data-theme-button="primary"
                  className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onOpenProduct={onOpenProduct}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  onClick={() => onOpenProduct(product.slug)}
                  data-theme-surface-level="2"
                  className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-amber-400 shadow-2xs hover:shadow-md transition-all flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-4 w-full sm:w-auto">
                    {product.mainImage && product.mainImage.trim() ? (
                      <img
                        src={product.mainImage.trim()}
                        alt={product.name}
                        className="w-20 h-20 object-contain rounded-xl bg-slate-50 border border-slate-100 p-1 shrink-0"
                        loading="lazy" decoding="async"
                      />
                    ) : (
                      <div className="w-20 h-20 flex items-center justify-center bg-slate-100 rounded-xl border border-slate-200 text-slate-400 shrink-0">
                        <Box className="w-8 h-8 stroke-[1.2]" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                          Model: {product.modelNumber}
                        </span>
                        <span className="text-xs text-slate-500">{product.categoryName}</span>
                      </div>
                      <h3 className="font-bold text-slate-900 text-base mt-1">
                        {product.name}
                      </h3>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {product.wattage && (
                          <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                            {product.wattage}
                          </span>
                        )}
                        {product.shape && (
                          <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                            {product.shape}
                          </span>
                        )}
                        {product.brightness && (
                          <span className="text-[10px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded">
                            {product.brightness}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEnquiryModal(product);
                      }}
                      data-theme-button="whatsapp"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      WhatsApp Enquiry
                    </button>
                    <button
                      onClick={() => onOpenProduct(product.slug)}
                      data-theme-button="secondary"
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      Inspect Specs
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Slide-over Drawer */}
      {isMobileFilterOpen && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs lg:hidden">
          <div role="dialog" aria-modal="true" data-theme-surface-level="2" className="w-5/6 max-w-sm bg-white h-full overflow-y-auto p-5 space-y-6 shadow-2xl ml-auto animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Filter className="w-4 h-4 text-amber-600" />
                <span>Filter Products</span>
              </div>
              <button
                type="button"
                data-theme-button="close"
                aria-label="Close filters"
                onClick={() => setIsMobileFilterOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Categories */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Category
              </label>
              <div className="space-y-1">
                <button
                  onClick={() => { setActiveCategoryFilter('all'); }}
                  aria-pressed={activeCategoryFilter === 'all'}
                  data-theme-stage-tab="true"
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    activeCategoryFilter === 'all' ? 'bg-amber-100 text-amber-900' : 'text-slate-600'
                  }`}
                >
                  All Categories
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => { setActiveCategoryFilter(c.id); }}
                    aria-pressed={activeCategoryFilter === c.id}
                    data-theme-stage-tab="true"
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      activeCategoryFilter === c.id ? 'bg-amber-100 text-amber-900' : 'text-slate-600'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Wattages (only if configured by admin) */}
            {uniqueWattages.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Wattage
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setSelectedWattage('all')}
                    aria-pressed={selectedWattage === 'all'}
                    data-theme-stage-tab="true"
                    className={`text-xs px-3 py-1.5 rounded-lg border cursor-pointer ${selectedWattage === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
                  >
                    All
                  </button>
                  {uniqueWattages.map(w => (
                    <button
                      key={w}
                      onClick={() => setSelectedWattage(w === selectedWattage ? 'all' : w)}
                      aria-pressed={selectedWattage === w}
                      data-theme-stage-tab="true"
                      className={`text-xs px-3 py-1.5 rounded-lg border cursor-pointer ${selectedWattage === w ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-50 text-slate-700'}`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="pt-6 border-t border-slate-100 space-y-2">
              <button
                onClick={() => setIsMobileFilterOpen(false)}
                data-theme-button="primary"
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md cursor-pointer"
              >
                Apply Filters ({filteredProducts.length} Results)
              </button>
              <button
                onClick={() => {
                  handleResetFilters();
                  setIsMobileFilterOpen(false);
                }}
                data-theme-button="secondary"
                className="w-full py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
