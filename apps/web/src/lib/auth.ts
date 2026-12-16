import {
  signInWithGooglePopup,
  signInWithEmail as fbSignInWithEmail,
  signUpWithEmail as fbSignUpWithEmail,
  sendPasswordReset as fbSendPasswordReset,
  logoutFirebase,
  subscribeToFirebaseAuthState,
  getCurrentFirebaseToken,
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
  apiToken?: string;
  authProvider?: "google" | "email" | "guest";
}

const STORAGE_KEY = "rr_user_session";
const GUEST_WINDOW_KEY = "rs_guest_window";
const GUEST_DEVICE_KEY = "rs_device_id";
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Ephemeral in-memory token store for verified Firebase users (never written to localStorage).
// Guest sessions authenticate strictly via HttpOnly rs_guest_token cookies.
let inMemoryApiToken: string | null = null;

export interface GuestUsageStatus {
  allowed: boolean;
  remainingMinutes: number;
  resetHours: number;
  message?: string;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "ssr-device";
  try {
    let existing = localStorage.getItem(GUEST_DEVICE_KEY) || "";
    if (!existing) {
      const m = document.cookie.match(/(?:^|;\s*)rs_device_id=([^;]+)/);
      if (m?.[1]) existing = decodeURIComponent(m[1]);
    }
    if (!existing) {
      let rnd: string;
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        rnd = crypto.randomUUID();
      } else if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        rnd = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      } else {
        rnd = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      }
      existing = `dev_${rnd}`;
    }
    localStorage.setItem(GUEST_DEVICE_KEY, existing);
    document.cookie = `rs_device_id=${encodeURIComponent(existing)}; path=/; max-age=31536000; SameSite=Lax`;
    return existing;
  } catch {
    return "dev_fallback";
  }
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

export async function syncGuestStatusFromServer(): Promise<GuestUsageStatus> {
  const local = getGuestUsageStatus();
  if (typeof window === "undefined") return local;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch("/api/auth/guest/status", {
      headers: { "X-Device-Id": getOrCreateDeviceId() },
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (typeof data.allowed === "boolean") {
        const now = Date.now();
        if (data.expiresAt) {
          const expMs = data.expiresAt < 1e12 ? Math.round(data.expiresAt * 1000) : data.expiresAt;
          const winStartMs = expMs - ONE_HOUR_MS;
          localStorage.setItem(GUEST_WINDOW_KEY, JSON.stringify({ windowStart: winStartMs, expiresAt: expMs }));
        } else if (!data.allowed) {
          localStorage.setItem(GUEST_WINDOW_KEY, JSON.stringify({ windowStart: now, expiresAt: now - 1000 }));
        }
        return {
          allowed: data.allowed,
          remainingMinutes: Number(data.remainingMinutes ?? (data.allowed ? 60 : 0)),
          resetHours: Number(data.resetHours ?? 24),
          message: data.allowed
            ? undefined
            : `Guest access limit reached (1 hr per 24 hrs). Resets in ${data.resetHours ?? 24} hr(s). Please sign up or log in for unlimited access.`,
        };
      }
    }
  } catch {
    // Offline fallback stays active
  }
  return local;
}

export function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const headers: Record<string, string> = {
    "X-Device-Id": getOrCreateDeviceId(),
  };
  const user = getStoredUser();
  if (user && !user.isGuest && user.authProvider !== "guest" && inMemoryApiToken) {
    headers["Authorization"] = `Bearer ${inMemoryApiToken}`;
  }
  return headers;
}

let inFlightAuthSync: Promise<Record<string, string>> | null = null;

function isTokenFresh(token?: string): boolean {
  if (!token || !token.includes(".")) return false;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (!payload?.exp) return true;
    return Number(payload.exp) * 1000 - Date.now() > 60_000;
  } catch {
    return true;
  }
}

export async function syncAuthHeadersAsync(forceRefresh: boolean = false): Promise<Record<string, string>> {
  const deviceId = typeof window !== "undefined" ? getOrCreateDeviceId() : "";
  const headers: Record<string, string> = deviceId ? { "X-Device-Id": deviceId } : {};
  const user = getStoredUser();

  if (!forceRefresh && user && !user.isGuest && user.authProvider !== "guest" && inMemoryApiToken && isTokenFresh(inMemoryApiToken)) {
    headers["Authorization"] = `Bearer ${inMemoryApiToken}`;
    return headers;
  }

  if (!forceRefresh && inFlightAuthSync) {
    return inFlightAuthSync;
  }

  const runSync = async (): Promise<Record<string, string>> => {
    const activeUser = getStoredUser() || user;
    const isNonGuestUser = Boolean(activeUser && !activeUser.isGuest && activeUser.authProvider !== "guest");
    if (!forceRefresh || isNonGuestUser) {
      const fbToken = await getCurrentFirebaseToken(forceRefresh);
      if (fbToken) {
        inMemoryApiToken = fbToken;
        if (activeUser) setStoredUser({ ...activeUser, apiToken: fbToken });
        headers["Authorization"] = `Bearer ${fbToken}`;
        return headers;
      }
    }
    if (!forceRefresh && isNonGuestUser && inMemoryApiToken) {
      headers["Authorization"] = `Bearer ${inMemoryApiToken}`;
      return headers;
    }
    if (!(user && !user.isGuest && user.authProvider !== "guest") && !isNonGuestUser) {
      // Only guests or unauthenticated sessions should mint a guest session cookie
    } else {
      return headers;
    }

  const fetchGuestToken = async (url: string): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await fetch(url, {
        method: "POST",
        headers: deviceId ? { "X-Device-Id": deviceId } : {},
        credentials: "include",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let res: Response | null = null;
    try {
      res = await fetchGuestToken("/api/auth/guest");
    } catch {
      res = null;
    }

    if (!res || (!res.ok && res.status !== 403 && res.status !== 429)) {
      const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api").replace(/\/+$/, "");
      try {
        res = await fetchGuestToken(`${apiBase}/auth/guest`);
      } catch {
        // Backend offline
      }
    }

    if (res && res.ok) {
      const data = await res.json();
      const now = Date.now();
      const expiresAtMs = data.expiresAt
        ? (data.expiresAt < 1e12 ? Math.round(data.expiresAt * 1000) : data.expiresAt)
        : now + ONE_HOUR_MS;
      if (typeof window !== "undefined") {
        localStorage.setItem(
          GUEST_WINDOW_KEY,
          JSON.stringify({ windowStart: expiresAtMs - ONE_HOUR_MS, expiresAt: expiresAtMs })
        );
      }
      if (data.uid || data.expiresAt) {
        const updated: User = user
          ? {
              ...user,
              guestExpiresAt: user.isGuest ? expiresAtMs : user.guestExpiresAt,
            }
          : {
              id: data.uid || `guest_${now}`,
              email: "guest@researchsathi.org",
              fullName: "Guest",
              institution: "Open Science Initiative",
              createdAt: new Date().toISOString(),
              isGuest: true,
              guestExpiresAt: expiresAtMs,
              authProvider: "guest",
            };
        setStoredUser(updated);
      }
      // Browser authenticates via HttpOnly rs_guest_token cookie; never expose token in storage.
    } else if (res && res.status === 403 && activeUser?.isGuest) {
      logoutUser();
    }
  } catch {
    // Backend offline
  }
  return headers;
  };

  if (forceRefresh) {
    return runSync();
  }
  inFlightAuthSync = runSync().finally(() => {
    inFlightAuthSync = null;
  });
  return inFlightAuthSync;
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      let user = JSON.parse(raw) as User;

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

      // Strip any legacy plaintext apiToken persisted in localStorage
      if ("apiToken" in user) {
        const { apiToken: _omit, ...sanitized } = user;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
        user = sanitized as User;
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
    let prevId = "";
    try {
      const prevRaw = localStorage.getItem(STORAGE_KEY);
      if (prevRaw) {
        prevId = (JSON.parse(prevRaw) as Partial<User>)?.id || "";
      }
    } catch {}
    if (!user || (prevId && prevId !== user.id)) {
      inMemoryApiToken = null;
      try {
        sessionStorage.removeItem("rs_active_project_id");
      } catch {}
    }
    if (user) {
      if (user.isGuest || user.authProvider === "guest") {
        inMemoryApiToken = null;
      } else if (user.apiToken) {
        inMemoryApiToken = user.apiToken;
      }
      const { apiToken: _omitToken, ...safeUser } = user;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safeUser));
      document.cookie = `rr_session=1; path=/; max-age=2592000; SameSite=Lax`;
    } else {
      inMemoryApiToken = null;
      localStorage.removeItem(STORAGE_KEY);
      document.cookie = `rr_session=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch (e) {
    console.error("Failed to write user session", e);
  }
}

export async function loginWithGoogle(): Promise<User> {
  const prev = getStoredUser();
  if (prev?.isGuest) {
    await logoutFirebase().catch(() => {});
  }
  const cred = await signInWithGooglePopup();
  const fbUser = cred.user;
  const apiToken = await fbUser.getIdToken(true).catch(() => fbUser.getIdToken().catch(() => undefined));
  const user: User = {
    id: fbUser.uid,
    email: fbUser.email || "scholar@researchsathi.org",
    fullName: fbUser.displayName || fbUser.email?.split("@")[0] || "Researcher",
    institution: "Academic Institution",
    avatarUrl: fbUser.photoURL || undefined,
    createdAt: new Date().toISOString(),
    isGuest: false,
    apiToken,
    authProvider: "google",
  };
  setStoredUser(user);
  return user;
}

export async function loginUser(email: string, password: string): Promise<User> {
  if (isFirebaseConfigured) {
    const cred = await fbSignInWithEmail(email, password);
    const fbUser = cred.user;
    const apiToken = await fbUser.getIdToken().catch(() => undefined);
    const user: User = {
      id: fbUser.uid,
      email: fbUser.email || email,
      fullName: fbUser.displayName || email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      institution: "Academic Institution",
      avatarUrl: fbUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
      isGuest: false,
      apiToken,
      authProvider: "email",
    };
    setStoredUser(user);
    return user;
  }
  throw new Error("Email/password authentication requires Firebase configuration. Please use Guest mode or configure Firebase.");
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
    const apiToken = await fbUser.getIdToken().catch(() => undefined);
    const user: User = {
      id: fbUser.uid,
      email: fbUser.email || email,
      fullName: fullName || fbUser.displayName || email.split("@")[0],
      institution: institution || "Academic Institution",
      avatarUrl: fbUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
      isGuest: false,
      apiToken,
      authProvider: "email",
    };
    // Require explicit sign-in on /login after registration
    await logoutFirebase().catch(() => {});
    setStoredUser(null);
    return user;
  }
  throw new Error("Account registration requires Firebase configuration. Please use Guest mode or configure Firebase.");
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
  const deviceId = getOrCreateDeviceId();

  // Attempt server-side 1hr/day enforcement (keyed by device UUID + IP/User-Agent)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch("/api/auth/guest", {
      method: "POST",
      headers: { "X-Device-Id": deviceId },
      credentials: "include",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 403) {
      const errJson = await res.json().catch(() => ({}));
      const msg = errJson.detail || "Guest access limit reached (1 hr per 24 hrs). Please sign up or log in.";
      localStorage.setItem(GUEST_WINDOW_KEY, JSON.stringify({ windowStart: now, expiresAt: now - 1000 }));
      setStoredUser(null);
      throw new Error(msg);
    }

    if (res.ok) {
      const data = await res.json();
      const expiresAtMs = data.expiresAt
        ? (data.expiresAt < 1e12 ? Math.round(data.expiresAt * 1000) : data.expiresAt)
        : now + ONE_HOUR_MS;
      const windowData = {
        windowStart: expiresAtMs - ONE_HOUR_MS,
        expiresAt: expiresAtMs,
      };
      localStorage.setItem(GUEST_WINDOW_KEY, JSON.stringify(windowData));
      const guestUser: User = {
        id: data.uid || `guest_${now}`,
        email: "guest@researchsathi.org",
        fullName: "Guest",
        institution: "Open Science Initiative",
        createdAt: new Date().toISOString(),
        isGuest: true,
        guestExpiresAt: expiresAtMs,
        authProvider: "guest",
      };
      setStoredUser(guestUser);
      return guestUser;
    }
  } catch (err: any) {
    if (err?.message?.includes("limit reached")) {
      throw err;
    }
    // Backend offline: proceed with strict local 1hr/24hr guest window
  }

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
  const prev = getStoredUser();
  inMemoryApiToken = null;
  logoutFirebase().catch(() => {});
  setStoredUser(null);
  if (typeof window !== "undefined") {
    try {
      fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    } catch {}
    try {
      sessionStorage.removeItem("rs_active_project_id");
      sessionStorage.removeItem("rs_zotero_api_key");
      // Purge scoped client caches and temporary session keys on logout to prevent shared-device data leaks
      const prevScope = prev?.id ? prev.id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) : "";
      localStorage.removeItem("rs_user_projects");
      localStorage.removeItem("rr_collections");
      localStorage.removeItem("rr_reading_list");
      localStorage.removeItem("rr_saved_papers");
      const toDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const isPrevScoped =
          Boolean(prevScope) &&
          (k.startsWith(`rs_refs_${prevScope}_`) ||
            k.startsWith(`rs_ref_detail_${prevScope}_`) ||
            k.startsWith(`rs_manuscript_${prevScope}_`) ||
            k.startsWith(`rs_copilot_msgs_${prevScope}_`) ||
            k.includes(`__${prevScope}`));
        const isGuestArtifact =
          Boolean(prev?.isGuest) &&
          (k.includes("__guest") || k.startsWith("rs_refs_guest") || k.startsWith("rs_manuscript_guest"));
        if (isPrevScoped || isGuestArtifact) {
          toDelete.push(k);
        }
      }
      toDelete.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }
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
      const current = getStoredUser();
      const googleUser: User = {
        id: fbUser.uid,
        email: fbUser.email || "scholar@researchsathi.org",
        fullName: fbUser.displayName || fbUser.email?.split("@")[0] || "Researcher",
        institution: "Academic Institution",
        avatarUrl: fbUser.photoURL || undefined,
        createdAt: new Date().toISOString(),
        isGuest: false,
        apiToken: current?.id === fbUser.uid ? current.apiToken : undefined,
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
