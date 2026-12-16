export const DROPDOWN_OPEN_EVENT = 'hoc-dropdown-open';
export function announceDropdownOpen(owner: Element | null) {
  if (owner) window.dispatchEvent(new CustomEvent(DROPDOWN_OPEN_EVENT, { detail: { owner } }));
}
