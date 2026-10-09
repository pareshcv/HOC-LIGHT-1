# UI Cleanup, Placeholder Purge, Instruction Removal & Mobile Button Alignment

Implementation plan for refining the "Factory Order & Inquiry Portal" modal according to the provided screenshots, purging pre-filled placeholder suggestions, removing all website-wide instruction texts & Gujarati translations, and aligning mobile action buttons side-by-side.

> [!IMPORTANT]
> All user preferences from Phase 1 clarifications have been confirmed and incorporated:
> - **Input Placeholders**: Completely blank input placeholders across the entire application without pre-filled example suggestions.
> - **Mobile Action Buttons**: `Send to CRM` and `Place Direct Order` buttons arranged side-by-side in an equal 2-column grid (`grid grid-cols-2 gap-2`) on mobile screens.
> - **Website-Wide Cleanup**: Comprehensive removal of instruction texts, swipe hint banners, helper tips, and Gujarati translations across all pages and components.

---

## 1. Overview & Core Concept

This update streamlines the **Factory Order & Inquiry Portal** modal and cleans up the visual design across the entire application. Based on the user's annotated screenshots and requests:
1. **Modal Header & Client Selection**: Remove yellow badges (`Finish • SKD • Housing`) and subtext lines. Shorten client type buttons to `Existing Customer` and `Walk-in Client` with compact vertical padding.
2. **Clean Text Inputs**: Remove pre-filled suggestions and example placeholders from order item specifications and production instruction text boxes. Extend this clean input policy website-wide.
3. **Streamlined Options & Checkboxes**: Simplify checkbox labels (`Request Proforma Invoice` and `Send WhatsApp Notification`) and eliminate explanatory subtexts and Gujarati translation text.
4. **Action Buttons**: Simplify primary CTA labels to `Send to CRM` and `Place Direct Order` (removing badge tags and subtext), and position them side-by-side in a 2-column layout on mobile view.
5. **Global Removal of Instructions & Gujarati**: Audit and remove all swipe hint banners ("swipe left to view more"), guidance callouts, and Gujarati text strings website-wide for a clean, professional English interface.

---

## 2. User Experience & Visual Design

### A. Factory Order & Inquiry Portal Modal (`CustomOrderFloatingModal.tsx`)
- **Header**: Clean single-line header title `Factory Order & Inquiry Portal` beside the package icon. (No yellow capsule badge, no subtext line).
- **Client Type Selection**:
  - Button 1: `Existing Customer` (formerly `Existing Registered Customer`).
  - Button 2: `Walk-in Client` (formerly `Unregistered / Walk-in Client`).
  - Reduced vertical padding (`py-2 px-3`) for compact appearance.
- **Section Headers**:
  - `ORDER LINES & ITEM SPECIFICATIONS *` title with badge removed.
  - Item specification input: blank placeholder without example suggestions (`Item 1: Name / technical specs (e.g. 12W COB Downlight)` -> `""`).
- **Production Notes**:
  - Clean, blank textarea without example suggestions.
- **Checkboxes**:
  - `Request Proforma Invoice` (removed subtext `Sends inquiry to Accounting...`).
  - `Send WhatsApp Notification` (removed Gujarati text `(વોટ્સએપ નોટિફિકેશન મોકલો)` and subtext `When checked, launches WhatsApp window...`).
- **Footer Action Buttons**:
  - Button 1: `Send to CRM` (removed badge `New Inquiry` and subtext `Logs as New Inquiry in Rep Dashboard...`).
  - Button 2: `Place Direct Order` (removed badge `Factory Head` and subtext `Directly forwards to Factory Head...`).
  - **Mobile Layout**: Configured as `grid grid-cols-2 gap-2` on mobile screens (`block sm:flex` or `grid grid-cols-2` as needed) so both buttons sit side-by-side horizontally.

### B. Global Website Cleanups
- **Placeholder Purge**: Audit input fields across all forms (`DirectFactoryOrderModal.tsx`, `CrmManagementTab.tsx`, `AdminMemberManagementTab.tsx`, etc.) and set clean, blank placeholders without pre-filled example prompts.
- **Instruction Banner Removal**: Scan and purge swipe hints (e.g., `Swipe left to view more`, `Horizontal scroll`), guided tour tips, and helper banners from tables and admin management dashboards.
- **Language Uniformity**: Remove Gujarati translation strings across the codebase to maintain a 100% clean English interface.

---

## 3. Key Product Decisions & Trade-Offs

- **Blank Placeholders**: Removing example suggestions prevents accidental submission of placeholder text and creates a distraction-free data entry workflow.
- **Side-by-Side Mobile CTAs**: Placing the primary action buttons in a 2-column grid on mobile view reduces scrolling height while keeping both key submission paths immediately visible.
- **Pure English Interface**: Eliminating mixed Gujarati strings ensures consistent typography and clean layout presentation.

---

## 4. Technical Architecture & Component Changes

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      CustomOrderFloatingModal.tsx                       │
├─────────────────────────────────────────────────────────────────────────┤
│ [Header] Single-line "Factory Order & Inquiry Portal"                   │
│                                                                         │
│ [Client Type] Grid: [Existing Customer] [Walk-in Client] (Narrow py-2)  │
│                                                                         │
│ [Item Lines] Clean input field (No suggestion placeholder)              │
│                                                                         │
│ [Notes] Clean textarea (No pre-filled suggestion text)                 │
│                                                                         │
│ [Checkboxes]                                                            │
│   ☑ Request Proforma Invoice (No subtext)                               │
│   ☑ Send WhatsApp Notification (No Gujarati & no subtext)               │
│                                                                         │
│ [Mobile Actions Grid: grid-cols-2 gap-2]                                │
│   ┌──────────────────────────────┬──────────────────────────────────┐   │
│   │   [ Send to CRM ]            │   [ Place Direct Order ]         │   │
│   └──────────────────────────────┴──────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Targeted File Modifications:
1. `src/components/CustomOrderFloatingModal.tsx`: Update modal header, client type buttons, item input placeholders, instruction removal, checkbox labels, and mobile 2-column action button grid.
2. `src/components/DirectFactoryOrderModal.tsx`: Clean up input placeholders, section badges, and helper subtexts.
3. `src/components/admin/AdminMemberManagementTab.tsx`: Purge instruction notes, swipe hints, and pre-filled inputs.
4. `src/components/admin/CrmManagementTab.tsx`: Purge swipe banners and helper instructions.
5. `src/pages/SalesRepDashboardPage.tsx` & `src/pages/CustomerDashboardPage.tsx`: Purge helper notes, swipe indicators, and Gujarati strings.

---

## 5. Verification Plan

1. **Modal UI Verification**: Open the "Factory Order & Inquiry Portal" modal and verify:
   - Header is clean single-line text without yellow badges or subtext.
   - Client buttons read `Existing Customer` and `Walk-in Client`.
   - Text inputs and textareas have blank placeholders.
   - Checkbox options have clean titles with no subtexts or Gujarati text.
   - Action buttons read `Send to CRM` and `Place Direct Order` and render side-by-side in a 2-column layout on mobile view.
2. **Website-Wide Verification**:
   - Check input fields across product catalog, admin tabs, and order creation forms for zero pre-filled suggestion text.
   - Confirm all swipe hints, instruction banners, and Gujarati translations are removed.
3. **Build & Compilation**: Run `compile_applet` to ensure zero syntax or type errors.
