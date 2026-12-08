import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { KeyRound, LogOut, Mail, Shield, Sparkles, Trash2, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    user,
    localProfileName,
    firebaseEnabled,
    setLocalProfileName,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    updateDisplayName,
    logout,
    deleteAccount,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [guestDraftName, setGuestDraftName] = useState(localProfileName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newName, setNewName] = useState(user?.displayName || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        showToast('Signed in to your private AAKSHA studio.', 'success');
        onClose();
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password);
        showToast('Account created! Preferences & history stay private to you.', 'success');
        onClose();
      } else {
        await resetPassword(email);
        showToast('Password reset link sent to your email.', 'success');
        setMode('login');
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
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateName = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await updateDisplayName(newName);
      showToast('Profile display name updated.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your Firebase account? Local data can be cleared separately.')) {
      return;
    }
    setBusy(true);
    try {
      await deleteAccount();
      showToast('Account deleted.', 'info');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please re-login before deleting account.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLocalProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalProfileName(guestDraftName);
    showToast(
      guestDraftName.trim()
        ? `Local Studio Profile set for ${guestDraftName.trim()}.`
        : 'Returned to anonymous Guest Mode.',
      'success'
    );
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="studio-card relative w-full max-w-md rounded-3xl p-6"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-lg p-1.5 theme-text-muted hover:theme-bg-subtle hover:theme-text-primary transition"
              aria-label="Close account modal"
            >
              <X className="h-4 w-4" />
            </button>

            {user ? (
              <div>
                <div className="mb-5 flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-full font-bold text-lg"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold theme-text-primary">Account & Privacy</h3>
                    <p className="text-xs theme-text-muted">{user.email}</p>
                  </div>
                </div>

                {error && (
                  <div className="theme-pill-danger mb-3 rounded-xl p-2.5 text-xs">{error}</div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium theme-text-muted">Display Name</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder={user.displayName || 'Your name'}
                        className="theme-input flex-1 rounded-xl px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleUpdateName}
                        className="theme-btn-primary rounded-xl px-3.5 py-2 text-xs disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  <div className="theme-pill-success rounded-xl p-3 text-xs flex items-start gap-2">
                    <Shield className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Your preferences, theme choice, and saved sessions are isolated under UID{' '}
                      <code>{user.uid.slice(0, 10)}...</code> with strict owner-only Firestore rules.
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t theme-border">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDeleteAccount}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium theme-text-danger hover:opacity-80"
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
                        onClose();
                      }}
                      className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>
            ) : !firebaseEnabled ? (
              <div className="space-y-4">
                <div>
                  <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                    <Sparkles className="h-3 w-3" />
                    Local Studio Profile (No Billing Needed)
                  </span>
                  <h3 className="mt-2 text-lg font-bold theme-text-primary">AAKSHA Studio Profile</h3>
                  <p className="mt-1 text-xs theme-text-secondary leading-relaxed">
                    Firebase cloud keys are not added yet, so your themes, preferences, and saved sessions are stored privately on this browser via IndexedDB.
                  </p>
                </div>

                <form onSubmit={handleSaveLocalProfile} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs theme-text-muted">
                      Your Name (for personalized studio greeting)
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                      <input
                        type="text"
                        value={guestDraftName}
                        onChange={(e) => setGuestDraftName(e.target.value)}
                        placeholder="e.g. Pratham"
                        className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                      />
                    </div>
                  </div>
                  <button type="submit" className="theme-btn-primary w-full rounded-xl py-2.5 text-sm">
                    Save Local Profile
                  </button>
                </form>

                <div className="rounded-2xl theme-bg-subtle border theme-border p-3.5 text-[11px] theme-text-secondary space-y-1.5">
                  <div className="font-semibold theme-text-primary">
                    Want Google Sign-In & Cloud Sync? (100% Free — No Card Needed)
                  </div>
                  <p className="theme-text-muted">
                    Firebase Spark Plan is free without billing: create a project at{' '}
                    <code>console.firebase.google.com</code>, enable Authentication (Google + Email/Password), add a Web App, and paste the 6 <code>VITE_FIREBASE_*</code> values in <code>.env</code> / Vercel.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="text-lg font-bold theme-text-primary">AAKSHA Account</h3>
                <p className="mt-1 text-xs theme-text-muted">
                  Sign in to sync your theme, coaching style, and history privately, or continue in Guest Mode anytime.
                </p>

                <div className="mt-4 flex gap-1 rounded-xl theme-bg-subtle p-1 text-xs">
                  {(['login', 'signup', 'reset'] as const).map((tab) => {
                    const active = mode === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setMode(tab);
                          setError('');
                        }}
                        className={`relative flex-1 rounded-lg py-1.5 font-medium transition-colors ${
                          active ? 'font-semibold' : 'theme-text-muted hover:theme-text-primary'
                        }`}
                        style={{ color: active ? 'var(--accent-fg)' : undefined }}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg"
                            style={{ backgroundColor: 'var(--accent)' }}
                          />
                        )}
                        <span className="relative z-10">
                          {tab === 'login' ? 'Sign In' : tab === 'signup' ? 'Sign Up' : 'Reset'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {error && (
                  <div className="theme-pill-danger mt-3 rounded-xl p-2.5 text-xs">{error}</div>
                )}

                <AnimatePresence mode="wait">
                  <motion.form
                    key={mode}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    onSubmit={handleSubmit}
                    className="mt-4 space-y-3"
                  >
                    {mode === 'signup' && (
                      <div>
                        <label className="mb-1 block text-xs theme-text-muted">Your Name</label>
                        <div className="relative">
                          <User className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Aarav Sharma"
                            className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs theme-text-muted">Email</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="theme-input w-full rounded-xl py-2 pl-9 pr-3 text-sm"
                        />
                      </div>
                    </div>

                    {mode !== 'reset' && (
                      <div>
                        <label className="mb-1 block text-xs theme-text-muted">Password</label>
                        <div className="relative">
                          <KeyRound className="absolute left-3 top-2.5 h-4 w-4 theme-text-muted" />
                          <input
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
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="theme-btn-primary w-full rounded-xl py-2.5 text-sm disabled:opacity-50"
                    >
                      {busy
                        ? 'Please wait...'
                        : mode === 'login'
                          ? 'Sign In'
                          : mode === 'signup'
                            ? 'Create Private Account'
                            : 'Send Password Reset Email'}
                    </button>
                  </motion.form>
                </AnimatePresence>

                <div className="my-4 flex items-center gap-3 text-xs theme-text-muted">
                  <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                  <span>or</span>
                  <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="theme-btn-secondary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium disabled:opacity-50"
                >
                  Continue with Google
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
