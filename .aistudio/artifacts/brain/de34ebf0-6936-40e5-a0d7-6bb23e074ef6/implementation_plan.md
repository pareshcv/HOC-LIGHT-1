# Silent Add-to-Cart Toast, Custom Factory Order SKD/Finish Rows, and Streamlined WhatsApp Cart Formatting

Implement a silent, non-intrusive add-to-cart workflow with an auto-dismissing 3-second toast, reorder and enhance Custom Factory Order modal rows to feature an SKD/Finish dropdown ahead of item descriptions across all views, and format clean, uncluttered WhatsApp cart dispatch messages.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following decisions were clarified and confirmed with the user for seamless integration:

- **Confirmed Decision 1 (Cart Open Behavior)**: When Admin, Sales Rep, or Customer adds any item with specifications or from custom order to the cart, the cart drawer will no longer auto-open. The item will be added silently, accompanied by a 3-second auto-dismissing toast notification with an optional "View Cart" quick-action button.
- **Confirmed Decision 2 (Custom Factory Order Row Sequence)**: Every row in the Custom Factory Order modal (initial 3 rows and all dynamically added rows via the "Add Row" button, whether opened via floating button or inside the cart) will follow the strict sequence:
  `[Row #] → [Type Dropdown: Finish | SKD] → [Item Description] → [Quantity] → [Unit]`.
- **Confirmed Decision 3 (Default Type Selection)**: The default option for the Type dropdown on all new and added custom rows will be `Finish`.
- **Confirmed Decision 4 (WhatsApp Message Formatting)**: Custom order items will be prefixed with their selected type (`Finish` or `SKD`) followed directly by the item description and quantity/unit (e.g. `1. Finish 17mm wh console profile patti · 10 Mtrs`), and catalog items will be formatted cleanly as `Complete SKD 103 · 18W · Round · ... · 10 Pcs` without mechanical brackets or redundant model prefixes.

---

## 1. Overview & Core Concept

- **What It Does**:
  1. **Silent Add-to-Cart & 3-Second Toast**: Users can browse, configure, and add multiple products or custom fittings without having the cart drawer hijack their screen on every addition. A non-blocking toast appears in the bottom/top notification zone reading *"Item added to cart"* with a *"View Cart"* button, auto-fading after exactly 3 seconds.
  2. **Custom Factory Order Modal Enhancement**: Re-sequences row inputs so users specify whether each item line is `Finish` (complete light) or `SKD` (semi-knocked down parts) immediately after the row number, followed by description, quantity, and unit.
  3. **Refined WhatsApp RFQ / Dispatch Message**: Eliminates messy pipe and bracket syntax (`Model M | [Custom Order] | ...`) in favor of direct, human-readable lines matching the business's standard quote format.
- **Target Audience**: Trade customers, Sales Representatives, and Admins configuring standard and bespoke lighting fittings.
- **Key Value**: Dramatically faster multi-item ordering workflow, no repetitive drawer closes, clear SKD vs Finish categorization on bespoke items, and polished WhatsApp order summaries.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Catalog Configuration & Silent Add**:
   - Customer or Sales Rep selects wattage, body color, reflector, CCT, and driver on Product Detail Page.
   - User clicks **"Add to Cart"** or **"Order Custom Spec"**.
   - **Current issue resolved**: The full-height Wishlist/Cart drawer does *not* slide in.
   - A floating pill-shaped toast slides in smoothly: `✓ Item added to cart (N items in cart) [View Cart]`.
   - The toast auto-dismisses after 3,000ms. If clicked, "View Cart" immediately reveals the cart drawer.

2. **Custom Factory Order Entry (Floating Button & In-Cart)**:
   - User clicks **"Place Custom Order"** (floating button on customer/sales portal) or **"Add Custom Factory Item"** inside the cart.
   - Modal renders 3 default rows with the updated sequence:
     - `Col 1 (#)`: Row index (`1`, `2`, `3`).
     - `Col 2 (Type)`: Styled dropdown toggle with options `Finish` (default) and `SKD`.
     - `Col 3 (Description)`: Text input for custom profile, fittings, or unlisted models.
     - `Col 4 (Quantity)`: Numeric input.
     - `Col 5 (Unit)`: Dropdown (`Pcs`, `Mtrs`, `Sets`, `Kgs`, `Ft`, `Boxes`, etc.).
   - User clicks **"+ Add Another Item Line"**: New row appends with identical column structure and `Finish` pre-selected.
   - User clicks **"Add All Custom Items to Cart"**: Items are silently added to the cart, modal closes, and the 3-second toast confirms the addition without popping open the drawer.

3. **WhatsApp Order Dispatch**:
   - When the user reviews the cart and clicks **"Send Order on WhatsApp"**, the message is formatted as:
     ```text
     🏬 *Shop:* Lumix Illumination
     📍 *City:* Surat

     1. Finish 17mm wh console profile patti · 10 Mtrs
     2. SKD Male female cable · 100 Sets
     3. Finish Heatsink paste · 1 Kgs
     4. Complete SKD 103 · 18W · Round · White Body · White Reflector · 3IN1 CCT · 10 Pcs
     5. Finish 102 · 24W · Round · White Body · White Reflector · 6K · Philips Driver · 10 Pcs
     6. Finish 101 · 22W · Square · White Body · White Reflector · 6K · LPF Driver · 10 Pcs

     📝 *Order Instructions:*
     Confirm address

     📑 *Estimate PI Requested:* Yes
     📝 *PI Instructions / Terms:* Make 50%bill

     Please share dispatch lead time.
     ```

### Visual Identity & Theme
- **Toast Styling**: Sleek dark slate (`bg-slate-950/95 text-white`) with emerald check icon (`text-emerald-400`), amber action button (`text-amber-400 font-bold hover:underline`), and subtle blur backdrop. Fixed at bottom-right (desktop) / bottom-center (mobile) with z-index above standard content.
- **Type Dropdown Styling**: Compact, high-contrast select element with subtle badge styling (`bg-white border-slate-300 font-bold text-slate-800 focus:ring-amber-500`).
- **Responsive Layout**: Table grid on desktop (`sm:grid-cols-12`), clean stacked card layout on mobile screens with clear label badges.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Centralized Toast in `WishlistContext`**:
  - *Chosen Approach*: Maintain `cartToast` state and trigger function directly in `WishlistContext`, rendering a single toast component at the provider root (`WishlistProvider`).
  - *Why*: Guarantees consistent 3-second behavior across all entry points (Product Detail Page, quick specs bar, Custom Factory Order modal, Catalog cards) without duplicating toast timers in multiple pages.
  - *Alternatives Considered*: Independent local state in each component (rejected due to inconsistent timers and duplicate toasts).

- **Decision 2: Universal Custom Row Structure in `CustomOrderFloatingModal`**:
  - *Chosen Approach*: Update `OrderLineItem` interface to include `itemType: 'Finish' | 'SKD'`. Propagate `supplyMode` (`'finished' | 'skd'`) and `supplyPrefix` (`'Finish' | 'SKD'`) when converting rows into wishlist items.
  - *Why*: Ensures custom items carry their `Finish` vs `SKD` classification everywhere downstream: in the cart drawer items list, CRM backend order log, and WhatsApp message formatting.

- **Decision 3: WhatsApp Clean Text Builder**:
  - *Chosen Approach*: Differentiate between catalog products (has model number and structured specs) and bespoke custom lines (unlisted items). Strip mechanical `[Custom Order] | Model M |` prefixes.
  - *Why*: Delivers the exact WhatsApp layout requested by the user, maintaining legibility for factory and sales personnel.

---

## 4. Technical Architecture & Data Strategy

### System Component & Flow Diagram

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                            User Actions                                      │
│  [Catalog Add to Cart]   [Product Detail Spec Bar]   [Custom Order Modal]   │
└───────────────────────┬───────────────────────────────┬─────────────────────┘
                        │                               │
                        ▼                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          WishlistContext.tsx                                │
│  - addToWishlist(product, options)                                          │
│  - addMultipleToWishlist(items)                                             │
│  - DO NOT CALL openWishlist()                                               │
│  - setCartToast({ show: true, message: 'Item added in cart', count })       │
│  - setTimeout(() => dismissToast(), 3000)                                  │
└───────────────────────┬───────────────────────────────┬─────────────────────┘
                        │                               │
            ┌───────────┴──────────┐        ┌───────────┴──────────┐
            ▼                      ▼        ▼                      ▼
┌────────────────────────┐  ┌────────────────────────┐  ┌────────────────────┐
│   Global Cart Toast    │  │ CustomOrderFloating-   │  │ WishlistDrawer.tsx │
│  - Auto-dismiss in 3s  │  │ Modal.tsx              │  │ - WhatsApp message │
│  - [View Cart] button  │  │ - Row sequence:        │  │   clean builder    │
│  - Non-blocking        │  │   [#][Type][Desc]      │  │ - Direct Type +    │
│                        │  │   [Qty][Unit]          │  │   Desc + Qty       │
└────────────────────────┘  └────────────────────────┘  └────────────────────┘
```

### Component Changes Summary

1. **`src/context/WishlistContext.tsx`**:
   - Add `cartToast` state (`{ show: boolean; message: string; itemCount: number } | null`).
   - Add `triggerCartToast(message?: string)` with automatic 3,000ms cleanup timer (`clearTimeout` on unmount/re-trigger).
   - In `addToWishlist` and `addMultipleToWishlist`, trigger the toast on successful addition.
   - Render the toast overlay fixed at bottom of screen with "View Cart" action.

2. **`src/pages/ProductDetailPage.tsx`**:
   - Remove manual `openWishlist()` calls on lines 1350 and 1899.
   - Ensure the silent addition executes cleanly while the context toast handles visual confirmation.

3. **`src/components/CustomOrderFloatingModal.tsx`**:
   - Update `OrderLineItem` interface: `id`, `itemType: 'Finish' | 'SKD'`, `description`, `quantity`, `unit`.
   - Update initial rows (`initialCustomerRows`, `initialRepRows`) and `handleAddRow` to default `itemType` to `'Finish'`.
   - Reorder desktop grid header and row inputs to: `#` (Col 1), `Type` dropdown (Col 2), `Description` (Col 3), `Quantity` (Col 4), `Unit` (Col 5), `Delete` (Col 6).
   - In `handleAddToCart`, map `itemType` to `supplyPrefix: row.itemType` and `supplyMode: row.itemType === 'SKD' ? 'skd' : 'finished'`.
   - Remove `openWishlist()` invocation so the modal silently adds items and lets the 3-second toast confirm.

4. **`src/components/WishlistDrawer.tsx`**:
   - Update `buildWishlistMessage`:
     - Detect custom vs standard items.
     - For custom items: `${index + 1}. ${item.supplyPrefix || 'Finish'} ${item.name || item.description} · ${qty} ${unit}`.
     - For standard catalog items: `${index + 1}. ${prefix} ${cleanModelNumber} · ${specs ? `${specs} · ` : ''}${qty} ${unit}`.
     - Strip redundant `Model ... | [Custom Order] |` text.
     - Keep order instructions, Estimate PI request, and dispatch lead time footer intact.

---

## 5. Verification Plan

1. **Silent Add-to-Cart Test**:
   - Go to any product page, configure specs, click "Add to Cart".
   - Verify cart drawer does NOT open.
   - Verify toast appears saying *"Your item added in cart"* with *"View Cart"* button.
   - Verify toast automatically fades and disappears after 3 seconds.
   - Click "View Cart" within the 3 seconds to verify it opens the drawer properly.
2. **Custom Factory Order Row Sequence Test**:
   - Open Custom Order modal via floating button and via in-cart button.
   - Verify row sequence: `#` → `Type (Finish / SKD)` → `Description` → `Quantity` → `Unit`.
   - Verify default selected type is `Finish`.
   - Click "Add Another Item Line" multiple times; verify each newly created row has `Finish` pre-selected and follows identical column sequence.
   - Submit custom items to cart: verify modal closes, items added silently, and 3-second toast appears.
3. **WhatsApp Message Format Test**:
   - Add 3 custom items (e.g. Profile patti 10 Mtrs as Finish, Cable 100 Sets as SKD, Paste 1 Kg as Finish) and 3 standard catalog models (103 Complete SKD, 102 Finish, 101 Finish).
   - Click "Send Order on WhatsApp" in cart.
   - Verify generated message strictly matches the clean format:
     - `1. Finish 17mm wh console profile patti · 10 Mtrs`
     - `2. SKD Male female cable · 100 Sets`
     - `3. Finish Heatsink paste · 1 Kgs`
     - `4. Complete SKD 103 · 18W · Round · White Body · White Reflector · 3IN1 CCT · 10 Pcs`
     - `5. Finish 102 · 24W · Round · White Body · White Reflector · 6K · Philips Driver · 10 Pcs`
     - `6. Finish 101 · 22W · Square · White Body · White Reflector · 6K · LPF Driver · 10 Pcs`
4. **Code Quality**:
   - Run `lint_applet` and `compile_applet` to confirm zero TypeScript and build errors.
