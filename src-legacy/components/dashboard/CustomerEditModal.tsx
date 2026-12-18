import React, { useState } from 'react';
import { Customer, CustomerDeliveryAddress, SalesRepresentative } from '../../types';
import { IndiaStateCityFields } from '../common/IndiaStateCityFields';
import { CustomerDeliveryAddressesEditor } from '../common/CustomerDeliveryAddressesEditor';
import { Edit2, X } from 'lucide-react';
import { PhotoUploadInput } from '../common/PhotoUploadInput';

export type CustomerAssignmentOption = {
  id: string;
  name: string;
  mobile?: string;
  role: 'SALES_HEAD' | 'SALES_REPRESENTATIVE';
};

interface CustomerEditModalProps {
  customer: Customer | null;
  onClose: () => void;
  onSaved: (updatedCustomer: Customer, updatedPlainPassword: string, photoUrl: string) => void;
  currentRep?: SalesRepresentative | null;
  assignmentOptions?: CustomerAssignmentOption[];
  saveEndpoint?: string;
  editorName?: string;
  editorRole?: string;
}

export const CustomerEditModal: React.FC<CustomerEditModalProps> = ({
  customer,
  onClose,
  onSaved,
  currentRep,
  assignmentOptions,
  saveEndpoint = '/api/customers',
  editorName,
  editorRole = 'sales_rep'
}) => {
  const [editShopName, setEditShopName] = useState(customer?.shopName || '');
  const [editFullName, setEditFullName] = useState(customer?.fullName || '');
  const [editMobile, setEditMobile] = useState(customer?.mobile || '');
  const existingEmail = String(customer?.email || '').trim();
  const [editEmail, setEditEmail] = useState(existingEmail);
  const [editCity, setEditCity] = useState(customer?.city || '');
  const [editAddress, setEditAddress] = useState(customer?.address || '');
  const [editArea, setEditArea] = useState(customer?.area || '');
  const [editState, setEditState] = useState(customer?.state || '');
  const [editPincode, setEditPincode] = useState(customer?.pincode || '');
  const [editGstNumber, setEditGstNumber] = useState(customer?.gstNumber || '');
  const [editBusinessType, setEditBusinessType] = useState(customer?.businessType || '');
  const [editPassword, setEditPassword] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState(customer?.photoUrl || customer?.shopLogoUrl || '');
  const [editDeliveryAddresses, setEditDeliveryAddresses] = useState<CustomerDeliveryAddress[]>((customer?.deliveryAddresses || []).map((address, index) => ({ ...address, id: address.id || `delivery-existing-${index}` })));
  const [defaultAddressKey, setDefaultAddressKey] = useState(() => {
    const key = customer?.defaultDeliveryAddressKey;
    return key === 'main' || customer?.deliveryAddresses?.some(address => 'delivery:' + address.id === key) ? key || 'main' : 'main';
  });
  const [editSalesRepId, setEditSalesRepId] = useState(customer?.assignedSalesRepId || '');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');

  if (!customer) return null;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editShopName.trim() || !editMobile.trim() || !editAddress.trim() || !editCity.trim() || !editBusinessType.trim()) {
      setEditError('Shop name, mobile/login ID, shop address, city, and business type are required. Customer full name is optional.');
      return;
    }
    const cleanMobile = editMobile.replace(/[^0-9]/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      setEditError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (assignmentOptions && !editSalesRepId) {
      setEditError('Select a Sales Representative or Sales Head.');
      return;
    }

    setEditLoading(true);
    setEditError('');
    try {
      const response = await fetch(`${saveEndpoint}/${encodeURIComponent(customer.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName: editShopName.trim(),
          fullName: editFullName.trim(),
          mobile: cleanMobile,
          email: editEmail.trim(),
          city: editCity.trim(),
          address: editAddress.trim(),
          area: editArea.trim(),
          state: editState.trim(),
          pincode: editPincode.trim(),
          gstNumber: editGstNumber.trim().toUpperCase(),
          businessType: editBusinessType,
          ...(editPassword.trim() ? { password: editPassword.trim() } : {}),
          photoUrl: editPhotoUrl.trim() || undefined,
          shopLogoUrl: editPhotoUrl.trim() || undefined,
          ...(assignmentOptions ? { salesRepId: editSalesRepId, deliveryAddresses: editDeliveryAddresses.map(address => ({ ...address, shopName: address.useMainShopName ? editShopName.trim() : address.shopName.trim() })), defaultDeliveryAddressKey: defaultAddressKey } : {}),
          editorName,
          editorRole
        })
      });
      const data = await response.json();
      setEditLoading(false);
      if (response.ok && data.customer) {
        const updatedPlainPassword = editPassword.trim() || customer.plainPassword || '';
        onSaved({
          ...customer,
          ...data.customer,
          photoUrl: editPhotoUrl.trim() || undefined,
          shopLogoUrl: editPhotoUrl.trim() || undefined,
          plainPassword: updatedPlainPassword
        }, updatedPlainPassword, editPhotoUrl.trim());
      } else {
        setEditError(data.error || 'Failed to update customer details.');
      }
    } catch {
      setEditLoading(false);
      setEditError('Network error while updating customer details.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-hidden overscroll-contain">
      <div data-theme-customer-form="true" data-theme-surface-level="1" className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full space-y-0 border border-slate-200 animate-in fade-in zoom-in-95 duration-150 flex flex-col min-h-0 max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-hidden">
        <div data-theme-navigation className="flex items-center justify-between gap-3 p-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-2 text-white">
            <Edit2 className="w-5 h-5" />
            <h3 data-theme-foreground="navigation" className="font-bold text-base">Edit Customer Details</h3>
          </div>
          <button type="button" onClick={onClose} data-customer-form-action="danger" aria-label="Close edit customer form" className="inline-flex h-9 w-9 items-center justify-center rounded-lg shadow-sm">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 p-4 sm:p-6">
        {editError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">{editError}</div>}

        <form onSubmit={handleSave} className="space-y-3 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1">
          <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800">Assigned Representative: {customer.assignedSalesRepName || currentRep?.name || 'Sales Desk'}</span>
            <span className="font-mono text-amber-900 font-bold">Customer / Shop ID: {customer.id}</span>
            <span className="font-mono text-amber-900 font-bold">Ref ID: +91 {customer.referenceId || currentRep?.mobile || ''}</span>
          </div>

          {assignmentOptions && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Assign Sales Representative *</label>
              <select required value={editSalesRepId} onChange={event => setEditSalesRepId(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:ring-2 focus:ring-amber-500">
                <option value="">Select Sales Representative</option>
                {assignmentOptions.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name} — {option.role === 'SALES_HEAD' ? 'Sales Head' : 'Sales Representative'}{option.mobile ? ` · ${option.mobile}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <PhotoUploadInput label="Shop Logo / Customer Photo" subLabel="Upload client store logo or photo (Optional)" value={editPhotoUrl} onChange={setEditPhotoUrl} buttonStyle="customer-form" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Shop / Firm Name *</label>
              <input type="text" required value={editShopName} onChange={event => setEditShopName(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Customer Full Name (Optional)</label>
              <input type="text" value={editFullName} onChange={event => setEditFullName(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Login ID / WhatsApp Mobile * (10 Digits)</label>
              <input type="tel" required maxLength={10} value={editMobile} onChange={event => setEditMobile(event.target.value.replace(/[^0-9]/g, ''))} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email Address (Optional)</label>
              <input type="email" value={editEmail} onChange={event => setEditEmail(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Shop Address *</label>
            <textarea rows={2} required value={editAddress} onChange={event => setEditAddress(event.target.value)} className="min-h-16 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-amber-500" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <IndiaStateCityFields
              state={editState}
              city={editCity}
              onStateChange={value => { setEditState(value); setEditCity(''); }}
              onCityChange={setEditCity}
              stateInputClassName="h-8 w-full min-w-0 rounded-xl border border-slate-300 px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-500"
              cityInputClassName="h-8 w-full min-w-0 rounded-xl border border-slate-300 px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-500"
              labelClassName="block text-xs font-semibold text-slate-700 mb-1"
            />
            <div><label className="block text-xs font-semibold text-slate-700 mb-1">Area / Landmark</label><input type="text" value={editArea} onChange={event => setEditArea(event.target.value)} className="h-8 w-full min-w-0 rounded-xl border border-slate-300 px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label><input type="text" maxLength={6} value={editPincode} onChange={event => setEditPincode(event.target.value.replace(/[^0-9]/g, ''))} className="h-8 w-full min-w-0 rounded-xl border border-slate-300 px-2 py-1.5 font-mono text-xs outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          {assignmentOptions && (
            <>
            <label className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold text-slate-700">
              <input type="radio" name="customer-default-address" checked={defaultAddressKey === 'main'} onChange={() => setDefaultAddressKey('main')} className="h-4 w-4 accent-blue-700" />
              Main address is default
            </label>
            <CustomerDeliveryAddressesEditor addresses={editDeliveryAddresses} onChange={setEditDeliveryAddresses} mainShopName={editShopName} defaultAddressKey={defaultAddressKey} onDefaultAddressChange={setDefaultAddressKey} />
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Type *</label>
              <select required value={editBusinessType} onChange={event => setEditBusinessType(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium outline-none">
                <option value="" disabled>Select business type *</option>
                <option value="Retailer / Dealer">Lighting Retailer / Dealer</option>
                <option value="Electrical Contractor">Electrical Contractor</option>
                <option value="Architect / Interior Designer">Architect / Interior Designer</option>
                <option value="Wholesaler / Distributor">Wholesaler / Distributor</option>
                <option value="Corporate / Project Client">Corporate / Project Client</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GST Number (Optional)</label>
              <input type="text" value={editGstNumber} onChange={event => setEditGstNumber(event.target.value.toUpperCase())} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Password (Optional — leave blank to keep current password)</label>
            <input type="text" value={editPassword} onChange={event => setEditPassword(event.target.value)} className="h-8 w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:ring-2 focus:ring-amber-500" />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 sticky bottom-0">
            <button type="button" onClick={onClose} data-customer-form-action="danger" className="px-4 py-2 font-semibold text-xs rounded-xl cursor-pointer">Cancel</button>
            <button type="submit" disabled={editLoading} data-customer-form-action="primary" className="px-5 py-2 font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50">
              {editLoading ? 'Saving...' : 'Save Customer Changes'}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
};
