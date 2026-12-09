import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../config/firebase';
import {
  loadLocalPreferences,
  saveLocalPreferences,
  setActiveStorageOwner,
} from '../utils/localHistory';
import {
  studioChangePassword,
  studioDeleteAccount,
  studioExchangeGoogleIdToken,
  studioFetchCurrentSession,
  studioSendOtp,
  studioSignIn,
  studioSignOut,
  studioSignUp,
  studioUpdateDisplayName,
  studioVerifyOtp,
  type ClientOtpChallenge,
} from '../utils/localAuthStore';
import { DEFAULT_USER_PREFERENCES, type StudioUser, type UserPreferences } from '../types';

const LOCAL_NAME_KEY = 'aaksha_local_profile_name';

interface AuthContextValue {
  user: StudioUser | null;
  localProfileName: string;
  authLoading: boolean;
  isGuestMode: boolean;
  firebaseEnabled: boolean;
  authMode: 'local_studio';
  preferences: UserPreferences;
  updatePreferences: (next: Partial<UserPreferences>) => Promise<void>;
  setLocalProfileName: (name: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  sendOtpCode: (channel: 'email' | 'phone', target: string) => Promise<ClientOtpChallenge>;
  verifyOtpCode: (params: {
    challengeToken: string;
    code: string;
    target: string;
    displayName?: string;
  }) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StudioUser | null>(null);
  const [localProfileName, setLocalProfileNameState] = useState<string>(() => {
    try {
      return localStorage.getItem(LOCAL_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);

  const syncOwnerAndPrefs = useCallback(async (nextUser: StudioUser | null) => {
    setActiveStorageOwner(nextUser?.uid || null);
    const localPrefs = await loadLocalPreferences(nextUser?.uid || 'guest');
    setPreferences(localPrefs);
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const verifiedServerUser = await studioFetchCurrentSession();
        if (!active) return;
        setUser(verifiedServerUser);
        await syncOwnerAndPrefs(verifiedServerUser);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [syncOwnerAndPrefs]);

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      const merged = { ...preferences, ...partial };
      setPreferences(merged);
      const ownerId = user?.uid || 'guest';
      await saveLocalPreferences(merged, ownerId);
    },
    [preferences, user],
  );

  const setLocalProfileName = useCallback((name: string) => {
    const trimmed = name.trim();
    setLocalProfileNameState(trimmed);
    try {
      if (trimmed) localStorage.setItem(LOCAL_NAME_KEY, trimmed);
      else localStorage.removeItem(LOCAL_NAME_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const signInWithGoogle = async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      throw new Error(
        'Google sign-in is currently unavailable. Please use Email OTP, Mobile OTP, or Password.',
      );
    }
    const cred = await signInWithPopup(auth, googleProvider);
    const idToken = await cred.user.getIdToken();
    const verifiedUser = await studioExchangeGoogleIdToken(idToken);
    // Keep server HttpOnly cookie as the sole session authority; clear client popup session
    await signOut(auth).catch(() => {});
    setUser(verifiedUser);
    await syncOwnerAndPrefs(verifiedUser);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const verifiedUser = await studioSignIn(email, password);
    setUser(verifiedUser);
    await syncOwnerAndPrefs(verifiedUser);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const verifiedUser = await studioSignUp(name, email, password);
    setUser(verifiedUser);
    await syncOwnerAndPrefs(verifiedUser);
  };

  const resetPassword = async (_email: string) => {
    throw new Error(
      'Password reset links are disabled. Sign in with Email OTP or update your password from Account Settings.',
    );
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    await studioChangePassword(currentPassword, newPassword);
  };

  const sendOtpCode = async (channel: 'email' | 'phone', target: string) => {
    return studioSendOtp(channel, target);
  };

  const verifyOtpCode = async (params: {
    challengeToken: string;
    code: string;
    target: string;
    displayName?: string;
  }) => {
    const verifiedUser = await studioVerifyOtp(params);
    setUser(verifiedUser);
    await syncOwnerAndPrefs(verifiedUser);
  };

  const updateDisplayName = async (name: string) => {
    const updated = await studioUpdateDisplayName(name);
    if (updated) setUser(updated);
  };

  const logout = async () => {
    if (auth?.currentUser) {
      await signOut(auth).catch(() => {});
    }
    await studioSignOut();
    setUser(null);
    await syncOwnerAndPrefs(null);
  };

  const deleteAccount = async () => {
    await studioDeleteAccount();
    if (auth?.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setUser(null);
    await syncOwnerAndPrefs(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        localProfileName,
        authLoading,
        isGuestMode: !user,
        firebaseEnabled: isFirebaseConfigured,
        authMode: 'local_studio',
        preferences,
        updatePreferences,
        setLocalProfileName,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        changePassword,
        sendOtpCode,
        verifyOtpCode,
        updateDisplayName,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
