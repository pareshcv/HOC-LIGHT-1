import React, { useMemo, useState } from 'react';
import indianCitiesByState from '../../data/india-cities.json';

export const INDIAN_STATES_AND_UTS = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands',
  'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'
] as const;

const STATE_ALIASES: Record<string, string> = {
  'himachal praddesh': 'Himachal Pradesh',
  'the dadra and nagar haveli and daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'nct of delhi': 'Delhi'
};

const normalizeState = (state: string) => {
  const normalized = state.trim().toLowerCase();
  return STATE_ALIASES[normalized] ||
    INDIAN_STATES_AND_UTS.find(option => option.toLowerCase() === normalized) ||
    state.trim();
};

const citiesByState: Record<string, string[]> = {};
Object.entries(indianCitiesByState as Record<string, string[]>).forEach(([sourceState, sourceCities]) => {
  const state = normalizeState(sourceState);
  if (!INDIAN_STATES_AND_UTS.includes(state as typeof INDIAN_STATES_AND_UTS[number])) return;
  const cities = citiesByState[state] || (citiesByState[state] = []);
  sourceCities.forEach(city => {
    if (city && !cities.some(existing => existing.toLowerCase() === city.trim().toLowerCase())) cities.push(city.trim());
  });
});

// Lakshadweep has no urban local body records, so provide its administrative centre.
const fallbackCities: Record<string, string[]> = { 'Lakshadweep': ['Kavaratti'] };
Object.entries(fallbackCities).forEach(([state, cities]) => {
  const existing = citiesByState[state] || (citiesByState[state] = []);
  cities.forEach(city => {
    if (!existing.some(value => value.toLowerCase() === city.toLowerCase())) existing.push(city);
  });
});
Object.values(citiesByState).forEach(cities => cities.sort((a, b) => a.localeCompare(b)));

interface SearchableListInputProps {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  required?: boolean;
  disabled?: boolean;
  inputClassName: string;
  labelClassName: string;
  onChange: (value: string) => void;
}

const SearchableListInput: React.FC<SearchableListInputProps> = ({
  label, value, options, placeholder, required, disabled, inputClassName, labelClassName, onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const filteredOptions = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) return options;
    return options.filter(option => option.toLowerCase().includes(query));
  }, [options, value]);

  return (
    <div className="relative min-w-0">
      <label className={labelClassName}>{label}</label>
      <input
        type="text"
        required={required}
        disabled={disabled}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-expanded={isOpen}
        onFocus={() => setIsOpen(true)}
        onBlur={() => window.setTimeout(() => setIsOpen(false), 120)}
        onChange={event => { onChange(event.target.value); setIsOpen(true); }}
        className={inputClassName}
      />
      {isOpen && !disabled && filteredOptions.length > 0 && (
        <div role="listbox" aria-label={label + ' options'} className="absolute z-[80] mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
          {filteredOptions.map(option => (
            <button
              type="button"
              role="option"
              aria-selected={option.toLowerCase() === value.trim().toLowerCase()}
              key={option}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { onChange(option); setIsOpen(false); }}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-amber-50 focus:bg-amber-50"
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface IndiaStateCityFieldsProps {
  state: string;
  city: string;
  onStateChange: (value: string) => void;
  onCityChange: (value: string) => void;
  stateInputClassName: string;
  cityInputClassName: string;
  labelClassName: string;
  stateRequired?: boolean;
  cityRequired?: boolean;
}

export const IndiaStateCityFields: React.FC<IndiaStateCityFieldsProps> = ({
  state, city, onStateChange, onCityChange, stateInputClassName, cityInputClassName,
  labelClassName, stateRequired = true, cityRequired = true
}) => {
  const canonicalState = normalizeState(state);
  const cities = citiesByState[canonicalState] || [];

  return (
    <>
      <SearchableListInput
        label={stateRequired ? "State *" : "State (optional)"}
        value={state}
        options={[...INDIAN_STATES_AND_UTS]}
        placeholder="Search or select state"
        required={stateRequired}
        inputClassName={stateInputClassName}
        labelClassName={labelClassName}
        onChange={value => {
          if (value !== state) {
            onStateChange(value);
          }
        }}
      />
      <SearchableListInput
        label={cityRequired ? "City *" : "City (optional)"}
        value={city}
        options={cities}
        placeholder={state ? 'Search or enter city' : 'Select a state first'}
        required={cityRequired}
        disabled={!state}
        inputClassName={cityInputClassName}
        labelClassName={labelClassName}
        onChange={onCityChange}
      />
    </>
  );
};
