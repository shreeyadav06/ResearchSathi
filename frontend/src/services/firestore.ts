import {
  collection,
  doc,
  setDoc,
  getDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { db, auth, isFirebaseConfigured } from "../lib/firebase";

export interface ResearchProject {
  id: string;
  title: string;
  description: string;
  tags?: string[];
  paperCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface SavedPaper {
  id: string;
  title: string;
  authors: string[];
  doi?: string;
  abstract?: string;
  pdfUrl?: string;
  year?: number;
  addedAt: number;
}

export interface SavedDocument {
  id: string;
  title: string;
  content: string; // JSON string or markdown
  updatedAt: number;
}

// Local storage fallback keys
const LS_PROJECTS_KEY = "researchsathi_local_projects";
const LS_DOCS_KEY = "researchsathi_local_documents";

/**
 * Determine if a user ID represents a guest/demo account.
 * Guest users should never have their projects or profiles stored in Firestore.
 */
export const isGuestUser = (uid?: string | null): boolean => {
  if (!uid) return true;
  return (
    uid === "guest-user" ||
    uid.startsWith("guest") ||
    uid.startsWith("demo") ||
    uid === "guest"
  );
};

/**
 * Guard that verifies whether data should be persisted to Firestore:
 * - Firebase must be initialized
 * - User must NOT be a guest
 * - Active authenticated session must match the target UID
 */
const shouldPersistToFirestore = (uid: string): boolean => {
  if (isGuestUser(uid)) return false;
  return Boolean(
    isFirebaseConfigured &&
    db &&
    auth?.currentUser &&
    auth.currentUser.uid === uid
  );
};

const getLocalProjects = (): ResearchProject[] => {
  try {
    const raw = localStorage.getItem(LS_PROJECTS_KEY);
    if (!raw) {
      const initial: ResearchProject[] = [
        {
          id: "proj-multilingual-nlp",
          title: "Multilingual Low-Resource NLP Synthesis",
          description: "Cross-lingual transfer learning with IndicBERT and math-preserving transformer architectures.",
          tags: ["NLP", "Indic Languages", "Transformers"],
          paperCount: 4,
          createdAt: Date.now() - 86400000 * 3,
          updatedAt: Date.now() - 3600000 * 2,
        },
        {
          id: "proj-nli-hallucination",
          title: "NLI-Grounded Citation Verification",
          description: "Mitigating causal LLM hallucinations using DeBERTa-v3 cross-encoders and CrossRef registry audits.",
          tags: ["DeBERTa", "Citation Verification", "RAG"],
          paperCount: 6,
          createdAt: Date.now() - 86400000 * 7,
          updatedAt: Date.now() - 86400000,
        },
      ];
      localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

const saveLocalProjects = (projects: ResearchProject[]) => {
  localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(projects));
};

// --- User Profile ---
export const saveUserProfile = async (
  uid: string,
  data: { displayName?: string | null; email?: string | null; photoURL?: string | null; isOnboarded?: boolean }
) => {
  // Never persist guest profiles to Firestore
  if (!shouldPersistToFirestore(uid) || !db) return;

  try {
    const userRef = doc(db, "users", uid);
    await setDoc(
      userRef,
      {
        ...data,
        lastLogin: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore saveUserProfile failed:", err);
  }
};

// --- Projects CRUD ---
export const subscribeProjects = (
  uid: string,
  callback: (projects: ResearchProject[]) => void
): (() => void) => {
  // If user is a guest or not actively authenticated in Firebase, use local storage only
  if (!shouldPersistToFirestore(uid) || !db) {
    callback(getLocalProjects());
    const handler = () => callback(getLocalProjects());
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }

  const colRef = collection(db, "users", uid, "projects");
  const q = query(colRef, orderBy("updatedAt", "desc"));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ResearchProject[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: data.title || "Untitled Project",
          description: data.description || "",
          tags: data.tags || [],
          paperCount: data.paperCount || 0,
          createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt || Date.now()),
          updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : (data.updatedAt || Date.now()),
        };
      });
      callback(list);
    },
    (error) => {
      console.warn("Firestore onSnapshot error, falling back to local:", error);
      callback(getLocalProjects());
    }
  );
};

export const createProject = async (
  uid: string,
  project: { title: string; description: string; tags?: string[] }
): Promise<string> => {
  // Real authenticated users save to Firestore
  if (shouldPersistToFirestore(uid) && db) {
    const colRef = collection(db, "users", uid, "projects");
    const docRef = await addDoc(colRef, {
      ...project,
      paperCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  }

  // Guest users store in local storage only (Firestore is untouched)
  const projects = getLocalProjects();
  const newProj: ResearchProject = {
    id: "proj-" + Math.random().toString(36).substring(2, 9),
    title: project.title,
    description: project.description,
    tags: project.tags || [],
    paperCount: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  projects.unshift(newProj);
  saveLocalProjects(projects);
  return newProj.id;
};

export const deleteProject = async (uid: string, projectId: string): Promise<void> => {
  if (shouldPersistToFirestore(uid) && db) {
    await deleteDoc(doc(db, "users", uid, "projects", projectId));
  } else {
    const projects = getLocalProjects().filter((p) => p.id !== projectId);
    saveLocalProjects(projects);
  }
};

// --- Documents CRUD (for TipTap Auto-Save) ---
export const saveEditorDocument = async (
  uid: string,
  projectId: string,
  docId: string,
  title: string,
  content: string
): Promise<void> => {
  if (shouldPersistToFirestore(uid) && db) {
    const docRef = doc(db, "users", uid, "projects", projectId, "documents", docId);
    await setDoc(
      docRef,
      {
        title,
        content,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    try {
      const allDocs = JSON.parse(localStorage.getItem(LS_DOCS_KEY) || "{}");
      allDocs[`${projectId}_${docId}`] = { title, content, updatedAt: Date.now() };
      localStorage.setItem(LS_DOCS_KEY, JSON.stringify(allDocs));
    } catch (err) {
      console.warn("Local storage save error:", err);
    }
  }
};

export const loadEditorDocument = async (
  uid: string,
  projectId: string,
  docId: string
): Promise<SavedDocument | null> => {
  if (shouldPersistToFirestore(uid) && db) {
    const docRef = doc(db, "users", uid, "projects", projectId, "documents", docId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const d = snap.data();
      return {
        id: snap.id,
        title: d.title || "Untitled Document",
        content: d.content || "",
        updatedAt: d.updatedAt?.toMillis ? d.updatedAt.toMillis() : Date.now(),
      };
    }
  } else {
    try {
      const allDocs = JSON.parse(localStorage.getItem(LS_DOCS_KEY) || "{}");
      return allDocs[`${projectId}_${docId}`] || null;
    } catch {
      return null;
    }
  }
  return null;
};
