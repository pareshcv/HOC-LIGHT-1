import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Customer, SalesRepresentative, AdminUser, MemberRole, MemberUser } from '../types';
import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';
import { getLoginFailureMessage, INVALID_LOGIN_MESSAGE } from '../utils/authMessages';

interface RegisterData {
  fullName: string;
  shopName: string;
  mobile: string;
  email: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  gstNumber?: string;
  businessType?: string;
  username: string;
  password: string;
  confirmPassword: string;
  referenceId: string;
}

interface CustomerAuthContextType {
  // Current user info
  currentUser: Customer | null;
  salesRepUser: SalesRepresentative | null;
  currentRep: SalesRepresentative | null;
  memberUser: MemberUser | null;
  memberRole: MemberRole | null;
  currentRole: 'customer' | 'sales_rep' | 'admin' | MemberRole | null;
  role: 'customer' | 'sales_rep' | 'admin' | MemberRole | null;
  isAuthenticated: boolean;
  isCustomerAuthenticated: boolean;
  isRepAuthenticated: boolean;
  isMemberAuthenticated: boolean;
  assignedRep: SalesRepresentative | null;
  loading: boolean;
  isLoading: boolean;

  // Modals & Navigation triggers
  isAuthModalOpen: boolean;
  authModalInitialTab: 'login' | 'register' | 'rep_login' | 'admin_login' | 'member_login';
  openAuthModal: (tab?: 'login' | 'register' | 'rep_login' | 'admin_login' | 'member_login') => void;
  closeAuthModal: () => void;

  // Actions
  validateReferenceId: (refId: string) => Promise<{ valid: boolean; rep?: Partial<SalesRepresentative>; error?: string }>;
  registerCustomer: (data: RegisterData) => Promise<{ success: boolean; customerId?: string; mobile?: string; whatsappUrl?: string; error?: string }>;
  verifyCustomerAccount: (identifier: string, otp: string) => Promise<{ success: boolean; customer?: Customer; error?: string }>;
  loginCustomer: (identifier: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; customer?: Customer; needsVerification?: boolean; mobile?: string; silentBlocked?: boolean; error?: string }>;
  loginSalesRep: (identifier: string, password: string) => Promise<{ success: boolean; rep?: SalesRepresentative; silentBlocked?: boolean; error?: string }>;
  loginMember: (identifier: string, password: string) => Promise<{ success: boolean; role?: MemberRole | 'CUSTOMER'; member?: MemberUser; customer?: Customer; silentBlocked?: boolean; error?: string }>;
  loginUnified: (identifier: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; role?: string; member?: any; customer?: any; rep?: any; silentBlocked?: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Password / Username Recovery
  requestCustomerForgotOtp: (identifier: string) => Promise<{ success: boolean; maskedMobile?: string; whatsappUrl?: string; error?: string }>;
  resetCustomerPassword: (identifier: string, otp: string, newPass: string) => Promise<{ success: boolean; error?: string }>;
  requestCustomerUsernameOtp: (identifier: string) => Promise<{ success: boolean; maskedMobile?: string; whatsappUrl?: string; error?: string }>;
  verifyCustomerUsernameRecovery: (identifier: string, otp: string) => Promise<{ success: boolean; username?: string; fullName?: string; shopName?: string; error?: string }>;

  // Profile update
  updateCustomerProfile: (updates: Partial<Customer>) => Promise<{ success: boolean; customer?: Customer; error?: string }>;
  refreshAuth: () => Promise<void>;
  validateCurrentSession: () => Promise<boolean>;
  silentLogout: () => void;
  isRepInactive: boolean;
  isOrderingBlockedDueToRep: boolean;
}

const CustomerAuthContext = createContext<CustomerAuthContextType | undefined>(undefined);

export const CustomerAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<Customer | null>(() => {
    try {
      const saved = safeLocalStorage.getItem('hoc_customer_user') || safeSessionStorage.getItem('hoc_customer_user');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('CustomerAuthContext currentUser init error:', e);
    }
    return null;
  });

  const [salesRepUser, setSalesRepUser] = useState<SalesRepresentative | null>(() => {
    try {
      const saved = safeLocalStorage.getItem('hoc_rep_user') || safeSessionStorage.getItem('hoc_rep_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.id === 'string' && parsed.id.startsWith('member-rep-')) {
          parsed.id = parsed.id.replace('member-', '');
        }
        return parsed;
      }
    } catch (e) {
      console.warn('CustomerAuthContext salesRepUser init error:', e);
    }
    return null;
  });

  const [assignedRep, setAssignedRep] = useState<SalesRepresentative | null>(() => {
    try {
      const saved = safeLocalStorage.getItem('hoc_customer_rep') || safeSessionStorage.getItem('hoc_customer_rep');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('CustomerAuthContext assignedRep init error:', e);
    }
    return null;
  });

  const [memberUser, setMemberUser] = useState<MemberUser | null>(() => {
    try {
      const saved = safeLocalStorage.getItem('hoc_member_user') || safeSessionStorage.getItem('hoc_member_user');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('CustomerAuthContext memberUser init error:', e);
    }
    return null;
  });

  const [memberRole, setMemberRole] = useState<MemberRole | null>(() => {
    try {
      const saved = safeLocalStorage.getItem('hoc_member_role') as MemberRole;
      if (saved) return saved;
      const savedUser = safeLocalStorage.getItem('hoc_member_user');
      if (savedUser) {
        const u = JSON.parse(savedUser);
        if (u?.role) return u.role as MemberRole;
      }
    } catch (e) {
      console.warn('CustomerAuthContext memberRole init error:', e);
    }
    return null;
  });

  const effectiveMemberRole: MemberRole | null = memberRole || (memberUser?.role as MemberRole) || null;

  const [isRepInactive, setIsRepInactive] = useState<boolean>(() => assignedRep?.status === 'inactive');
  const isOrderingBlockedDueToRep = Boolean(currentUser && (isRepInactive || assignedRep?.status === 'inactive'));

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'login' | 'register' | 'rep_login' | 'admin_login' | 'member_login'>('login');
  const [sessionReconnecting, setSessionReconnecting] = useState(false);

  const invalidLogoutStarted = React.useRef(false);
  const [loading, setLoading] = useState(false);

  // Check admin token if any
  const adminToken = safeLocalStorage.getItem('hoc_admin_token');

  const currentRole: 'customer' | 'sales_rep' | 'admin' | MemberRole | null = 
    effectiveMemberRole ? effectiveMemberRole :
    currentUser ? 'customer' :
    salesRepUser ? 'sales_rep' :
    adminToken ? 'admin' : null;

  const isAuthenticated = Boolean(currentUser || salesRepUser || adminToken || (memberUser && effectiveMemberRole));
  const isMemberAuthenticated = Boolean(memberUser && effectiveMemberRole);

  const openAuthModal = (tab: 'login' | 'register' | 'rep_login' | 'admin_login' | 'member_login' = 'login') => {
    setAuthModalInitialTab(tab);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  // Live validate Reference ID
  const validateReferenceId = async (refId: string) => {
    try {
      const clean = refId.replace(/[^0-9]/g, '').slice(-10);
      if (clean.length < 10) {
        return { valid: false, error: 'Please enter a 10-digit mobile number' };
      }
      const res = await fetch(`/api/sales-reps/validate-ref/${clean}`);
      const data = await res.json();
      if (!res.ok || !data.valid) {
        return { valid: false, error: data.error || 'Invalid Reference ID' };
      }
      return { valid: true, rep: data.rep };
    } catch (err: any) {
      return { valid: false, error: 'Network error validating Reference ID' };
    }
  };

  // Register Customer
  const registerCustomer = async (data: RegisterData) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const resData = await res.json();
      setLoading(false);
      if (!res.ok) {
        return { success: false, error: resData.error || 'Registration failed' };
      }
      return {
        success: true,
        customerId: resData.customerId,
        mobile: resData.mobile,
        whatsappUrl: resData.whatsappUrl
      };
    } catch (err: any) {
      setLoading(false);
      return { success: false, error: 'Network error during registration' };
    }
  };

  // Verify OTP and Activate Account
  const verifyCustomerAccount = async (identifier: string, otp: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/verify-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, otp })
      });
      const resData = await res.json();
      setLoading(false);
      if (!res.ok) {
        return { success: false, error: resData.error || 'Verification failed' };
      }

      const cust = resData.customer;
      setCurrentUser(cust);
      localStorage.setItem('hoc_customer_token', resData.token);
      localStorage.setItem('hoc_customer_user', JSON.stringify(cust));

      // Fetch assigned sales rep details
      if (cust.assignedSalesRepId) {
        try {
          const repsRes = await fetch('/api/sales-reps?all=true');
          if (repsRes.ok) {
            const allReps = await repsRes.json();
            const rep = allReps.find((r: any) => r.id === cust.assignedSalesRepId);
            if (rep) {
              setAssignedRep(rep);
              localStorage.setItem('hoc_customer_rep', JSON.stringify(rep));
            }
          }
        } catch (e) { /* ignore */ }
      }

      setIsAuthModalOpen(false);
      window.location.hash = '';
      return { success: true, customer: cust };
    } catch (err: any) {
      setLoading(false);
      return { success: false, error: 'Network error during OTP verification' };
    }
  };

  // Customer Login
  const loginCustomer = async (identifier: string, password: string, rememberMe = true) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      if (res.status === 204) {
        setLoading(false);
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }
      const resData = await res.json();
      setLoading(false);

      if (!res.ok) {
        if (resData.needsVerification) {
          return {
            success: false,
            needsVerification: true,
            mobile: resData.mobile,
            error: resData.error
          };
        }
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }

      const cust = resData.customer;
      const rep = resData.assignedRep;

      // Clean slate to prevent stale state overlap across roles
      localStorage.removeItem('hoc_rep_token');
      localStorage.removeItem('hoc_rep_user');
      localStorage.removeItem('hoc_admin_token');
      localStorage.removeItem('hoc_admin_user');
      localStorage.removeItem('hoc_member_token');
      localStorage.removeItem('hoc_member_user');
      localStorage.removeItem('hoc_member_role');
      sessionStorage.removeItem('hoc_rep_token');
      sessionStorage.removeItem('hoc_rep_user');

      setCurrentUser(cust);
      if (rep) setAssignedRep(rep);

      // Always persist in localStorage so customer session persists across browser reloads until explicit logout
      localStorage.setItem('hoc_customer_token', resData.token);
      localStorage.setItem('hoc_customer_user', JSON.stringify(cust));
      if (rep) localStorage.setItem('hoc_customer_rep', JSON.stringify(rep));
      sessionStorage.setItem('hoc_customer_token', resData.token);
      sessionStorage.setItem('hoc_customer_user', JSON.stringify(cust));
      if (rep) sessionStorage.setItem('hoc_customer_rep', JSON.stringify(rep));

      setIsAuthModalOpen(false);
      window.location.hash = '';
      return { success: true, customer: cust };
    } catch (err: any) {
      setLoading(false);
      return { success: false, error: INVALID_LOGIN_MESSAGE };
    }
  };

  // Sales Representative Login
  const loginSalesRep = async (identifier: string, password: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/rep/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      if (res.status === 204) {
        setLoading(false);
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }
      const resData = await res.json();
      setLoading(false);

      if (!res.ok) {
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }

      const rep = resData.rep;

      // Clean slate to prevent stale state overlap across roles
      localStorage.removeItem('hoc_customer_token');
      localStorage.removeItem('hoc_customer_user');
      localStorage.removeItem('hoc_customer_rep');
      localStorage.removeItem('hoc_admin_token');
      localStorage.removeItem('hoc_admin_user');
      localStorage.removeItem('hoc_member_token');
      localStorage.removeItem('hoc_member_user');
      localStorage.removeItem('hoc_member_role');
      sessionStorage.removeItem('hoc_customer_token');
      sessionStorage.removeItem('hoc_customer_user');
      sessionStorage.removeItem('hoc_customer_rep');

      setSalesRepUser(rep);
      localStorage.setItem('hoc_rep_token', resData.token);
      localStorage.setItem('hoc_rep_user', JSON.stringify(rep));

      setIsAuthModalOpen(false);
      window.location.hash = '#rep-dashboard';
      return { success: true, rep };
    } catch (err: any) {
      setLoading(false);
      return { success: false, error: INVALID_LOGIN_MESSAGE };
    }
  };

  // Unified Member Login (Auto detects role across MAIN_ADMIN, SALES_REPRESENTATIVE, FACTORY_MANAGER, etc.)
  const loginMember = async (identifier: string, password: string) => {
    // AuthPortal owns submit loading; global loading would unmount it and lose the error dialog.
    try {
      const res = await fetch('/api/auth/member-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      if (res.status === 204) {
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }
      const resData = await res.json();

      if (!res.ok || !resData.success) {
        return { success: false, error: getLoginFailureMessage(res.status, resData) };
      }

      const { role: mRole, member, token, rep } = resData;

      // Clean slate across all roles to prevent cross-contamination
      setCurrentUser(null);
      setSalesRepUser(null);
      setAssignedRep(null);
      setMemberUser(null);
      setMemberRole(null);
      setIsRepInactive(false);

      localStorage.removeItem('hoc_customer_token');
      localStorage.removeItem('hoc_customer_user');
      localStorage.removeItem('hoc_customer_rep');
      localStorage.removeItem('hoc_rep_token');
      localStorage.removeItem('hoc_rep_user');
      localStorage.removeItem('hoc_admin_token');
      localStorage.removeItem('hoc_admin_user');
      localStorage.removeItem('hoc_member_token');
      localStorage.removeItem('hoc_member_user');
      localStorage.removeItem('hoc_member_role');
      sessionStorage.clear();

      // Role-specific sync
      if (mRole === 'CUSTOMER' || resData.customer) {
        const cust = resData.customer || member;
        const rep = resData.assignedRep;
        setCurrentUser(cust);
        if (rep) setAssignedRep(rep);
        setMemberRole(null);
        localStorage.setItem('hoc_customer_token', token);
        localStorage.setItem('hoc_customer_user', JSON.stringify(cust));
        if (rep) localStorage.setItem('hoc_customer_rep', JSON.stringify(rep));
        localStorage.setItem('hoc_member_role', 'customer');
        window.location.hash = '';
      } else if (mRole === 'MAIN_ADMIN') {
        setMemberUser(member);
        setMemberRole('MAIN_ADMIN');
        localStorage.setItem('hoc_admin_token', token);
        localStorage.setItem('hoc_admin_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'MAIN_ADMIN');
        window.location.hash = '#admin';
      } else if (mRole === 'SALES_REPRESENTATIVE' || mRole === 'SALES_HEAD') {
        const repData: SalesRepresentative = {
          ...(rep || {}),
          id: rep?.id || member.id,
          employeeId: rep?.employeeId || member.memberId,
          name: rep?.name || member.name,
          mobile: rep?.mobile || member.mobile,
          email: rep?.email || member.email || '',
          city: rep?.city || 'Surat',
          status: rep?.status || 'active',
          canPlaceDirectFactoryOrder: rep?.canPlaceDirectFactoryOrder ?? member.canPlaceDirectFactoryOrder ?? false,
          canPlaceCustomOrder: rep?.canPlaceCustomOrder ?? member.canPlaceCustomOrder ?? true
        };
        setSalesRepUser(repData);
        setMemberUser(member);
        setMemberRole(mRole);
        localStorage.setItem('hoc_rep_token', token);
        localStorage.setItem('hoc_rep_user', JSON.stringify(repData));
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', mRole);
        window.location.hash = mRole === 'SALES_HEAD' ? '#sales-head-dashboard' : '#rep-dashboard';
      } else if (mRole === 'FACTORY_MANAGER') {
        setMemberUser(member);
        setMemberRole('FACTORY_MANAGER');
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'FACTORY_MANAGER');
        window.location.hash = '#factory-manager';
      } else if (mRole === 'STORE_KEEPER_WAREHOUSE') {
        setMemberUser(member);
        setMemberRole('STORE_KEEPER_WAREHOUSE');
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'STORE_KEEPER_WAREHOUSE');
        window.location.hash = '#store-keeper';
      } else if (mRole === 'PRODUCTION_TEAM') {
        setMemberUser(member);
        setMemberRole('PRODUCTION_TEAM');
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'PRODUCTION_TEAM');
        window.location.hash = '#production-manager';
      } else if (mRole === 'ACCOUNTING') {
        setMemberUser(member);
        setMemberRole('ACCOUNTING');
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'ACCOUNTING');
        window.location.hash = '#accounting-dashboard';
      } else if (mRole === 'PCB_JOB_WORK_PARTY') {
        setMemberUser(member);
        setMemberRole('PCB_JOB_WORK_PARTY');
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', 'PCB_JOB_WORK_PARTY');
        window.location.hash = '#mounting-pcb-party-dashboard';
      } else {
        setMemberUser(member);
        setMemberRole(mRole);
        localStorage.setItem('hoc_member_token', token);
        localStorage.setItem('hoc_member_user', JSON.stringify(member));
        localStorage.setItem('hoc_member_role', mRole);
      }

      setIsAuthModalOpen(false);
      return { success: true, role: mRole, member, customer: resData.customer };
    } catch (err: any) {
      return { success: false, error: getLoginFailureMessage(0) };
    }
  };

  // Single Universal Login (Auto-routes to the user's specific dashboard based on role)
  const loginUnified = async (identifier: string, password: string, rememberMe = true) => {
    return loginMember(identifier, password);
  };

  // Logout
  const logout = async () => {
    // Revoke durably before removing the only client copy of this bearer token.
    const token = 
      localStorage.getItem('hoc_member_token') ||
      localStorage.getItem('hoc_customer_token') ||
      localStorage.getItem('hoc_rep_token') ||
      localStorage.getItem('hoc_admin_token') ||
      sessionStorage.getItem('hoc_member_token') ||
      sessionStorage.getItem('hoc_rep_token') ||
      sessionStorage.getItem('hoc_customer_token') ||
      sessionStorage.getItem('hoc_admin_token');

    if (token) {
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-auth-token': token },
          body: JSON.stringify({ token })
        });
        if (!response.ok) { setSessionReconnecting(true); return; }
      } catch {
        setSessionReconnecting(true);
        return;
      }
    }

    setCurrentUser(null);
    setSalesRepUser(null);
    setAssignedRep(null);
    setMemberUser(null);
    setMemberRole(null);

    localStorage.removeItem('hoc_customer_token');
    localStorage.removeItem('hoc_customer_user');
    localStorage.removeItem('hoc_customer_rep');
    sessionStorage.removeItem('hoc_customer_token');
    sessionStorage.removeItem('hoc_customer_user');
    sessionStorage.removeItem('hoc_customer_rep');
    sessionStorage.removeItem('hoc_admin_token');
    sessionStorage.removeItem('hoc_admin_user');
    sessionStorage.removeItem('hoc_member_token');
    sessionStorage.removeItem('hoc_member_user');
    sessionStorage.removeItem('hoc_member_role');

    localStorage.removeItem('hoc_rep_token');
    localStorage.removeItem('hoc_rep_user');
    sessionStorage.removeItem('hoc_rep_token');
    sessionStorage.removeItem('hoc_rep_user');

    localStorage.removeItem('hoc_admin_token');
    localStorage.removeItem('hoc_admin_user');

    localStorage.removeItem('hoc_member_token');
    localStorage.removeItem('hoc_member_user');
    localStorage.removeItem('hoc_member_role');

    window.location.hash = '';
    setIsAuthModalOpen(true);
  };

  // Request Customer Forgot Password OTP
  const requestCustomerForgotOtp = async (identifier: string) => {
    try {
      const res = await fetch('/api/auth/customer/forgot-password-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier })
      });
      const resData = await res.json();
      if (!res.ok) return { success: false, error: resData.error || 'Request failed' };
      return {
        success: true,
        maskedMobile: resData.maskedMobile,
        whatsappUrl: resData.whatsappUrl
      };
    } catch (err: any) {
      return { success: false, error: 'Network error requesting OTP' };
    }
  };

  // Reset Customer Password with OTP
  const resetCustomerPassword = async (identifier: string, otp: string, newPass: string) => {
    try {
      const res = await fetch('/api/auth/customer/forgot-password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, otp, newPassword: newPass })
      });
      const resData = await res.json();
      if (!res.ok) return { success: false, error: resData.error || 'Password reset failed' };
      return { success: true };
    } catch (err: any) {
      return { success: false, error: 'Network error resetting password' };
    }
  };

  // Request Customer Forgot Username OTP
  const requestCustomerUsernameOtp = async (identifier: string) => {
    try {
      const res = await fetch('/api/auth/customer/forgot-username-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier })
      });
      const resData = await res.json();
      if (!res.ok) return { success: false, error: resData.error || 'Request failed' };
      return {
        success: true,
        maskedMobile: resData.maskedMobile,
        whatsappUrl: resData.whatsappUrl
      };
    } catch (err: any) {
      return { success: false, error: 'Network error requesting OTP' };
    }
  };

  // Verify Customer Username Recovery OTP
  const verifyCustomerUsernameRecovery = async (identifier: string, otp: string) => {
    try {
      const res = await fetch('/api/auth/customer/forgot-username-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, otp })
      });
      const resData = await res.json();
      if (!res.ok) return { success: false, error: resData.error || 'Verification failed' };
      return {
        success: true,
        username: resData.username,
        fullName: resData.fullName,
        shopName: resData.shopName
      };
    } catch (err: any) {
      return { success: false, error: 'Network error verifying recovery OTP' };
    }
  };

  // Update Customer Profile
  const updateCustomerProfile = async (updates: Partial<Customer>) => {
    if (!currentUser) return { success: false, error: 'Not logged in' };
    try {
      const res = await fetch(`/api/customers/${currentUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const resData = await res.json();
      if (!res.ok) return { success: false, error: resData.error || 'Update failed' };

      const updated = resData.customer;
      setCurrentUser(updated);
      localStorage.setItem('hoc_customer_user', JSON.stringify(updated));
      return { success: true, customer: updated };
    } catch (err: any) {
      return { success: false, error: 'Network error updating profile' };
    }
  };

  const refreshAuth = async () => {
    if (currentUser?.id) {
      try {
        const res = await fetch(`/api/customers?search=${currentUser.mobile}`);
        if (res.ok) {
          const list = await res.json();
          const found = list.find((c: any) => c.id === currentUser.id);
          if (found) {
            setCurrentUser(found);
            localStorage.setItem('hoc_customer_user', JSON.stringify(found));
          }
        }
      } catch (e) { /* ignore */ }
    }
  };

  // Silent Logout (Triggered automatically when an account is deleted/deactivated by admin/sales rep)
  const silentLogout = () => {
    setCurrentUser(null);
    setSalesRepUser(null);
    setAssignedRep(null);
    setMemberUser(null);
    setMemberRole(null);
    setIsRepInactive(false);

    localStorage.removeItem('hoc_customer_token');
    localStorage.removeItem('hoc_customer_user');
    localStorage.removeItem('hoc_customer_rep');
    sessionStorage.removeItem('hoc_customer_token');
    sessionStorage.removeItem('hoc_customer_user');
    sessionStorage.removeItem('hoc_customer_rep');
    sessionStorage.removeItem('hoc_admin_token');
    sessionStorage.removeItem('hoc_admin_user');
    sessionStorage.removeItem('hoc_member_token');
    sessionStorage.removeItem('hoc_member_user');
    sessionStorage.removeItem('hoc_member_role');

    localStorage.removeItem('hoc_rep_token');
    localStorage.removeItem('hoc_rep_user');
    sessionStorage.removeItem('hoc_rep_token');
    sessionStorage.removeItem('hoc_rep_user');

    localStorage.removeItem('hoc_admin_token');
    localStorage.removeItem('hoc_admin_user');

    localStorage.removeItem('hoc_member_token');
    localStorage.removeItem('hoc_member_user');
    localStorage.removeItem('hoc_member_role');
    // Open the login portal after the server confirms revocation.
    window.location.hash = '#auth';
    window.location.reload();
  };

  // Real-time Session Integrity Check
  const validateCurrentSession = async (): Promise<boolean> => {
    const hasAnyToken = Boolean(
      localStorage.getItem('hoc_member_token') ||
      localStorage.getItem('hoc_rep_token') ||
      localStorage.getItem('hoc_customer_token') ||
      localStorage.getItem('hoc_admin_token') ||
      sessionStorage.getItem('hoc_member_token') ||
      sessionStorage.getItem('hoc_rep_token') ||
      sessionStorage.getItem('hoc_customer_token') ||
      sessionStorage.getItem('hoc_admin_token')
    );

    if (!hasAnyToken) { setSessionReconnecting(false); return true; }

    try {
      let queryStr = '';
      if (effectiveMemberRole && memberUser) {
        const memberIdToCheck = memberUser?.id || (memberUser as any)?.memberId || '';
        queryStr = `?role=member&id=${encodeURIComponent(memberIdToCheck)}`;
      } else if (salesRepUser?.id) {
        queryStr = `?role=sales_rep&id=${encodeURIComponent(salesRepUser.id)}`;
      } else if (currentUser?.id) {
        queryStr = `?role=customer&id=${encodeURIComponent(currentUser.id)}`;
      }

      const tokenAtStart = ['hoc_member_token', 'hoc_rep_token', 'hoc_customer_token', 'hoc_admin_token'].map(k => localStorage.getItem(k) || sessionStorage.getItem(k)).find(Boolean) || '';
      const res = await fetch(`/api/auth/validate-session${queryStr}`, {
        headers: tokenAtStart ? { Authorization: `Bearer ${tokenAtStart}` } : {}
      });
      const currentToken = ['hoc_member_token', 'hoc_rep_token', 'hoc_customer_token', 'hoc_admin_token'].map(k => localStorage.getItem(k) || sessionStorage.getItem(k)).find(Boolean) || '';
      if (tokenAtStart !== currentToken) return true;
      if (res.status === 401) {
        const data = await res.json().catch(() => null);
        if (data && (data.error === 'INVALID_SESSION' || data.valid === false || data.reason === 'invalid_session' || data.reason === 'account_deactivated')) {
          if (!invalidLogoutStarted.current) { invalidLogoutStarted.current = true; silentLogout(); }
          return false;
        }
        // Temporary server/database downtime — retain the current authenticated state
        return true;
      }
      if (!res.ok) {
        // Keep the saved dashboard rendered during temporary service/database
        // unavailability. The reconnect state is only a non-blocking top notice.
        setSessionReconnecting(true);
        return true;
      }
      if (res.ok) {
        setSessionReconnecting(false);
        const data = await res.json();
        if (data && data.valid === false) {
          if (!invalidLogoutStarted.current) { invalidLogoutStarted.current = true; silentLogout(); }
          return false;
        }
        if (data && data.assignedRep) {
          setAssignedRep((current) => {
            const updated = { ...(current || {} as SalesRepresentative), ...data.assignedRep } as SalesRepresentative;
            if (JSON.stringify(current) === JSON.stringify(updated)) return current;
            const serialized = JSON.stringify(updated);
            safeLocalStorage.setItem('hoc_customer_rep', serialized);
            if (safeSessionStorage.getItem('hoc_customer_rep') !== null) {
              safeSessionStorage.setItem('hoc_customer_rep', serialized);
            }
            return updated;
          });
        }

        // Refresh role profiles from the same server-side member/rep records used by Admin.
        // This prevents Sales Rep and customer sessions from displaying stale localStorage names.
        if (data?.member && memberUser && (
          data.member.id === memberUser.id || data.member.memberId === memberUser.memberId
        )) {
          if (data.member.role && data.member.role !== memberRole) {
            setMemberRole(data.member.role as MemberRole);
            safeLocalStorage.setItem('hoc_member_role', data.member.role);
            // Preserve deep links such as order history while refreshing a role profile.
            // The previous unconditional hash change closed the history view during polling.
            const currentHash = window.location.hash.replace(/^#/, '').trim();
            const isDashboardRoot = !currentHash || ['sales-head-dashboard', 'rep-dashboard'].includes(currentHash);
            if (isDashboardRoot && data.member.role === 'SALES_HEAD') window.location.hash = '#sales-head-dashboard';
            else if (isDashboardRoot && memberRole === 'SALES_HEAD') window.location.hash = '#rep-dashboard';
          }
          setMemberUser((current) => {
            if (!current) return current;
            const updated = { ...current, ...data.member } as MemberUser;
            if (JSON.stringify(current) === JSON.stringify(updated)) return current;
            const serialized = JSON.stringify(updated);
            safeLocalStorage.setItem('hoc_member_user', serialized);
            if (safeSessionStorage.getItem('hoc_member_user') !== null) {
              safeSessionStorage.setItem('hoc_member_user', serialized);
            }
            return updated;
          });
        }

        const latestRep = data?.salesRep || data?.rep;
        const latestMemberRep = (data?.member?.role === 'SALES_REPRESENTATIVE' || data?.member?.role === 'SALES_HEAD')
          ? data.member
          : undefined;
        if (salesRepUser && (latestRep || latestMemberRep)) {
          setSalesRepUser((current) => {
            if (!current) return current;
            const updated = {
              ...current,
              ...(latestRep || {}),
              ...(latestMemberRep ? {
                name: latestMemberRep.name,
                employeeId: latestMemberRep.memberId,
                mobile: latestMemberRep.mobile,
                email: latestMemberRep.email || '',
                photoUrl: latestMemberRep.photoUrl,
                avatarUrl: latestMemberRep.avatarUrl,
                status: latestMemberRep.status,
                canPlaceDirectFactoryOrder: latestMemberRep.canPlaceDirectFactoryOrder,
                canPlaceCustomOrder: latestMemberRep.canPlaceCustomOrder,
                canViewOrderHistoryTimeline: latestMemberRep.canViewOrderHistoryTimeline,
                canEditOrders: latestMemberRep.canEditOrders,
                monthlyTarget: latestMemberRep.monthlyTarget,
                monthlyInquiryTarget: latestMemberRep.monthlyInquiryTarget,
                monthlyOrderTarget: latestMemberRep.monthlyOrderTarget,
                monthlyAmountTarget: latestMemberRep.monthlyAmountTarget
              } : {}),
              id: current.id || latestRep?.id,
              name: latestMemberRep?.name || latestRep?.name || current.name
            } as SalesRepresentative;
            if (JSON.stringify(current) === JSON.stringify(updated)) return current;
            const serialized = JSON.stringify(updated);
            safeLocalStorage.setItem('hoc_rep_user', serialized);
            if (safeSessionStorage.getItem('hoc_rep_user') !== null) {
              safeSessionStorage.setItem('hoc_rep_user', serialized);
            }
            return updated;
          });
        }
        if (data && data.isRepInactive !== undefined) {
          setIsRepInactive(Boolean(data.isRepInactive || data.assignedRep?.status === 'inactive'));
        }
      }
    } catch (e) {
      // Network offline / momentary hiccup - don't logout immediately
      setSessionReconnecting(true);
    }
    return true;
  };


  useEffect(() => {
    const onInvalid = (event: Event) => {
      const token = (event as CustomEvent).detail?.token;
      const current = ['hoc_admin_token', 'hoc_member_token', 'hoc_rep_token', 'hoc_customer_token'].map(k => localStorage.getItem(k) || sessionStorage.getItem(k)).find(Boolean) || '';
      if (token && token === current && !invalidLogoutStarted.current) {
        invalidLogoutStarted.current = true;
        silentLogout();
      }
    };
    const onUnavailable = () => setSessionReconnecting(true);
    const onAvailable = () => setSessionReconnecting(false);
    const onSessionRevoked = () => {
      if (invalidLogoutStarted.current) return;
      invalidLogoutStarted.current = true;
      silentLogout();
    };
    const onAccountPermissionsChanged = () => { void validateCurrentSession(); };
    window.addEventListener('hoc:session-invalid', onInvalid);
    window.addEventListener('hoc:session-unavailable', onUnavailable);
    window.addEventListener('hoc:session-available', onAvailable);
    window.addEventListener('hoc:session-revoked', onSessionRevoked);
    window.addEventListener('hoc:account-permissions-changed', onAccountPermissionsChanged);
    return () => {
      window.removeEventListener('hoc:session-invalid', onInvalid);
      window.removeEventListener('hoc:session-unavailable', onUnavailable);
      window.removeEventListener('hoc:session-available', onAvailable);
      window.removeEventListener('hoc:session-revoked', onSessionRevoked);
      window.removeEventListener('hoc:account-permissions-changed', onAccountPermissionsChanged);
    };
  }, []);

  // Automatic heartbeat check & tab focus check
  useEffect(() => {
    const hasAnyToken = Boolean(
      localStorage.getItem('hoc_member_token') ||
      localStorage.getItem('hoc_rep_token') ||
      localStorage.getItem('hoc_customer_token') ||
      localStorage.getItem('hoc_admin_token') ||
      sessionStorage.getItem('hoc_member_token') ||
      sessionStorage.getItem('hoc_admin_token') ||
      sessionStorage.getItem('hoc_rep_token') ||
      sessionStorage.getItem('hoc_customer_token')
    );

    if (!hasAnyToken && !currentUser?.id && !salesRepUser?.id && !memberUser?.id) return;

    // Check immediately on mount/user change
    validateCurrentSession();

    // Check when user switches back to this tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        validateCurrentSession();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    // Protected API calls still validate the session on the server. This
    // browser check is a slower fallback, with an immediate check on tab return.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') validateCurrentSession();
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [currentUser?.id, salesRepUser?.id, memberUser?.id]);

  return (
    <CustomerAuthContext.Provider
      value={{
        currentUser,
        salesRepUser,
        currentRep: salesRepUser,
        memberUser,
        memberRole,
        currentRole,
        role: currentRole,
        isAuthenticated,
        isCustomerAuthenticated: !!currentUser,
        isRepAuthenticated: !!salesRepUser,
        isMemberAuthenticated,
        assignedRep,
        isRepInactive,
        isOrderingBlockedDueToRep,
        loading,
        isLoading: loading,
        isAuthModalOpen,
        authModalInitialTab,
        openAuthModal,
        closeAuthModal,
        validateReferenceId,
        registerCustomer,
        verifyCustomerAccount,
        loginCustomer,
        loginSalesRep,
        loginMember,
        loginUnified,
        logout,
        silentLogout,
        validateCurrentSession,
        requestCustomerForgotOtp,
        resetCustomerPassword,
        requestCustomerUsernameOtp,
        verifyCustomerUsernameRecovery,
        updateCustomerProfile,
        refreshAuth
      }}
    >
      <>
        {children}
        {sessionReconnecting && (
          <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-[9999] bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg">
            Reconnecting to HOC Lighting sign-in service… Your login is saved; please wait.
          </div>
        )}
      </>
    </CustomerAuthContext.Provider>
  );
};

export const useCustomerAuth = (): CustomerAuthContextType => {
  const context = useContext(CustomerAuthContext);
  if (!context) {
    throw new Error('useCustomerAuth must be used within a CustomerAuthProvider');
  }
  return context;
};

