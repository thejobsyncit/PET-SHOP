import React, { useState, useEffect } from 'react';
import {
  User, Mail, Phone, Lock, Eye, EyeOff, Save, ShieldCheck,
  KeyRound, ArrowRight, X, CheckCircle2, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';

const ProfileSettingsView = ({ user, token, onProfileUpdated }) => {
  const [fullName, setFullName] = useState(user?.name || user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || user?.mobile || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Forgot Password Reset Link Modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState(user?.email || '');
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [resetLinkSentInfo, setResetLinkSentInfo] = useState(null);

  useEffect(() => {
    setFullName(user?.name || user?.fullName || '');
    setPhone(user?.phone || user?.mobile || '');
    setResetEmail(user?.email || '');
  }, [user?.name, user?.fullName, user?.phone, user?.mobile, user?.email]);

  const getHeaders = () => {
    const activeToken =
      token ||
      sessionStorage.getItem('joshpetshub_crm_token') ||
      localStorage.getItem('joshpetshub_token') ||
      localStorage.getItem('joshpetshub_crm_token') ||
      '';
    return {
      'Content-Type': 'application/json',
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {})
    };
  };

  const isCrmUser = Boolean(
    user?.roleId ||
    user?.role_id ||
    user?.department ||
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/crm'))
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full Name is required.');
      return;
    }
    setSavingProfile(true);
    try {
      const endpoint = isCrmUser ? '/crm/profile' : '/auth/profile';
      const payload = isCrmUser
        ? { name: fullName.trim(), phone: phone.trim() }
        : { name: fullName.trim(), mobile: phone.trim(), phone: phone.trim() };
      const res = await apiRequest(endpoint, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      if (res?.success) {
        const updatedUser = res.user || res;
        if (!isCrmUser && updatedUser && typeof updatedUser === 'object') {
          try {
            const existing = JSON.parse(localStorage.getItem('joshpetshub_user') || '{}');
            localStorage.setItem('joshpetshub_user', JSON.stringify({ ...existing, ...updatedUser }));
          } catch (_) {}
        }
        toast.success('Profile details updated successfully!');
        if (onProfileUpdated) {
          onProfileUpdated(updatedUser);
        }
      } else {
        toast.error(res?.message || 'Failed to update profile.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 32) {
      toast.error('Password must be between 8 and 32 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirm password do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const endpoint = isCrmUser ? '/crm/change-password' : '/auth/profile';
      const payload = isCrmUser
        ? { currentPassword, newPassword }
        : { currentPassword, newPassword, confirmPassword };
      const res = await apiRequest(endpoint, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      if (res?.success) {
        toast.success('Password updated successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        toast.error(res?.message || 'Failed to update password.');
      }
    } catch (err) {
      toast.error(err?.message || 'Current password is incorrect or update failed.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSendResetLink = async (e) => {
    e.preventDefault();
    const targetEmail = (user?.email || resetEmail || '').trim();
    if (!targetEmail) {
      toast.error('Registered email address is required.');
      return;
    }
    setSendingResetLink(true);
    setResetLinkSentInfo(null);
    try {
      const res = await apiRequest('/crm/forgot-password-link', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ email: targetEmail })
      });
      if (res?.success) {
        toast.success(`Reset link sent to ${targetEmail}!`);
        setResetLinkSentInfo({
          email: targetEmail,
          simulated: Boolean(res.simulated),
          resetUrl: res.resetUrl || null
        });
      } else {
        toast.error(res?.message || 'Could not send reset link.');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to send reset link.');
    } finally {
      setSendingResetLink(false);
    }
  };

  const displayName = user?.name || user?.fullName || 'User';
  const initial = displayName.charAt(0).toUpperCase();
  const roleSubtitle = [user?.department, user?.roleName || user?.role]
    .filter(Boolean)
    .join(' • ') || 'Account Member';

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Page Title */}
      <div>
        <h2 className="text-2xl font-bold text-[#0F2E23] tracking-tight">Profile Settings</h2>
        <p className="text-xs text-slate-500 mt-1">
          Manage your personal details, password, and security preferences.
        </p>
      </div>

      {/* Top Profile Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 flex flex-col sm:flex-row items-center gap-5">
        <div className="w-20 h-20 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center text-2xl font-extrabold shrink-0 shadow-2xs">
          {initial}
        </div>
        <div className="text-center sm:text-left space-y-1.5">
          <h3 className="text-xl font-extrabold text-slate-900 tracking-tight uppercase">{displayName}</h3>
          <p className="text-xs font-medium text-slate-500">{roleSubtitle}</p>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
            <ShieldCheck size={13} /> Active Account
          </span>
        </div>
      </div>

      {/* Two Column Grid: Personal Information + Security & Password */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Personal Information */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2.5">
            <User size={16} className="text-blue-600" />
            <h4 className="font-bold text-sm text-slate-900">Personal Information</h4>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 cursor-not-allowed"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Managed by IT Admin. Cannot be edited directly.</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full pl-10 pr-4 py-2.5 rounded-full border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Required for internal directory and emergency notifications.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save size={14} />
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>

        {/* Security & Password */}
        <form
          onSubmit={handleUpdatePassword}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2.5">
            <Lock size={16} className="text-rose-500" />
            <h4 className="font-bold text-sm text-slate-900">Security & Password</h4>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Current Password <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(user?.email || '');
                    setResetLinkSentInfo(null);
                    setShowResetModal(true);
                  }}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-4 pr-10 py-2.5 rounded-full border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full pl-4 pr-10 py-2.5 rounded-full border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Confirm New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-4 pr-10 py-2.5 rounded-full border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={updatingPassword}
                className="w-full py-3 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {updatingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Reset Password Email Link Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-7 relative border border-slate-100">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="absolute right-5 top-5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={18} />
            </button>

            <h3 className="text-xl font-extrabold text-slate-900">Reset Password</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Enter your registered email address and we&apos;ll send you a secure link to reset your password.
            </p>

            <form onSubmit={handleSendResetLink} className="mt-5 space-y-4">
              <div className="relative">
                <Mail size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  readOnly={Boolean(user?.email)}
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="your.email@domain.com"
                  className="w-full pl-11 pr-4 py-3 rounded-full border border-slate-200 text-xs font-medium text-slate-900 bg-slate-50/50 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <button
                type="submit"
                disabled={sendingResetLink}
                className="w-full py-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {sendingResetLink ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Sending Reset Link...
                  </>
                ) : (
                  <>
                    Send Reset Link <ArrowRight size={14} />
                  </>
                )}
              </button>
            </form>

            {resetLinkSentInfo && (
              <div className="mt-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                  Reset link sent to {resetLinkSentInfo.email}
                </div>
                <p className="text-[11px] text-emerald-800">
                  Open the link in your inbox to set a new password for your account.
                </p>
                {resetLinkSentInfo.simulated && resetLinkSentInfo.resetUrl && (
                  <a
                    href={resetLinkSentInfo.resetUrl}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 underline mt-1"
                  >
                    <KeyRound size={12} /> Open Reset Link (Dev Preview)
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileSettingsView;
