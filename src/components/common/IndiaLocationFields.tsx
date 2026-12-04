import React from 'react';
import { getIndianDistricts, INDIA_STATES } from '../data/indiaStateDistricts';

type IndiaLocationFieldsProps = {
  state: string;
  district: string;
  onStateChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
  disabled?: boolean;
  stateLabel?: string;
  districtLabel?: string;
  stateClassName?: string;
  districtClassName?: string;
  preserveLegacyDistrict?: boolean;
};

export function IndiaLocationFields({
  state,
  district,
  onStateChange,
  onDistrictChange,
  disabled = false,
  stateLabel = 'State / Union Territory',
  districtLabel = 'District',
  stateClassName = 'w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm',
  districtClassName = 'w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm',
  preserveLegacyDistrict = true,
}: IndiaLocationFieldsProps) {
  const districts = getIndianDistricts(state);
  const districtIsLegacy = Boolean(district && !districts.includes(district));

  return (
    <>
      <div>
        <label className="font-semibold text-slate-700 block mb-1">{stateLabel}</label>
        <select
          value={state}
          disabled={disabled}
          onChange={(event) => {
            const nextState = event.target.value;
            onStateChange(nextState);
            if (!getIndianDistricts(nextState).includes(district)) onDistrictChange('');
          }}
          className={stateClassName}
        >
          <option value="">Select State / Union Territory</option>
          {INDIA_STATES.map((name) => <option key={name} value={name}>{name}</option>)}
          {state && !INDIA_STATES.includes(state as typeof INDIA_STATES[number]) && (
            <option value={state}>{state} (existing)</option>
          )}
        </select>
      </div>
      <div>
        <label className="font-semibold text-slate-700 block mb-1">{districtLabel}</label>
        <select
          value={district}
          disabled={disabled || !state}
          onChange={(event) => onDistrictChange(event.target.value)}
          className={districtClassName}
        >
          <option value="">{state ? 'Select District' : 'Select State first'}</option>
          {preserveLegacyDistrict && districtIsLegacy && <option value={district}>{district} (existing value)</option>}
          {districts.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
    </>
  );
}
