import {
  signInWithGooglePopup,
  signInWithEmail as fbSignInWithEmail,
  signUpWithEmail as fbSignUpWithEmail,
  sendPasswordReset as fbSendPasswordReset,
  logoutFirebase,
  subscribeToFirebaseAuthState,
  isFirebaseConfigured,
  type FirebaseUser,
} from "./firebase";

export interface User {
  id: string;
  email: string;
  fullName: string;
  institution?: string;
  avatarUrl?: string;
  createdAt: string;
  isGuest?: boolean;
  guestExpiresAt?: number;
  authProvider?: "google" | "email" | "guest";
}

const STORAGE_KEY = "rr_user_session";
const GUEST_WINDOW_KEY = "rs_guest_window";
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface GuestUsageStatus {
  allowed: boolean;
  remainingMinutes: number;
  resetHours: number;
  message?: string;
}

export function getGuestUsageStatus(): GuestUsageStatus {
  if (typeof window === "undefined") {
    return { allowed: true, remainingMinutes: 60, resetHours: 24 };
  }
  try {
    const raw = localStorage.getItem(GUEST_WINDOW_KEY);
    if (!raw) {
      return { allowed: true, remainingMinutes: 60, resetHours: 24 };
    }
    const data = JSON.parse(raw);
    const now = Date.now();

    // If 24 hours have passed since window started, reset window
    if (now - data.windowStart >= ONE_DAY_MS) {
      return { allowed: true, remainingMinutes: 60, resetHours: 24 };
    }

    // Within the 24-hour cycle: check if 1 hour has expired
    if (now >= data.expiresAt) {
      const resetHours = Math.max(1, Math.ceil((data.windowStart + ONE_DAY_MS - now) / ONE_HOUR_MS));
      return {
        allowed: false,
        remainingMinutes: 0,
        resetHours,
        message: `Guest access limit reached (1 hr per 24 hrs). Resets in ${resetHours} hr(s). Please sign up or log in for unlimited access.`,
      };
    }

    const remainingMinutes = Math.max(1, Math.ceil((data.expiresAt - now) / 60000));
    const resetHours = Math.max(1, Math.ceil((data.windowStart + ONE_DAY_MS - now) / ONE_HOUR_MS));
    return {
      allowed: true,
      remainingMinutes,
      resetHours,
    };
  } catch (e) {
    return { allowed: true, remainingMinutes: 60, resetHours: 24 };
  }
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const user = JSON.parse(raw) as User;

      // Purge legacy mock data if present
      if (
        user.email === "google.researcher@univ.edu" ||
        user.fullName === "Google Researcher" ||
        user.id === "usr_google_mock"
      ) {
        localStorage.removeItem(STORAGE_KEY);
        document.cookie = `rr_session=; path=/; max-age=0; SameSite=Lax`;
        return null;
      }

      // Auto-expire guest if 1 hour limit reached
      if (user.isGuest || user.id?.startsWith("guest_") || user.authProvider === "guest") {
        const status = getGuestUsageStatus();
        if (!status.allowed) {
          logoutUser();
          return null;
        }
      }
      return user;
    }
  } catch (e) {
    console.error("Failed to read user session", e);
  }
  return null;
}

export function setStoredUser(user: User | null): void {
  if (typeof window === "undefined") return;
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      document.cookie = `rr_session=1; path=/; max-age=2592000; SameSite=Lax`;
    } else {
      localStorage.removeItem(STORAGE_KEY);
      document.cookie = `rr_session=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch (e) {
    console.error("Failed to write user session", e);
  }
}

export async function loginWithGoogle(): Promise<User> {
  const cred = await signInWithGooglePopup();
  const fbUser = cred.user;
  const user: User = {
    id: fbUser.uid,
    email: fbUser.email || "scholar@researchsathi.org",
    fullName: fbUser.displayName || fbUser.email?.split("@")[0] || "Researcher",
    institution: "Academic Institution",
    avatarUrl: fbUser.photoURL || undefined,
    createdAt: new Date().toISOString(),
    isGuest: false,
    authProvider: "google",
  };
  setStoredUser(user);
  return user;
}

export async function loginUser(email: string, password: string): Promise<User> {
  if (isFirebaseConfigured) {
    const cred = await fbSignInWithEmail(email, password);
    const fbUser = cred.user;
    const user: User = {
      id: fbUser.uid,
      email: fbUser.email || email,
      fullName: fbUser.displayName || email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      institution: "Academic Institution",
      avatarUrl: fbUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
      isGuest: false,
      authProvider: "email",
    };
    setStoredUser(user);
    return user;
  }
  const user: User = {
    id: `usr_${Date.now()}`,
    email,
    fullName: email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    institution: "Independent Researcher",
    createdAt: new Date().toISOString(),
    isGuest: false,
    authProvider: "email",
  };
  setStoredUser(user);
  return user;
}

export async function signupUser(
  email: string,
  password: string,
  fullName: string,
  institution?: string
): Promise<User> {
  if (isFirebaseConfigured) {
    const cred = await fbSignUpWithEmail(email, password, fullName);
    const fbUser = cred.user;
    const user: User = {
      id: fbUser.uid,
      email: fbUser.email || email,
      fullName: fullName || fbUser.displayName || email.split("@")[0],
      institution: institution || "Academic Institution",
      avatarUrl: fbUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
      isGuest: false,
      authProvider: "email",
    };
    setStoredUser(user);
    return user;
  }
  const user: User = {
    id: `usr_${Date.now()}`,
    email,
    fullName: fullName || email.split("@")[0],
    institution: institution || "Academic Institution",
    createdAt: new Date().toISOString(),
    isGuest: false,
    authProvider: "email",
  };
  setStoredUser(user);
  return user;
}

export async function resetUserPassword(email: string): Promise<void> {
  if (isFirebaseConfigured) {
    await fbSendPasswordReset(email);
  }
}

export async function loginAsGuest(): Promise<User> {
  const status = getGuestUsageStatus();
  if (!status.allowed) {
    throw new Error(status.message || "Guest access limit reached (1 hr per 24 hrs). Please sign up or log in.");
  }

  const now = Date.now();
  let windowData: { windowStart: number; expiresAt: number } | null = null;
  try {
    const raw = localStorage.getItem(GUEST_WINDOW_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (now - parsed.windowStart < ONE_DAY_MS && now < parsed.expiresAt) {
        windowData = parsed;
      }
    }
  } catch (e) {}

  if (!windowData) {
    windowData = {
      windowStart: now,
      expiresAt: now + ONE_HOUR_MS,
    };
    localStorage.setItem(GUEST_WINDOW_KEY, JSON.stringify(windowData));
  }

  const guestUser: User = {
    id: `guest_${now}`,
    email: "guest@researchsathi.org",
    fullName: "Guest",
    institution: "Open Science Initiative",
    createdAt: new Date().toISOString(),
    isGuest: true,
    guestExpiresAt: windowData.expiresAt,
    authProvider: "guest",
  };
  setStoredUser(guestUser);
  return guestUser;
}

export function logoutUser(): void {
  logoutFirebase().catch(() => {});
  setStoredUser(null);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (typeof window === "undefined") return () => {};

  // First notify with current stored user
  const initial = getStoredUser();
  if (initial) {
    callback(initial);
  }

  // Subscribe to Firebase auth state changes
  return subscribeToFirebaseAuthState((fbUser) => {
    if (fbUser) {
      const googleUser: User = {
        id: fbUser.uid,
        email: fbUser.email || "scholar@researchsathi.org",
        fullName: fbUser.displayName || fbUser.email?.split("@")[0] || "Researcher",
        institution: "Academic Institution",
        avatarUrl: fbUser.photoURL || undefined,
        createdAt: new Date().toISOString(),
        isGuest: false,
        authProvider: "google",
      };
      setStoredUser(googleUser);
      callback(googleUser);
    } else {
      const current = getStoredUser();
      if (!current?.isGuest) {
        // If logged out from Firebase and not a guest, clear session
        callback(null);
      }
    }
  });
}
