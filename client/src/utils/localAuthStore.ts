import type { StudioUser } from '../types';

export interface ClientAuthMethods {
  password: boolean;
  emailOtp: boolean;
  phoneOtp: boolean;
}

export async function studioFetchAuthMethods(): Promise<ClientAuthMethods> {
  try {
    const res = await fetch('/api/auth/methods', { method: 'GET', credentials: 'include' });
    if (!res.ok) return { password: true, emailOtp: false, phoneOtp: false };
    const data = (await res.json().catch(() => ({}))) as Partial<ClientAuthMethods>;
    return {
      password: data.password ?? true,
      emailOtp: Boolean(data.emailOtp),
      phoneOtp: Boolean(data.phoneOtp),
    };
  } catch {
    return { password: true, emailOtp: false, phoneOtp: false };
  }
}

export interface ClientOtpChallenge {
  ok: true;
  channel: 'email' | 'phone';
  maskedTarget: string;
  normalizedTarget: string;
  expiresAt: number;
  challengeToken: string;
  deliveryMode: 'live_email' | 'live_sms';
}

/**
 * Fetches the currently authenticated studio user verified by the server's
 * HttpOnly session cookie. Returns null when unauthenticated (Guest Mode).
 */
export async function studioFetchCurrentSession(): Promise<StudioUser | null> {
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { user?: StudioUser };
    if (!data.user?.uid) return null;
    return { ...data.user, provider: 'local_studio' };
  } catch {
    return null;
  }
}

export async function studioSignUp(name: string, identifier: string, password: string): Promise<StudioUser> {
  const clean = identifier.trim();
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name.trim(),
      identifier: clean.includes('@') ? clean.toLowerCase() : clean,
      password,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; user?: StudioUser };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Could not register studio account.');
  }
  return { ...data.user, provider: 'local_studio' };
}

export async function studioSignIn(identifier: string, password: string): Promise<StudioUser> {
  const clean = identifier.trim();
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: clean.includes('@') ? clean.toLowerCase() : clean,
      password,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; user?: StudioUser };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Invalid email or password.');
  }
  return { ...data.user, provider: 'local_studio' };
}

export async function studioExchangeGoogleIdToken(idToken: string): Promise<StudioUser> {
  const res = await fetch('/api/auth/firebase', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; user?: StudioUser };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Google sign-in verification failed.');
  }
  return { ...data.user, provider: 'local_studio' };
}

export async function studioUpdateDisplayName(displayName: string): Promise<StudioUser | null> {
  const cleanName = displayName.trim();
  if (!cleanName) return null;
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: cleanName }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; user?: StudioUser };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to update profile name.');
  }
  return { ...data.user, provider: 'local_studio' };
}

export async function studioChangePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Password update failed.');
  }
}

export async function studioSignOut(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  }).catch(() => {});
}

export async function studioDeleteAccount(): Promise<void> {
  const res = await fetch('/api/auth/account', {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to delete account.');
  }
}

export async function studioSendOtp(
  channel: 'email' | 'phone',
  target: string,
): Promise<ClientOtpChallenge> {
  const res = await fetch('/api/auth/otp/send', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel, target }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ClientOtpChallenge> & { error?: string };
  if (!res.ok || !data.challengeToken) {
    throw new Error(data.error || 'Could not send verification code.');
  }
  return data as ClientOtpChallenge;
}

export async function studioVerifyOtp(params: {
  challengeToken: string;
  code: string;
  target: string;
  displayName?: string;
}): Promise<StudioUser> {
  const res = await fetch('/api/auth/otp/verify', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    user?: StudioUser;
  };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Invalid or expired verification code.');
  }
  return { ...data.user, provider: 'local_studio' };
}
