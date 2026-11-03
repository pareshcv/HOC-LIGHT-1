import React, { useState, useEffect, useRef } from 'react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { useCatalogue } from '../../context/CatalogueContext';
import { DynamicBrandLogo } from '../logos/DynamicBrandLogo';
import { INVALID_LOGIN_MESSAGE } from '../../utils/authMessages';
import { getLoginEnterAction } from '../../utils/loginKeyboardUtils';
import { 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  ShieldCheck, 
  RefreshCw, 
  X, 
  AlertCircle, 
  CheckCircle2, 
  MessageSquare, 
  ExternalLink,
  Briefcase
} from 'lucide-react';

export interface AuthPortalProps {
  initialTab?: string;
  onAuthSuccess?: (role?: string) => void;
  onClose?: () => void;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({ 
  initialTab, 
  onAuthSuccess, 
  onClose 
}) => {
  const { 
    isAuthenticated,
    isAuthModalOpen,
    closeAuthModal,
    loginUnified,
    requestCustomerForgotOtp,
    resetCustomerPassword
  } = useCustomerAuth();

  const { requestResetOtp, verifyOtpAndResetPassword } = useCatalogue();

  // Mode: 'login' | 'forgot_password' | 'register'
  const [authMode, setAuthMode] = useState<'login' | 'forgot_password' | 'register'>(
    initialTab === 'register' ? 'register' : initialTab === 'forgot_password' ? 'forgot_password' : 'login'
  );
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const loginIdentifierRef = useRef<HTMLInputElement>(null);
  const loginPasswordRef = useRef<HTMLInputElement>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  useEffect(() => {
    if (initialTab === 'register') {
      setAuthMode('register');
    } else if (initialTab === 'forgot_password') {
      setAuthMode('forgot_password');
    } else {
      setAuthMode('login');
    }
  }, [initialTab]);

  const handleClose = () => {
    if (onClose) {
      onClose();
    }
    closeAuthModal();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (loginError) setLoginError('');
        else handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, closeAuthModal, loginError]);

  // Forgot Password / OTP Reset States
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [otpWhatsappUrl, setOtpWhatsappUrl] = useState<string | null>(null);

  // If user is already authenticated and modal is not forced open, hide
  if (isAuthenticated && !isAuthModalOpen) {
    return null;
  }

  // Unified Single Login Submission
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);

    const cleanId = loginIdentifier.trim();
    const cleanPass = loginPassword.trim();

    if (!cleanId) {
      setLoginLoading(false);
      setLoginError(INVALID_LOGIN_MESSAGE);
      return;
    }

    if (!cleanPass) {
      setLoginLoading(false);
      loginPasswordRef.current?.focus();
      return;
    }

    const res = await loginUnified(cleanId, cleanPass, rememberMe);
    setLoginLoading(false);

    if (!res.success) {
      setLoginError(INVALID_LOGIN_MESSAGE);
    } else {
      window.dispatchEvent(new Event('hoc-login-success'));
      closeAuthModal();
      onAuthSuccess?.(res.role);
    }
  };



  // Handle Forgot Password Request
  const handleForgotPassRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotMessage('');
    if (!forgotIdentifier.trim()) {
      setForgotError('Please enter your registered mobile number, email, or User ID.');
      return;
    }

    setForgotLoading(true);
    // Try admin reset first if admin identifier entered
    if (
      forgotIdentifier.trim().toLowerCase() === 'admin' || 
      forgotIdentifier.trim().toLowerCase().includes('lactoenterprise') || 
      forgotIdentifier.trim().includes('6356771469')
    ) {
      const adminRes = await requestResetOtp(forgotIdentifier.trim());
      setForgotLoading(false);
      if (adminRes.success) {
        if (adminRes.whatsappUrl) setOtpWhatsappUrl(adminRes.whatsappUrl);
        setForgotStep('verify');
        setForgotMessage(`Security OTP sent to registered Admin Mobile (${adminRes.maskedMobile || '6356771469'}).`);
        return;
      }
    }

    // Customer / Member forgot OTP
    const res = await requestCustomerForgotOtp(forgotIdentifier.trim());
    setForgotLoading(false);
    if (!res.success) {
      setForgotError(res.error || 'No active account found with this identifier.');
    } else {
      if (res.whatsappUrl) setOtpWhatsappUrl(res.whatsappUrl);
      setForgotStep('verify');
      setForgotMessage(`Reset OTP sent to ${res.maskedMobile || forgotIdentifier.trim()}. Enter OTP and your new password.`);
    }
  };

  // Handle Forgot Password Reset
  const handleForgotPassReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotOtpCode || !forgotNewPassword) {
      setForgotError('OTP code and new password are required.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('Passwords do not match.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError('Password must be at least 6 characters long.');
      return;
    }

    setForgotLoading(true);

    // If admin reset
    if (
      forgotIdentifier.trim().toLowerCase() === 'admin' || 
      forgotIdentifier.trim().toLowerCase().includes('lactoenterprise') || 
      forgotIdentifier.trim().includes('6356771469')
    ) {
      const adminRes = await verifyOtpAndResetPassword(forgotOtpCode.trim(), forgotNewPassword);
      setForgotLoading(false);
      if (adminRes.success) {
        setForgotMessage('Administrator password reset successfully! You can now log in.');
        setTimeout(() => {
          setLoginIdentifier(forgotIdentifier);
          setLoginPassword(forgotNewPassword);
          setAuthMode('login');
          setForgotStep('request');
        }, 1200);
        return;
      } else {
        setForgotError(adminRes.error || 'Invalid or expired OTP code.');
        return;
      }
    }

    const res = await resetCustomerPassword(forgotIdentifier.trim(), forgotOtpCode.trim(), forgotNewPassword);
    setForgotLoading(false);
    if (!res.success) {
      setForgotError(res.error || 'Password reset failed. Invalid or expired OTP.');
    } else {
      setForgotMessage('Password reset successfully! You can now log in.');
      setTimeout(() => {
        setLoginIdentifier(forgotIdentifier);
        setLoginPassword(forgotNewPassword);
        setAuthMode('login');
        setForgotStep('request');
      }, 1200);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md p-1.5 sm:p-4 overflow-y-auto cursor-pointer"
      data-theme-overlay="true"
      onClick={handleClose}
      id="auth-portal-backdrop"
    >
      {loginError && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" data-theme-overlay="true" onClick={event => event.stopPropagation()}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="login-error-title" aria-describedby="login-error-description" data-theme-surface-level="3" className="w-full max-w-sm rounded-2xl border border-red-200 bg-white p-5 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 id="login-error-title" className="text-base font-extrabold text-slate-900">Login Failed</h2>
                <p id="login-error-description" className="mt-1 text-sm font-semibold text-slate-700">{INVALID_LOGIN_MESSAGE}</p>
              </div>
            </div>
            <button type="button" autoFocus onClick={() => setLoginError('')} className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2">OK</button>
          </div>
        </div>
      )}
      <div 
        data-theme-surface-level="2"
        className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto cursor-default animate-in fade-in zoom-in-95 duration-200"
        id="auth-portal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Banner */}
        <div data-theme-navigation className="bg-slate-950 text-white px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="bg-white px-1.5 py-0.5 rounded-lg border border-slate-200/80 shadow-xs shrink-0 flex items-center justify-center">
                <DynamicBrandLogo type="hoc" variant="compact" className="h-5 sm:h-6 w-auto object-contain" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 data-theme-foreground="navigation" className="text-xs sm:text-sm font-bold text-white tracking-tight leading-snug">
                    Lacto Enterprise & HOC Light
                  </h2>
                </div>
                <p data-theme-foreground="navigation" className="text-[10px] text-slate-300">
                  Authorized Sign In
                </p>
              </div>
            </div>

            {/* Always-visible prominent close button */}
            <button
              type="button"
              onClick={handleClose}
              data-theme-foreground="navigation"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/15 active:scale-95 transition-all cursor-pointer border border-white/10 flex items-center justify-center shrink-0 shadow-xs"
              title="Close (Esc)"
              aria-label="Close"
              id="auth-portal-close-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 max-h-[82vh] overflow-y-auto">

          {/* 1. SINGLE UNIVERSAL SIGN IN (NO TABS, SHORT & CLEAN) */}
          {authMode === 'login' && (
            <div className="space-y-3.5">
              <div className="pb-0.5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Sign In</h3>
              </div>

              <form
                onSubmit={handleLoginSubmit}
                onKeyDownCapture={(event) => {
                  const field = event.target === loginIdentifierRef.current ? 'identifier' : event.target === loginPasswordRef.current ? 'password' : null;
                  const action = getLoginEnterAction(event.key, field, event.nativeEvent.isComposing);
                  if (action === 'ignore') return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (action === 'focus-password') loginPasswordRef.current?.focus();
                  else if (!loginLoading) event.currentTarget.requestSubmit();
                }}
                className="space-y-3.5"
                autoComplete="off"
                noValidate
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    User ID / Mobile Number *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      ref={loginIdentifierRef}
                      type="text"
                      required
                      autoComplete="off"
                      placeholder="Enter User ID or Mobile"
                      enterKeyHint="next"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      className="bg-white text-slate-900 placeholder:text-slate-400 w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-xs"
                      id="universal-login-identifier"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotIdentifier(loginIdentifier);
                        setForgotError('');
                        setForgotMessage('');
                        setAuthMode('forgot_password');
                      }}
                      className="text-[11px] text-amber-700 hover:text-amber-800 font-semibold hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      ref={loginPasswordRef}
                      enterKeyHint="go"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Enter password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="bg-white text-slate-900 placeholder:text-slate-400 w-full pl-9 pr-9 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-xs"
                      id="universal-login-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-0.5">
                  <label className="flex items-center space-x-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span className="text-[11px]">Remember my session</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  data-theme-button="sign-in"
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 active:scale-98 text-amber-400 font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 text-sm mt-1"
                  id="universal-login-submit-btn"
                >
                  {loginLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4 text-amber-400" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* 2. FORGOT PASSWORD / OTP RESET */}
          {authMode === 'forgot_password' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 tracking-tight">Reset Password</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {forgotStep === 'request'
                    ? 'Enter your registered Mobile, Email, or User ID to receive a 6-digit OTP.'
                    : 'Enter the 6-digit verification code and set your new password.'}
                </p>
              </div>

              {forgotMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                  <span>{forgotMessage}</span>
                </div>
              )}

              {forgotError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  <span>{forgotError}</span>
                </div>
              )}

              {forgotStep === 'request' ? (
                <form onSubmit={handleForgotPassRequest} className="space-y-4 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1.5">
                      Registered Mobile, Email, or User ID *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter registered mobile or email"
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      className="bg-white text-slate-900 placeholder:text-slate-400 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl shadow-xs text-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    {forgotLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <span>Request Security OTP</span>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleForgotPassReset} className="space-y-3.5 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Enter 6-Digit OTP *
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      required
                      placeholder="••••••"
                      value={forgotOtpCode}
                      onChange={(e) => setForgotOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      className="bg-white text-slate-900 placeholder:text-slate-400 w-full px-3 py-2 text-base font-mono tracking-widest text-center border-2 border-slate-300 rounded-xl outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      New Password (min 6 characters) *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      className="bg-white text-slate-900 placeholder:text-slate-400 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Confirm New Password *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  {otpWhatsappUrl && (
                    <div className="pt-1">
                      <a
                        href={otpWhatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 font-semibold"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Open OTP code on WhatsApp</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs text-sm cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    {forgotLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying & Resetting...</span>
                      </>
                    ) : (
                      <span>Verify OTP & Save Password</span>
                    )}
                  </button>
                </form>
              )}

              <div className="pt-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setForgotStep('request');
                  }}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* 3. REGISTRATION NOTE (CUSTOMER REGISTRATION VIA SALES REP) */}
          {authMode === 'register' && (
            <div className="max-w-md mx-auto text-center py-4 space-y-4">
              <div className="w-14 h-14 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto">
                <Briefcase className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">B2B Customer Registration</h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                New trade customer accounts are created directly by authorized Sales Representatives.
                Please contact your assigned sales representative to register your business details and receive your login credentials.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                >
                  ← Go to Sign In
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Footer Notes & Back to Website */}
        <div data-theme-surface-level="3" className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="truncate">🔒 HOC Light & Lacto Enterprise B2B</span>
          <button
            type="button"
            onClick={handleClose}
            className="text-amber-700 hover:text-amber-900 font-bold hover:underline cursor-pointer flex items-center gap-1 text-xs shrink-0"
          >
            ← Back to Website
          </button>
        </div>
      </div>
    </div>
  );
};
