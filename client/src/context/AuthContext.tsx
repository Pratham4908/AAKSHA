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
import { loadLocalPreferences, saveLocalPreferences } from '../utils/localHistory';
import { DEFAULT_USER_PREFERENCES, type UserPreferences } from '../types';

const LOCAL_NAME_KEY = 'aaksha_local_profile_name';

interface AuthContextValue {
  user: User | null;
  localProfileName: string;
  authLoading: boolean;
  isGuestMode: boolean;
  firebaseEnabled: boolean;
  preferences: UserPreferences;
  updatePreferences: (next: Partial<UserPreferences>) => Promise<void>;
  setLocalProfileName: (name: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [localProfileName, setLocalProfileNameState] = useState<string>(() => {
    try {
      return localStorage.getItem(LOCAL_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);

  useEffect(() => {
    let active = true;
    loadLocalPreferences().then((localPrefs) => {
      if (active) setPreferences(localPrefs);
    });

    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return () => {
        active = false;
      };
    }

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        try {
          const cloudPrefs = await loadCloudPreferences(nextUser.uid);
          if (cloudPrefs && active) {
            setPreferences(cloudPrefs);
            await saveLocalPreferences(cloudPrefs);
          }
        } catch {
          // Keep local preferences if offline or rules disallow
        }
      }
      if (active) setAuthLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      const merged = { ...preferences, ...partial };
      setPreferences(merged);
      await saveLocalPreferences(merged);
      if (user && isFirebaseConfigured) {
        try {
          await saveCloudPreferences(user.uid, merged);
        } catch {
          // Safe fallback to local storage
        }
      }
    },
    [preferences, user]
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

  const ensureFirebase = () => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error(
        'Firebase Auth is not configured yet. Add your Firebase keys in .env or use a Local Studio Profile.'
      );
    }
  };

  const signInWithGoogle = async () => {
    ensureFirebase();
    await signInWithPopup(auth!, googleProvider!);
  };

  const signInWithEmail = async (email: string, password: string) => {
    ensureFirebase();
    await signInWithEmailAndPassword(auth!, email, password);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    ensureFirebase();
    const cred = await createUserWithEmailAndPassword(auth!, email, password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
      setUser({ ...cred.user });
    }
  };

  const resetPassword = async (email: string) => {
    ensureFirebase();
    await sendPasswordResetEmail(auth!, email);
  };

  const updateDisplayName = async (name: string) => {
    ensureFirebase();
    if (!auth?.currentUser) return;
    await updateProfile(auth.currentUser, { displayName: name.trim() });
    setUser({ ...auth.currentUser });
  };

  const logout = async () => {
    if (auth) await signOut(auth);
  };

  const deleteAccount = async () => {
    ensureFirebase();
    if (!auth?.currentUser) return;
    await deleteUser(auth.currentUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        localProfileName,
        authLoading,
        isGuestMode: !user,
        firebaseEnabled: isFirebaseConfigured,
        preferences,
        updatePreferences,
        setLocalProfileName,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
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
