import React, { useMemo, useState } from 'react';
import { getIndianDistricts, INDIA_STATES } from '../../data/indiaStateDistricts';

export const INDIAN_STATES_AND_UTS = INDIA_STATES;

const STATE_ALIASES: Record<string, string> = {
  'himachal praddesh': 'Himachal Pradesh',
  'the dadra and nagar haveli and daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'nct of delhi': 'Delhi',
  'keralam': 'Kerala'
};

const normalizeState = (state: string) => {
  const normalized = state.trim().toLowerCase();
  return STATE_ALIASES[normalized] ||
    INDIA_STATES.find(option => option.toLowerCase() === normalized) ||
    state.trim();
};

interface SearchableListInputProps {
  label: string;
  value: string;
  options: readonly string[];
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
  const [query, setQuery] = useState('');
  const filteredOptions = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return options;
    return options.filter(option => option.toLowerCase().includes(search));
  }, [options, query]);

  return (
    <div className="relative min-w-0">
      <label className={labelClassName}>{label}</label>
      <input
        type="text"
        required={required}
        disabled={disabled}
        readOnly={disabled}
        autoComplete="off"
        value={isOpen ? query : value}
        placeholder={isOpen ? placeholder : (value || placeholder)}
        aria-label={label}
        aria-expanded={isOpen}
        onFocus={() => { setQuery(''); setIsOpen(true); }}
        onBlur={() => window.setTimeout(() => { setIsOpen(false); setQuery(''); }, 120)}
        onChange={event => { setQuery(event.target.value); setIsOpen(true); }}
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
              onClick={() => { onChange(option); setIsOpen(false); setQuery(''); }}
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
  stateLabel?: string;
  districtLabel?: string;
  disabled?: boolean;
}

export const IndiaStateCityFields: React.FC<IndiaStateCityFieldsProps> = ({
  state, city, onStateChange, onCityChange, stateInputClassName, cityInputClassName,
  labelClassName, stateRequired = true, cityRequired = true,
  stateLabel, districtLabel, disabled = false
}) => {
  const canonicalState = normalizeState(state);
  const districts = getIndianDistricts(canonicalState);

  return (
    <>
      <SearchableListInput
        label={stateLabel || (stateRequired ? 'State / UT *' : 'State / UT (optional)')}
        value={state}
        options={INDIA_STATES}
        placeholder="Search or select state / UT"
        required={stateRequired}
        disabled={disabled}
        inputClassName={stateInputClassName}
        labelClassName={labelClassName}
        onChange={value => {
          if (value !== state) {
            onStateChange(value);
            onCityChange('');
          }
        }}
      />
      <SearchableListInput
        label={districtLabel || (cityRequired ? 'District *' : 'District (optional)')}
        value={city}
        options={districts}
        placeholder={state ? 'Search or select district' : 'Select a state / UT first'}
        required={cityRequired}
        disabled={disabled || !districts.length}
        inputClassName={cityInputClassName}
        labelClassName={labelClassName}
        onChange={onCityChange}
      />
    </>
  );
};
