import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  CloudOff,
  Download,
  KeyRound,
  LogOut,
  Mail,
  MessageSquareCode,
  Phone,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import {
  studioFetchAuthMethods,
  type ClientAuthMethods,
  type ClientOtpChallenge,
} from '../../utils/localAuthStore';
import type { AppRoute } from '../../utils/router';
import { exportStudioBackup, importStudioBackup } from '../../utils/studioBackup';

interface SignInPageProps {
  onNavigate: (route: AppRoute) => void;
}

type SignInMethodTab = 'email_otp' | 'phone_otp' | 'password';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+81', label: 'JP (+81)' },
  { code: '+49', label: 'DE (+49)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: 'custom', label: 'Custom +Code' },
];

export function SignInPage({ onNavigate }: SignInPageProps) {
  const {
    user,
    localProfileName,
    firebaseEnabled,
    setLocalProfileName,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    changePassword,
    sendOtpCode,
    verifyOtpCode,
    updateDisplayName,
    logout,
    deleteAccount,
  } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const { showToast } = useToast();

  const [authMethods, setAuthMethods] = useState<ClientAuthMethods>({
    password: true,
    emailOtp: false,
    phoneOtp: false,
  });
  const [authMethod, setAuthMethod] = useState<SignInMethodTab>('password');
  const [passwordSubMode, setPasswordSubMode] = useState<'login' | 'signup'>('login');
  const [pwIdType, setPwIdType] = useState<'email' | 'phone'>('email');

  // Password auth fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Email OTP fields
  const [otpEmail, setOtpEmail] = useState('');
  const [otpEmailName, setOtpEmailName] = useState('');

  // Mobile OTP fields
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpPhoneName, setOtpPhoneName] = useState('');

  // Shared OTP verification challenge state
  const [activeChallenge, setActiveChallenge] = useState<ClientOtpChallenge | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Account management state
  const [guestDraftName, setGuestDraftName] = useState(localProfileName);
  const [newName, setNewName] = useState(user?.displayName || '');
  const [currentPw, setCurrentPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNewName(user?.displayName || '');
  }, [user?.displayName]);

  useEffect(() => {
    let active = true;
    studioFetchAuthMethods().then((methods) => {
      if (!active) return;
      setAuthMethods(methods);
      if (!methods.emailOtp && authMethod === 'email_otp') setAuthMethod('password');
      if (!methods.phoneOtp && authMethod === 'phone_otp') setAuthMethod('password');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const buildPhoneTarget = () => {
    const clean = phoneDigits.trim();
    if (countryCode === 'custom') {
      return clean.startsWith('+') ? clean : `+${clean}`;
    }
    return clean.startsWith('+') ? clean : `${countryCode}${clean.replace(/^0+/, '')}`;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const channel = authMethod === 'phone_otp' ? 'phone' : 'email';
      const target = channel === 'phone' ? buildPhoneTarget() : otpEmail.trim();
      const challenge = await sendOtpCode(channel, target);
      setActiveChallenge(challenge);
      setOtpCode('');
      setResendCooldown(15);
      showToast(`Sent 6-digit verification code to ${challenge.maskedTarget}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChallenge) return;
    setError('');
    setBusy(true);
    try {
      const displayName =
        activeChallenge.channel === 'phone' ? otpPhoneName.trim() : otpEmailName.trim();
      await verifyOtpCode({
        challengeToken: activeChallenge.challengeToken,
        code: otpCode.trim(),
        target: activeChallenge.normalizedTarget,
        displayName: displayName || undefined,
      });
      setActiveChallenge(null);
      setOtpCode('');
      showToast(
        activeChallenge.channel === 'phone'
          ? 'Mobile number verified! Signed in to your private studio.'
          : 'Email verified! Signed in to your private studio.',
        'success',
      );
      onNavigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const identifier = pwIdType === 'phone' ? buildPhoneTarget() : email.trim();
    try {
      if (passwordSubMode === 'login') {
        await signInWithEmail(identifier, password);
        showToast('Signed in to your private AAKSHA studio.', 'success');
        onNavigate('/dashboard');
      } else {
        await signUpWithEmail(name, identifier, password);
        showToast('Account created! Sessions stay isolated to your account.', 'success');
        onNavigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google.', 'success');
      onNavigate('/dashboard');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (/unauthorized-domain|operation-not-allowed|popup-blocked|configuration-not-found/i.test(raw)) {
        setError('Google sign-in is unavailable from this browser host. Use Email OTP, Mobile OTP, or Email & Password above.');
      } else if (/popup-closed-by-user/i.test(raw)) {
        setError('Google sign-in popup was closed before completing.');
      } else {
        setError('Unable to complete Google sign-in right now. Try Email OTP, Mobile OTP, or Email & Password.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLocalProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalProfileName(guestDraftName);
    showToast(
      guestDraftName.trim()
        ? `Guest display name saved as ${guestDraftName.trim()} (browser-only).`
        : 'Returned to anonymous Guest Mode.',
      'success',
    );
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportStudioBackup(localProfileName);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aaksha-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported portable studio backup (.json).', 'success');
    } catch {
      showToast('Failed to export local backup.', 'error');
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const restored = await importStudioBackup(text);
      if (restored.localProfileName) {
        setLocalProfileName(restored.localProfileName);
        setGuestDraftName(restored.localProfileName);
      }
      showToast(
        `Restored ${restored.sessionCount} coaching session(s) and studio preferences.`,
        'success',
      );
      onNavigate('/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup file.', 'error');
    }
  };

  const passwordTabs: Array<'login' | 'signup'> = ['login', 'signup'];

  const isChallengeForActiveTab =
    Boolean(activeChallenge) &&
    ((authMethod === 'email_otp' && activeChallenge?.channel === 'email') ||
      (authMethod === 'phone_otp' && activeChallenge?.channel === 'phone'));

  const availableTabs = [
    ...(authMethods.emailOtp ? [{ id: 'email_otp' as const, label: 'Email OTP', icon: Mail }] : []),
    ...(authMethods.phoneOtp ? [{ id: 'phone_otp' as const, label: 'Mobile OTP', icon: Smartphone }] : []),
    { id: 'password' as const, label: 'Password', icon: KeyRound },
  ];

  const methodLabels = [
    'Email · Mobile Number',
    ...(authMethods.emailOtp ? ['Email OTP'] : []),
    ...(authMethods.phoneOtp ? ['Mobile OTP'] : []),
    ...(firebaseEnabled ? ['Google'] : []),
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div>
        <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <Shield className="h-3.5 w-3.5" />
          {methodLabels.join(' · ')}
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl theme-text-primary">
          {user ? 'Your AAKSHA Studio Account' : 'Sign In to Your Studio'}
        </h1>
        <p className="mt-1 text-sm theme-text-secondary max-w-2xl">
          Sign in with your studio account or continue right away in Guest Mode with private local history.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <motion.div
          initial={effectiveReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="studio-card rounded-3xl p-5 sm:p-6 lg:col-span-7 space-y-5"
        >
          {user ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3.5">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-2xl font-bold text-lg shadow-sm"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {(user.displayName || user.email || user.phoneNumber || 'U')[0].toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold theme-text-primary truncate">
                    {user.displayName || 'AAKSHA Photographer'}
                  </h2>
                  <p className="text-xs theme-text-muted truncate">
                    {user.email || user.phoneNumber}
                    {user.verifiedVia && (
                      <span className="theme-pill-success ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                        Verified ({user.verifiedVia === 'phone_otp' ? 'Mobile OTP' : user.verifiedVia === 'email_otp' ? 'Email OTP' : user.verifiedVia})
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {error && (
                <div role="alert" className="theme-pill-danger rounded-xl p-3 text-xs">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="profile-display-name" className="mb-1 block text-xs font-medium theme-text-muted">
                  Display Name
                </label>
                <div className="flex gap-2">
                  <input
                    id="profile-display-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={user.displayName || 'Your name'}
                    className="theme-input flex-1 rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy || !newName.trim()}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await updateDisplayName(newName);
                        showToast('Display name updated.', 'success');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Update failed.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="theme-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="theme-pill-success rounded-xl p-3.5 text-xs flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="theme-text-primary">
                    Server-verified session active. Your preferences and coaching history stay isolated to your verified account on this device.
                  </span>
                </div>

                {user.verifiedVia === 'password' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setError('');
                      setBusy(true);
                      try {
                        await changePassword(currentPw, nextPw);
                        setCurrentPw('');
                        setNextPw('');
                        showToast('Account password updated.', 'success');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Password change failed.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-2xl theme-bg-subtle border theme-border p-4 space-y-2.5"
                  >
                    <div className="text-xs font-semibold theme-text-primary">Change Password</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={currentPw}
                        onChange={(e) => setCurrentPw(e.target.value)}
                        placeholder="Current password"
                        className="theme-input rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={nextPw}
                        onChange={(e) => setNextPw(e.target.value)}
                        placeholder="New password (6+ chars)"
                        className="theme-input rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="theme-btn-secondary rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                    >
                      Update Password
                    </button>
                  </form>
                )}
              </div>

              <div className="rounded-2xl theme-bg-subtle border theme-border p-4 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs theme-text-secondary">
                  Portable JSON Backup (sessions &amp; preferences)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportBackup(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5 theme-text-accent" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <Upload className="h-3.5 w-3.5 theme-text-accent" />
                    Restore
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t theme-border">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (!window.confirm('Delete this studio account permanently?')) return;
                    setBusy(true);
                    try {
                      await deleteAccount();
                      showToast('Account removed.', 'info');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to delete account.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium theme-text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Account
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await logout();
                    showToast('Signed out. Switched to Guest Mode.', 'info');
                  }}
                  className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {availableTabs.length > 1 && (
                <div
                  className={`grid gap-1.5 rounded-2xl theme-bg-subtle border theme-border p-1 ${
                    availableTabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                  role="tablist"
                  aria-label="Choose sign-in verification method"
                >
                  {availableTabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = authMethod === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setAuthMethod(tab.id);
                          setError('');
                        }}
                        className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-semibold transition-colors ${
                          active ? 'text-white' : 'theme-text-muted hover:theme-text-primary'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={effectiveReducedMotion ? undefined : 'signin-method-pill'}
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="studio-gradient-cta absolute inset-0 rounded-xl"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {error && (
                <div role="alert" className="theme-pill-danger rounded-xl p-3 text-xs">
                  {error}
                </div>
              )}

              <AnimatePresence mode="wait">
                {/* EMAIL OTP OR MOBILE OTP FLOW */}
                {authMethod !== 'password' ? (
                  <motion.div
                    key={authMethod}
                    initial={effectiveReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={effectiveReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-4"
                  >
                    {!isChallengeForActiveTab ? (
                      <form onSubmit={handleSendOtp} className="space-y-3.5">
                        {authMethod === 'email_otp' ? (
                          <>
                            <div>
                              <label htmlFor="otp-email-input" className="mb-1 block text-xs theme-text-muted">
                                Email Address
                              </label>
                              <div className="relative">
                                <Mail className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                                <input
                                  id="otp-email-input"
                                  type="email"
                                  required
                                  value={otpEmail}
                                  onChange={(e) => setOtpEmail(e.target.value)}
                                  placeholder="you@example.com"
                                  className="theme-input w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                                />
                              </div>
                            </div>
                            <div>
                              <label htmlFor="otp-email-name" className="mb-1 block text-xs theme-text-muted">
                                Display Name (optional)
                              </label>
                              <div className="relative">
                                <User className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                                <input
                                  id="otp-email-name"
                                  type="text"
                                  value={otpEmailName}
                                  onChange={(e) => setOtpEmailName(e.target.value)}
                                  placeholder="Name shown in your studio"
                                  className="theme-input w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                                />
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <label htmlFor="otp-phone-digits" className="mb-1 block text-xs theme-text-muted">
                                Mobile Number (with Country Code)
                              </label>
                              <div className="flex gap-2">
                                <select
                                  aria-label="Country calling code"
                                  value={countryCode}
                                  onChange={(e) => setCountryCode(e.target.value)}
                                  className="theme-input rounded-xl px-2.5 py-2.5 text-xs font-medium shrink-0"
                                >
                                  {COUNTRY_CODES.map((c) => (
                                    <option key={c.code} value={c.code}>
                                      {c.label}
                                    </option>
                                  ))}
                                </select>
                                <div className="relative flex-1">
                                  <Phone className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                                  <input
                                    id="otp-phone-digits"
                                    type="tel"
                                    required
                                    value={phoneDigits}
                                    onChange={(e) => setPhoneDigits(e.target.value)}
                                    placeholder={countryCode === 'custom' ? '+919876543210' : '9876543210'}
                                    className="theme-input w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                                  />
                                </div>
                              </div>
                            </div>
                            <div>
                              <label htmlFor="otp-phone-name" className="mb-1 block text-xs theme-text-muted">
                                Display Name (optional)
                              </label>
                              <div className="relative">
                                <User className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                                <input
                                  id="otp-phone-name"
                                  type="text"
                                  value={otpPhoneName}
                                  onChange={(e) => setOtpPhoneName(e.target.value)}
                                  placeholder="Name shown in your studio"
                                  className="theme-input w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                                />
                              </div>
                            </div>
                          </>
                        )}

                        <button
                          type="submit"
                          disabled={busy}
                          className="studio-gradient-cta w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold disabled:opacity-50"
                        >
                          <MessageSquareCode className="h-4 w-4" />
                          {busy
                            ? 'Sending Verification Code…'
                            : authMethod === 'email_otp'
                              ? 'Send Email Verification Code'
                              : 'Send Mobile SMS OTP'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyOtp} className="space-y-4">
                        <div className="rounded-2xl theme-bg-subtle border theme-border p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold theme-text-primary">
                              Enter 6-Digit Code sent to {activeChallenge?.maskedTarget}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveChallenge(null);
                                setOtpCode('');
                                setError('');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium theme-text-accent hover:underline"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Change
                            </button>
                          </div>
                          <p className="theme-text-muted text-[11px]">
                            Code expires in 5 minutes (up to 5 verification attempts).
                          </p>
                        </div>

                        <div>
                          <label htmlFor="otp-code-input" className="mb-1 block text-xs theme-text-muted">
                            6-Digit Verification Code
                          </label>
                          <input
                            id="otp-code-input"
                            type="text"
                            inputMode="numeric"
                            pattern="\d{6}"
                            maxLength={6}
                            required
                            autoComplete="one-time-code"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="123456"
                            className="theme-input w-full rounded-xl px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.45em]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={busy || otpCode.length !== 6}
                            className="studio-gradient-cta flex-1 rounded-xl py-2.5 text-sm font-bold disabled:opacity-45"
                          >
                            {busy ? 'Verifying…' : 'Verify & Sign In'}
                          </button>

                          <button
                            type="button"
                            disabled={busy || resendCooldown > 0}
                            onClick={() => handleSendOtp()}
                            className="theme-btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-45"
                          >
                            {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend Code'}
                          </button>
                        </div>
                      </form>
                    )}
                  </motion.div>
                ) : (
                  /* PASSWORD SIGN IN / REGISTER */
                  <motion.div
                    key="password"
                    initial={effectiveReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={effectiveReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className="space-y-3">
                      <div className="flex gap-1 rounded-xl theme-bg-subtle p-1 text-xs">
                        {passwordTabs.map((tab) => {
                          const active = passwordSubMode === tab;
                          return (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => {
                                setPasswordSubMode(tab);
                                setError('');
                              }}
                              className={`flex-1 rounded-lg py-1.5 font-medium transition-colors ${
                                active
                                  ? 'theme-pill-accent font-semibold'
                                  : 'theme-text-muted hover:theme-text-primary'
                              }`}
                            >
                              {tab === 'login' ? 'Sign In' : 'Create Account'}
                            </button>
                          );
                        })}
                      </div>

                      <div
                        className="grid grid-cols-2 gap-1.5 rounded-xl theme-bg-subtle border theme-border p-1 text-xs"
                        role="group"
                        aria-label="Choose Email or Mobile Number"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPwIdType('email');
                            setError('');
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
                            pwIdType === 'email'
                              ? 'studio-gradient-cta text-white shadow-sm'
                              : 'theme-text-muted hover:theme-text-primary'
                          }`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Email
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPwIdType('phone');
                            setError('');
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
                            pwIdType === 'phone'
                              ? 'studio-gradient-cta text-white shadow-sm'
                              : 'theme-text-muted hover:theme-text-primary'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          Mobile Number
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handlePasswordSubmit} className="mt-3.5 space-y-3">
                      {passwordSubMode === 'signup' && (
                        <div>
                          <label htmlFor="pw-name" className="mb-1 block text-xs theme-text-muted">
                            Full Name
                          </label>
                          <div className="relative">
                            <User className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                            <input
                              id="pw-name"
                              type="text"
                              required
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Your name"
                              className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                            />
                          </div>
                        </div>
                      )}

                      {pwIdType === 'email' ? (
                        <div>
                          <label htmlFor="pw-email" className="mb-1 block text-xs theme-text-muted">
                            Email
                          </label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                            <input
                              id="pw-email"
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="pw-phone-digits" className="mb-1 block text-xs theme-text-muted">
                            Mobile Number (with Country Code)
                          </label>
                          <div className="flex gap-2">
                            <select
                              aria-label="Country calling code"
                              value={countryCode}
                              onChange={(e) => setCountryCode(e.target.value)}
                              className="theme-input rounded-xl px-2.5 py-2 text-xs font-medium shrink-0"
                            >
                              {COUNTRY_CODES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                            <div className="relative flex-1">
                              <Phone className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                              <input
                                id="pw-phone-digits"
                                type="tel"
                                required
                                value={phoneDigits}
                                onChange={(e) => setPhoneDigits(e.target.value)}
                                placeholder={countryCode === 'custom' ? '+919876543210' : '9876543210'}
                                className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div>
                        <label htmlFor="pw-pass" className="mb-1 block text-xs theme-text-muted">
                          Password
                        </label>
                        <div className="relative">
                          <KeyRound className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                          <input
                            id="pw-pass"
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 6 characters"
                            className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="studio-gradient-cta w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-50"
                      >
                        {busy
                          ? 'Please wait…'
                          : passwordSubMode === 'login'
                            ? 'Sign In'
                            : 'Create Studio Account'}
                      </button>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>

              {firebaseEnabled ? (
                <>
                  <div className="my-2 flex items-center gap-3 text-xs theme-text-muted">
                    <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                    <span>or</span>
                    <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="theme-btn-secondary w-full rounded-xl py-2.5 text-sm font-medium disabled:opacity-50"
                  >
                    Continue with Google
                  </button>
                </>
              ) : (
                <div className="rounded-2xl theme-bg-subtle border theme-border p-3 text-[11px] theme-text-muted flex items-start gap-2">
                  <CloudOff className="h-4 w-4 shrink-0 mt-0.5 theme-text-accent" />
                  <span>
                    Sign in with Email or Mobile Number &amp; Password to keep an isolated workspace per account, or explore in Guest Mode.
                  </span>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Side Info + Guest Mode & Portable Backup Card */}
        <motion.div
          initial={effectiveReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="studio-card rounded-3xl p-5 sm:p-6 space-y-4 lg:col-span-5 text-xs"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm theme-text-primary">
              <Sparkles className="h-4 w-4 theme-text-accent" />
              Guest Mode &amp; Portable Backup
            </div>
            <p className="theme-text-secondary leading-relaxed">
              Prefer shooting immediately without verification? Set an optional guest display name or export your local history any time.
            </p>
            <form onSubmit={handleSaveLocalProfile} className="space-y-2.5">
              <label htmlFor="guest-name-input" className="sr-only">
                Optional Guest Display Name
              </label>
              <input
                id="guest-name-input"
                type="text"
                value={guestDraftName}
                onChange={(e) => setGuestDraftName(e.target.value)}
                placeholder="Guest display name (optional)"
                className="theme-input w-full rounded-xl px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="theme-btn-secondary rounded-xl px-3 py-2 text-xs font-semibold">
                  Save Guest Name
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/studio')}
                  className="theme-btn-secondary rounded-xl px-3 py-2 text-xs font-medium"
                >
                  Open Camera Studio →
                </button>
              </div>
            </form>
          </div>

          {!user && (
            <div className="border-t theme-border pt-3 space-y-2">
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportBackup(f);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5 theme-text-accent" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="theme-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  <Upload className="h-3.5 w-3.5 theme-text-accent" />
                  Restore JSON
                </button>
              </div>
            </div>
          )}

          <div className="border-t theme-border pt-3 space-y-1.5 theme-text-secondary">
            <div className="font-semibold theme-text-primary">Account Protection</div>
            <p>• Verification codes are single-use, expire automatically after 5 minutes, and limit invalid attempts.</p>
            <p>• Your saved photos stay private in your browser unless you explicitly analyze a frame or export a backup.</p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
