import React, { createContext, useContext, useEffect, useState } from "react";
import {
  User,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "../lib/firebase";

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isOnboarded?: boolean;
  isGuest?: boolean;
}

export interface AuthContextType {
  user: AuthUserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  demoLogin: (name?: string, email?: string) => void;
}

const defaultAuthContext: AuthContextType = {
  user: null,
  loading: false,
  isConfigured: isFirebaseConfigured,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  signUpWithEmail: async () => {},
  logout: async () => {},
  demoLogin: () => {},
};

const AuthContext = createContext<AuthContextType>(defaultAuthContext);

const LOCAL_STORAGE_KEY = "researchsathi_demo_user";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, (firebaseUser: User | null) => {
        if (firebaseUser) {
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Scholar",
            photoURL: firebaseUser.photoURL,
            isGuest: false,
          });
        } else {
          // Check for active local guest session
          const savedUser = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (savedUser) {
            try {
              const parsed = JSON.parse(savedUser);
              if (parsed.displayName === "Dr. Shree Scholar" || parsed.displayName === "Demo Scholar") {
                parsed.displayName = "Guest";
                parsed.photoURL = null;
              }
              parsed.isGuest = true;
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
              setUser(parsed);
            } catch {
              localStorage.removeItem(LOCAL_STORAGE_KEY);
              setUser(null);
            }
          } else {
            // Auto-fallback guest user so workspace is ALWAYS viewable and usable offline!
            const guestUser: AuthUserProfile = {
              uid: "guest-scholar",
              email: "scholar@researchsathi.org",
              displayName: "Guest Scholar",
              photoURL: null,
              isGuest: true
            };
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(guestUser));
            setUser(guestUser);
          }
        }
        setLoading(false);
      });
      return () => unsubscribe();
    } else {
      // Check for local guest/demo user
      const savedUser = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          if (parsed.displayName === "Dr. Shree Scholar" || parsed.displayName === "Demo Scholar") {
            parsed.displayName = "Guest";
            parsed.photoURL = null;
          }
          parsed.isGuest = true;
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
          setUser(parsed);
        } catch {
          localStorage.removeItem(LOCAL_STORAGE_KEY);
          setUser(null);
        }
      } else {
        const guestUser: AuthUserProfile = {
          uid: "guest-scholar",
          email: "scholar@researchsathi.org",
          displayName: "Scholar",
          photoURL: null,
          isGuest: true
        };
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(guestUser));
        setUser(guestUser);
      }
      setLoading(false);
    }
  }, []);

  const signInWithGoogle = async () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    if (isFirebaseConfigured && auth) {
      await signInWithPopup(auth, googleProvider);
    } else {
      // Guest fallback
      demoLogin("Guest", "guest@researchsathi.internal");
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    if (isFirebaseConfigured && auth) {
      await signInWithEmailAndPassword(auth, email, pass);
    } else {
      demoLogin(email.split("@")[0], email);
    }
  };

  const signUpWithEmail = async (email: string, pass: string, name?: string) => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    if (isFirebaseConfigured && auth) {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      if (name && cred.user) {
        await updateProfile(cred.user, { displayName: name });
      }
    } else {
      demoLogin(name || email.split("@")[0], email);
    }
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setUser(null);
  };

  const demoLogin = (name = "Guest", email = "guest@researchsathi.internal") => {
    const demo: AuthUserProfile = {
      uid: "guest-user",
      email,
      displayName: name,
      photoURL: null,
      isOnboarded: true,
      isGuest: true,
    };
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(demo));
    setUser(demo);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured: isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        logout,
        demoLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  return context || defaultAuthContext;
};
