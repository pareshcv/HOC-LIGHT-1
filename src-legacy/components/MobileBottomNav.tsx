import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { Home, Layers, Phone, MessageSquare, Search, ShieldCheck, Briefcase } from 'lucide-react';

interface MobileBottomNavProps {
  currentView: string;
  setCurrentView: (view: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentView, setCurrentView }) => {
  const { settings, openEnquiryModal, setActiveCategoryFilter, isAdminAuthenticated, adminUser } = useCatalogue();
  const { salesRepUser, memberUser, memberRole, role } = useCustomerAuth();

  const isAuthedAdmin = Boolean(
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );

  const isRep = Boolean(salesRepUser || role === 'sales_rep');

  return (
    <div data-theme-navigation data-public-bottom-navigation="true" className="md:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md border-t pt-1.5 pb-0 px-0 shadow-2xl flex items-center justify-between" id="mobile-bottom-nav">
      {/* Home */}
      <button
        onClick={() => {
          setCurrentView('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-semibold transition-colors ${
          currentView === 'home' ? 'text-amber-600' : 'text-slate-600'
        }`}
        aria-current={currentView === 'home' ? 'page' : undefined}
        id="mobile-nav-home"
      >
        <Home className="w-5 h-5 mb-0.5" />
        <span>Home</span>
      </button>

      {/* Products */}
      <button
        onClick={() => {
          setActiveCategoryFilter('all');
          setCurrentView('products');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-semibold transition-colors ${
          currentView === 'products' ? 'text-amber-600' : 'text-slate-600'
        }`}
        aria-current={currentView === 'products' ? 'page' : undefined}
        id="mobile-nav-products"
      >
        <Layers className="w-5 h-5 mb-0.5" />
        <span>Catalogue</span>
      </button>

      {/* Categories */}
      <button
        onClick={() => {
          setCurrentView('categories');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-semibold transition-colors ${
          currentView === 'categories' ? 'text-amber-600' : 'text-slate-600'
        }`}
        aria-current={currentView === 'categories' ? 'page' : undefined}
        id="mobile-nav-categories"
      >
        <Search className="w-5 h-5 mb-0.5" />
        <span>Categories</span>
      </button>

      {/* Admin Portal Shortcut on Mobile */}
      {isAuthedAdmin ? (
        <button
          onClick={() => {
            setCurrentView('admin-panel');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-amber-600 transition-colors"
          aria-current={currentView === 'admin-panel' ? 'page' : undefined}
          id="mobile-nav-admin"
        >
          <ShieldCheck className="w-5 h-5 mb-0.5 text-amber-600" />
          <span>Admin Portal</span>
        </button>
      ) : memberUser ? (
        <button
          onClick={() => {
            if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
              setCurrentView('store-keeper');
            } else if (memberRole === 'PRODUCTION_TEAM') {
              setCurrentView('production-manager');
            } else if (memberRole === 'ACCOUNTING') {
              setCurrentView('accounting-dashboard');
            } else {
              setCurrentView('factory-manager');
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-amber-600 transition-colors"
          aria-current={['store-keeper','production-manager','accounting-dashboard','factory-manager'].includes(currentView) ? 'page' : undefined}
          id="mobile-nav-member"
        >
          <ShieldCheck className="w-5 h-5 mb-0.5 text-amber-600" />
          <span>Dashboard</span>
        </button>
      ) : isRep ? (
        /* Sales Rep CRM Shortcut on Mobile */
        <button
          onClick={() => {
            setCurrentView('rep-dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-blue-600 transition-colors"
          id="mobile-nav-rep"
        >
          <Briefcase className="w-5 h-5 mb-0.5 text-blue-600" />
          <span>Rep CRM</span>
        </button>
      ) : (
        /* Call and WhatsApp for Guests and Trade Customers */
        <>
          <a
            href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-semibold text-slate-600 transition-colors"
            id="mobile-nav-call"
          >
            <Phone className="w-5 h-5 mb-0.5" />
            <span>Call</span>
          </a>

          <button
            onClick={() => openEnquiryModal(null)}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-emerald-600 transition-colors"
            id="mobile-nav-whatsapp"
          >
            <MessageSquare className="w-5 h-5 mb-0.5 fill-emerald-600 text-white" />
            <span>WhatsApp</span>
          </button>
        </>
      )}
    </div>
  );
};
