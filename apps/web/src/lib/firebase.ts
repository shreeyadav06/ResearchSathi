import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged,
  type Auth,
  type UserCredential,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  getFirestore,
  type Firestore,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.apiKey !== "your_api_key_here"
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function getAuthInstance(): Auth {
  if (typeof window === "undefined") {
    throw new Error("Firebase Auth is only available in the browser");
  }
  if (!auth) {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
  return auth;
}

if (typeof window !== "undefined" && isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.error("Firebase web client initialization failed:", err);
  }
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export async function signInWithGooglePopup(): Promise<UserCredential> {
  const authInstance = getAuthInstance();
  return await signInWithPopup(authInstance, googleProvider);
}

export async function signInWithEmail(email: string, pass: string): Promise<UserCredential> {
  const authInstance = getAuthInstance();
  return await signInWithEmailAndPassword(authInstance, email, pass);
}

export async function signUpWithEmail(
  email: string,
  pass: string,
  displayName?: string
): Promise<UserCredential> {
  const authInstance = getAuthInstance();
  const cred = await createUserWithEmailAndPassword(authInstance, email, pass);
  if (displayName && cred.user) {
    await updateProfile(cred.user, { displayName });
  }
  return cred;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const authInstance = getAuthInstance();
  await sendPasswordResetEmail(authInstance, email);
}

export async function logoutFirebase(): Promise<void> {
  if (auth) {
    await signOut(auth);
  }
}

export async function getCurrentFirebaseToken(): Promise<string | null> {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  try {
    const authInstance = auth || getAuthInstance();
    if (typeof authInstance.authStateReady === "function") {
      await authInstance.authStateReady();
    }
    const current = authInstance.currentUser;
    if (current) {
      return await current.getIdToken();
    }
  } catch {
    return null;
  }
  return null;
}

export function subscribeToFirebaseAuthState(
  callback: (user: FirebaseUser | null) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  try {
    const authInstance = getAuthInstance();
    return onAuthStateChanged(authInstance, callback);
  } catch (err) {
    console.warn("Unable to subscribe to Firebase auth state:", err);
    return () => {};
  }
}

export function getCurrentFirebaseUid(): string | null {
  if (typeof window === "undefined") return null;
  return auth?.currentUser?.uid || null;
}

export { app, auth, db };
export type { FirebaseUser };
