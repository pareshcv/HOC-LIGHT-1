import React, { useEffect, useState } from 'react';
import { Customer, CustomerDeliveryAddress, SalesRepresentative } from '../../types';
import { IndiaStateCityFields } from '../common/IndiaStateCityFields';
import { CustomerDeliveryAddressesEditor } from '../common/CustomerDeliveryAddressesEditor';
import { 
  X, 
  UserPlus, 
  Store, 
  Phone, 
  Mail, 
  MapPin, 
  ShieldCheck, 
  Key, 
  MessageSquare, 
  Copy, 
  Check, 
  ExternalLink,
  RefreshCw,
  Building,
  Briefcase
} from 'lucide-react';
import { PhotoUploadInput } from '../common/PhotoUploadInput';
import { UserAvatar } from '../common/UserAvatar';
import { CustomerAssignmentOption } from '../dashboard/CustomerEditModal';

interface AddCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomerAdded: (newCustomer: Customer) => void;
  currentRep?: SalesRepresentative | null;
  assignmentOptions?: CustomerAssignmentOption[];
  submitEndpoint?: string;
}

export const AddCustomerModal: React.FC<AddCustomerModalProps> = ({
  isOpen,
  onClose,
  onCustomerAdded,
  currentRep,
  assignmentOptions,
  submitEndpoint = '/api/customers'
}) => {
  const [formData, setFormData] = useState({
    fullName: '',
    shopName: '',
    mobile: '',
    email: '',
    address: '',
    city: currentRep?.city || '',
    area: '',
    state: '',
    pincode: '',
    gstNumber: '',
    businessType: '',
    password: '',
    referenceId: currentRep?.mobile || '',
    photoUrl: ''
  });

  const [deliveryAddresses, setDeliveryAddresses] = useState<CustomerDeliveryAddress[]>([]);
  const [defaultAddressKey, setDefaultAddressKey] = useState('main');
  const [assignedSalesRepId, setAssignedSalesRepId] = useState(currentRep?.id || assignmentOptions?.[0]?.id || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdData, setCreatedData] = useState<{
    customer: Customer;
    plainPassword: string;
    whatsappShareUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAssignedSalesRepId(currentRep?.id || assignmentOptions?.[0]?.id || '');
    setDeliveryAddresses([]);
    setDefaultAddressKey('main');
  }, [isOpen, currentRep?.id, assignmentOptions]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobile = formData.mobile.replace(/[^0-9]/g, '');
    if (cleanMobile.length !== 10) {
      setError('Please enter a valid 10-digit WhatsApp mobile number');
      return;
    }

    if (assignmentOptions && !assignedSalesRepId) {
      setError('Select a Sales Representative or Sales Head.');
      return;
    }

    setLoading(true);

    try {
      const selectedAssignee = assignmentOptions?.find(option => option.id === assignedSalesRepId);
      const response = await fetch(submitEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          mobile: cleanMobile,
          salesRepId: assignmentOptions ? assignedSalesRepId : currentRep?.id,
          referenceId: currentRep?.mobile || selectedAssignee?.mobile || formData.referenceId,
          ...(assignmentOptions ? { deliveryAddresses: deliveryAddresses.map(address => ({ ...address, shopName: address.useMainShopName ? formData.shopName.trim() : address.shopName.trim() })), defaultDeliveryAddressKey: defaultAddressKey } : {})
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create customer account');
      }

      const plainPassword = data.plainPassword || data.credentials?.password || formData.password;
      if (!plainPassword) throw new Error('The server did not return the explicitly assigned customer password.');
      const origin = window.location.origin;
      const waText = encodeURIComponent(
        `*Lacto Enterprise & HOC Lighting - Official B2B Trade Portal*\n` +
        `----------------------------------------\n` +
        `Hello *${data.customer.shopName}*${data.customer.fullName ? ` (${data.customer.fullName})` : ''},\n` +
        `Your official B2B trade account has been activated.\n\n` +
        `👤 *Login ID / Mobile:* ${data.customer.mobile}\n` +
        `🔑 *Login Password:* ${plainPassword}\n` +
        `🆔 *Customer ID:* ${data.customer.id}\n` +
        `👨‍💼 *Assigned Sales Rep:* ${data.customer.assignedSalesRepName} (${data.customer.assignedSalesRepMobile})\n` +
        `----------------------------------------\n` +
        `🌐 *Login Link:* ${origin}/#auth\n\n` +
        `You can log in to view our full live catalog, specifications, and request B2B trade quotes.`
      );
      const whatsappShareUrl = data.whatsappShareUrl || data.whatsappUrl || `https://wa.me/91${cleanMobile}?text=${waText}`;

      setCreatedData({
        customer: {
          ...data.customer,
          plainPassword
        },
        plainPassword,
        whatsappShareUrl
      });

      onCustomerAdded(data.customer);
    } catch (err: any) {
      setError(err.message || 'Error creating customer account');
    } finally {
      setLoading(false);
    }
  };

  const copyCredentials = () => {
    if (!createdData) return;
    const text = [
      `*Lacto Enterprise & HOC Lighting - B2B Customer Account*`,
      `Hello ${createdData.customer.shopName}${createdData.customer.fullName ? ` (${createdData.customer.fullName})` : ''},`,
      `Your official B2B trade account has been activated.`,
      ``,
      `🌐 *Website Link:* ${window.location.origin}`,
      `👤 *Username / Mobile:* ${createdData.customer.mobile}`,
      `🔑 *Password:* ${createdData.plainPassword}`,
      `🏷️ *Sales Reference ID:* ${createdData.customer.referenceId}`,
      ``,
      `You can now log in to view our live catalog, technical specifications, and generate direct trade quotations.`
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150">
      <div 
        data-theme-customer-form="true" data-theme-surface-level="1" className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full my-auto sm:my-0 overflow-hidden border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        id="add-customer-modal"
      >
        {/* Modal Header */}
        <div data-theme-navigation className="p-4 sm:p-5 flex items-center justify-between border-b shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 data-theme-foreground="navigation" className="font-bold text-base">
                Add Verified Customer
              </h3>
              <p className="text-xs opacity-85">
                Create customer credentials directly and share credentials on WhatsApp
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            data-theme-button="close"
            aria-label="Close add customer modal"
            className="p-1.5 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {createdData ? (
            /* SUCCESS STATE: Credentials Created & Ready to Share */
            <div className="space-y-4 py-2 text-center animate-in zoom-in-95 duration-200">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-slate-900">
                  Customer Account Created Successfully!
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  Customer account is ready. Click below to share the ID and password on WhatsApp.
                </p>
              </div>

              {/* Credentials Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2 text-xs">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                  <UserAvatar
                    src={createdData.customer.photoUrl || createdData.customer.shopLogoUrl}
                    name={createdData.customer.shopName}
                    size="lg"
                    status="active"
                  />
                  <div>
                    <h5 className="font-extrabold text-slate-900 text-sm">{createdData.customer.shopName}</h5>
                    {createdData.customer.fullName && <p className="text-[11px] text-slate-500">Contact: {createdData.customer.fullName}</p>}
                  </div>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="font-bold text-slate-700">Login Mobile:</span>
                  <span className="font-mono font-bold text-amber-800">+91 {createdData.customer.mobile}</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="font-bold text-slate-700">Assigned Password:</span>
                  <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {createdData.plainPassword}
                  </span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="font-bold text-slate-700">Customer / Shop ID:</span>
                  <span className="font-mono font-bold text-slate-800">{createdData.customer.id}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">Sales Rep Reference ID:</span>
                  <span className="font-mono font-bold text-slate-800">{createdData.customer.referenceId}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <a
                  href={createdData.whatsappShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-2 text-sm transition-all"
                >
                  <MessageSquare className="w-4 h-4 fill-white" />
                  <span>Share on WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={copyCredentials}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl border border-slate-300 flex items-center justify-center gap-2 text-sm transition-all"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedData(null);
                    setFormData({
                      fullName: '',
                      shopName: '',
                      mobile: '',
                      email: '',
                      address: '',
                      city: currentRep?.city || '',
                      area: '',
                      state: '',
                      pincode: '',
                      gstNumber: '',
                      businessType: '',
                      password: '',
                      referenceId: currentRep?.mobile || '',
                      photoUrl: ''
                    });
                    setAssignedSalesRepId(currentRep?.id || assignmentOptions?.[0]?.id || '');
                  }}
                  className="text-xs text-amber-700 hover:text-amber-800 font-bold"
                >
                  + Add Another Customer
                </button>
              </div>
            </div>
          ) : (
            /* INPUT FORM */
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
                  {error}
                </div>
              )}

              {/* Sales Rep Badge */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-amber-700" />
                  <span className="text-slate-800 font-bold">
                    Assigned Representative: {assignmentOptions?.find(option => option.id === assignedSalesRepId)?.name || currentRep?.name || 'Sales Desk'}
                  </span>
                </div>
                <span className="font-mono text-amber-900 font-bold">
                  Ref ID: +91 {assignmentOptions?.find(option => option.id === assignedSalesRepId)?.mobile || currentRep?.mobile || 'Admin'}
                </span>
              </div>
              {assignmentOptions && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assign Sales Representative *</label>
                  <select
                    required
                    value={assignedSalesRepId}
                    onChange={event => setAssignedSalesRepId(event.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none bg-white font-medium"
                  >
                    <option value="">Select Sales Representative</option>
                    {assignmentOptions.map(option => (
                      <option key={option.id} value={option.id}>
                        {option.name} — {option.role === 'SALES_HEAD' ? 'Sales Head' : 'Sales Representative'}{option.mobile ? ` · ${option.mobile}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Photo / Shop Logo Upload (Optional) */}
              <PhotoUploadInput
                label="Shop Logo / Customer Photo"
                subLabel="Upload client store logo or photo (Optional)"
                value={formData.photoUrl}
                onChange={(url) => setFormData({ ...formData, photoUrl: url })}
                buttonStyle="customer-form"
              />

              {/* 1. Shop & Contact Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Shop / Firm Name *
                  </label>
                  <div className="relative">
                    <Store className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      required
                     
                      value={formData.shopName}
                      onChange={(e) => setFormData({ ...formData, shopName: e.target.value })}
                      className="h-9 w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 font-medium outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Customer Full Name (Optional)
                  </label>
                  <input
                    type="text"
                   
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-medium outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* 2. Mobile & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    WhatsApp Mobile Number * (10 Digits)
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="tel"
                      required
                      maxLength={10}
                     
                      value={formData.mobile}
                      onChange={(e) => setFormData({ ...formData, mobile: e.target.value.replace(/[^0-9]/g, '') })}
                      className="h-9 w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 font-mono font-bold outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Email Address (Optional)
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="email"
                     
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Address & City */}
              <div className="space-y-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Shop Address *
                  </label>
                  <input
                    type="text"
                    required
                   
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 py-1.5 outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <IndiaStateCityFields
                    state={formData.state}
                    city={formData.city}
                    onStateChange={value => setFormData(previous => ({ ...previous, state: value, city: '' }))}
                    onCityChange={value => setFormData(previous => ({ ...previous, city: value }))}
                    stateInputClassName="h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500"
                    cityInputClassName="h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500"
                    labelClassName="font-semibold text-slate-700 block mb-1"
                  />
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Area / Landmark</label>
                    <input
                      type="text"
                      value={formData.area}
                      onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                      className="h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Pincode</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={formData.pincode}
                      onChange={(e) => setFormData({ ...formData, pincode: e.target.value.replace(/[^0-9]/g, '') })}
                      className="h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 font-mono outline-none"
                    />
                  </div>
                </div>
                {assignmentOptions && (
                  <>
                  <label className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold text-slate-700">
                    <input type="radio" name="customer-default-address" checked={defaultAddressKey === 'main'} onChange={() => setDefaultAddressKey('main')} className="h-4 w-4 accent-blue-700" />
                    Main address is default
                  </label>
                  <CustomerDeliveryAddressesEditor addresses={deliveryAddresses} onChange={setDeliveryAddresses} mainShopName={formData.shopName} defaultAddressKey={defaultAddressKey} onDefaultAddressChange={setDefaultAddressKey} />
                  </>
                )}
              </div>

              {/* 4. Business Type & GST */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Business Type *</label>
                  <select
                    required
                    value={formData.businessType}
                    onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium outline-none"
                  >
                    <option value="" disabled>Select business type *</option>
                    <option value="Retailer / Dealer">Lighting Retailer / Dealer</option>
                    <option value="Electrical Contractor">Electrical Contractor</option>
                    <option value="Architect / Interior Designer">Architect / Interior Designer</option>
                    <option value="Wholesaler / Distributor">Wholesaler / Distributor</option>
                    <option value="Corporate / Project Client">Corporate / Project Client</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">GST Number (Optional)</label>
                  <input
                    type="text"
                   
                    value={formData.gstNumber}
                    onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono outline-none"
                  />
                </div>
              </div>

              {/* 5. Customer Password */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Customer Password *
                </label>
                <div className="relative">
                  <Key className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                   
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 font-mono text-xs outline-none"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  data-customer-form-action="primary"
                  className="w-full py-3 font-bold rounded-xl shadow-md flex items-center justify-center gap-2 text-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Creating Account & Generating Credentials...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Create Account & Share on WhatsApp</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
