import React from 'react';
import { IndiaStateCityFields } from './IndiaStateCityFields';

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
  stateLabel,
  districtLabel,
  stateClassName = 'w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm',
  districtClassName = 'w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm',
}: IndiaLocationFieldsProps) {
  return (
    <IndiaStateCityFields
      state={state}
      city={district}
      onStateChange={onStateChange}
      onCityChange={onDistrictChange}
      stateInputClassName={stateClassName}
      cityInputClassName={districtClassName}
      labelClassName="block font-semibold text-slate-700 mb-1"
      stateRequired={false}
      cityRequired={false}
      stateLabel={stateLabel}
      districtLabel={districtLabel}
      disabled={disabled}
    />
  );
}
