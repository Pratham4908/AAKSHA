import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { loadCloudPreferences, saveCloudPreferences } from '../services/firestoreService';
import {
  loadLocalPreferences,
  saveLocalPreferences,
  setActiveStorageOwner,
} from '../utils/localHistory';
import {
  loadSavedStudioSession,
  studioChangePassword,
  studioDeleteAccount,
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
  authMode: 'firebase' | 'local_studio';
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

function mapFirebaseUser(fbUser: User): StudioUser {
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    provider: 'firebase',
  };
}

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

    if (nextUser?.provider === 'firebase' && isFirebaseConfigured) {
      try {
        const cloudPrefs = await loadCloudPreferences(nextUser.uid);
        if (cloudPrefs) {
          setPreferences(cloudPrefs);
          await saveLocalPreferences(cloudPrefs, nextUser.uid);
        }
      } catch {
        // Keep local preferences if offline or rules disallow
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (!isFirebaseConfigured || !auth) {
      const saved = loadSavedStudioSession();
      const restored = saved?.user || null;
      setActiveStorageOwner(restored?.uid || null);
      setUser(restored);
      loadLocalPreferences(restored?.uid || 'guest').then((localPrefs) => {
        if (active) {
          setPreferences(localPrefs);
          setAuthLoading(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const unsub = onAuthStateChanged(auth, async (nextFbUser) => {
      if (!active) return;
      const savedStudio = loadSavedStudioSession();
      const mapped = nextFbUser ? mapFirebaseUser(nextFbUser) : (savedStudio?.user || null);
      setUser(mapped);
      await syncOwnerAndPrefs(mapped);
      if (active) setAuthLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [syncOwnerAndPrefs]);

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      const merged = { ...preferences, ...partial };
      setPreferences(merged);
      const ownerId = user?.uid || 'guest';
      await saveLocalPreferences(merged, ownerId);
      if (user?.provider === 'firebase' && isFirebaseConfigured) {
        try {
          await saveCloudPreferences(user.uid, merged);
        } catch {
          // Safe fallback to local storage
        }
      }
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
        'Google OAuth requires Firebase configuration (VITE_FIREBASE_*). Sign in with Email & Password below using built-in AAKSHA Studio Auth.',
      );
    }
    await studioSignOut();
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (isFirebaseConfigured && auth) {
      await studioSignOut();
      await signInWithEmailAndPassword(auth, email, password);
      return;
    }
    const studioUser = await studioSignIn(email, password);
    setUser(studioUser);
    await syncOwnerAndPrefs(studioUser);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    if (isFirebaseConfigured && auth) {
      await studioSignOut();
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      const mapped = mapFirebaseUser(cred.user);
      setUser(mapped);
      await syncOwnerAndPrefs(mapped);
      return;
    }
    const studioUser = await studioSignUp(name, email, password);
    setUser(studioUser);
    await syncOwnerAndPrefs(studioUser);
  };

  const resetPassword = async (email: string) => {
    if (isFirebaseConfigured && auth) {
      await sendPasswordResetEmail(auth, email);
      return;
    }
    throw new Error(
      'Email password-reset links require Firebase SMTP. Signed-in Studio accounts can update their password directly from Account Settings.',
    );
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (isFirebaseConfigured && auth) {
      throw new Error('Use Forgot Password email reset for Firebase accounts.');
    }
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
    if (user?.provider === 'firebase' && auth?.currentUser) {
      await updateProfile(auth.currentUser, { displayName: name.trim() });
      setUser(mapFirebaseUser(auth.currentUser));
      return;
    }
    const updated = await studioUpdateDisplayName(name);
    if (updated) setUser(updated);
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth?.currentUser) {
      await signOut(auth);
    }
    await studioSignOut();
    setUser(null);
    await syncOwnerAndPrefs(null);
  };

  const deleteAccount = async () => {
    if (user?.provider === 'firebase' && auth?.currentUser) {
      await deleteUser(auth.currentUser);
      await studioSignOut();
      return;
    }
    await studioDeleteAccount();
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
        authMode: isFirebaseConfigured ? 'firebase' : 'local_studio',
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
