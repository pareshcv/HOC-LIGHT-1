import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { announceDropdownOpen, DROPDOWN_OPEN_EVENT } from '../../utils/dropdownCoordination';
import { measureSelectPopup } from '../../utils/selectPopupPlacement';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  selected?: boolean;
  group?: string;
}

interface SelectMenuAnchor {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function SelectPopupHandler() {
  const [activeSelect, setActiveSelect] = useState<HTMLSelectElement | null>(null);
  const [options, setOptions] = useState<SelectOption[]>([]);
  const [selectedValue, setSelectedValue] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<SelectMenuAnchor>({ top: 0, left: 0, width: 0, maxHeight: 0 });
  const isOpenRef = useRef(false);
  const activeSelectRef = useRef<HTMLSelectElement | null>(null);
  const optionsRef = useRef<SelectOption[]>([]);
  const highlightedIndexRef = useRef<number>(-1);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Native details-based command menus participate in the same dismissal rules.
  useEffect(() => {
    const menuSelector = 'details:has(> [role="menu"]), details[data-command-menu], details.cs-command-menu, details.cs-tool-popover';
    const menus = () => Array.from(document.querySelectorAll<HTMLDetailsElement>(menuSelector));
    const onToggle = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLDetailsElement) || !target.open || !target.matches(menuSelector)) return;
      const owner = target.querySelector('summary');
      announceDropdownOpen(owner);
      menus().forEach(menu => { if (menu !== target) menu.open = false; });
    };
    const outside = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      menus().forEach(menu => { if (menu.open && !menu.contains(event.target as Node)) menu.open = false; });
    };
    const choose = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('button, [role="menuitem"]')) return;
      menus().forEach(menu => { if (menu.open && menu.contains(event.target as Node)) menu.open = false; });
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      menus().forEach(menu => {
        if (menu.open) { menu.open = false; menu.querySelector('summary')?.focus(); }
      });
    };
    const other = (event: Event) => {
      const owner = (event as CustomEvent<{ owner: Element }>).detail?.owner;
      menus().forEach(menu => { if (menu.open && (!owner || !menu.contains(owner))) menu.open = false; });
    };
    document.addEventListener('toggle', onToggle, true);
    document.addEventListener('click', choose, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener(DROPDOWN_OPEN_EVENT, other);
    return () => {
      document.removeEventListener('toggle', onToggle, true);
      document.removeEventListener('click', choose, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener(DROPDOWN_OPEN_EVENT, other);
    };
  }, []);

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

    function getSelectTrigger(select: HTMLSelectElement) {
      const parent = select.parentElement;
      return parent?.matches('[data-theme-dropdown-shell], [data-order-sort-control], [data-accounting-sort-control], [data-month-select-shell]')
        ? parent
        : select;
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
          const rect = getSelectTrigger(child).getBoundingClientRect();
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
      const rect = getSelectTrigger(select).getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      if (rect.bottom < 0 || rect.top > viewportHeight || rect.right < 0 || rect.left > viewportWidth) return null;
      return measureSelectPopup(
        rect,
        Array.from(select.options, option => option.label),
        window.getComputedStyle(select).fontFamily
      );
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
      announceDropdownOpen(select);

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
      optionsRef.current = extracted;
      const initialIndex = extracted.findIndex(opt => opt.value === select.value && !opt.disabled);
      const fallbackIndex = initialIndex >= 0 ? initialIndex : extracted.findIndex(opt => !opt.disabled);
      highlightedIndexRef.current = fallbackIndex;
      setActiveSelect(select);
      setOptions(extracted);
      setSelectedValue(select.value);
      setHighlightedIndex(fallbackIndex);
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
      if (isOpenRef.current) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu();
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const opts = optionsRef.current;
          if (opts.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            let idx = highlightedIndexRef.current;
            for (let tries = 0; tries < opts.length; tries += 1) {
              idx = (idx + step + opts.length) % opts.length;
              if (!opts[idx].disabled) {
                highlightedIndexRef.current = idx;
                setHighlightedIndex(idx);
                const el = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]')[idx];
                el?.scrollIntoView({ block: 'nearest' });
                break;
              }
            }
          }
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          const opts = optionsRef.current;
          const idx = highlightedIndexRef.current;
          if (idx >= 0 && idx < opts.length && !opts[idx].disabled) {
            e.preventDefault();
            e.stopPropagation();
            const select = activeSelectRef.current;
            if (select) {
              const valueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
              if (valueSetter) valueSetter.call(select, opts[idx].value);
              else select.value = opts[idx].value;
              select.dispatchEvent(new Event('input', { bubbles: true }));
              select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            closeMenu();
          }
          return;
        }
      }

      const select = target instanceof HTMLSelectElement ? target : target?.closest('select') || null;
      if (!select || select.disabled || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;

      e.preventDefault();
      e.stopPropagation();
      openSelect(select);
    }

    const HORIZONTAL_SCROLLER_SELECTOR = [
      '[data-scroll-container]',
      '[data-theme-order-matrix]',
      '[data-theme-order-item-matrix-body]',
      '[data-theme-pcb-journal-usage]',
      '.crm-scroll-row',
      '[data-theme-crm-order-filters]',
      '[data-theme-crm-order-tabs]',
      '[data-audit-log-filters]',
      '[data-operational-order-filter-row]',
      '[data-theme-approval-stage-tabs]',
      '[data-theme-accounting-subtabs]',
      '[role="tablist"]'
    ].join(', ');

    let activeHorizontalDrag: {
      container: HTMLElement;
      pointerId: number;
      startX: number;
      startY: number;
      startScrollLeft: number;
      dragging: boolean;
    } | null = null;
    let suppressDraggedClickUntil = 0;

    function findHorizontalScroller(target: EventTarget | null): HTMLElement | null {
      let el = target instanceof Element ? target : null;
      while (el && el !== document.documentElement) {
        if (el instanceof HTMLElement && el.matches(HORIZONTAL_SCROLLER_SELECTOR)) {
          if (el.scrollWidth > el.clientWidth + 2) return el;
        }
        el = el.parentElement;
      }
      return null;
    }

    function handleGlobalDragDown(e: PointerEvent) {
      if ((e as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled) return;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (isMenuTarget(e.target)) return;
      const target = e.target as Element | null;
      if (!target || target.closest('textarea, [contenteditable="true"]')) return;
      const container = findHorizontalScroller(target);
      if (!container) return;
      (e as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled = true;
      activeHorizontalDrag = {
        container,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startScrollLeft: container.scrollLeft,
        dragging: false
      };
    }

    function handleGlobalDragMove(e: PointerEvent) {
      if (!activeHorizontalDrag || activeHorizontalDrag.pointerId !== e.pointerId) return;
      const dx = e.clientX - activeHorizontalDrag.startX;
      const dy = e.clientY - activeHorizontalDrag.startY;
      if (!activeHorizontalDrag.dragging) {
        if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return;
        activeHorizontalDrag.dragging = true;
      }
      activeHorizontalDrag.container.scrollLeft = activeHorizontalDrag.startScrollLeft - dx;
      suppressDraggedClickUntil = Date.now() + 260;
      e.preventDefault();
    }

    function handleGlobalDragEnd(e: PointerEvent) {
      if (activeHorizontalDrag && activeHorizontalDrag.pointerId === e.pointerId) {
        activeHorizontalDrag = null;
      }
    }

    function handleGlobalWheel(e: WheelEvent) {
      if ((e as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled) return;
      if (isMenuTarget(e.target)) return;
      const container = findHorizontalScroller(e.target);
      if (!container) return;
      if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        (e as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled = true;
        container.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }

    const originalHandleClick = handleClick;
    function handleCombinedClick(e: MouseEvent) {
      if (Date.now() < suppressDraggedClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      originalHandleClick(e);
    }

    const handleOtherDropdown = (event: Event) => {
      const owner = (event as CustomEvent<{ owner: Element }>).detail?.owner;
      if (owner && owner !== activeSelectRef.current) closeMenu();
    };
    window.addEventListener(DROPDOWN_OPEN_EVENT, handleOtherDropdown);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointerdown', handleGlobalDragDown, { passive: true });
    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('pointermove', handleGlobalDragMove, { passive: false });
    document.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('pointerup', handleGlobalDragEnd, { passive: true });
    document.addEventListener('pointercancel', handlePointerCancel, true);
    document.addEventListener('pointercancel', handleGlobalDragEnd, { passive: true });
    document.addEventListener('wheel', handleGlobalWheel, { passive: false });
    document.addEventListener('click', handleCombinedClick, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener(DROPDOWN_OPEN_EVENT, handleOtherDropdown);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointerdown', handleGlobalDragDown);
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('pointermove', handleGlobalDragMove);
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('pointerup', handleGlobalDragEnd);
      document.removeEventListener('pointercancel', handlePointerCancel, true);
      document.removeEventListener('pointercancel', handleGlobalDragEnd);
      document.removeEventListener('wheel', handleGlobalWheel);
      document.removeEventListener('click', handleCombinedClick, true);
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
      style={{
        ...(anchor.top !== undefined ? { top: anchor.top } : {}),
        ...(anchor.bottom !== undefined ? { bottom: anchor.bottom } : {}),
        left: anchor.left,
        width: anchor.width,
        minWidth: 0,
        maxHeight: anchor.maxHeight
      }}
    >
      {options.map((opt, idx) => (
        <button
          key={idx}
          type="button"
          role="option"
          aria-selected={opt.value === selectedValue}
          disabled={opt.disabled}
          onMouseEnter={() => {
            if (!opt.disabled) {
              highlightedIndexRef.current = idx;
              setHighlightedIndex(idx);
            }
          }}
          onClick={() => handleSelect(opt.value)}
          className={`select-picker-option block w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${opt.value === selectedValue || idx === highlightedIndex ? 'is-selected' : ''} ${opt.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {opt.group && <span className="mb-0.5 block text-[10px] font-extrabold uppercase tracking-wider opacity-70">{opt.group}</span>}
          <span className="select-picker-option-label">{opt.label}</span>
        </button>
      ))}
    </div>,
    document.body
  );
}
