import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const filteredOptions = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return options;
    return options.filter(option => option.toLowerCase().includes(search));
  }, [options, query]);

  useEffect(() => {
    if (!isOpen) return;
    const updatePosition = () => {
      const input = inputRef.current;
      if (!input) return;
      const rect = input.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, 240), Math.max(180, window.innerWidth - 24));
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
      setMenuPosition({ top: rect.bottom + 4, left, width });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  const closeMenu = () => {
    setIsOpen(false);
    setQuery('');
    setMenuPosition(null);
  };

  const chooseOption = (option: string) => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    onChange(option);
    closeMenu();
  };

  return (
    <div className="relative min-w-0">
      <label className={labelClassName}>{label}</label>
      <input
        ref={inputRef}
        type="text"
        required={required}
        disabled={disabled}
        readOnly={disabled}
        autoComplete="off"
        value={isOpen ? query : value}
        placeholder={isOpen ? placeholder : (value || placeholder)}
        aria-label={label}
        aria-expanded={isOpen}
        onFocus={() => {
          if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
          setQuery('');
          setIsOpen(true);
        }}
        onBlur={() => {
          closeTimerRef.current = window.setTimeout(closeMenu, 180);
        }}
        onChange={event => { setQuery(event.target.value); setIsOpen(true); }}
        onKeyDown={event => {
          if (event.key === 'Escape') closeMenu();
          if (event.key === 'Enter' && filteredOptions.length === 1) {
            event.preventDefault();
            chooseOption(filteredOptions[0]);
          }
        }}
        className={inputClassName}
      />
      {isOpen && !disabled && filteredOptions.length > 0 && menuPosition && createPortal(
        <div data-theme-customer-form="true" role="listbox" aria-label={label + ' options'} style={{ position: 'fixed', top: menuPosition.top, left: menuPosition.left, width: menuPosition.width, zIndex: 10000 }} className="max-h-56 overflow-y-auto rounded-xl border border-slate-300 bg-white p-1 text-slate-800 shadow-2xl">
          {filteredOptions.map(option => (
            <button
              type="button"
              role="option"
              aria-selected={option.toLowerCase() === value.trim().toLowerCase()}
              key={option}
              onPointerDown={event => {
                // Select at pointer-down so mobile touch cannot blur the input and
                // close the portal before the synthesized click is delivered.
                event.preventDefault();
                chooseOption(option);
              }}
              onClick={event => {
                // Keyboard activation produces click without a pointer event.
                if (event.detail === 0) chooseOption(option);
              }}
              className="block w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-amber-50 focus:bg-amber-50"
            >
              {option}
            </button>
          ))}
        </div>,
        document.body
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
