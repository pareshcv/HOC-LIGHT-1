import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { Layers, ArrowRight, Zap, Sparkles } from 'lucide-react';

interface CategoriesPageProps {
  setCurrentView: (view: string) => void;
  onOpenProduct: (slugOrId: string) => void;
}

export const CategoriesPage: React.FC<CategoriesPageProps> = ({ setCurrentView, onOpenProduct }) => {
  const { categories, products, setActiveCategoryFilter } = useCatalogue();

  const handleCategorySelect = (catId: string) => {
    setActiveCategoryFilter(catId);
    setCurrentView('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div data-theme-scope="public" className="max-w-7xl mx-auto px-1.5 sm:px-4 py-8 space-y-8" id="categories-page">
      {/* Header */}
      <div data-theme-surface-level="2" className="rounded-3xl p-6 sm:p-10 border shadow-xl space-y-2">
        <span className="text-[var(--theme-accent)] font-extrabold text-xs tracking-wider uppercase inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" />
          <span>Product Taxonomy</span>
        </span>
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--theme-heading)]">
          Lighting Categories
        </h1>
        <p className="text-xs sm:text-sm text-[var(--theme-muted)] max-w-2xl leading-relaxed">
          Explore our complete portfolio divided into specialized architectural sectors — from deep recessed anti-glare COB fixtures to intelligent Bluetooth CCT tunable drivers and industrial power supplies.
        </p>
      </div>

      {/* Categories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {categories.map((cat) => {
          const catProducts = products.filter(p => p.categoryId === cat.id && p.status === 'active');

          return (
            <div
              key={cat.id}
              data-theme-surface-level="2"
              className="rounded-3xl p-6 border shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
              id={`category-full-card-${cat.id}`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                    <Layers className="w-6 h-6" />
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs">
                    {catProducts.length} {catProducts.length === 1 ? 'Model' : 'Models'}
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                    {cat.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {cat.description}
                  </p>
                </div>

                {/* Sample Models Preview */}
                {catProducts.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Included Models:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {catProducts.slice(0, 4).map(p => (
                        <span
                          key={p.id}
                          onClick={() => onOpenProduct(p.slug)}
                          className="px-2 py-0.5 rounded-md bg-slate-50 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          {p.modelNumber}
                        </span>
                      ))}
                      {catProducts.length > 4 && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-400 text-[11px]">
                          +{catProducts.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-6 mt-4 border-t">
                <button
                  type="button"
                  data-theme-button="primary"
                  onClick={() => handleCategorySelect(cat.id)}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <span>Explore {cat.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
