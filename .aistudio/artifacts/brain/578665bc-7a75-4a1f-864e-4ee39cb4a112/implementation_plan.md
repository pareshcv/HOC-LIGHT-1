# Dual-Device Binding & Security Session Monitor

Enforces strict single-device-per-category concurrency (maximum 1 Mobile + 1 Desktop simultaneously per Customer or Staff account) and provides a centralized Admin Security Console to monitor active devices, track blocked unauthorized login attempts with IP and location details, and remotely unlink/reset devices.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following user preferences were confirmed during Phase 1:
> - **Login Conflict Policy**: When a login is attempted on an already-active device type (e.g. a 2nd mobile), the system **strictly blocks** the new login with an error alert (`Active session already exists on another mobile/desktop device. Please log out first from that device or contact Administrator`).
> - **Device Unlink & Reset Authority**: Strictly restricted to **Main Admin only** via the new Admin Device Security & Session Monitor console.

- **Confirmed Decision 1**: Simultaneous logins are capped at **exactly 1 Mobile device AND 1 Desktop device** per account. Multiple mobile devices or multiple desktop devices for the same user ID are strictly prohibited.
- **Confirmed Decision 2**: Any blocked attempt (or unauthorized device access) is captured as a Security Incident with Device ID, Device Model/OS, IP Address, and Location, and surfaced directly in the Admin Panel.

---

## 1. Overview & Core Concept

- **What It Does**: 
  - Every Customer (retailer, dealer) and Staff Member (Factory Manager, Store Keeper, Production Team, Accounting, Sales Rep) can log into their account from at most **one mobile device** and **one desktop computer** at any given time.
  - If a user shares their credentials with friends, relatives, or unauthorized third parties, subsequent logins on a second mobile phone or second desktop computer are immediately rejected with an explicit security notice.
  - A real-time audit log of all blocked multi-device attempts, complete with device fingerprint, browser/OS details, IP address, and location, is displayed in a dedicated **Device Security & Session Monitor** console in the Admin panel.
  - The Main Admin can inspect all active sessions across the enterprise and unlink/revoke device bindings whenever a client or employee replaces their phone or workstation.

- **Target Audience**: 
  - **Main Admin**: Full visibility over all active company devices, fraud attempts, and remote unbinding control.
  - **Customers & Operational Staff**: Legitimate access on their shop workstation and personal mobile, while protecting company pricing, trade secrets, and order timelines against credential sharing.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Compliant Dual-Device Login**:
   - User logs in from Shop PC (Desktop) $\rightarrow$ Desktop session registered successfully.
   - Same user logs in from Android/iOS phone (Mobile) $\rightarrow$ Mobile session registered successfully.
   - Both devices work smoothly concurrently (1 Desktop + 1 Mobile).

2. **Blocked Extra-Device Attempt (Security Trigger)**:
   - User gives credentials to a relative or colleague on another mobile phone.
   - 2nd phone attempts login $\rightarrow$ System detects an existing active Mobile session with a different device fingerprint.
   - System immediately blocks the login and displays a high-visibility modal toast:
     > *"🔒 Active Session Detected: This account is already active on another mobile device. As per security policy, only 1 mobile and 1 desktop are permitted. Please log out from your first device or contact Administrator."*
   - Server registers a **Security Alert** event with offending Device ID, Browser/OS, IP, and Location.

3. **Admin Device Security & Session Monitor**:
   - Admin opens Admin Panel $\rightarrow$ Clicks new sidebar tab: **"Device Security & Monitor"**.
   - **Active Devices Matrix**: Tabular view of all logged-in devices across Customers and Staff with device icons (`Smartphone` vs `Monitor`), IP, location, and an **"Unlink Device"** button.
   - **Unauthorized Access & Incident Alerts**: Real-time flagged list of blocked login attempts showing who tried to log in, from what device, at what IP/location, and when.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Device Classification & Fingerprinting**
  - *Chosen Approach*: Multi-attribute client fingerprint combining persistent device identifier (`localStorage` + Secure Cookie) with user-agent client hints (`Mobile`, `Tablet`, `Windows`, `Mac`, `Linux`, `Android`, `iOS`) and screen viewport geometry.
  - *Why*: Reliable differentiation between Desktop and Mobile without intrusive permissions, resilient to browser refreshes.

- **Decision 2: Strict Blocking vs. Automatic Disconnect**
  - *Chosen Approach*: Strict blocking of the new device attempt (as confirmed by user).
  - *Why*: Prevents session hijacking and stops authorized users at the shop counter from having their active session abruptly disconnected if someone else enters their credentials elsewhere.

- **Decision 3: Server Authoritative Session Store**
  - *Chosen Approach*: Persist bound device sessions in `data/active_sessions.json` and security violation incident logs in `data/device_violations.json`.
  - *Why*: State survives server restarts and dev server reloads without losing active bindings or security logs.

---

## 4. Technical Architecture & Data Strategy

### System Architecture Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                          CLIENT APPLICATION                            │
│                                                                        │
│  [Device Fingerprinter]                                                │
│  ├── Detects: Mobile vs Desktop                                        │
│  ├── Collects: Device ID, Browser, OS, Screen, Timezone                │
│  └── Attaches to Auth Headers: (X-Device-Id, X-Device-Type)            │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ Login Request with Device Context
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                          SERVER GATEWAY                                │
│                                                                        │
│  [Device Concurrency Validator]                                        │
│  ├── Checks active sessions for User ID                                │
│  ├── Evaluates: count(active mobile) <= 1 && count(active desktop) <= 1│
│  ├── If Device ID matches existing session -> Refresh Token (OK)       │
│  ├── If Device Type slot is empty -> Register Device Session (OK)      │
│  └── If Device Type slot is occupied by different device:              │
│       ├── REJECT LOGIN (HTTP 409 Conflict)                             │
│       └── Log Incident to [data/device_violations.json]                │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                    ADMIN SECURITY CONSOLE                              │
│                                                                        │
│  [Device Security & Session Monitor Tab]                               │
│  ├── View: All Active Sessions (Mobile & Desktop)                      │
│  ├── View: Flagged Multi-Device Violation Incidents with IP & Location │
│  └── Action: Revoke / Unlink Device Session                            │
└────────────────────────────────────────────────────────────────────────┘
```

### Data Schema Extensions

#### Session Record (`AuthSession`):
```typescript
interface AuthSession {
  token: string;
  userId: string;
  role: MemberRole | 'customer' | 'admin';
  name: string;
  identifier: string;
  createdAt: number;
  lastActive: number;
  deviceId: string;
  deviceType: 'mobile' | 'desktop';
  deviceInfo: {
    browser: string;
    os: string;
    screen: string;
    userAgent: string;
  };
  clientIp: string;
  location?: string;
}
```

#### Security Incident Log (`DeviceViolationRecord`):
```typescript
interface DeviceViolationRecord {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  attemptedAt: string;
  attemptedDeviceType: 'mobile' | 'desktop';
  attemptedDeviceId: string;
  attemptedDeviceInfo: {
    browser: string;
    os: string;
    screen: string;
  };
  clientIp: string;
  location: string;
  reason: 'CONCURRENT_MOBILE_ATTEMPT' | 'CONCURRENT_DESKTOP_ATTEMPT' | 'BLOCKED_CREDENTIAL_SHARING';
}
```

---

## 5. Verification Plan

1. **Desktop + Mobile Concurrency Test**:
   - Log in on Desktop Chrome $\rightarrow$ Verify Desktop session created.
   - Log in on Mobile Safari / Chrome $\rightarrow$ Verify Mobile session created.
   - Verify both devices can browse, search orders, and interact simultaneously.
2. **2nd Mobile Block Test**:
   - Attempt login on a 2nd mobile device with the same credentials $\rightarrow$ Verify HTTP 409 rejection and error toast.
3. **2nd Desktop Block Test**:
   - Attempt login on a 2nd desktop browser with different device fingerprint $\rightarrow$ Verify HTTP 409 rejection.
4. **Admin Console Test**:
   - Verify the blocked attempt appears in Admin "Device Security & Session Monitor" with device details, IP, and location.
   - Use "Unlink Device" to release the active mobile slot $\rightarrow$ Verify 2nd mobile can now log in.
5. **Lint & Compilation**:
   - Run `compile_applet` and `lint_applet` to verify zero errors.
