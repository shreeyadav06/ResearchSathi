export interface User {
  id: string;
  email: string;
  fullName: string;
  institution?: string;
  avatarUrl?: string;
  createdAt: string;
}

const STORAGE_KEY = "rr_user_session";

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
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

export async function loginUser(email: string, password: string): Promise<User> {
  const user: User = {
    id: `usr_${Date.now()}`,
    email,
    fullName: email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    institution: "Independent Researcher",
    createdAt: new Date().toISOString(),
  };
  setStoredUser(user);
  return user;
}

export async function signupUser(email: string, password: string, fullName: string, institution?: string): Promise<User> {
  const user: User = {
    id: `usr_${Date.now()}`,
    email,
    fullName: fullName || email.split("@")[0],
    institution: institution || "Academic Institution",
    createdAt: new Date().toISOString(),
  };
  setStoredUser(user);
  return user;
}

export async function loginAsGuest(): Promise<User> {
  const guestUser: User = {
    id: `guest_${Date.now()}`,
    email: "guest.researcher@researchsathi.org",
    fullName: "Guest Researcher",
    institution: "Open Science Initiative",
    createdAt: new Date().toISOString(),
  };
  setStoredUser(guestUser);
  return guestUser;
}

export function logoutUser(): void {
  setStoredUser(null);
}

