import React, { useState, useEffect } from 'react';
import { pushAppNavigationSnapshot, replaceAppNavigationSnapshot } from '../../utils/appNavigationHistory';
import { useDashboardSnapshotState } from '../../utils/dashboardSnapshotState';
import { MemberUser, MemberRole } from '../../types';
import { 
  Users, 
  UserPlus, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Edit2, 
  Key, 
  MessageSquare, 
  ShieldCheck, 
  Briefcase, 
  UsersRound,
  Factory, 
  Package, 
  Wrench, 
  FileText, 
  ExternalLink, 
  Lock, 
  Eye, 
  EyeOff, 
  AlertTriangle,
  Trash2,
  X,
  Phone,
  Mail,
  Building
} from 'lucide-react';
import { PhotoUploadInput } from '../common/PhotoUploadInput';
import { UserAvatar } from '../common/UserAvatar';

const ROLE_INFO: Record<MemberRole, { label: string; icon: any; color: string; bg: string }> = {
  MAIN_ADMIN: { label: 'Main Admin', icon: ShieldCheck, color: 'text-amber-950', bg: 'bg-amber-100 border-amber-300' },
  SALES_REPRESENTATIVE: { label: 'Sales Representative', icon: Briefcase, color: 'text-blue-950', bg: 'bg-blue-100 border-blue-300' },
  SALES_HEAD: { label: 'Sales Head', icon: UsersRound, color: 'text-violet-950', bg: 'bg-violet-100 border-violet-300' },
  FACTORY_MANAGER: { label: 'Factory Manager', icon: Factory, color: 'text-purple-950', bg: 'bg-purple-100 border-purple-300' },
  STORE_KEEPER_WAREHOUSE: { label: 'Store Keeper / Warehouse', icon: Package, color: 'text-cyan-950', bg: 'bg-cyan-100 border-cyan-300' },
  PRODUCTION_TEAM: { label: 'Production Team', icon: Wrench, color: 'text-orange-950', bg: 'bg-orange-100 border-orange-300' },
  ACCOUNTING: { label: 'Accounting & Finance', icon: FileText, color: 'text-emerald-950', bg: 'bg-emerald-100 border-emerald-300' },
  PCB_JOB_WORK_PARTY: { label: 'PCB Job-work Party', icon: Package, color: 'text-teal-950', bg: 'bg-teal-100 border-teal-300' },
};

export const AdminMemberManagementTab: React.FC = () => {
  const [members, setMembers] = useDashboardSnapshotState<MemberUser[]>('admin-members:members', []);
  const [loading, setLoading] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberUser | null>(null);
  const [resettingMember, setResettingMember] = useState<MemberUser | null>(null);
  const [deletingMember, setDeletingMember] = useState<MemberUser | null>(null);

  // Form States
  const [formData, setFormData] = useState({
    memberId: '',
    name: '',
    personName: '',
    address: '',
    role: 'SALES_REPRESENTATIVE' as MemberRole,
    mobile: '',
    email: '',
    department: '',
    password: '',
    photoUrl: '',
    monthlyTarget: 30,
    monthlyVisitTarget: 0,
    monthlyInquiryTarget: 50,
    monthlyOrderTarget: 20,
    monthlyAmountTarget: 500000,
    canPlaceDirectFactoryOrder: false,
    canPlaceCustomOrder: false,
    canViewOrderHistoryTimeline: false,
    canViewAccountingData: false,
    canUploadExternalPi: false,
    canEditOrders: false
  });
  const [newPassword, setNewPassword] = useState('');
  const [editCurrentPassword, setEditCurrentPassword] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showEditCurrentPass, setShowEditCurrentPass] = useState(false);
  const [showEditNewPass, setShowEditNewPass] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [revealingIds, setRevealingIds] = useState<Record<string, boolean>>({});

  // One-time credential WhatsApp share modal
  const [credentialDispatch, setCredentialDispatch] = useState<{
    name: string;
    memberId: string;
    password?: string;
    role: string;
    waShareUrl: string;
  } | null>(null);

  const closeMemberForm = () => {
    setIsAddModalOpen(false);
    setEditingMember(null);
    const state = window.history.state as { hocAdminMemberModal?: string } | null;
    if (state?.hocAdminMemberModal === 'create' || state?.hocAdminMemberModal === 'edit') {
      window.history.back();
    }
  };

  const closeCredentialDispatch = () => {
    setCredentialDispatch(null);
    const state = window.history.state as { hocAdminMemberModal?: string } | null;
    if (state?.hocAdminMemberModal === 'credentials') window.history.back();
  };

  useEffect(() => {
    const handleMemberModalBack = () => {
      const state = window.history.state as { hocAdminMemberModal?: string } | null;
      if (state?.hocAdminMemberModal) return;
      setIsAddModalOpen(false);
      setEditingMember(null);
      setCredentialDispatch(null);
    };
    window.addEventListener('popstate', handleMemberModalBack);
    return () => window.removeEventListener('popstate', handleMemberModalBack);
  }, []);

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/members', { headers });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setMembers(data);
        }
      }
    } catch (err) {
      console.error('Failed to load members:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleRevealPassword = async (member: MemberUser) => {
    if (revealedPasswords[member.id]) {
      setRevealedPasswords(prev => {
        const next = { ...prev };
        delete next[member.id];
        return next;
      });
      return;
    }

    setRevealingIds(prev => ({ ...prev, [member.id]: true }));
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/members/${encodeURIComponent(member.id)}/reveal-password`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.isAvailable && data.password) {
        setRevealedPasswords(prev => ({ ...prev, [member.id]: data.password }));
      } else {
        setRevealedPasswords(prev => ({ ...prev, [member.id]: 'Unavailable—reset required' }));
      }
    } catch (e) {
      setRevealedPasswords(prev => ({ ...prev, [member.id]: 'Unavailable—reset required' }));
    } finally {
      setRevealingIds(prev => ({ ...prev, [member.id]: false }));
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  const handleOpenAdd = () => {
    pushAppNavigationSnapshot({ hocAdminMemberModal: 'create' });
    setFormData({
      memberId: '',
      name: '',
      personName: '',
      address: '',
      role: 'SALES_REPRESENTATIVE',
      mobile: '',
      email: '',
      department: '',
      password: '',
      photoUrl: '',
      monthlyTarget: 30,
      monthlyVisitTarget: 0,
      monthlyInquiryTarget: 50,
      monthlyOrderTarget: 20,
      monthlyAmountTarget: 500000,
      canPlaceDirectFactoryOrder: false,
      canPlaceCustomOrder: false,
      canViewOrderHistoryTimeline: false,
      canViewAccountingData: false,
    canUploadExternalPi: false,
      canEditOrders: false
    });
    setFormError('');
    setIsAddModalOpen(true);
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const isMainAdmin = formData.role === 'MAIN_ADMIN';
    const cleanMobile = formData.mobile.replace(/[^0-9]/g, '').slice(-10);

    if (!isMainAdmin && cleanMobile.length !== 10) {
      setFormError('A valid 10-digit mobile number is required for staff account creation.');
      return;
    }

    const effectiveMemberId = isMainAdmin ? formData.memberId.trim() : cleanMobile;

    const isPcbJobWorkParty = formData.role === 'PCB_JOB_WORK_PARTY';
    if (!effectiveMemberId || !formData.name.trim() || (!isPcbJobWorkParty && !formData.password.trim())) {
      setFormError(isPcbJobWorkParty ? 'Party name and valid mobile number are required.' : 'Member ID / Mobile, Full Name, and Initial Password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        memberId: effectiveMemberId,
        mobile: cleanMobile || formData.mobile,
        personName: formData.personName.trim(),
        address: formData.address.trim(),
        canPlaceDirectFactoryOrder: isPcbJobWorkParty ? false : formData.canPlaceDirectFactoryOrder,
        canPlaceCustomOrder: isPcbJobWorkParty ? false : formData.canPlaceCustomOrder,
        canViewOrderHistoryTimeline: isPcbJobWorkParty ? false : formData.canViewOrderHistoryTimeline,
        canViewAccountingData: isPcbJobWorkParty ? false : formData.canViewAccountingData,
        canEditOrders: isPcbJobWorkParty ? false : formData.canEditOrders
      };

      const res = await fetch('/api/members', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok || !data.success) {
        setFormError(data.error || 'Failed to create member.');
      } else {
        setIsAddModalOpen(false);
        replaceAppNavigationSnapshot({ hocAdminMemberModal: 'credentials' });
        fetchMembers();

        // Create clean WhatsApp share link for admin
        const targetNumber = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile}`;
        const roleLabel = ROLE_INFO[formData.role]?.label || formData.role;
        const msg = `*Lacto Enterprise • HOC Lighting*\n*Staff Member Access*\n\n👤 *Name:* ${formData.name}\n🆔 *Member ID / Login ID:* ${effectiveMemberId}\n🔑 *Password:* ${data.credentialPassword || formData.password}\n🏢 *Role:* ${roleLabel}\n\n🔗 *Login Portal:* https://hoclight.in/#auth`;
        const waShareUrl = `https://wa.me/${targetNumber}?text=${encodeURIComponent(msg)}`;

        setCredentialDispatch({
          name: formData.name,
          memberId: effectiveMemberId,
          password: data.credentialPassword || formData.password,
          role: roleLabel,
          waShareUrl
        });
      }
    } catch {
      setSubmitting(false);
      setFormError('Network error creating member.');
    }
  };

  const handleOpenEdit = (member: MemberUser) => {
    pushAppNavigationSnapshot({ hocAdminMemberModal: 'edit' });
    setEditingMember(member);
    setEditCurrentPassword('');
    setEditNewPassword('');
    const defaultHistoryAccess = member.role === 'MAIN_ADMIN' || member.memberId === 'admin';
    const isMainAdmin = member.role === 'MAIN_ADMIN' || member.memberId === 'admin';
    const mobDigits = (member.mobile || '').replace(/[^0-9]/g, '').slice(-10);

    setFormData({
      memberId: isMainAdmin ? member.memberId : (mobDigits || member.memberId),
      name: member.name,
      personName: (member as any).personName || '',
      address: (member as any).address || '',
      role: member.role,
      mobile: member.mobile || '',
      email: member.email || '',
      department: member.department || '',
      password: '',
      photoUrl: member.photoUrl || member.avatarUrl || '',
      monthlyTarget: (member as any).monthlyTarget ?? 30,
      monthlyVisitTarget: (member as any).monthlyVisitTarget ?? 0,
      monthlyInquiryTarget: (member as any).monthlyInquiryTarget ?? 50,
      monthlyOrderTarget: (member as any).monthlyOrderTarget ?? 20,
      monthlyAmountTarget: (member as any).monthlyAmountTarget ?? 500000,
      canPlaceDirectFactoryOrder: Boolean(member.canPlaceDirectFactoryOrder),
      canPlaceCustomOrder: Boolean(member.canPlaceCustomOrder),
      canViewOrderHistoryTimeline: member.canViewOrderHistoryTimeline !== undefined ? Boolean(member.canViewOrderHistoryTimeline) : defaultHistoryAccess,
      canViewAccountingData: Boolean((member as any).canViewAccountingData),
      canUploadExternalPi: member.canUploadExternalPi === true,
      canEditOrders: Boolean(member.canEditOrders)
    });
    setFormError('');
  };

  const handleUpdateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setFormError('');

    const isMainAdmin = editingMember.role === 'MAIN_ADMIN' || editingMember.memberId === 'admin';
    const cleanMobile = formData.mobile.replace(/[^0-9]/g, '').slice(-10);

    if (!isMainAdmin && cleanMobile.length !== 10) {
      setFormError('Please enter a valid 10-digit mobile number for staff.');
      return;
    }

    const effectiveMemberId = isMainAdmin ? formData.memberId.trim() : cleanMobile;
    const isPcbJobWorkParty = formData.role === 'PCB_JOB_WORK_PARTY';
    const isChangingCredentials = Boolean(editNewPassword) || (effectiveMemberId !== editingMember.memberId);

    if (isMainAdmin && isChangingCredentials && !editCurrentPassword.trim()) {
      setFormError('Current password is required to update Main Admin credentials.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/members/${editingMember.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        },
        body: JSON.stringify({
          memberId: effectiveMemberId,
          name: formData.name.trim(),
          personName: formData.personName.trim(),
          address: formData.address.trim(),
          role: formData.role,
          mobile: cleanMobile || formData.mobile,
          email: formData.email,
          department: formData.department,
          photoUrl: formData.photoUrl || undefined,
          currentPassword: editCurrentPassword.trim() || undefined,
          newPassword: editNewPassword.trim() || undefined,
          monthlyTarget: formData.monthlyTarget,
          monthlyVisitTarget: formData.monthlyVisitTarget,
          monthlyInquiryTarget: formData.monthlyInquiryTarget,
          monthlyOrderTarget: formData.monthlyOrderTarget,
          monthlyAmountTarget: formData.monthlyAmountTarget,
          canPlaceDirectFactoryOrder: isPcbJobWorkParty ? false : formData.canPlaceDirectFactoryOrder,
          canPlaceCustomOrder: isPcbJobWorkParty ? false : formData.canPlaceCustomOrder,
          canViewOrderHistoryTimeline: isPcbJobWorkParty ? false : formData.canViewOrderHistoryTimeline,
          canViewAccountingData: isPcbJobWorkParty ? false : formData.canViewAccountingData,
          canUploadExternalPi: formData.role === 'ACCOUNTING' && formData.canUploadExternalPi,
          canEditOrders: isPcbJobWorkParty ? false : formData.canEditOrders
        })
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok || !data.success) {
        setFormError(data.error || 'Failed to update member.');
      } else {
        closeMemberForm();
        setEditCurrentPassword('');
        setEditNewPassword('');
        fetchMembers();
      }
    } catch {
      setSubmitting(false);
      setFormError('Network error updating member.');
    }
  };

  const handleToggleStatus = async (member: MemberUser) => {
    if (member.role === 'MAIN_ADMIN' || member.memberId === 'admin') {
      alert('Main Admin account must always remain active and cannot be deactivated.');
      return;
    }
    const newStatus = member.status === 'active' ? 'inactive' : 'active';
    try {
      const res = await fetch(`/api/members/${member.id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        setMembers(prev => prev.map(m => m.id === member.id ? { ...m, status: newStatus } : m));
      } else {
        alert('Failed to update status.');
      }
    } catch {
      alert('Network error updating status.');
    }
  };

  const handlePromoteToSalesHead = async (member: MemberUser) => {
    const authToken = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || '';
    try {
      const response = await fetch(`/api/members/${member.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}`, 'x-auth-token': authToken },
        body: JSON.stringify({ role: 'SALES_HEAD' })
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || 'Could not promote this member to Sales Head.');
        return;
      }
      await fetchMembers();
    } catch {
      alert('Network error promoting Sales Representative to Sales Head.');
    }
  };

  const handleBulkStatus = async (targetStatus: 'active' | 'inactive') => {
    if (!confirm(`Are you sure you want to set ALL staff members to ${targetStatus.toUpperCase()}? (Main Admin will remain Always Active).`)) return;
    try {
      const res = await fetch('/api/members/bulk-status', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        },
        body: JSON.stringify({ status: targetStatus })
      });
      if (res.ok) {
        fetchMembers();
      } else {
        alert('Failed to update bulk status.');
      }
    } catch {
      alert('Network error updating bulk status.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingMember || !newPassword.trim()) return;
    setFormError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/members/${resettingMember.id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        },
        body: JSON.stringify({ newPassword: newPassword.trim() })
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok || !data.success) {
        setFormError(data.error || 'Failed to reset password.');
      } else {
        const mem = resettingMember;
        setResettingMember(null);
        setNewPassword('');
        setRevealedPasswords(prev => {
          const next = { ...prev };
          delete next[mem.id];
          return next;
        });

        if (data.waShareUrl) {
          setCredentialDispatch({
            name: mem.name,
            memberId: mem.memberId,
            password: newPassword,
            role: ROLE_INFO[mem.role]?.label || mem.role,
            waShareUrl: data.waShareUrl
          });
        }
      }
    } catch {
      setSubmitting(false);
      setFormError('Network error resetting password.');
    }
  };

  const handleDeleteMember = async () => {
    if (!deletingMember) return;
    setSubmitting(true);
    setFormError('');
    try {
      const res = await fetch(`/api/members/${deletingMember.id || deletingMember.memberId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''}`,
          'x-auth-token': localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('member_token') || ''
        }
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok || !data.success) {
        setFormError(data.error || 'Failed to delete member.');
      } else {
        setMembers(prev => prev.filter(m => m.id !== deletingMember.id && m.memberId !== deletingMember.memberId));
        setDeletingMember(null);
      }
    } catch {
      setSubmitting(false);
      setFormError('Network error deleting member.');
    }
  };

  // The role summary cards remain the only member-list filter.
  const filteredMembers = roleFilter === 'ALL'
    ? members
    : members.filter(member => member.role === roleFilter);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div data-theme-surface-level="2" className="bg-slate-900 text-white p-3 sm:p-4 rounded-2xl border border-slate-800 shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
              <Users className="theme-accent-icon w-5 h-5" />
              <span>Staff & Member Management</span>
            </h2>
            <span data-theme-badge="warning" className="px-2.5 py-0.5 rounded-full text-xs font-bold border">
              {members.length} Total Accounts
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
            Universal authority for all 6 enterprise roles. Passwords are securely hashed and credentials can be dispatched via WhatsApp.
          </p>
        </div>

        {/* Four Action Buttons: All 4 in ONE ROW, Compact, Non-scrollable, Perfectly Centered */}
        <div className="w-full sm:w-auto flex flex-wrap items-center justify-start sm:justify-end gap-2 sm:shrink-0">
          {/* 1. Create New */}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-2 sm:px-3 py-1.5 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-black text-[10px] sm:text-xs uppercase rounded-lg shadow-2xs flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Create New Member"
          >
            <UserPlus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Create New</span>
          </button>

          {/* 2. Active All */}
          <button
            type="button"
            onClick={() => handleBulkStatus('active')}
            className="px-2 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-black text-[10px] sm:text-xs uppercase rounded-lg shadow-2xs flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="One-click activate all staff accounts"
          >
            <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Active All</span>
          </button>

          {/* 3. Inactive All */}
          <button
            type="button"
            onClick={() => handleBulkStatus('inactive')}
            className="px-2 sm:px-3 py-1.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-black text-[10px] sm:text-xs uppercase rounded-lg shadow-2xs flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="One-click deactivate all staff accounts"
          >
            <XCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Inactive All</span>
          </button>

          {/* 4. Refresh Button: Only Symbol, No Text */}
          <button
            type="button"
            onClick={fetchMembers}
            className="p-1.5 sm:p-2 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer border border-slate-700 shadow-2xs flex items-center justify-center shrink-0"
            title="Refresh member list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Role Counts Summary Strip */}
      <div data-theme-member-role-counts className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8">
        {(Object.keys(ROLE_INFO) as MemberRole[]).map(roleKey => {
          const info = ROLE_INFO[roleKey];
          const Icon = info.icon;
          const count = members.filter(m => m.role === roleKey).length;
          const isSelected = roleFilter === roleKey;

          return (
            <button
              type="button"
              key={roleKey}
              aria-pressed={isSelected}
              onClick={() => setRoleFilter(isSelected ? 'ALL' : roleKey)}
              data-theme-surface-level={isSelected ? '3' : '2'}
              data-member-role-card="true"
              style={isSelected ? {
                backgroundColor: 'var(--theme-button, #245b86)',
                color: 'var(--theme-button-text, #ffffff)',
                borderColor: 'var(--theme-accent, #d99019)',
                boxShadow: '0 0 0 2px var(--theme-accent, #d99019)',
                minHeight: 0
              } : {
                backgroundColor: 'var(--theme-surface-4, #f8fafc)',
                color: 'var(--theme-surface-text-4, #172033)',
                borderColor: 'var(--theme-surface-border-4, #cbd5e1)',
                minHeight: 0
              }}
              title={info.label}
              className={`w-full rounded-xl border transition-all cursor-pointer select-none text-left flex items-center gap-2 ${
                isSelected ? 'shadow-xs' : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
              }`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${isSelected ? 'text-current' : 'text-[var(--theme-surface-muted-3,#64748b)]'}`} />
              <h4 className="min-w-0 flex-1 line-clamp-2 text-xs font-bold leading-snug whitespace-normal break-normal">
                {info.label}
              </h4>
              <span
                data-theme-member-role-count
                data-theme-foreground="fixed"
                className={`shrink-0 text-xs font-black px-1.5 py-0.5 rounded ${isSelected ? '' : 'bg-slate-100 text-slate-700'}`}
                style={{
                  backgroundColor: isSelected ? '#ffffff' : '#e2e8f0',
                  color: '#1e293b',
                  WebkitTextFillColor: '#1e293b',
                  border: '1px solid #94a3b8',
                  minWidth: '1.5rem',
                  textAlign: 'center'
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Members Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {filteredMembers.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-xs">
            No member accounts match the selected role.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4 font-bold">Member & Identifier</th>
                  <th className="py-3 px-4 font-bold">Assigned Role</th>
                  <th className="py-3 px-4 font-bold">Contact Details</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMembers.map((member) => {
                  const info = ROLE_INFO[member.role] || { label: member.role, icon: Users, color: 'text-slate-500', bg: 'bg-slate-100 border-slate-200' };
                  const Icon = info.icon;

                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={member.photoUrl || member.avatarUrl}
                            name={member.name}
                            size="md"
                            status={member.status}
                            className="shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900 text-sm">
                              {member.name}
                            </div>
                            <div className="font-mono text-[11px] text-amber-600 font-semibold flex items-center gap-2 flex-wrap">
                              <span>ID: {member.memberId}</span>
                              <span className="text-slate-300">•</span>
                              <div className="inline-flex items-center gap-1.5">
                                <span 
                                  className={`font-mono font-bold px-2 py-0.5 rounded text-[10px] border flex items-center gap-1 ${
                                    revealedPasswords[member.id] === 'Unavailable—reset required'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : revealedPasswords[member.id]
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
      
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                  title={revealedPasswords[member.id] ? "Current verified login password" : "Password is encrypted on server - click to reveal"}
                                >
                                  <span>Pass:</span>
                                  <span className="tracking-wider">
                                    {revealingIds[member.id]
                                      ? 'Decrypting...'
                                      : (revealedPasswords[member.id] || '••••••••')}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleRevealPassword(member)}
                                  disabled={revealingIds[member.id]}
                                  className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors"
                                  title={revealedPasswords[member.id] ? "Mask password" : "Reveal verified password"}
                                >
                                  {revealedPasswords[member.id] ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                            {member.department && (
                              <div className="text-[10px] text-slate-400">
                                Dept: {member.department}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span data-theme-member-role-badge="true" data-theme-surface-level="4" className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${info.bg} ${info.color}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span>{info.label}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>+91 {member.mobile || 'N/A'}</span>
                          </div>
                          {member.email && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-400">
                              <Mail className="w-3 h-3" />
                              <span className="truncate max-w-[150px]">{member.email}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {member.role === 'MAIN_ADMIN' || member.memberId === 'admin' ? (
                          <span className="record-status-badge record-status-active">
                            Always Active (Admin)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(member)}
                            className={`record-status-badge cursor-pointer transition-colors ${member.status === 'active' ? 'record-status-active' : 'record-status-inactive'}`}
                            title="Click to toggle status"
                          >
                            {member.status}
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Edit Details */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(member)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                            title="Edit details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {member.role === 'SALES_REPRESENTATIVE' && (
                            <button
                              type="button"
                              onClick={() => handlePromoteToSalesHead(member)}
                              className="p-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 transition-colors"
                              title="Promote to Sales Head"
                              aria-label={`Promote ${member.name} to Sales Head`}
                            >
                              <UsersRound className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Reset Password */}
                          <button
                            type="button"
                            onClick={() => {
                              setResettingMember(member);
                              setNewPassword('');
                              setFormError('');
                            }}
                            className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-950 text-white border border-slate-950 text-xs font-bold flex items-center gap-1 transition-colors"
                            title="Reset password and generate WhatsApp share link"
                          >
                            <Key className="w-3.5 h-3.5" />
                            <span>Reset Pass</span>
                          </button>

                          {/* Delete Member */}
                          {member.memberId !== 'admin' && member.role !== 'MAIN_ADMIN' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingMember(member);
                                setFormError('');
                              }}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                              title="Delete member account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE MEMBER MODAL */}
      {isAddModalOpen && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto overscroll-contain">
          <div data-theme-surface-level="2" className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-4.5rem)] sm:max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden my-auto sm:my-0 min-w-0">
            {/* Modal Sticky Header */}
            <div data-theme-navigation className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-slate-950 text-white">
              <h3 data-theme-foreground="navigation" className="font-bold text-white text-sm sm:text-base flex items-center gap-2 truncate">
                <UserPlus className="w-5 h-5 text-amber-400 shrink-0" />
                <span>Create New Staff Member</span>
              </h3>
              <button
                type="button"
                onClick={closeMemberForm}
                data-theme-button="close"
                className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form with Scrollable Body and Sticky Footer */}
            <form onSubmit={handleCreateMember} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
              <div className="flex-1 overflow-y-auto overflow-x-auto p-4 pb-6 sm:p-6 sm:pb-6 space-y-3.5 sm:space-y-4 min-h-0 overscroll-contain">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Member ID / Login Code *
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={formData.role !== 'MAIN_ADMIN'}
                      placeholder={formData.role === 'MAIN_ADMIN' ? "e.g. admin" : "Auto-assigned from 10-digit mobile"}
                      value={formData.memberId}
                      onChange={(e) => {
                        if (formData.role === 'MAIN_ADMIN') {
                          setFormData({ ...formData, memberId: e.target.value });
                        }
                      }}
                      className={`w-full px-3 py-2 border rounded-xl outline-none font-mono text-xs ${
                        formData.role === 'MAIN_ADMIN'
                          ? 'bg-slate-50 border-slate-300 focus:border-amber-500 text-slate-900 font-bold'
                          : 'bg-slate-100 border-slate-200 text-slate-600 font-bold cursor-not-allowed'
                      }`}
                    />
                    {formData.role !== 'MAIN_ADMIN' && (
                      <p className="text-[10px] text-slate-500 mt-1">
                        Member ID is automatically set to the 10-digit registered mobile number.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Enterprise Role *
                    </label>
                    <select
                      value={formData.role}
                      onChange={(e) => {
                        const newRole = e.target.value as MemberRole;
                        const cleanDigits = formData.mobile.replace(/[^0-9]/g, '').slice(0, 10);
                        setFormData({
                          ...formData,
                          role: newRole,
                          memberId: newRole === 'MAIN_ADMIN' ? (formData.memberId || 'admin') : cleanDigits
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs font-semibold cursor-pointer"
                    >
                      {(Object.keys(ROLE_INFO) as MemberRole[]).map(r => (
                        <option key={r} value={r}>{ROLE_INFO[r].label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(formData.role === 'SALES_REPRESENTATIVE' || formData.role === 'SALES_HEAD') && (
                  <div data-theme-member-panel="quota" className="space-y-3 p-3 sm:p-4 rounded-xl sm:rounded-2xl border min-w-0">
                    <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider block">
                      🎯 Monthly Target Quotas Setup (Compulsory)
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-3 text-[11px] min-w-0">
                      <div><label className="font-bold text-slate-700 block mb-1">Calling Target *</label><input type="number" required min={0} value={formData.monthlyTarget} onChange={(e) => setFormData({ ...formData, monthlyTarget: Number(e.target.value) })} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono" /></div>
                      <div><label className="font-bold text-slate-700 block mb-1">Shop Visits Target *</label><input type="number" required min={0} value={formData.monthlyVisitTarget} onChange={(e) => setFormData({ ...formData, monthlyVisitTarget: Number(e.target.value) })} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono" /></div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Inquiries Target *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyInquiryTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyInquiryTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Orders Target *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyOrderTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyOrderTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Amount Target (₹) *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyAmountTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyAmountTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Order Placement Access Rights */}
                {formData.role !== 'PCB_JOB_WORK_PARTY' && (
                <div data-theme-member-panel="access" className="space-y-2 bg-amber-50/40 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-amber-200/80 min-w-0">
                  <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider flex items-center gap-1.5 mb-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Order Creation & Floating Button Access</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] min-w-0">
                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canPlaceCustomOrder)}
                        onChange={(e) => setFormData({ ...formData, canPlaceCustomOrder: e.target.checked })}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Custom Factory Order Button</div>
                        <div className="text-[10px] text-slate-500">Show/Hide single "Place Custom Order" floating button</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canPlaceDirectFactoryOrder)}
                        onChange={(e) => setFormData({ ...formData, canPlaceDirectFactoryOrder: e.target.checked })}
                        className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Direct Factory Order Option</div>
                        <div className="text-[10px] text-slate-500">Enable Direct Factory Order option inside modal</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canViewOrderHistoryTimeline)}
                        onChange={(e) => setFormData({ ...formData, canViewOrderHistoryTimeline: e.target.checked })}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Order History & Timeline Access</div>
                        <div className="text-[10px] text-slate-500">Allow this member to view order history, activity timeline, and related attachments</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-blue-200 cursor-pointer hover:bg-blue-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canViewAccountingData)}
                        onChange={(e) => setFormData({ ...formData, canViewAccountingData: e.target.checked })}
                        className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Accounting Data Access</div>
                        <div className="text-[10px] text-slate-500">Allow invoice, billing, payment, tax, and financial fields in order search</div>
                      </div>
                    </label>

                    {formData.role === 'ACCOUNTING' && <label className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-blue-200 cursor-pointer col-span-1 sm:col-span-2">
                      <input type="checkbox" checked={formData.canUploadExternalPi}
                        onChange={event => setFormData({ ...formData, canUploadExternalPi: event.target.checked })} />
                      <span className="font-bold text-slate-900">Allow external PI upload and paste</span>
                    </label>}
                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-emerald-200 cursor-pointer hover:bg-emerald-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canEditOrders)}
                        onChange={(e) => setFormData({ ...formData, canEditOrders: e.target.checked })}
                        className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Can Edit Orders (Any Stage)</div>
                        <div className="text-[10px] text-slate-500">Allow this Sales Representative to edit orders at any stage with targeted department alert and light green highlight</div>
                      </div>
                    </label>
                  </div>
                </div>
                )}

                {/* Staff Photo Upload */}
                <PhotoUploadInput
                  label={formData.role === 'PCB_JOB_WORK_PARTY' ? 'Party Logo or Photo' : 'Staff Profile Photo'}
                  subLabel="Upload profile picture (Optional)"
                  value={formData.photoUrl}
                  onChange={(url) => setFormData({ ...formData, photoUrl: url })}
                />

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    {formData.role === 'PCB_JOB_WORK_PARTY' ? 'Party Name *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={formData.role === 'PCB_JOB_WORK_PARTY' ? 'e.g. FX Pick and Place' : 'e.g. Rahul Sharma'}
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs"
                  />
                  {formData.role === 'PCB_JOB_WORK_PARTY' && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div><label className="font-semibold text-slate-700 block mb-1">Contact Person</label><input type="text" value={formData.personName} onChange={(e) => setFormData({ ...formData, personName: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" /></div>
                      <div><label className="font-semibold text-slate-700 block mb-1">Party Address</label><textarea rows={2} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" /></div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Mobile Number (10 digits) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 9876543210"
                      value={formData.mobile}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const cleanDigits = rawVal.replace(/[^0-9]/g, '').slice(0, 10);
                        setFormData(prev => ({
                          ...prev,
                          mobile: rawVal,
                          memberId: prev.role === 'MAIN_ADMIN' ? prev.memberId : cleanDigits
                        }));
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. staff@lactoenterprise.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Department / Floor (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SKD Assembly Floor"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      {formData.role === 'PCB_JOB_WORK_PARTY' ? 'Login Password (Optional)' : 'Initial Password *'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required={formData.role !== 'PCB_JOB_WORK_PARTY'}
                        placeholder={formData.role === 'PCB_JOB_WORK_PARTY' ? 'Leave blank to use the mobile number' : 'Minimum 4 characters'}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs pr-8"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Sticky Footer */}
              <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/80 sm:bg-white shrink-0 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeMemberForm}
                  className="px-4 py-2 bg-white sm:bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl border border-slate-200 sm:border-transparent text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-slate-950 font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer text-xs transition-colors"
                >
                  {submitting ? 'Creating...' : 'Create Member Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MEMBER MODAL */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto overscroll-contain">
          <div data-theme-surface-level="2" className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-4.5rem)] sm:max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden my-auto sm:my-0 min-w-0">
            {/* Modal Sticky Header */}
            <div data-theme-navigation className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-slate-950 text-white">
              <h3 data-theme-foreground="navigation" className="font-bold text-white text-sm sm:text-base flex items-center gap-2 truncate">
                <Edit2 className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="truncate">Edit Member ({editingMember.memberId})</span>
              </h3>
              <button
                type="button"
                onClick={closeMemberForm}
                data-theme-button="close"
                className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form with Scrollable Body and Sticky Footer */}
            <form onSubmit={handleUpdateMember} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
              <div className="flex-1 overflow-y-auto overflow-x-auto p-4 pb-14 sm:p-6 sm:pb-8 space-y-3.5 sm:space-y-4 min-h-0 overscroll-contain">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Staff Photo Upload */}
                <PhotoUploadInput
                  label={formData.role === 'PCB_JOB_WORK_PARTY' ? 'Party Logo or Photo' : 'Staff Profile Photo'}
                  subLabel="Update profile picture (Optional)"
                  value={formData.photoUrl}
                  onChange={(url) => setFormData({ ...formData, photoUrl: url })}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Member ID / Login Username *
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={editingMember?.role !== 'MAIN_ADMIN' && editingMember?.memberId !== 'admin'}
                      value={formData.memberId}
                      onChange={(e) => {
                        if (editingMember?.role === 'MAIN_ADMIN' || editingMember?.memberId === 'admin') {
                          setFormData({ ...formData, memberId: e.target.value });
                        }
                      }}
                      className={`w-full px-3 py-2 border rounded-xl outline-none font-mono text-xs font-bold ${
                        (editingMember?.role === 'MAIN_ADMIN' || editingMember?.memberId === 'admin')
                          ? 'bg-slate-50 border-slate-300 focus:border-blue-500 text-slate-900'
                          : 'bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed'
                      }`}
                      placeholder="e.g. admin or 9876543210"
                    />
                    {(editingMember?.role !== 'MAIN_ADMIN' && editingMember?.memberId !== 'admin') && (
                      <p className="text-[10px] text-slate-500 mt-1">
                        Member ID is automatically synced with 10-digit mobile number.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      {editingMember?.role === 'PCB_JOB_WORK_PARTY' ? 'Party Name *' : 'Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-blue-500 text-xs"
                    />
                    {editingMember?.role === 'PCB_JOB_WORK_PARTY' && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div><label className="font-semibold text-slate-700 block mb-1">Contact Person</label><input type="text" value={formData.personName} onChange={(e) => setFormData({ ...formData, personName: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" /></div>
                        <div><label className="font-semibold text-slate-700 block mb-1">Party Address</label><textarea rows={2} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" /></div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Role *
                    </label>
                    <select
                      disabled={editingMember?.role === 'PCB_JOB_WORK_PARTY'}
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value as MemberRole })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-blue-500 text-xs font-semibold cursor-pointer"
                    >
                      {(Object.keys(ROLE_INFO) as MemberRole[]).map(r => (
                        <option key={r} value={r}>{ROLE_INFO[r].label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.mobile}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const cleanDigits = rawVal.replace(/[^0-9]/g, '').slice(0, 10);
                        const isMainAdmin = editingMember?.role === 'MAIN_ADMIN' || editingMember?.memberId === 'admin';
                        setFormData(prev => ({
                          ...prev,
                          mobile: rawVal,
                          memberId: isMainAdmin ? prev.memberId : cleanDigits
                        }));
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-blue-500 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Password & Security Credentials Change Box */}
                <div data-theme-member-panel="security" className="p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/80 space-y-3">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                    <Key className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Change Login Password & Security Verification</span>
                  </div>

                  {(editingMember.role === 'MAIN_ADMIN' || editingMember.memberId === 'admin') && (
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                        Current Password <span className="text-amber-700 font-bold">(Required when changing Main Admin credentials) *</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showEditCurrentPass ? "text" : "password"}
                          value={editCurrentPassword}
                          onChange={(e) => setEditCurrentPassword(e.target.value)}
                          placeholder="Enter current password to verify"
                          className="w-full pl-3 pr-9 py-2 bg-white border border-amber-300 rounded-xl outline-none focus:border-amber-500 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditCurrentPass(!showEditCurrentPass)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showEditCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                      New Password <span className="text-slate-400 font-normal">(Leave blank to keep existing password)</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showEditNewPass ? "text" : "password"}
                        value={editNewPassword}
                        onChange={(e) => setEditNewPassword(e.target.value)}
                        placeholder="Enter new password (optional)"
                        className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:border-blue-500 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditNewPass(!showEditNewPass)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showEditNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {(formData.role === 'SALES_REPRESENTATIVE' || formData.role === 'SALES_HEAD') && (
                  <div className="space-y-3 bg-indigo-50/50 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-indigo-200 min-w-0">
                    <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider block">
                      🎯 Monthly Target Quotas Setup (Compulsory)
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-3 text-[11px] min-w-0">
                      <div><label className="font-bold text-slate-700 block mb-1">Calling Target *</label><input type="number" required min={0} value={formData.monthlyTarget} onChange={(e) => setFormData({ ...formData, monthlyTarget: Number(e.target.value) })} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono" /></div>
                      <div><label className="font-bold text-slate-700 block mb-1">Shop Visits Target *</label><input type="number" required min={0} value={formData.monthlyVisitTarget} onChange={(e) => setFormData({ ...formData, monthlyVisitTarget: Number(e.target.value) })} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono" /></div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Inquiries Target *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyInquiryTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyInquiryTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Orders Target *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyOrderTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyOrderTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Amount Target (₹) *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={formData.monthlyAmountTarget}
                          onChange={(e) => setFormData({ ...formData, monthlyAmountTarget: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Order Placement Access Rights */}
                {formData.role !== 'PCB_JOB_WORK_PARTY' && (
                <div className="space-y-2 bg-amber-50/40 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-amber-200/80 min-w-0">
                  <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider flex items-center gap-1.5 mb-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Order Creation & Floating Button Access</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] min-w-0">
                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canPlaceCustomOrder)}
                        onChange={(e) => setFormData({ ...formData, canPlaceCustomOrder: e.target.checked })}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Custom Factory Order Button</div>
                        <div className="text-[10px] text-slate-500">Show/Hide single "Place Custom Order" floating button</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canPlaceDirectFactoryOrder)}
                        onChange={(e) => setFormData({ ...formData, canPlaceDirectFactoryOrder: e.target.checked })}
                        className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Direct Factory Order Option</div>
                        <div className="text-[10px] text-slate-500">Enable Direct Factory Order option inside modal</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canViewOrderHistoryTimeline)}
                        onChange={(e) => setFormData({ ...formData, canViewOrderHistoryTimeline: e.target.checked })}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Order History & Timeline Access</div>
                        <div className="text-[10px] text-slate-500">Allow this member to view order history, activity timeline, and related attachments</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-blue-200 cursor-pointer hover:bg-blue-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canViewAccountingData)}
                        onChange={(e) => setFormData({ ...formData, canViewAccountingData: e.target.checked })}
                        className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Accounting Data Access</div>
                        <div className="text-[10px] text-slate-500">Allow invoice, billing, payment, tax, and financial fields in order search</div>
                      </div>
                    </label>

                    {formData.role === 'ACCOUNTING' && <label className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-blue-200 cursor-pointer col-span-1 sm:col-span-2">
                      <input type="checkbox" checked={formData.canUploadExternalPi}
                        onChange={event => setFormData({ ...formData, canUploadExternalPi: event.target.checked })} />
                      <span className="font-bold text-slate-900">Allow external PI upload and paste</span>
                    </label>}
                    <label className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-emerald-200 cursor-pointer hover:bg-emerald-50/50 transition-colors col-span-1 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.canEditOrders)}
                        onChange={(e) => setFormData({ ...formData, canEditOrders: e.target.checked })}
                        className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">Can Edit Orders (Any Stage)</div>
                        <div className="text-[10px] text-slate-500">Allow this Sales Representative to edit orders at any stage with targeted department alert and light green highlight</div>
                      </div>
                    </label>
                  </div>
                </div>
                )}



                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-blue-500 text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-blue-500 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Sticky Footer */}
              <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/80 sm:bg-white shrink-0 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeMemberForm}
                  data-theme-button="secondary"
                  className="px-4 py-2 bg-white sm:bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl border border-slate-200 sm:border-transparent text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-theme-button="primary"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer text-xs transition-colors"
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resettingMember && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[calc(100dvh-4.5rem)] sm:max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden my-auto sm:my-0 min-w-0">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-white">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 truncate">
                <Key className="w-5 h-5 text-amber-500 shrink-0" />
                <span className="truncate">Reset Password: {resettingMember.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setResettingMember(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
              <div className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4 min-h-0 overscroll-contain">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <p className="text-slate-600">
                  Enter a new password for member <strong>{resettingMember.name}</strong> ({resettingMember.memberId}). Once saved, a direct WhatsApp sharing link will be generated.
                </p>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    New Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter new password (min 4 chars)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs pr-8"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/80 sm:bg-white shrink-0 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResettingMember(null)}
                  className="px-4 py-2 bg-white sm:bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl border border-slate-200 sm:border-transparent text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer text-xs transition-colors"
                >
                  {submitting ? 'Resetting...' : 'Save & Generate WhatsApp Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONE-TIME CREDENTIAL WHATSAPP DISPATCH MODAL */}
      {credentialDispatch && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[calc(100dvh-4.5rem)] sm:max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden my-auto sm:my-0 min-w-0">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  Member Credentials Ready
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCredentialDispatch}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-4 min-h-0 overscroll-contain text-xs">
              <p className="text-xs text-slate-600">
                Account has been securely updated. You can send login credentials directly to the staff member's WhatsApp now:
              </p>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 font-mono text-xs text-slate-800 break-words">
                <div>👤 <strong>Name:</strong> {credentialDispatch.name}</div>
                <div>🆔 <strong>Member ID:</strong> {credentialDispatch.memberId}</div>
                <div>🔑 <strong>Password:</strong> {credentialDispatch.password}</div>
                <div>🏢 <strong>Role:</strong> {credentialDispatch.role}</div>
              </div>
            </div>

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/80 sm:bg-white shrink-0 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeCredentialDispatch}
                className="px-3.5 py-2 bg-white sm:bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs border border-slate-200 sm:border-transparent cursor-pointer transition-colors"
              >
                Dismiss
              </button>

              <a
                href={credentialDispatch.waShareUrl}
                target="_blank"
                rel="noreferrer"
                onClick={closeCredentialDispatch}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Send on WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5 ml-0.5 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MEMBER CONFIRMATION MODAL */}
      {deletingMember && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full my-auto sm:my-0 p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600 shrink-0" />
                <span>Delete Staff Member</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <p>
                Are you sure you want to permanently delete staff member account <strong className="text-slate-900">{deletingMember.name}</strong> (<span className="font-mono text-amber-600 font-bold">{deletingMember.memberId}</span>)?
              </p>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
                ⚠️ This action cannot be undone. The user will lose all access to their dashboard.
              </div>
              {formError && (
                <div className="p-3 bg-rose-100 border border-rose-300 text-rose-900 font-semibold rounded-xl text-xs">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeleteMember}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>{submitting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

