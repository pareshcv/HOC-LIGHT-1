# Advanced Security & Firewall Protection Implementation Plan

A comprehensive enterprise-grade security hardening and access control architecture for the factory management system, customer order pipeline, and API server.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following security requirements and user choices are confirmed:
> - **Factory & Order Portal Lockdown**: All factory-side operational portals (Admin, Sales Rep CRM, Factory Manager, Production Manager, Store Keeper, Accounting Hub) and customer ordering are locked behind mandatory ID and password authentication. Guest visitors can browse catalog products, but cannot access factory data or place orders without valid credentials.
> - **Customer Ordering Freeze on Deactivated Sales Rep**: Customers whose assigned sales representative is deactivated (`status === 'inactive'`) can browse the website and catalog, but cannot access or submit orders. The ordering section will be locked with an explicit notice to contact their sales representative or administrator.
> - **Instant Deactivated Member Ejection**: When any staff member account is marked inactive, their session is immediately terminated, all API data requests are blocked (403), they are silently logged out from the browser, and future login attempts are rejected with "Invalid ID or password" / invalid session.
> - **End-to-End Transmission Security & Firewall**: Implementation of HTTP security headers (HSTS, CSP, nosniff), brute-force rate limiting firewall on authentication routes, encrypted transmission safeguards, and audit logging.

- **Confirmed Decision 1**: Lock factory dashboards and order placement behind mandatory authentication; guest users may only view public catalog.
- **Confirmed Decision 2**: When a sales representative is inactive, their assigned customers can view products but the order section is frozen with a contact notice.
- **Confirmed Decision 3**: Instant session revocation and silent logout for deactivated members across all devices and API calls.

---

## 1. Overview & Core Concept

### What It Does
- **Factory Access Firewall**: Establishes a zero-trust perimeter around all factory operations. Every request to factory routes, dashboards, and operational APIs requires a verified, active session token.
- **Deactivation Revocation Engine**: Instantly cuts data access when an administrator deactivates an account in Member Management or Sales Rep CRM. Active browser sessions are cleared in real-time, and server APIs refuse to return orders, inquiries, or factory pipelines to deactivated accounts.
- **Representative-to-Customer Cascading Order Guard**: Protects commercial integrity by ensuring customers linked to inactive representatives cannot place unassigned orders.
- **Transmission Security & Anti-Brute-Force Shield**: Enforces HTTPS/HSTS, security headers, rate limiting on login routes, and audit trails for unauthorized access attempts.

### Target Audience & Persona
- **Factory Leadership & Main Admin**: Complete control over operational data secrecy and staff access.
- **Staff Members**: Authenticated role-based access strictly while actively employed.
- **Trade Customers**: Secure ordering tied directly to active verified sales representatives.

---

## 2. User Experience & Visual Design

### Key User Flows

```
┌────────────────────────────────────────────────────────────────────────┐
│                        USER / VISITOR ENTRY                            │
└────────────────────────────────────────────────────────────────────────┘
          │                                              │
          ▼ (Visiting Public Catalog)                    ▼ (Accessing Factory Dashboards)
┌───────────────────────────────────────┐      ┌───────────────────────────────────────┐
│ Browse Products & Brochure            │      │ Unauthenticated / Guest?              │
│ (View-Only Mode)                      │      │ ──► REDIRECT TO LOGIN WALL            │
└───────────────────────────────────────┘      │     (Mandatory ID & Password)         │
          │                                    └───────────────────────────────────────┘
          ▼ (Attempting to Order / Checkout)                     │
┌───────────────────────────────────────┐                        ▼
│ Customer Authenticated?               │      ┌───────────────────────────────────────┐
│ ├── No  ──► Auth Modal Login Wall     │      │ Valid Active Session Token?           │
│ └── Yes ──► Check Assigned Rep Status │      │ ├── Active   ──► Grant Dashboard Access
│             │                         │      │ └── Inactive ──► 403 Forbidden        │
│             ├── Active Rep: Order OK  │      │                  Silent Logout        │
│             └── Inactive Rep:         │      │                  Block Data Access    │
│                 LOCK ORDER SECTION    │      └───────────────────────────────────────┘
│                 Show Inactive Rep     │
│                 Contact Banner        │
└───────────────────────────────────────┘
```

### Visual Identity & Theme
- **Factory Login Wall**: High-contrast slate-950 backdrop with amber accent highlights, shield iconography (`ShieldCheck`, `Lock`), and clear input validation.
- **Ordering Paused Notice (Inactive Rep)**: Amber-rose warning banner and modal in the cart and order submission views:
  - *Title*: "⚠️ Ordering Temporarily Paused"
  - *Message*: "Your shop is linked to Sales Representative [Name], whose account is currently inactive. You can continue browsing products, but order placement is temporarily held. Please contact your sales representative or admin to reactivate your ordering account."
  - *Direct WhatsApp & Phone CTA*: Quick button to contact factory admin for instant reassignment.
- **Disabled State**: Cart checkout and custom order submit buttons visually disabled with clear lock icon and tooltip.

---

## 3. Key Product Decisions & Trade-Offs

### Decision 1: Client + Server Dual-Layer Guard vs. Client-Only Guard
- **Chosen Approach**: Enforce security on both client routes and server Express middleware.
- **Why**: Client-only checks can be bypassed by inspecting network requests or localStorage. Server middleware guarantees no raw data, orders, or factory timelines can be downloaded without active authentication.

### Decision 2: Cascading Inactive Rep Check on Customers
- **Chosen Approach**: When a sales representative is deactivated, their assigned customers can continue browsing products and specifications, but cannot place new orders or submit inquiries until reassigned or reactivated.
- **Why**: Prevents orphaned orders that have no active territory representative to fulfill, commission, or service on WhatsApp.

### Decision 3: Silent Logout vs. Blocking Error Screen
- **Chosen Approach**: Immediate silent logout on the client (clearing tokens and storage) and redirecting to the login screen with an "Invalid ID or password / session expired" message.
- **Why**: Matches the user's exact specification and prevents deactivated users from holding sensitive cached views in browser memory.

---

## 4. Technical Architecture & Implementation Strategy

### Component & System Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                        SERVER FIREWALL LAYER                           │
│  ├── Security Headers: HSTS, X-Content-Type-Options, Frameguard        │
│  ├── Rate Limiter: Anti-brute-force on /api/auth/* (max 10 / min)       │
│  └── Active Account Middleware: Verifies member/rep status !== inactive│
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        API ROUTE AUTHORIZATION                         │
│  ├── /api/orders & /api/order-requests: Checks customer.status ===     │
│  │   'active' AND assignedRep.status === 'active'                      │
│  ├── /api/factory/*, /api/rep/*, /api/accounting/*, /api/store-keeper/*:│
│  │   Rejects inactive member tokens with 403 Forbidden                 │
│  └── /api/auth/validate-session: Heartbeat returning account status    │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        CLIENT APPLICATION LAYER                        │
│  ├── CustomerAuthContext.tsx:                                          │
│  │   - Periodic 15s session integrity heartbeat                        │
│  │   - Fetch interceptor catching 403/inactive -> silentLogout()       │
│  ├── Route Guards (App.tsx):                                           │
│  │   - Mandatory login wall for #admin, #rep-dashboard, #factory-*, etc│
│  │   - Customer order lock if assignedRep.status === 'inactive'        │
│  ├── CartDrawer / Order Checkout / CustomOrderModal:                   │
│  │   - Displays "Ordering Paused: Rep Inactive" banner                 │
│  │   - Disables submit buttons                                         │
│  └── MemberManagementTab & CrmManagementTab:                           │
│      - Instant deactivation toggle triggering immediate server revoke │
└────────────────────────────────────────────────────────────────────────┘
```

### Planned File Modifications
1. `server.ts` & `server/crmServer.ts`:
   - Add security headers middleware (HSTS, X-Content-Type-Options, X-Frame-Options).
   - Add rate-limiting protection for login routes (`/api/auth/*`).
   - Enhance auth check middleware to verify `status !== 'inactive'` on all protected endpoints.
   - On order submission (`/api/orders`), verify both customer status and assigned representative status are active.
   - On login attempt with inactive account, return 401 with `"Invalid ID or password"`.
2. `src/context/CustomerAuthContext.tsx`:
   - Add automated 15-second heartbeat to `/api/auth/validate-session`.
   - If session validation returns invalid or deactivated, trigger `silentLogout()` immediately and redirect to login.
   - Provide helper flag `isOrderingBlockedDueToRep: boolean` when customer's assigned rep is inactive.
3. `src/App.tsx`:
   - Enforce mandatory ID & password login gate for all factory views (`admin-panel`, `rep-dashboard`, `accounting-dashboard`, `factory-manager`, `store-keeper`, `production-manager`, `order-detail`).
4. `src/components/CartDrawer.tsx`, `src/components/CustomOrderFloatingModal.tsx`, `src/pages/CustomerDashboardPage.tsx`:
   - Check `isOrderingBlockedDueToRep`.
   - Render the "Ordering Paused: Inactive Representative" banner and disable order checkout/submission buttons.
