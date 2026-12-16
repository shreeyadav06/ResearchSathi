import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import type { Collection, Paper } from "@/types";

export const LS_WORKSPACES_KEY = "rs_user_projects";

export interface WorkspaceRecord {
  id: string;
  name: string;
  title: string;
  description: string;
  tags: string[];
  paperCount: number;
  createdAt: number;
  updatedAt: number;
  isDefault?: boolean;
}

export interface PaperNote {
  id: string;
  content: string;
  createdAt: string;
}

export interface WorkspaceLibrarySnapshot {
  collections: Collection[];
  readingListIds: string[];
  savedPapersMap: Record<string, Paper>;
  paperNotes?: Record<string, PaperNote[]>;
}

/**
 * Normalize workspace IDs to safe alphanumeric/hyphen/underscore identifiers.
 */
export function sanitizeWorkspaceId(rawId?: string | null): string {
  return (rawId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

/**
 * Determine whether a UID belongs to a temporary guest/demo session.
 * Mirrors firestore.rules (`!userId.matches('^guest.*')`).
 */
export function isGuestUid(uid?: string | null): boolean {
  if (!uid) return true;
  return uid === "guest-user" || uid.startsWith("guest") || uid.startsWith("demo");
}

/**
 * Isolate client-side storage per Firebase UID or "guest" so accounts never leak data.
 */
export function getUserStorageScope(uid?: string | null): string {
  if (!uid || isGuestUid(uid)) return "guest";
  const clean = uid.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return clean || "guest";
}

function getWorkspacesStorageKey(uid?: string | null): string {
  return `${LS_WORKSPACES_KEY}_${getUserStorageScope(uid)}`;
}

/**
 * Guard verifying Firestore persistence is strictly allowed for an active authenticated Firebase user.
 */
export function shouldPersistToFirestore(uid?: string | null): boolean {
  if (!uid || isGuestUid(uid)) return false;
  return Boolean(isFirebaseConfigured && db && auth?.currentUser && auth.currentUser.uid === uid);
}

/**
 * Return localStorage keys scoped per authenticated user (or guest) and workspace.
 */
export function getWorkspaceStorageKeys(workspaceId: string, uid?: string | null) {
  const cleanId = sanitizeWorkspaceId(workspaceId) || "none";
  const scope = getUserStorageScope(uid);
  return {
    collectionsKey: `rs_collections_${scope}_${cleanId}`,
    readingListKey: `rs_reading_list_${scope}_${cleanId}`,
    savedPapersKey: `rs_saved_papers_${scope}_${cleanId}`,
    paperNotesKey: `rs_paper_notes_${scope}_${cleanId}`,
  };
}

function normalizeWorkspaceList(rawList: Partial<WorkspaceRecord>[]): WorkspaceRecord[] {
  const byId = new Map<string, WorkspaceRecord>();
  for (const item of rawList) {
    const id = sanitizeWorkspaceId(item.id);
    if (!id) continue;
    const label = String(item.title || item.name || "Untitled Workspace").trim();
    byId.set(id, {
      id,
      name: label,
      title: label,
      description: String(item.description || "").trim(),
      tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10) : [],
      paperCount: typeof item.paperCount === "number" ? item.paperCount : 0,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
      isDefault: false,
    });
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadLocalWorkspaces(uid?: string | null): WorkspaceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getWorkspacesStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return normalizeWorkspaceList(parsed);
  } catch (err) {
    console.warn("Failed to read local workspaces:", err);
  }
  return [];
}

function saveLocalWorkspaces(list: WorkspaceRecord[], uid?: string | null): WorkspaceRecord[] {
  const normalized = normalizeWorkspaceList(list);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(getWorkspacesStorageKey(uid), JSON.stringify(normalized));
    } catch (err) {
      console.warn("Failed to save local workspaces:", err);
    }
  }
  return normalized;
}

export function readLocalWorkspaceLibrary(
  workspaceId: string,
  uid?: string | null
): WorkspaceLibrarySnapshot {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (typeof window === "undefined" || !cleanId) {
    return { collections: [], readingListIds: [], savedPapersMap: {}, paperNotes: {} };
  }
  const keys = getWorkspaceStorageKeys(cleanId, uid);
  try {
    const storedCols = localStorage.getItem(keys.collectionsKey);
    const storedRead = localStorage.getItem(keys.readingListKey);
    const storedPapers = localStorage.getItem(keys.savedPapersKey);
    const storedNotes = localStorage.getItem(keys.paperNotesKey);
    return {
      collections: storedCols ? (JSON.parse(storedCols) as Collection[]) : [],
      readingListIds: storedRead ? (JSON.parse(storedRead) as string[]) : [],
      savedPapersMap: storedPapers ? (JSON.parse(storedPapers) as Record<string, Paper>) : {},
      paperNotes: storedNotes ? (JSON.parse(storedNotes) as Record<string, PaperNote[]>) : {},
    };
  } catch (err) {
    console.warn("Failed to load workspace library from localStorage:", err);
    return { collections: [], readingListIds: [], savedPapersMap: {}, paperNotes: {} };
  }
}

export function writeLocalWorkspaceLibrary(
  workspaceId: string,
  snapshot: WorkspaceLibrarySnapshot,
  uid?: string | null
): void {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (typeof window === "undefined" || !cleanId) return;
  const keys = getWorkspaceStorageKeys(cleanId, uid);
  try {
    localStorage.setItem(keys.collectionsKey, JSON.stringify(snapshot.collections));
    localStorage.setItem(keys.readingListKey, JSON.stringify(snapshot.readingListIds));
    localStorage.setItem(keys.savedPapersKey, JSON.stringify(snapshot.savedPapersMap));
    localStorage.setItem(keys.paperNotesKey, JSON.stringify(snapshot.paperNotes || {}));
  } catch (err) {
    console.warn("Failed to write workspace library to localStorage:", err);
  }
}

function generateWorkspaceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ws_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return `ws_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  }
  return `ws_${Date.now().toString(36)}`;
}

export function subscribeWorkspaces(
  uid: string | null | undefined,
  callback: (workspaces: WorkspaceRecord[], firestoreSynced: boolean) => void
): () => void {
  const emitLocal = (synced = false) => callback(loadLocalWorkspaces(uid), synced);

  if (!shouldPersistToFirestore(uid) || !db || !uid) {
    emitLocal(false);
    if (typeof window === "undefined") return () => {};
    const expectedKey = getWorkspacesStorageKey(uid);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === expectedKey) emitLocal(false);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }

  const colRef = collection(db, "users", uid, "projects");
  const q = query(colRef, orderBy("updatedAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      const remote: WorkspaceRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const title = String(data.title || data.name || "Untitled Workspace");
        return {
          id: d.id,
          name: title,
          title,
          description: String(data.description || ""),
          tags: Array.isArray(data.tags) ? data.tags : [],
          paperCount: typeof data.paperCount === "number" ? data.paperCount : 0,
          createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : Number(data.createdAt || Date.now()),
          updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Number(data.updatedAt || Date.now()),
          isDefault: false,
        };
      });
      // Merge with local-only entries created offline so nothing disappears silently
      const localOnly = loadLocalWorkspaces(uid).filter((lw) => !remote.some((rw) => rw.id === lw.id));
      const merged = saveLocalWorkspaces([...remote, ...localOnly], uid);
      callback(merged, true);
    },
    (err) => {
      console.warn("Firestore workspaces subscription failed; using localStorage:", err);
      emitLocal(false);
    }
  );
}

export async function createWorkspaceRecord(
  uid: string | null | undefined,
  input: { name: string; description?: string; tags?: string[] }
): Promise<WorkspaceRecord> {
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) throw new Error("Workspace name is required.");
  const cleanDesc = (input.description || "").trim().slice(0, 500) || "Literature discovery and synthesis workspace.";
  const cleanTags = (input.tags || []).map((t) => t.trim()).filter(Boolean).slice(0, 10);
  const now = Date.now();

  if (shouldPersistToFirestore(uid) && db && uid) {
    const colRef = collection(db, "users", uid, "projects");
    const docRef = await addDoc(colRef, {
      name: cleanName,
      title: cleanName,
      description: cleanDesc,
      tags: cleanTags.length > 0 ? cleanTags : ["Research"],
      paperCount: 0,
      collections: [],
      readingListIds: [],
      savedPapers: {},
      paperNotes: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created: WorkspaceRecord = {
      id: docRef.id,
      name: cleanName,
      title: cleanName,
      description: cleanDesc,
      tags: cleanTags.length > 0 ? cleanTags : ["Research"],
      paperCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    saveLocalWorkspaces([created, ...loadLocalWorkspaces(uid)], uid);
    return created;
  }

  const created: WorkspaceRecord = {
    id: generateWorkspaceId(),
    name: cleanName,
    title: cleanName,
    description: cleanDesc,
    tags: cleanTags.length > 0 ? cleanTags : ["Research"],
    paperCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalWorkspaces([created, ...loadLocalWorkspaces(uid)], uid);
  return created;
}

export async function deleteWorkspaceRecord(
  uid: string | null | undefined,
  workspaceId: string
): Promise<void> {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (!cleanId) return;

  if (shouldPersistToFirestore(uid) && db && uid) {
    try {
      await deleteDoc(doc(db, "users", uid, "projects", cleanId));
    } catch (err) {
      console.warn("Firestore workspace delete failed:", err);
    }
  }

  saveLocalWorkspaces(
    loadLocalWorkspaces(uid).filter((w) => w.id !== cleanId),
    uid
  );
  if (typeof window !== "undefined") {
    const keys = getWorkspaceStorageKeys(cleanId, uid);
    try {
      localStorage.removeItem(keys.collectionsKey);
      localStorage.removeItem(keys.readingListKey);
      localStorage.removeItem(keys.savedPapersKey);
      localStorage.removeItem(keys.paperNotesKey);
    } catch {}
  }
}

function sanitizeAuthor(author: { name?: unknown; institution?: unknown }) {
  const name = typeof author?.name === "string" && author.name.trim() ? author.name.trim() : "Author";
  const inst = typeof author?.institution === "string" && author.institution.trim() ? author.institution.trim() : "";
  return inst ? { name, institution: inst } : { name };
}

function compactSavedPapers(map: Record<string, Paper>): Record<string, Paper> {
  const out: Record<string, Paper> = {};
  for (const [id, p] of Object.entries(map)) {
    if (!p || !p.id) continue;
    out[id] = {
      id: String(p.id),
      title: String(p.title || "Untitled Paper"),
      authors: Array.isArray(p.authors) ? p.authors.slice(0, 12).map(sanitizeAuthor) : [],
      year: typeof p.year === "number" && !Number.isNaN(p.year) ? p.year : new Date().getFullYear(),
      venue: String(p.venue || ""),
      doi: String(p.doi || ""),
      citationCount: Number(p.citationCount || 0),
      referenceCount: Number(p.referenceCount || 0),
      similarCount: Number(p.similarCount || 0),
      abstract: String(p.abstract || "").slice(0, 3000),
      keywords: Array.isArray(p.keywords) ? p.keywords.map((k) => String(k || "")).filter(Boolean).slice(0, 10) : [],
      pdfUrl: String(p.pdfUrl || ""),
      paperUrl: String(p.paperUrl || ""),
      isOpenAccess: Boolean(p.isOpenAccess),
    };
  }
  return out;
}

function compactPaperNotes(
  notesMap?: Record<string, PaperNote[]>
): Record<string, PaperNote[]> {
  const out: Record<string, PaperNote[]> = {};
  if (!notesMap || typeof notesMap !== "object") return out;
  for (const [paperId, notes] of Object.entries(notesMap)) {
    if (!paperId || !Array.isArray(notes) || notes.length === 0) continue;
    const cleanNotes = notes
      .filter((n) => n && typeof n.content === "string" && n.content.trim())
      .slice(0, 50)
      .map((n) => ({
        id: String(n.id || `note_${Date.now()}`),
        content: n.content.trim().slice(0, 4000),
        createdAt: String(n.createdAt || new Date().toISOString()),
      }));
    if (cleanNotes.length > 0) out[String(paperId)] = cleanNotes;
  }
  return out;
}

export async function loadRemoteWorkspaceLibrary(
  uid: string | null | undefined,
  workspaceId: string
): Promise<WorkspaceLibrarySnapshot | null> {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (!cleanId || !shouldPersistToFirestore(uid) || !db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, "users", uid, "projects", cleanId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const collections = Array.isArray(data.collections) ? (data.collections as Collection[]) : [];
    const readingListIds = Array.isArray(data.readingListIds) ? (data.readingListIds as string[]) : [];
    const savedPapersMap =
      data.savedPapers && typeof data.savedPapers === "object"
        ? (data.savedPapers as Record<string, Paper>)
        : {};
    const paperNotes =
      data.paperNotes && typeof data.paperNotes === "object"
        ? (data.paperNotes as Record<string, PaperNote[]>)
        : {};
    return { collections, readingListIds, savedPapersMap, paperNotes };
  } catch (err) {
    console.warn("Firestore workspace library load failed:", err);
    return null;
  }
}

export async function syncWorkspaceLibraryToFirestore(
  uid: string | null | undefined,
  workspaceId: string,
  snapshot: WorkspaceLibrarySnapshot,
  workspaceName?: string
): Promise<void> {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (!cleanId) return;
  const uniquePaperIds = new Set<string>(snapshot.readingListIds);
  for (const col of snapshot.collections) {
    for (const pid of col.paperIds) uniquePaperIds.add(pid);
  }
  const paperCount = uniquePaperIds.size;

  // Keep local workspace metadata paperCount fresh
  const localList = loadLocalWorkspaces(uid);
  const existingIdx = localList.findIndex((w) => w.id === cleanId);
  if (existingIdx >= 0) {
    localList[existingIdx] = {
      ...localList[existingIdx],
      paperCount,
      updatedAt: Date.now(),
    };
    saveLocalWorkspaces(localList, uid);
  }

  if (!shouldPersistToFirestore(uid) || !db || !uid) return;
  try {
    const docRef = doc(db, "users", uid, "projects", cleanId);
    const label = workspaceName || localList[existingIdx]?.title || "Workspace";
    await setDoc(
      docRef,
      {
        name: label,
        title: label,
        collections: snapshot.collections,
        readingListIds: snapshot.readingListIds,
        savedPapers: compactSavedPapers(snapshot.savedPapersMap),
        paperNotes: compactPaperNotes(snapshot.paperNotes),
        paperCount,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore workspace library sync failed:", err);
  }
}

