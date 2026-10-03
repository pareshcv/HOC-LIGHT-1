import React from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MessageSquare } from 'lucide-react';

export const WhatsAppFloatingButton: React.FC = () => {
  const { openEnquiryModal, isAdminAuthenticated, adminUser } = useCatalogue();
  const { 
    currentUser, 
    salesRepUser, 
    role, 
    isAuthenticated, 
    isCustomerAuthenticated, 
    isRepAuthenticated 
  } = useCustomerAuth();

  // Check if ANY role is logged in:
  // 1. Customer login
  // 2. Sales Representative login
  // 3. Admin login
  const isCustomerLoggedIn = Boolean(
    currentUser || 
    isCustomerAuthenticated || 
    role === 'customer' ||
    (typeof window !== 'undefined' && (
      Boolean(localStorage.getItem('hoc_customer_token')) ||
      Boolean(localStorage.getItem('hoc_customer_user'))
    ))
  );

  const isSalesRepLoggedIn = Boolean(
    salesRepUser || 
    isRepAuthenticated || 
    role === 'sales_rep' ||
    (typeof window !== 'undefined' && (
      Boolean(localStorage.getItem('hoc_sales_rep_token')) ||
      Boolean(localStorage.getItem('hoc_sales_rep_user'))
    ))
  );

  const isAdminLoggedIn = Boolean(
    isAdminAuthenticated || 
    adminUser || 
    role === 'admin' ||
    (typeof window !== 'undefined' && (
      Boolean(localStorage.getItem('hoc_admin_token')) ||
      Boolean(localStorage.getItem('hoc_admin_user'))
    ))
  );

  const isAnyUserLoggedIn = isCustomerLoggedIn || isSalesRepLoggedIn || isAdminLoggedIn || Boolean(isAuthenticated);

  // If ANY of the three roles is logged in (Customer, Sales Rep, or Admin), floating button is HIDDEN by default.
  // ONLY guest users accessing the live website will see this B2B Lighting & SKD Inquiry floating button.
  if (isAnyUserLoggedIn) {
    return null;
  }

  const handleOpenWhatsApp = () => {
    openEnquiryModal(null);
  };

  return (
    <div className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-40 flex items-center group">
      {/* Tooltip */}
      <div className="hidden md:flex items-center bg-slate-900 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-lg mr-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
        <span>B2B Lighting & SKD Enquiry</span>
      </div>

      {/* Button */}
      <button
        onClick={handleOpenWhatsApp}
        className="w-13 h-13 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/40 hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer"
        aria-label="B2B Lighting & SKD Enquiry"
        id="floating-whatsapp-btn"
      >
        <MessageSquare className="w-7 h-7 fill-white text-emerald-500" />
        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-400 border-2 border-white rounded-full animate-ping" />
        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 border-2 border-white rounded-full" />
      </button>
    </div>
  );
};
