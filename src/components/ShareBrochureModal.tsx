import React, { useState, useEffect } from 'react';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { Customer } from '../types';
import { useCatalogue } from '../context/CatalogueContext';
import { 
  X, 
  Search, 
  MessageSquare, 
  Store, 
  Phone, 
  FileText, 
  Download, 
  Send, 
  ExternalLink,
  Users,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

interface ShareBrochureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShareBrochureModal: React.FC<ShareBrochureModalProps> = ({ isOpen, onClose }) => {
  const { salesRepUser, role } = useCustomerAuth();
  const { settings, isAdminAuthenticated, adminUser } = useCatalogue();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [customName, setCustomName] = useState('');

  const isRep = Boolean(salesRepUser || role === 'sales_rep');
  const isAdmin = Boolean(isAdminAuthenticated || adminUser || (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token')));

  // Fetch customers
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);

    const query = isRep && salesRepUser?.id ? `?salesRepId=${salesRepUser.id}` : '';
    fetch(`/api/customers${query}`)
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        setCustomers(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => {
        setCustomers([]);
        setLoading(false);
      });
  }, [isOpen, isRep, salesRepUser?.id]);

  if (!isOpen) return null;

  const catalogDownloadUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/api/brochure/download`
    : '/api/brochure/download';

  const generateWhatsAppUrl = (phoneDigits: string, customerName?: string) => {
    const cleanDigits = phoneDigits.replace(/[^0-9]/g, '').slice(-10);
    const repName = salesRepUser?.name || (isAdmin ? 'Administration (Lacto Enterprise & HOC Light)' : 'HOC Light & Lacto Enterprise Sales Desk');
    const contactNum = settings?.phone || '+91 63567 71469';

    const greeting = customerName ? `Hello ${customerName},` : 'Hello Sir/Madam,';
    const message = 
      `*HOC LIGHT & LACTO ENTERPRISE - OFFICIAL B2B CATALOGUE*\n` +
      `----------------------------------------\n` +
      `${greeting}\n\n` +
      `Please find our complete architectural luminaire, commercial lighting & SKD housing trade catalogue:\n\n` +
      `📄 *Download Catalogue (PDF):*\n${catalogDownloadUrl}\n\n` +
      `✨ *Specialties:* Architectural Deep Downlights, Magnetic Tracks, COB Cylinders & Raw SKD Parts.\n` +
      `🏢 Factory: 69, Hirachand Ind., Udhana Magdalla Rd, Surat\n` +
      `📞 Contact: ${contactNum}\n` +
      `👤 Shared by: ${repName}\n` +
      `----------------------------------------\n` +
      `Please let us know which models or quantities you require for commercial quotation.`;

    return `https://wa.me/91${cleanDigits}?text=${encodeURIComponent(message)}`;
  };

  const handleShareToCustomPhone = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customPhone.replace(/[^0-9]/g, '').slice(-10);
    if (clean.length < 10) return;
    const url = generateWhatsAppUrl(clean, customName.trim() || undefined);
    void shareWhatsAppUrl(url, 'Share brochure');
  };

  const filteredCustomers = customers.filter(c => 
    c.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.shopName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.mobile?.includes(searchTerm) ||
    c.city?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div 
        className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  Share Official PDF Catalogue
                </h3>
                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black rounded-md">
                  WhatsApp Direct
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isRep ? `Dispatched as Sales Rep: ${salesRepUser?.name}` : 'Administrator Master Catalogue Dispatch'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Quick Direct Number Form */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-emerald-600" />
                <span>Share with Any WhatsApp Number Directly</span>
              </span>
              <span className="text-[11px] text-slate-500">Instant Dispatch</span>
            </div>

            <form onSubmit={handleShareToCustomPhone} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  placeholder="Customer / Dealer Name (Optional)"
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="tel"
                  required
                  placeholder="10-Digit Mobile *"
                  value={customPhone}
                  onChange={e => setCustomPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500 font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={customPhone.replace(/[^0-9]/g, '').slice(-10).length < 10}
                  className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-xs"
                >
                  <MessageSquare className="w-3.5 h-3.5 fill-white" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </div>

          {/* Assigned Customers List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-600" />
                <h4 className="font-bold text-xs sm:text-sm text-slate-900">
                  {isRep ? 'Your Assigned Customer Directory' : 'All Registered Trade Customers'}
                </h4>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-extrabold text-[10px] rounded-full">
                  {customers.length}
                </span>
              </div>
            </div>

            {/* Search Filter */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search customers by shop, name, city or mobile..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>

            {/* List */}
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Loading customer directory...
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-1">
                <p className="text-xs font-semibold text-slate-600">No customers found</p>
                <p className="text-[11px] text-slate-400">
                  You can still send the catalogue to any mobile number using the direct WhatsApp box above.
                </p>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100">
                {filteredCustomers.map(cust => (
                  <div 
                    key={cust.id}
                    className="pt-2 flex items-center justify-between gap-3 hover:bg-slate-50 p-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 truncate">
                          {cust.shopName || cust.fullName}
                        </span>
                        {cust.city && (
                          <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                            {cust.city}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {cust.fullName} • +91 {cust.mobile}
                      </p>
                    </div>

                    <a
                      href={generateWhatsAppUrl(cust.mobile, cust.fullName || cust.shopName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs shrink-0 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 fill-white" />
                      <span>Share</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer with Direct Download Fallback */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <a
            href={catalogDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            download="HOC_Lighting_Brochure.pdf"
            className="text-slate-600 hover:text-slate-900 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-600" />
            <span>Download PDF File directly</span>
          </a>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
