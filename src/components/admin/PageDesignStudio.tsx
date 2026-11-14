import React from 'react';
import { ArrowUpRight, Boxes, Factory, FileText, Globe2, Layers, Package, Users, Wrench } from 'lucide-react';

const publicPages = [
  { view: 'home', label: 'Public Home Page', icon: Globe2 },
  { view: 'products', label: 'Product Catalogue', icon: Package },
  { view: 'product-detail', label: 'Product Detail Page', icon: Package },
  { view: 'categories', label: 'Categories', icon: Layers },
  { view: 'about', label: 'About Us', icon: FileText },
  { view: 'contact', label: 'Contact & Factory', icon: FileText },
  { view: 'privacy', label: 'Privacy Policy', icon: FileText },
  { view: 'terms', label: 'Terms & Conditions', icon: FileText }
];

const dashboards = [
  { view: 'sales-head-dashboard', label: 'Sales Head Dashboard', icon: Users },
  { view: 'rep-dashboard', label: 'Sales Representative Dashboard', icon: Users },
  { view: 'factory-manager', label: 'Factory Head Dashboard', icon: Factory },
  { view: 'production-manager', label: 'Production Line Manager', icon: Wrench },
  { view: 'store-keeper', label: 'Store Keeper Dashboard', icon: Boxes },
  { view: 'accounting-dashboard', label: 'Accounting Dashboard', icon: FileText },
  { view: 'mounting-pcb-party-dashboard', label: 'PCB Mounting Dashboard', icon: Package },
  { view: 'customer-dashboard', label: 'Customer Dashboard', icon: Users }
];

export const PageDesignStudio: React.FC<{ setCurrentView: (view: string) => void }> = ({ setCurrentView }) => {
  const openTarget = (view: string) => {
    window.dispatchEvent(new CustomEvent('hoc:close-page-design-editor'));
    setCurrentView(view);
  };

  const renderCards = (items: typeof publicPages) => <div className="grid gap-3 sm:grid-cols-2">
    {items.map(item => {
      const Icon = item.icon;
      return <button key={item.view} type="button" onClick={() => openTarget(item.view)} className="flex min-h-16 items-center gap-3 rounded-xl border border-slate-300 bg-white p-4 text-left font-semibold text-slate-800 shadow-sm transition hover:border-blue-400 hover:bg-blue-50">
        <Icon className="h-5 w-5 shrink-0 text-blue-700" /><span className="flex-1">{item.label}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" />
      </button>;
    })}
  </div>;

  return <div data-page-design-studio="true" className="space-y-6 p-3 sm:p-4">
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Page Design Studio</h1>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">Choose a public page or dashboard to preview. Use Edit Page to select visible elements, save a draft, publish changes, or restore a previous version. Dashboard previews are opened with your Main Admin session.</p>
    </div>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <h2 className="text-lg font-bold text-slate-900">Public Website Pages</h2>
      {renderCards(publicPages)}
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <h2 className="text-lg font-bold text-slate-900">All Dashboards</h2>
      {renderCards(dashboards)}
    </section>
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">Draft changes are visible only in the editor preview. Publishing makes the selected page design live. A restore is saved as a draft first, so you can review it before publishing.</p>
  </div>;
};
