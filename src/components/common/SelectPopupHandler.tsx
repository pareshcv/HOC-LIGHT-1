import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  selected?: boolean;
  group?: string;
}

interface SelectMenuAnchor {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function SelectPopupHandler() {
  const [activeSelect, setActiveSelect] = useState<HTMLSelectElement | null>(null);
  const [options, setOptions] = useState<SelectOption[]>([]);
  const [selectedValue, setSelectedValue] = useState<string>('');
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<SelectMenuAnchor>({ top: 0, left: 0, width: 0, maxHeight: 0 });
  const isOpenRef = useRef(false);
  const activeSelectRef = useRef<HTMLSelectElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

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

    function isMenuTarget(target: EventTarget | null): boolean {
      return target instanceof Element && Boolean(target.closest('[data-select-popup-menu]'));
    }

    function findSelectAtPoint(x: number, y: number): HTMLSelectElement | null {
      const hit = document.elementFromPoint(x, y);
      if (!(hit instanceof Element) || hit.closest('[data-select-popup-menu]')) return null;
      if (hit instanceof HTMLSelectElement) return hit;

      // The select itself is pointer-transparent so browser page panning stays
      // available. Resolve the actual select whose visible wrapper was hit.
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

    function findSelectFromTarget(target: EventTarget | null): HTMLSelectElement | null {
      let element = target instanceof Element ? target : null;
      if (element instanceof HTMLSelectElement) return element;
      const label = element?.closest('label');
      if (label instanceof HTMLLabelElement && label.control instanceof HTMLSelectElement) return label.control;

      while (element && element !== document.documentElement) {
        for (const child of Array.from(element.children)) {
          if (child instanceof HTMLSelectElement) return child;
        }
        element = element.parentElement;
      }
      return null;
    }

    function measureSelect(select: HTMLSelectElement): SelectMenuAnchor | null {
      if (!select.isConnected) return null;
      const rect = select.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      if (rect.bottom < 0 || rect.top > viewportHeight || rect.right < 0 || rect.left > viewportWidth) return null;

      const gutter = 8;
      const gap = 4;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      const selectStyle = window.getComputedStyle(select);
      if (context) context.font = `${selectStyle.fontWeight} 14px ${selectStyle.fontFamily}`;
      const longestOption = Array.from(select.options).reduce((width, option) => {
        const labelWidth = context?.measureText(option.textContent || option.value).width || (option.textContent || option.value).length * 8;
        return Math.max(width, labelWidth);
      }, 0);
      const preferredWidth = Math.max(rect.width, Math.ceil(longestOption + 48));
      const width = Math.max(120, Math.min(preferredWidth, viewportWidth - gutter * 2));
      const left = Math.max(gutter, Math.min(rect.left, viewportWidth - width - gutter));
      const below = Math.max(0, viewportHeight - rect.bottom - gap - gutter);
      const above = Math.max(0, rect.top - gap - gutter);
      const openAbove = below < 160 && above > below;
      const available = openAbove ? above : below;
      const maxHeight = Math.max(60, Math.min(320, available, viewportHeight - gutter * 2));
      const requestedTop = openAbove ? rect.top - gap - maxHeight : rect.bottom + gap;
      const top = Math.max(gutter, Math.min(requestedTop, viewportHeight - maxHeight - gutter));

      return { top, left, width, maxHeight };
    }

    function closeMenu() {
      isOpenRef.current = false;
      activeSelectRef.current = null;
      setIsOpen(false);
      setActiveSelect(null);
    }

    function openSelect(select: HTMLSelectElement) {
      if (select.disabled || !select.isConnected) return;
      const nextAnchor = measureSelect(select);
      if (!nextAnchor) return;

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

      activeSelectRef.current = select;
      isOpenRef.current = true;
      setActiveSelect(select);
      setOptions(extracted);
      setSelectedValue(select.value);
      setAnchor(nextAnchor);
      setIsOpen(true);
    }

    function handlePointerDown(e: PointerEvent) {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (isMenuTarget(e.target)) return;

      const select = findSelectAtPoint(e.clientX, e.clientY);
      if (isOpenRef.current) {
        if (!select || select === activeSelectRef.current) {
          closeMenu();
          return;
        }
        closeMenu();
      }
      if (!select || select.disabled) return;

      activePointer = {
        id: e.pointerId,
        select,
        startX: e.clientX,
        startY: e.clientY,
        moved: false
      };
    }

    function handlePointerMove(e: PointerEvent) {
      if (!activePointer || activePointer.id !== e.pointerId) return;
      const dx = e.clientX - activePointer.startX;
      const dy = e.clientY - activePointer.startY;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 8) activePointer.moved = true;
    }

    function handleScroll() {
      if (activePointer) activePointer.moved = true;
      const select = activeSelectRef.current;
      if (isOpenRef.current && select) {
        const nextAnchor = measureSelect(select);
        if (nextAnchor) setAnchor(nextAnchor);
        else closeMenu();
      }
    }

    function handleResize() {
      const select = activeSelectRef.current;
      if (!isOpenRef.current || !select) return;
      const nextAnchor = measureSelect(select);
      if (nextAnchor) setAnchor(nextAnchor);
      else closeMenu();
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
      if (isMenuTarget(e.target)) return;
      const select = findSelectAtPoint(e.clientX, e.clientY) || (e.detail === 0 ? findSelectFromTarget(e.target) : null);
      if (!select || select.disabled) return;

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
      if (e.key === 'Escape' && isOpenRef.current) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        return;
      }

      const select = target instanceof HTMLSelectElement ? target : target?.closest('select') || null;
      if (!select || select.disabled || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(select);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('pointercancel', handlePointerCancel, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('pointercancel', handlePointerCancel, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  function handleSelect(val: string) {
    const select = activeSelectRef.current || activeSelect;
    if (select) {
      // Bypass React's value tracker so controlled selects observe the change.
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      if (valueSetter) valueSetter.call(select, val);
      else select.value = val;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    isOpenRef.current = false;
    activeSelectRef.current = null;
    setIsOpen(false);
    setActiveSelect(null);
  }

  if (!isOpen || !activeSelect) return null;

  return createPortal(
    <div
      ref={menuRef}
      data-select-popup-menu
      role="listbox"
      aria-label="Dropdown options"
      className="select-picker-menu fixed z-[9999] overflow-y-auto rounded-lg border p-1 shadow-xl"
      style={{ top: anchor.top, left: anchor.left, width: anchor.width, maxHeight: anchor.maxHeight }}
    >
      {options.map((opt, idx) => (
        <button
          key={idx}
          type="button"
          role="option"
          aria-selected={opt.value === selectedValue}
          disabled={opt.disabled}
          onClick={() => handleSelect(opt.value)}
          className={`select-picker-option block w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${opt.value === selectedValue ? 'is-selected' : ''} ${opt.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {opt.group && <span className="mb-0.5 block text-[10px] font-extrabold uppercase tracking-wider opacity-70">{opt.group}</span>}
          <span className="select-picker-option-label">{opt.label}</span>
        </button>
      ))}
    </div>,
    document.body
  );
}
