import { announceDropdownOpen, DROPDOWN_OPEN_EVENT } from '../../utils/dropdownCoordination';
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { measureSelectPopup } from '../../utils/selectPopupPlacement';

type MonthOption = { value: string; label: string };

export function MonthSelect({ value, options, onChange, label = 'Select month', busy = false, allowReselect = false }: {
  value: string;
  options: MonthOption[];
  onChange: (value: string) => void;
  label?: string;
  busy?: boolean;
  allowReselect?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState<React.CSSProperties | null>(null);
  const selected = options.find(option => option.value === value);

  const open = () => {
    const button = trigger.current;
    if (!button || !options.length) return;
    announceDropdownOpen(button);
    setPosition(measureSelectPopup(
      button.getBoundingClientRect(), options.map(option => option.label), getComputedStyle(button).fontFamily, 256
    ));
  };

  useEffect(() => {
    if (!position) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-selected="true"], button:only-child')?.focus({ preventScroll: true });
    const close = () => setPosition(null);
    const outside = (event: Event) => {
      if (!(event.target instanceof Node) || menu.current?.contains(event.target)) return;
      if (event.type === 'pointerdown' && trigger.current?.contains(event.target)) return;
      close();
    };
    const otherMenu = (event: Event) => {
      if ((event as CustomEvent<{ owner: Element }>).detail?.owner !== trigger.current) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { close(); trigger.current?.focus(); }
    };
    window.addEventListener(DROPDOWN_OPEN_EVENT, otherMenu);
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', outside, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener(DROPDOWN_OPEN_EVENT, otherMenu);
      document.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', close);
    };
  }, [position]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-month-picker-trigger
        aria-label={selected ? `${label}: ${selected.label}` : label}
        aria-haspopup="listbox"
        aria-expanded={Boolean(position)}
        aria-controls={position ? id : undefined}
        aria-busy={busy}
        disabled={!options.length}
        onClick={() => position ? setPosition(null) : open()}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            open();
          }
        }}
        className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-[var(--theme-input-border,#cbd5e1)] bg-[var(--theme-input,#fff)] px-3 py-1.5 text-left text-xs font-bold text-[var(--theme-input-text,#172033)]"
      >
        <span className="min-w-0 truncate">{selected?.label || 'Month'}</span>
        <ChevronDown aria-hidden="true" className={`ml-auto h-3.5 w-3.5 shrink-0 ${position ? 'rotate-180' : ''}`} />
      </button>
      {position && createPortal(
        <div
          ref={menu}
          data-select-popup-menu
          id={id}
          role="listbox"
          aria-label={label}
          className="select-picker-menu fixed z-[9999] overflow-y-auto rounded-lg border p-1 shadow-xl"
          style={position}
          onKeyDown={event => {
            if (event.key === 'Escape' || event.key === 'Tab') {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
              }
              setPosition(null);
              trigger.current?.focus();
              return;
            }
            const buttons = Array.from(menu.current?.querySelectorAll('button') || []);
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
            let next: number;
            switch (event.key) {
              case 'ArrowDown': next = (current + 1) % buttons.length; break;
              case 'ArrowUp': next = (current + buttons.length - 1) % buttons.length; break;
              case 'Home': next = 0; break;
              case 'End': next = buttons.length - 1; break;
              default: return;
            }
            event.preventDefault();
            buttons[next]?.focus();
          }}
        >
          {options.map(option => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={value === option.value}
              className={`select-picker-option block w-full rounded-md px-3 py-2 text-left text-sm ${value === option.value ? 'is-selected' : ''}`}
              onClick={() => {
                setPosition(null);
                trigger.current?.focus();
                if (allowReselect || option.value !== value) onChange(option.value);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>,
        document.getElementById('root') || document.body
      )}
    </>
  );
}
