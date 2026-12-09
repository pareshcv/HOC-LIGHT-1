import React, { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CustomerDeliveryAddress } from '../../types';
import { IndiaStateCityFields } from './IndiaStateCityFields';

interface CustomerDeliveryAddressesEditorProps {
  addresses: CustomerDeliveryAddress[];
  onChange: (addresses: CustomerDeliveryAddress[]) => void;
  mainShopName: string;
  defaultAddressKey: string;
  onDefaultAddressChange: (key: string) => void;
}

const makeAddress = (): CustomerDeliveryAddress => ({
  id: `delivery-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  shopName: '',
  contactPerson: '',
  mobile: '',
  address: '',
  area: '',
  pincode: '',
  city: '',
  state: ''
});

export const CustomerDeliveryAddressesEditor: React.FC<CustomerDeliveryAddressesEditorProps> = ({ addresses, onChange, mainShopName, defaultAddressKey, onDefaultAddressChange }) => {
  const addressesRef = useRef(addresses);
  addressesRef.current = addresses;

  const update = (index: number, changes: Partial<CustomerDeliveryAddress>) => {
    const nextAddresses = addressesRef.current.map((address, addressIndex) =>
      addressIndex === index ? { ...address, ...changes } : address
    );
    // Keep consecutive state and city callbacks from overwriting one another
    // before React has rendered the latest address array.
    addressesRef.current = nextAddresses;
    onChange(nextAddresses);
  };

  const inputClass = 'h-8 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-600';

  return (
    <section className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-800">Additional Delivery Addresses</h3>
          <p className="text-xs text-slate-500">For delivery only. These contacts will not receive an account or login.</p>
        </div>
        <button type="button" data-customer-form-action="add-address" onClick={() => onChange([...addresses, makeAddress()])} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold shadow-sm transition hover:brightness-95">
          <Plus className="h-4 w-4" /> Add another address
        </button>
      </div>

      {addresses.map((address, index) => (
        <fieldset key={address.id || index} className="space-y-3 rounded-xl border border-sky-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="px-1 text-xs font-black uppercase tracking-wide text-sky-800">Address {index + 1}</legend>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-slate-700">
                <input
                  type="radio"
                  name="customer-default-address"
                  value={address.id}
                  checked={defaultAddressKey === ('delivery:' + address.id)}
                  onChange={() => onDefaultAddressChange('delivery:' + address.id)}
                  className="h-4 w-4 accent-blue-700"
                />
                Default address
              </label>
              <button type="button" onClick={() => {
                const nextAddresses = addresses.filter((_, addressIndex) => addressIndex !== index);
                onChange(nextAddresses);
                if (defaultAddressKey === ('delivery:' + address.id)) onDefaultAddressChange('main');
              }} aria-label={`Remove address ${index + 1}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50">
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Shop name *</label>
              <label className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={Boolean(address.useMainShopName)}
                  disabled={!mainShopName.trim()}
                  onChange={event => update(index, {
                    useMainShopName: event.target.checked,
                    ...(event.target.checked ? { shopName: mainShopName.trim() } : {})
                  })}
                  className="h-4 w-4 accent-amber-500"
                />
                Use current main shop name
              </label>
              <input
                required
                value={address.useMainShopName ? mainShopName : address.shopName}
                disabled={Boolean(address.useMainShopName)}
                onChange={event => update(index, { shopName: event.target.value, useMainShopName: false })}
                className={inputClass}
              />
            </div>
            <div><label className={labelClass}>Contact person *</label><input required value={address.contactPerson} onChange={event => update(index, { contactPerson: event.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Contact mobile *</label><input required inputMode="numeric" pattern="[0-9]{10}" title="Enter a 10-digit mobile number" maxLength={10} value={address.mobile} onChange={event => update(index, { mobile: event.target.value.replace(/[^0-9]/g, '').slice(0, 10) })} className={inputClass} /></div>
          </div>
          <div><label className={labelClass}>Shop address *</label><textarea required rows={2} value={address.address} onChange={event => update(index, { address: event.target.value })} className={`${inputClass} h-auto min-h-16 py-2`} /></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <IndiaStateCityFields
              state={address.state}
              city={address.city}
              onStateChange={value => update(index, { state: value, city: '' })}
              onCityChange={value => update(index, { city: value })}
              stateInputClassName={inputClass}
              cityInputClassName={inputClass}
              labelClassName={labelClass}
            />
            <div><label className={labelClass}>Area / Landmark</label><input value={address.area || ''} onChange={event => update(index, { area: event.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Pincode</label><input inputMode="numeric" maxLength={6} value={address.pincode || ''} onChange={event => update(index, { pincode: event.target.value.replace(/[^0-9]/g, '').slice(0, 6) })} className={inputClass} /></div>
          </div>
        </fieldset>
      ))}
    </section>
  );
};
