import React, { useState, useEffect } from 'react';
import { Customer } from '../types';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { CartTargetCustomer } from '../context/WishlistContext';
import { X, Search, Store, User, MapPin, Phone, UserCheck, Plus, Check } from 'lucide-react';

interface SelectCustomerForCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCustomer: (customer: CartTargetCustomer) => void;
  currentSelected?: CartTargetCustomer | null;
}

export const SelectCustomerForCartModal: React.FC<SelectCustomerForCartModalProps> = ({
  isOpen,
  onClose,
  onSelectCustomer,
  currentSelected
}) => {
  const { salesRepUser, role } = useCustomerAuth();
  const [activeTab, setActiveTab] = useState<'assigned' | 'unregistered'>('assigned');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Unregistered / Direct Customer Form
  const [directShopName, setDirectShopName] = useState<string>('');
  const [directContactName, setDirectContactName] = useState<string>('');
  const [directCity, setDirectCity] = useState<string>('');
  const [directMobile, setDirectMobile] = useState<string>('');
  const [directError, setDirectError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;

    const fetchCustomers = async () => {
      setLoading(true);
      try {
        const url = salesRepUser 
          ? `/api/customers?salesRepId=${salesRepUser.id}&status=active`
          : '/api/customers?status=active';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setCustomers(data);
          }
        }
      } catch (err) {
        console.error('Failed to load customers for cart modal:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchCustomers();
  }, [isOpen, salesRepUser]);

  if (!isOpen) return null;

  const filteredCustomers = customers.filter(c => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      c.shopName.toLowerCase().includes(q) ||
      c.fullName.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.mobile.includes(q)
    );
  });

  const handleSelectAssigned = (cust: Customer) => {
    const cleanDigits = cust.mobile.replace(/[^0-9]/g, '').slice(-10);
    onSelectCustomer({
      id: cust.id,
      shopName: cust.shopName,
      contactName: cust.fullName,
      city: cust.city,
      mobile: cleanDigits,
      isRegistered: true
    });
    onClose();
  };

  const handleDirectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDirectError('');

    if (!directShopName.trim()) {
      setDirectError('Please enter Shop / Business Name');
      return;
    }
    if (!directCity.trim()) {
      setDirectError('Please enter City');
      return;
    }
    const cleanDigits = directMobile.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 10) {
      setDirectError('Please enter a valid 10-digit WhatsApp mobile number');
      return;
    }

    onSelectCustomer({
      shopName: directShopName.trim(),
      contactName: directContactName.trim() || undefined,
      city: directCity.trim(),
      mobile: cleanDigits.slice(-10),
      isRegistered: false
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-amber-400" />
              <h3 className="font-extrabold text-base text-white">
                Select Customer for Cart
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose the buyer to compile multi-fixture orders and send WhatsApp quotes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50 shrink-0 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('assigned')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'assigned'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4 text-amber-500" />
            <span>Assigned Customers ({customers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('unregistered')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'unregistered'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="w-4 h-4 text-emerald-600" />
            <span>Direct / Unregistered Client</span>
          </button>
        </div>

        {/* Tab 1: Assigned Customers */}
        {activeTab === 'assigned' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3 flex flex-col min-h-0">
            {/* Search Bar */}
            <div className="relative shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by shop name, contact person, city, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all placeholder:text-slate-400"
              />
            </div>

            {/* Customers List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loading ? (
                <div className="text-center py-12 text-xs text-slate-500">
                  Loading customers...
                </div>
              ) : filteredCustomers.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    {searchQuery ? 'No customers match your search.' : 'No registered customers found.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('unregistered')}
                    className="text-xs text-amber-600 font-bold hover:underline"
                  >
                    Enter direct customer details &rarr;
                  </button>
                </div>
              ) : (
                filteredCustomers.map((cust) => {
                  const isCurrent = currentSelected?.id === cust.id;
                  return (
                    <div
                      key={cust.id}
                      onClick={() => handleSelectAssigned(cust)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'bg-amber-50/70 border-amber-400 ring-2 ring-amber-400/20 shadow-xs'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-slate-900 truncate">
                            {cust.shopName}
                          </h4>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 bg-amber-500 text-slate-950 font-black text-[9px] rounded">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3 text-slate-400" />
                            <span className="truncate max-w-[120px]">{cust.fullName}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            <span>{cust.city}</span>
                          </span>
                          <span className="flex items-center gap-1 font-mono text-slate-700">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{cust.mobile}</span>
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <button
                          type="button"
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer ${
                            isCurrent
                              ? 'bg-amber-500 text-slate-950 shadow-2xs'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          {isCurrent ? <Check className="w-3.5 h-3.5" /> : null}
                          <span>{isCurrent ? 'Selected' : 'Select'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Direct / Unregistered Customer */}
        {activeTab === 'unregistered' && (
          <form onSubmit={handleDirectSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {directError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl">
                {directError}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Store className="w-3.5 h-3.5 text-slate-500" />
                <span>Shop / Business Name *</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. NOMARQ Electricals"
                value={directShopName}
                onChange={(e) => setDirectShopName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                  <span>Contact Person</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Paresh Patel"
                  value={directContactName}
                  onChange={(e) => setDirectContactName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>City *</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Surat"
                  value={directCity}
                  onChange={(e) => setDirectCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-slate-500" />
                <span>WhatsApp Mobile Number (10 Digits) *</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="98765 43210"
                  value={directMobile}
                  onChange={(e) => setDirectMobile(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full pl-12 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                The multi-model wholesale quote will be sent directly to this WhatsApp number.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Set Customer & Continue to Cart</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
