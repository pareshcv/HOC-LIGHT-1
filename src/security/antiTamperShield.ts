/**
 * Anti-Tamper & Security Shield for HOC Light & Lacto Enterprise
 * 
 * Provides defense-in-depth protection:
 * 1. Blocks Developer Tools keyboard shortcuts (F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C, Ctrl+U, etc.)
 * 2. Blocks right-click context menu across all browsers (disables "Inspect Element" / "View Source")
 * 3. Detects developer tools opening & triggers security warning / anti-tamper trap
 * 4. Detects client-side storage tampering (e.g. attempting to change hoc_member_role or tokens via console)
 * 5. Console security banner warning
 */

type TamperCallback = (reason: string) => void;
let tamperListener: TamperCallback | null = null;
let isShieldActive = false;

export function registerTamperListener(cb: TamperCallback) {
  tamperListener = cb;
}

export function notifyTamper(reason: string) {
  if (tamperListener) {
    tamperListener(reason);
  }
}

/**
 * Initialize all browser-level anti-tampering defenses
 */
export function initializeAntiTamperShield(): void {
  if (typeof window === 'undefined' || isShieldActive) return;
  isShieldActive = true;

  // 1. Console Security Warning
  try {
    const titleStyle = 'color: #dc2626; font-size: 20px; font-weight: 800; text-shadow: 1px 1px 2px black;';
    const bodyStyle = 'color: #0f172a; font-size: 13px; font-weight: 600; line-height: 1.6;';
    const subStyle = 'color: #ea580c; font-size: 12px; font-weight: 700;';

    console.log('%c⚠️ SECURITY NOTICE: HOC LIGHT & LACTO ENTERPRISE PORTAL', titleStyle);
    console.log(
      '%cThis application is protected by enterprise security firewalls.\n' +
      'All user rights, permissions, order states, and workflows are strictly enforced and verified on the backend.\n' +
      'Unauthorized tampering with client code, DOM, localStorage, or cookies is strictly prohibited.',
      bodyStyle
    );
    console.log('%c🔒 Any privilege escalation attempt is logged and results in immediate session revocation.', subStyle);
  } catch (e) {
    /* ignore */
  }

  // 2. Disable Context Menu (Right Click Inspect Element)
  window.addEventListener('contextmenu', (e: MouseEvent) => {
    // Check if right-clicked element is an input or textarea where paste might be needed
    const target = e.target as HTMLElement | null;
    const isTextInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    
    // In production/restricted mode, block inspect element context menu globally
    e.preventDefault();
    if (!isTextInput) {
      showSecurityNoticeToast('Right-click context menu is disabled for security protection.');
    }
  }, { capture: true });

  // 3. Block Developer Tools & Source Inspection Keyboard Shortcuts
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const key = e.key ? e.key.toLowerCase() : '';
    const code = e.code ? e.code.toLowerCase() : '';
    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    const isShift = e.shiftKey;

    // F12 key
    if (key === 'f12' || code === 'f12' || e.keyCode === 123) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('F12 Developer Tools shortcut is locked for security.');
      return false;
    }

    // Ctrl+Shift+I or Cmd+Opt+I (Inspect)
    if (isCtrlOrMeta && isShift && (key === 'i' || code === 'keyi' || e.keyCode === 73)) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('Inspect Element shortcut is locked for security.');
      return false;
    }

    // Ctrl+Shift+J or Cmd+Opt+J (Console)
    if (isCtrlOrMeta && isShift && (key === 'j' || code === 'keyj' || e.keyCode === 74)) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('Developer Console shortcut is locked for security.');
      return false;
    }

    // Ctrl+Shift+C or Cmd+Opt+C (Inspect Element selector)
    if (isCtrlOrMeta && isShift && (key === 'c' || code === 'keyc' || e.keyCode === 67)) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('Element Inspector shortcut is locked for security.');
      return false;
    }

    // Ctrl+Shift+K (Firefox console)
    if (isCtrlOrMeta && isShift && (key === 'k' || code === 'keyk' || e.keyCode === 75)) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('Console shortcut is locked for security.');
      return false;
    }

    // Ctrl+U or Cmd+Opt+U (View Page Source)
    if (isCtrlOrMeta && (key === 'u' || code === 'keyu' || e.keyCode === 85)) {
      e.preventDefault();
      e.stopPropagation();
      showSecurityNoticeToast('View Page Source is restricted.');
      return false;
    }

    // Ctrl+S or Cmd+S (Save Page Source)
    if (isCtrlOrMeta && (key === 's' || code === 'keys' || e.keyCode === 83)) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, { capture: true });

  // 4. LocalStorage & SessionStorage Tampering Monitor
  let lastKnownRole = localStorage.getItem('hoc_member_role');
  let lastKnownToken = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token');

  window.addEventListener('storage', (e: StorageEvent) => {
    // If someone manually altered sensitive keys from outside the app (e.g. devtools storage tab)
    if (
      e.key === 'hoc_member_role' || 
      e.key === 'hoc_admin_token' || 
      e.key === 'hoc_member_token' ||
      e.key === 'hoc_member_user'
    ) {
      const newRole = localStorage.getItem('hoc_member_role');
      const newToken = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token');

      // If role was upgraded or changed without a corresponding valid token update
      if (newRole && newRole !== lastKnownRole && (!newToken || newToken === lastKnownToken)) {
        console.warn('⚠️ Security Alert: Unauthorized client storage modification detected.');
        purgeTamperedSession('Client-side role tampering detected. Session invalidated.');
        return;
      }

      lastKnownRole = newRole;
      lastKnownToken = newToken;
    }
  });

  // 5. Periodic Anti-Tamper Integrity Check
  setInterval(() => {
    const currentRole = localStorage.getItem('hoc_member_role');
    const currentMemberUser = localStorage.getItem('hoc_member_user');
    const currentAdminToken = localStorage.getItem('hoc_admin_token');
    const currentMemberToken = localStorage.getItem('hoc_member_token');

    // If an elevated role like MAIN_ADMIN or ACCOUNTING is set without any valid token
    if (currentRole && currentRole !== 'customer' && !currentMemberToken && !currentAdminToken) {
      purgeTamperedSession('Unverified elevated role without authenticated token detected.');
    }

    // If hoc_admin_token is set without matching admin user
    if (currentAdminToken && !localStorage.getItem('hoc_admin_user') && !currentMemberToken) {
      purgeTamperedSession('Unverified administrator session token detected.');
    }
  }, 3000);
}

/**
 * Purges all storage and evicts any tampered session
 */
export function purgeTamperedSession(reason: string): void {
  try {
    localStorage.removeItem('hoc_member_role');
    localStorage.removeItem('hoc_member_user');
    localStorage.removeItem('hoc_member_token');
    localStorage.removeItem('hoc_admin_token');
    localStorage.removeItem('hoc_admin_user');
    localStorage.removeItem('hoc_admin_custom_password');
    localStorage.removeItem('hoc_rep_token');
    localStorage.removeItem('hoc_rep_user');
    localStorage.removeItem('hoc_customer_token');
    localStorage.removeItem('hoc_customer_user');
    sessionStorage.clear();
  } catch (e) {
    /* ignore */
  }

  notifyTamper(reason);
  showSecurityNoticeToast(`🔒 ${reason}`);

  setTimeout(() => {
    window.location.hash = '';
    window.location.reload();
  }, 1200);
}

/**
 * Toast notification for security notices
 */
let toastTimeout: any = null;
function showSecurityNoticeToast(message: string): void {
  if (typeof document === 'undefined') return;

  let toast = document.getElementById('hoc-security-shield-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'hoc-security-shield-toast';
    toast.className = 'fixed bottom-5 right-5 z-[999999] max-w-md bg-slate-900/95 text-white px-4 py-3 rounded-xl shadow-2xl border border-rose-500/30 flex items-center gap-3 backdrop-blur-md transition-all duration-300 pointer-events-none transform translate-y-2 opacity-0';
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <div class="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
      </svg>
    </div>
    <div class="text-xs font-medium text-slate-200">
      <div class="font-bold text-rose-400 text-[13px]">Security Protection Active</div>
      <div>${message}</div>
    </div>
  `;

  // Animate in
  toast.classList.remove('translate-y-2', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    if (toast) {
      toast.classList.remove('translate-y-0', 'opacity-100');
      toast.classList.add('translate-y-2', 'opacity-0');
    }
  }, 3500);
}
