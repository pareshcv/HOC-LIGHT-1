import React, { useState, useEffect } from 'react';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  selected?: boolean;
  group?: string;
}

export function SelectPopupHandler() {
  const [activeSelect, setActiveSelect] = useState<HTMLSelectElement | null>(null);
  const [options, setOptions] = useState<SelectOption[]>([]);
  const [selectedValue, setSelectedValue] = useState<string>('');
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function openSelect(select: HTMLSelectElement) {
      if (select.disabled) return;

      const extracted: SelectOption[] = [];
      Array.from(select.children).forEach(child => {
        if (child.tagName === 'OPTION') {
          const opt = child as HTMLOptionElement;
          extracted.push({
            value: opt.value,
            label: opt.textContent || opt.value,
            disabled: opt.disabled,
            selected: opt.selected
          });
        } else if (child.tagName === 'OPTGROUP') {
          const group = child as HTMLOptGroupElement;
          Array.from(group.children).forEach(subChild => {
            if (subChild.tagName === 'OPTION') {
              const opt = subChild as HTMLOptionElement;
              extracted.push({
                value: opt.value,
                label: opt.textContent || opt.value,
                disabled: opt.disabled,
                selected: opt.selected,
                group: group.label
              });
            }
          });
        }
      });

      setActiveSelect(select);
      setOptions(extracted);
      setSelectedValue(select.value);
      setIsOpen(true);
    }

    // Intercept before the browser opens its native picker (notably Android's
    // system select dialog), so the page renders only the themed picker below.
    function handlePointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement;
      const select = target.closest('select');
      if (!select || select.disabled) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(select);
    }

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const select = target.closest('select');
      if (!select || select.disabled || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(select);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  if (!isOpen) return null;

  function handleSelect(val: string) {
    if (activeSelect) {
      activeSelect.value = val;
      activeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      activeSelect.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setIsOpen(false);
  }

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md animate-in fade-in duration-200" role="dialog" aria-modal="true" aria-label="Select option picker">
      <div className="w-full max-w-sm max-h-[80vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-3 text-slate-900 border border-slate-200">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-base font-black text-slate-900">Select Option</h3>
          <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200">Close</button>
        </div>
        <div className="space-y-1">
          {options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={opt.disabled}
              onClick={() => handleSelect(opt.value)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all ${opt.value === selectedValue ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-50 text-slate-800 hover:bg-blue-50 hover:text-blue-900'} ${opt.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {opt.group && <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-extrabold mb-0.5">{opt.group}</span>}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
