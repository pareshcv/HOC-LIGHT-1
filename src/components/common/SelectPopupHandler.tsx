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
    let activePointer: {
      id: number;
      select: HTMLSelectElement;
      startX: number;
      startY: number;
      moved: boolean;
    } | null = null;
    let lastGesture: {
      select: HTMLSelectElement;
      time: number;
    } | null = null;

    function findSelectAtPoint(x: number, y: number): HTMLSelectElement | null {
      const hit = document.elementFromPoint(x, y);
      if (!(hit instanceof Element)) return null;

      // Never interpret taps inside the themed picker as taps on a select
      // behind its fixed overlay.
      if (hit.closest('[aria-label="Select option picker"]')) return null;

      if (hit instanceof HTMLSelectElement) return hit;

      // The native select is pointer-transparent so the page can still scroll.
      // Resolve its visible wrapper from the actual topmost hit-test result.
      let element: Element | null = hit;
      while (element && element !== document.documentElement) {
        for (const child of Array.from(element.children)) {
          if (!(child instanceof HTMLSelectElement)) continue;
          const rect = child.getBoundingClientRect();
          if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return child;
        }
        element = element.parentElement;
      }
      return null;
    }

    function openSelect(select: HTMLSelectElement) {
      if (select.disabled || !select.isConnected) return;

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

    function handlePointerDown(e: PointerEvent) {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const select = findSelectAtPoint(e.clientX, e.clientY);
      if (!select || select.disabled) return;

      activePointer = {
        id: e.pointerId,
        select,
        startX: e.clientX,
        startY: e.clientY,
        moved: false
      };

      // Do not cancel or capture pointerdown: touch-action: pan-y must let the
      // browser start native page scrolling. The select itself is pointer-
      // transparent, so this cannot invoke Android's native picker.
    }

    function handlePointerMove(e: PointerEvent) {
      if (!activePointer || activePointer.id !== e.pointerId) return;
      const dx = e.clientX - activePointer.startX;
      const dy = e.clientY - activePointer.startY;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 8) activePointer.moved = true;
    }

    function handleScroll() {
      // Scroll can begin with little pointer movement (for example, a slow
      // finger drag). Any scroll during the active gesture means it is a pan,
      // never a request to open the select menu.
      if (activePointer) activePointer.moved = true;
    }

    function handlePointerUp(e: PointerEvent) {
      if (!activePointer || activePointer.id !== e.pointerId) return;
      const gesture = activePointer;
      activePointer = null;

      const dx = e.clientX - gesture.startX;
      const dy = e.clientY - gesture.startY;
      const moved = gesture.moved || Math.abs(dx) > 12 || Math.abs(dy) > 8;
      const releasedOnSameSelect = findSelectAtPoint(e.clientX, e.clientY) === gesture.select;
      lastGesture = { select: gesture.select, time: Date.now() };

      // Only a short, stationary tap that ends on the same control opens the
      // custom picker. Scrolls, drags, and taps that leave the control do not.
      if (moved || !releasedOnSameSelect) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(gesture.select);
    }

    function handlePointerCancel(e: PointerEvent) {
      if (activePointer && activePointer.id === e.pointerId) {
        lastGesture = { select: activePointer.select, time: Date.now() };
        activePointer = null;
      }
    }

    function handleClick(e: MouseEvent) {
      const select = findSelectAtPoint(e.clientX, e.clientY);
      if (!select || select.disabled) return;

      // Suppress label/native activation following our pointer gesture.
      if (lastGesture && lastGesture.select === select && Date.now() - lastGesture.time < 700) {
        e.preventDefault();
        e.stopPropagation();
        lastGesture = null;
        return;
      }

      // Keyboard and assistive-technology clicks have no pointer gesture.
      if (e.detail === 0) {
        e.preventDefault();
        e.stopPropagation();
        openSelect(select);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as Element | null;
      const select = target instanceof HTMLSelectElement
        ? target
        : target?.closest('select') || null;
      if (!select || select.disabled || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(select);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('scroll', handleScroll, true);
    document.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('pointercancel', handlePointerCancel, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('pointercancel', handlePointerCancel, true);
      document.removeEventListener('click', handleClick, true);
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
