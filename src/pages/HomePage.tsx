import React, { useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { ProductCard } from '../components/ProductCard';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { WhyChooseUsSection } from '../components/WhyChooseUsSection';
import { HeroProductHighlightCarousel } from '../components/HeroProductHighlightCarousel';
import { hasCachedPublicSimulatorData, LightingSimulatorSection } from '../components/LightingSimulatorSection';
import { 
  Zap, 
  ShieldCheck, 
  Layers, 
  Sliders, 
  ArrowRight, 
  MessageSquare, 
  CheckCircle2, 
  Building2, 
  Cpu, 
  Sparkles,
  Phone,
  Factory,
  PackageCheck,
  ChevronRight
} from 'lucide-react';

interface HomePageProps {
  setCurrentView: (view: string) => void;
  onOpenProduct: (slugOrId: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ setCurrentView, onOpenProduct }) => {
  const [simulatorReady, setSimulatorReady] = useState(hasCachedPublicSimulatorData);
  const { 
    products, 
    categories, 
    settings, 
    setActiveCategoryFilter, 
    setActiveDivisionFilter,
    openEnquiryModal 
  } = useCatalogue();

  const featuredProducts = products
    .filter(p => p.status === 'active' && p.featured)
    .slice(0, 8);

  const handleCategorySelect = (catId: string) => {
    setActiveCategoryFilter(catId);
    setCurrentView('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <LightingSimulatorSection onReady={() => setSimulatorReady(true)} />
      {!simulatorReady ? (
        <div className="fixed inset-0 z-[9999] flex min-h-screen items-center justify-center bg-white" role="status" aria-label="Loading homepage">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" aria-hidden="true" />
            <span>Loading homepage...</span>
          </div>
        </div>
      ) : (
      <div className="space-y-10 sm:space-y-14 pb-14" id="home-page">

      {/* 1. Hero Section: Top Highlight Product Carousel */}
      {settings.homeShowHero !== false && settings.homeShowHeroCarousel !== false && (
        <HeroProductHighlightCarousel
          onOpenProduct={onOpenProduct}
          setCurrentView={setCurrentView}
        />
      )}

      {/* 2. Dual Brand Overview Section (HOC light & Lacto Enterprise) */}
      {Boolean(settings.homeShowDualBrand) && (
        <section className="max-w-7xl mx-auto px-4 -mt-6 sm:-mt-8 relative z-20" id="dual-brand-division-section">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl">
            <div className="text-center max-w-2xl mx-auto mb-8">
              <span className="text-amber-600 font-extrabold text-xs tracking-wider uppercase inline-flex items-center gap-1.5 mb-2">
                <Factory className="w-3.5 h-3.5" />
                <span>{settings.dualBrandBadge || 'Two Specialized Brands • Complete Lighting Ecosystem'}</span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {settings.dualBrandTitle || 'From Raw Material SKD to Ready-to-Install Luminaires'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-2">
                {settings.dualBrandDescription || 'Headquartered in Surat, Gujarat with over 8 years of manufacturing pedigree (Est. 2016). Serving OEMs, project architects, and regional lighting assemblers.'}
              </p>
            </div>

            <div className={`grid grid-cols-1 ${settings.homeShowHocCard !== false && settings.homeShowLactoCard !== false ? 'md:grid-cols-2' : 'grid-cols-1'} gap-6`}>
              {/* Division 1: HOC Light (Finished Lights) */}
              {settings.homeShowHocCard !== false && (
                <div className="rounded-2xl p-6 bg-gradient-to-br from-blue-50/70 via-slate-50 to-white border border-blue-200/70 hover:border-blue-400/80 transition-all shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <div className="bg-white px-3 py-2 rounded-xl shadow-xs border border-slate-100 min-h-[48px] flex items-center">
                        <DynamicBrandLogo type="hoc" className="h-9 sm:h-10 w-auto max-w-[160px]" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 font-bold text-[11px] uppercase tracking-wide">
                        {settings.hocBrandTagline || 'Finished Lights Division'}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-2">
                      {settings.hocDivisionTitle || `${settings.hocBrandName || 'HOC light'}: Ready-to-Use Architectural Luminaires`}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      {settings.hocDivisionDescription || 'Fully assembled, 100% pre-tested luminaire solutions for commercial spaces, luxury residences, hospitality, and showrooms. Engineered with Bridgelux COB LEDs, Philips/Fulham drivers, and dark-light glare control optics.'}
                    </p>

                    <ul className="space-y-1.5 text-xs text-slate-700 mb-6">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{settings.hocDivisionPoint1 || 'Complete Catalogue Models ready for rapid project dispatch'}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{settings.hocDivisionPoint2 || 'Certified 130 lm/W high-efficacy luminous output'}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{settings.hocDivisionPoint3 || 'Tested for 4KV surge protection & voltage endurance'}</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-blue-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-900">Finished Architectural Luminaires</span>
                    <span className="text-[11px] text-blue-700 font-semibold bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">Ready Stock Available</span>
                  </div>
                </div>
              )}

              {/* Division 2: Lacto Enterprise (SKD / Raw Materials) */}
              {settings.homeShowLactoCard !== false && (
                <div className="rounded-2xl p-6 bg-gradient-to-br from-amber-50/70 via-slate-50 to-white border border-amber-200/70 hover:border-amber-400/80 transition-all shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <div className="bg-white px-3 py-2 rounded-xl shadow-xs border border-slate-100 min-h-[48px] flex items-center">
                        <DynamicBrandLogo type="lacto" className="h-8 sm:h-9 w-auto max-w-[160px]" showSubtitle={false} />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] uppercase tracking-wide">
                        {settings.lactoBrandTagline || 'SKD & Raw Materials • Est. 2016'}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 mb-2">
                      {settings.lactoDivisionTitle || `${settings.lactoBrandName || 'Lacto Enterprise'}: SKD & Housing Solution`}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      {settings.lactoDivisionDescription || 'Supplying lighting assemblers and OEM manufacturers with high-pressure aluminium die-cast housings, thermal heat sinks, trim bezels, collimating reflectors, and customized driver kits.'}
                    </p>

                    <ul className="space-y-1.5 text-xs text-slate-700 mb-6">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{settings.lactoDivisionPoint1 || 'Heavy-duty aluminium die-cast body kits'}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{settings.lactoDivisionPoint2 || 'Black, White, Bronze & custom powder-coated trims'}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{settings.lactoDivisionPoint3 || 'Bulk SKD consignments with Surat factory direct dispatch'}</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-amber-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-950">Aluminium Die-Casting &amp; SKD Kits</span>
                    <span className="text-[11px] text-amber-800 font-semibold bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">Surat Factory Direct</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. Category Grid Section */}
      {Boolean(settings.homeShowCategories) && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4" id="categories-section">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 mb-8">
            <div>
              <div className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">
                {settings.homeCategoriesBadge || 'Explore By Category'}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {settings.homeCategoriesTitle || 'Complete Architectural Product Range'}
              </h2>
            </div>

            <button
              onClick={() => {
                setActiveCategoryFilter('all');
                setCurrentView('products');
              }}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
            >
              <span>View All Catalogue Models</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
            {categories.map((cat) => {
              const count = products.filter(p => p.categoryId === cat.id && p.status === 'active').length;
              return (
                <div
                  key={cat.id}
                  onClick={() => handleCategorySelect(cat.id)}
                  className="group bg-white rounded-2xl p-4 border border-slate-200 hover:border-amber-500/60 shadow-2xs hover:shadow-lg transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  id={`cat-card-${cat.id}`}
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-amber-50 group-hover:bg-amber-500 group-hover:text-white text-amber-700 transition-colors flex items-center justify-center mb-3">
                      <Layers className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-amber-700 transition-colors leading-snug">
                      {cat.name}
                    </h3>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{count} {count === 1 ? 'Model' : 'Models'}</span>
                    <ArrowRight className="w-3 h-3 text-slate-400 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Featured Products Showcase */}
      {settings.homeShowFeaturedProducts !== false && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4" id="featured-products-section">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 mb-8">
            <div>
              <div className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">
                {settings.homeFeaturedBadge || 'Engineered for Excellence'}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {settings.homeFeaturedTitle || 'Featured Luminaire Models'}
              </h2>
            </div>

            <button
              onClick={() => {
                setActiveCategoryFilter('all');
                setCurrentView('products');
              }}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Browse All Products →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onOpenProduct={onOpenProduct}
              />
            ))}
          </div>
        </section>
      )}

      {/* Why Choose Us Section */}
      <WhyChooseUsSection />

      {/* 5. Technical Engineering & SKD Advantage Section */}
      {Boolean(settings.homeShowAdvantage) && (() => {
        const defaultAdvantageCards = [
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

        const cardsToDisplay = (settings.advantageCards && settings.advantageCards.length > 0 
          ? settings.advantageCards 
          : defaultAdvantageCards).filter(c => c.visible !== false);

        const renderAdvIcon = (iconName?: string) => {
          switch (iconName?.toLowerCase()) {
            case 'cpu':
              return <Cpu className="w-6 h-6 text-emerald-400" />;
            case 'sparkles':
              return <Sparkles className="w-6 h-6 text-blue-400" />;
            case 'zap':
              return <Zap className="w-6 h-6 text-amber-400" />;
            case 'shield':
              return <CheckCircle2 className="w-6 h-6 text-emerald-400" />;
            case 'factory':
            default:
              return <Factory className="w-6 h-6 text-amber-400" />;
          }
        };

        return (
          <section className="bg-slate-900 text-white py-16 px-4" id="advantage-section">
            <div className="max-w-7xl mx-auto space-y-12">
              <div className="max-w-2xl">
                <div className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">
                  {settings.advantageBadge || 'Why HOC Lighting Solution'}
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {settings.advantageTitle || 'Engineering Rigor & Complete SKD Solutions'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-2">
                  {settings.advantageDescription || 'We supply both finished luminaires and Semi-Knocked-Down (SKD) component kits for regional lighting manufacturers, OEM partners, and turnkey contractors.'}
                </p>
              </div>

              {cardsToDisplay.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {cardsToDisplay.map((card, idx) => (
                    <div key={card.id || idx} className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-700/50 border border-slate-600 flex items-center justify-center">
                        {renderAdvIcon(card.icon)}
                      </div>
                      <h3 className="text-base font-bold text-white">
                        {card.title}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* 6. Quick B2B Project Inquiry Bar */}
      {Boolean(settings.homeShowB2BBanner) && (
        <section className="max-w-7xl mx-auto px-4" id="b2b-banner-section">
          <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 rounded-3xl p-8 sm:p-12 text-slate-950 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                {settings.bannerTitle || 'Looking for OEM, SKD or Project Pricing?'}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-900/90 leading-relaxed">
                {settings.bannerSubtitle || 'Contact our sales desk directly with your model list, required wattage, and driver specifications for instant quotes.'}
              </p>
              {settings.bannerExtraNote && (
                <p className="text-xs font-semibold text-slate-950/80 pt-1">
                  {settings.bannerExtraNote}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-end gap-3 shrink-0">
              {settings.bannerShowWhatsappBtn !== false && (
                <button
                  onClick={() => openEnquiryModal(null)}
                  className="px-6 py-3.5 bg-slate-950 hover:bg-slate-900 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                  id="cta-whatsapp-project-btn"
                >
                  <MessageSquare className="w-4 h-4 fill-white" />
                  <span>{settings.bannerWhatsappBtnText || 'WhatsApp Us'}: {settings.whatsappNumber}</span>
                </button>
              )}

              {settings.bannerShowCallBtn !== false && (
                <a
                  href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`}
                  className="px-5 py-3.5 bg-white/90 hover:bg-white text-slate-950 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center gap-2"
                  id="cta-call-phone-btn"
                >
                  <Phone className="w-4 h-4" />
                  <span>{settings.bannerCallBtnText || 'Call'}: {settings.phone}</span>
                </a>
              )}
            </div>
          </div>
        </section>
      )}
      </div>
      )}
    </>
  );
};
