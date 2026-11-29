import React, { useState, useRef, useEffect } from 'react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { 
  Key, Lock, User, Phone, MapPin, Mail, Upload, CheckCircle2, AlertCircle, 
  Eye, EyeOff, Shield, Building2, Camera, RefreshCw 
} from 'lucide-react';
import { UserAvatar } from '../common/UserAvatar';
import { safeLocalStorage } from '../../utils/safeStorage';
import { compressImageForUpload } from '../../utils/imageCompression';

interface StaffProfileSettingsSectionProps {
  roleName?: string;
  onProfileUpdated?: () => void;
}

export const StaffProfileSettingsSection: React.FC<StaffProfileSettingsSectionProps> = ({
  roleName,
  onProfileUpdated
}) => {
  const { memberUser, memberRole, salesRepUser, currentUser } = useCustomerAuth();

  // Determine active staff user identity
  const currentStaff = memberUser || salesRepUser || (currentUser as any) || {};
  const effectiveRole = roleName || memberRole || (salesRepUser ? 'Sales Representative' : 'Staff Member');

  // Profile Details State
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [mobile, setMobile] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [department, setDepartment] = useState<string>('');

  // Password State
  const [oldPassword, setOldPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');

  // Password Visibility Toggles
  const [showOldPass, setShowOldPass] = useState<boolean>(false);
  const [showNewPass, setShowNewPass] = useState<boolean>(false);
  const [showConfirmPass, setShowConfirmPass] = useState<boolean>(false);

  // Status & Feedback States
  const [passError, setPassError] = useState<string>('');
  const [passSuccess, setPassSuccess] = useState<string>('');
  const [profileSuccess, setProfileSuccess] = useState<string>('');
  const [profileError, setProfileError] = useState<string>('');
  const [passLoading, setPassLoading] = useState<boolean>(false);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [photoProcessing, setPhotoProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize fields from active user
  useEffect(() => {
    const savedCustomProfile = safeLocalStorage.getItem(`hoc_custom_profile_${currentStaff.id || currentStaff.memberId || currentStaff.mobile}`);
    let customData: any = {};
    if (savedCustomProfile) {
      try { customData = JSON.parse(savedCustomProfile); } catch (e) { /* ignore */ }
    }

    setPhotoUrl(customData.photoUrl || currentStaff.photoUrl || currentStaff.avatarUrl || '');
    setName(customData.name || currentStaff.name || currentStaff.fullName || '');
    setMobile(customData.mobile || currentStaff.mobile || '');
    setEmail(customData.email || currentStaff.email || '');
    setAddress(customData.address || currentStaff.address || '');
    setCity(customData.city || currentStaff.city || 'Surat');
    setDepartment(customData.department || currentStaff.department || effectiveRole);
  }, [memberUser, salesRepUser, currentUser]);

  // Handle Photo Upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Photo size must be less than 5MB.');
      return;
    }

    setPhotoProcessing(true);
    setProfileError('');
    try {
      const base64String = (await compressImageForUpload(file, { preset: 'document' })).dataUrl;
      setPhotoUrl(base64String);
      setProfileSuccess('Photo optimized. Click "Save Profile Details" to save changes.');
    } catch (error: any) {
      setProfileError(error?.message || 'Could not optimize the photo.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  // Save Profile Details
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    setProfileLoading(true);

    try {
      const updatedProfile = {
        name: name.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        department: department.trim(),
        photoUrl
      };

      // 1. Save in user-specific local storage
      const userKey = currentStaff.id || currentStaff.memberId || currentStaff.mobile || 'staff';
      safeLocalStorage.setItem(`hoc_custom_profile_${userKey}`, JSON.stringify(updatedProfile));

      // 2. Update stored memberUser / salesRepUser in safeLocalStorage
      if (memberUser) {
        const updatedMember = { ...memberUser, ...updatedProfile, photoUrl, avatarUrl: photoUrl };
        safeLocalStorage.setItem('hoc_member_user', JSON.stringify(updatedMember));
      }
      if (salesRepUser) {
        const updatedRep = { ...salesRepUser, name: name.trim(), mobile: mobile.trim(), email: email.trim(), photoUrl, avatarUrl: photoUrl };
        safeLocalStorage.setItem('hoc_rep_user', JSON.stringify(updatedRep));
      }

      setProfileSuccess('Profile details saved successfully!');
      if (onProfileUpdated) onProfileUpdated();
    } catch (err: any) {
      setProfileError('Failed to save profile details. Please try again.');
    } finally {
      setProfileLoading(false);
    }
  };

  // Change Password Handler (Database Update)
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    // Field checks
    if (!oldPassword.trim()) {
      setPassError('Please enter your old password.');
      return;
    }
    if (!newPassword.trim()) {
      setPassError('Please enter a new password.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setPassError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('New password and confirm password do not match.');
      return;
    }

    setPassLoading(true);

    try {
      const userId = currentStaff.id || currentStaff.memberId || currentStaff.mobile || 'admin';

      // Send password change request directly to server database
      const res = await fetch('/api/auth/member/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: userId,
          oldPassword: oldPassword.trim(),
          newPassword: newPassword.trim()
        })
      });

      const resData = await res.json();

      if (!res.ok || !resData.success) {
        setPassError(resData.error || 'Old password is wrong.');
        setPassLoading(false);
        return;
      }

      setPassSuccess('Password changed successfully in database! When you log out and log in again, use your new password.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPassError('Failed to change password. Please verify your old password.');
    } finally {
      setPassLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div data-profile-settings-hero="true" className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 rounded-3xl text-white shadow-xl border border-slate-800">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-amber-500/20 border border-amber-400/30 rounded-2xl text-amber-400 shrink-0">
              <Shield className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-white">Profile & Password Settings</h2>
                <span className="px-2.5 py-0.5 text-[10px] uppercase tracking-wider font-extrabold bg-amber-400 text-slate-950 rounded-full">
                  {effectiveRole}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Manage your staff member details, photo, and account password security rights.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Staff Photo & Identity Card */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col items-center text-center space-y-4">
            {/* Photo Avatar Preview */}
            <div className="relative group">
              <UserAvatar
                src={photoUrl}
                name={name || 'Staff'}
                size="xl"
                className="w-28 h-28 text-2xl font-bold ring-4 ring-amber-400/30 shadow-md"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 bg-amber-500 hover:bg-amber-400 text-slate-950 p-2.5 rounded-full shadow-lg border-2 border-white cursor-pointer transition-transform hover:scale-110"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <input disabled={photoProcessing}
              type="file"
              ref={fileInputRef}
              disabled={photoProcessing} onChange={handlePhotoUpload}
              accept="image/*"
              className="hidden"
            />

            <div>
              <h3 className="text-lg font-bold text-slate-900">{name || 'Staff Member'}</h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">{effectiveRole}</p>
              {currentStaff.employeeId && (
                <p className="text-[11px] font-mono font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full inline-block mt-2 border border-amber-200">
                  ID: {currentStaff.employeeId}
                </p>
              )}
            </div>

            <div className="w-full pt-3 border-t border-slate-100 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-2"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload New Photo</span>
              </button>
              {photoUrl && (
                <button
                  type="button"
                  onClick={() => { setPhotoUrl(''); setProfileSuccess('Photo removed. Click Save to apply.'); }}
                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="w-full text-left bg-slate-50 p-3.5 rounded-2xl border border-slate-100 text-xs space-y-2 text-slate-600">
              <div className="flex items-center gap-2 text-slate-800 font-medium">
                <Phone className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>+91 {mobile || 'N/A'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-800 font-medium">
                <Mail className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">{email || 'N/A'}</span>
              </div>
              <div className="flex items-start gap-2 text-slate-800 font-medium">
                <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{address || `${city || 'Surat'}, Gujarat`}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Editable Details & Change Password Form */}
        <div className="lg:col-span-7 space-y-6">
          {/* Profile Details Edit Form */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-amber-500" />
              <span>Staff Profile Details</span>
            </h3>

            {profileSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="font-medium">{profileSuccess}</span>
              </div>
            )}

            {photoProcessing && <p className="text-xs text-slate-500">Optimizing photo…</p>}
          {profileError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-semibold">{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Full Staff Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter staff full name"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Mobile Number (+91) *</label>
                  <input
                    type="text"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@company.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">City / Headquarters</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Surat, Gujarat"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Address & Location Details</label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter shop address, factory unit, or residence address details..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={profileLoading}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 text-xs"
              >
                <CheckCircle2 className="w-4 h-4 text-amber-400" />
                <span>{profileLoading ? 'Saving Profile...' : 'Save Profile Details'}</span>
              </button>
            </form>
          </div>

          {/* Change Password Card */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-500" />
                <span>Password Change Rights</span>
              </h3>
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                Security
              </span>
            </div>

            {passSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="font-medium">{passSuccess}</span>
              </div>
            )}

            {passError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-bold">{passError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4 text-xs" autoComplete="off">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Enter Old Password *</label>
                <div className="relative">
                  <input
                    type={showOldPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Enter current password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPass(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showOldPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Set New Password *</label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Minimum 4 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Confirm New Password *</label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-500 font-medium text-slate-800 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={passLoading}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 text-xs"
                >
                  <Lock className="w-4 h-4" />
                  <span>{passLoading ? 'Resetting Password...' : 'Save & Reset Password'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
