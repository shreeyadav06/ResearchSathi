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

export const DEFAULT_WORKSPACE_ID = "default";
export const DEFAULT_WORKSPACE_NAME = "researchsathi";
const LS_WORKSPACES_KEY = "rs_user_projects";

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

export interface WorkspaceLibrarySnapshot {
  collections: Collection[];
  readingListIds: string[];
  savedPapersMap: Record<string, Paper>;
}

const DEFAULT_WORKSPACE_RECORD: WorkspaceRecord = {
  id: DEFAULT_WORKSPACE_ID,
  name: DEFAULT_WORKSPACE_NAME,
  title: DEFAULT_WORKSPACE_NAME,
  description: "Primary literature discovery, citation maps, and manuscript workspace.",
  tags: ["Default", "Discovery"],
  paperCount: 0,
  createdAt: 0,
  updatedAt: 0,
  isDefault: true,
};

/**
 * Normalize workspace IDs to safe alphanumeric/hyphen/underscore identifiers.
 */
export function sanitizeWorkspaceId(rawId?: string | null): string {
  const clean = (rawId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return clean || DEFAULT_WORKSPACE_ID;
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
 * Guard verifying Firestore persistence is strictly allowed for an active authenticated Firebase user.
 */
export function shouldPersistToFirestore(uid?: string | null): boolean {
  if (!uid || isGuestUid(uid)) return false;
  return Boolean(isFirebaseConfigured && db && auth?.currentUser && auth.currentUser.uid === uid);
}

/**
 * Return localStorage keys scoped per workspace.
 * Default workspace preserves legacy keys so existing user collections stay intact.
 */
export function getWorkspaceStorageKeys(workspaceId: string) {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (cleanId === DEFAULT_WORKSPACE_ID) {
    return {
      collectionsKey: "rr_collections",
      readingListKey: "rr_reading_list",
      savedPapersKey: "rr_saved_papers",
    };
  }
  return {
    collectionsKey: `rr_collections_${cleanId}`,
    readingListKey: `rr_reading_list_${cleanId}`,
    savedPapersKey: `rr_saved_papers_${cleanId}`,
  };
}

function normalizeWorkspaceList(rawList: Partial<WorkspaceRecord>[]): WorkspaceRecord[] {
  const byId = new Map<string, WorkspaceRecord>();
  for (const item of rawList) {
    const id = sanitizeWorkspaceId(item.id);
    const label = String(item.title || item.name || (id === DEFAULT_WORKSPACE_ID ? DEFAULT_WORKSPACE_NAME : "Untitled Workspace")).trim();
    byId.set(id, {
      id,
      name: label,
      title: label,
      description: String(item.description || "").trim(),
      tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10) : [],
      paperCount: typeof item.paperCount === "number" ? item.paperCount : 0,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
      isDefault: id === DEFAULT_WORKSPACE_ID,
    });
  }
  if (!byId.has(DEFAULT_WORKSPACE_ID)) {
    byId.set(DEFAULT_WORKSPACE_ID, { ...DEFAULT_WORKSPACE_RECORD });
  }
  const def = byId.get(DEFAULT_WORKSPACE_ID)!;
  const custom = Array.from(byId.values())
    .filter((w) => w.id !== DEFAULT_WORKSPACE_ID)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return [def, ...custom];
}

export function loadLocalWorkspaces(): WorkspaceRecord[] {
  if (typeof window === "undefined") return [{ ...DEFAULT_WORKSPACE_RECORD }];
  try {
    const raw = localStorage.getItem(LS_WORKSPACES_KEY);
    if (!raw) return [{ ...DEFAULT_WORKSPACE_RECORD }];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return normalizeWorkspaceList(parsed);
  } catch (err) {
    console.warn("Failed to read local workspaces:", err);
  }
  return [{ ...DEFAULT_WORKSPACE_RECORD }];
}

function saveLocalWorkspaces(list: WorkspaceRecord[]): WorkspaceRecord[] {
  const normalized = normalizeWorkspaceList(list);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LS_WORKSPACES_KEY, JSON.stringify(normalized));
    } catch (err) {
      console.warn("Failed to save local workspaces:", err);
    }
  }
  return normalized;
}

export function readLocalWorkspaceLibrary(workspaceId: string): WorkspaceLibrarySnapshot {
  if (typeof window === "undefined") {
    return { collections: [], readingListIds: [], savedPapersMap: {} };
  }
  const keys = getWorkspaceStorageKeys(workspaceId);
  try {
    const storedCols = localStorage.getItem(keys.collectionsKey);
    const storedRead = localStorage.getItem(keys.readingListKey);
    const storedPapers = localStorage.getItem(keys.savedPapersKey);
    return {
      collections: storedCols ? (JSON.parse(storedCols) as Collection[]) : [],
      readingListIds: storedRead ? (JSON.parse(storedRead) as string[]) : [],
      savedPapersMap: storedPapers ? (JSON.parse(storedPapers) as Record<string, Paper>) : {},
    };
  } catch (err) {
    console.warn("Failed to load workspace library from localStorage:", err);
    return { collections: [], readingListIds: [], savedPapersMap: {} };
  }
}

export function writeLocalWorkspaceLibrary(workspaceId: string, snapshot: WorkspaceLibrarySnapshot): void {
  if (typeof window === "undefined") return;
  const keys = getWorkspaceStorageKeys(workspaceId);
  try {
    localStorage.setItem(keys.collectionsKey, JSON.stringify(snapshot.collections));
    localStorage.setItem(keys.readingListKey, JSON.stringify(snapshot.readingListIds));
    localStorage.setItem(keys.savedPapersKey, JSON.stringify(snapshot.savedPapersMap));
  } catch (err) {
    console.warn("Failed to write workspace library to localStorage:", err);
  }
}

function generateWorkspaceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ws_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function subscribeWorkspaces(
  uid: string | null | undefined,
  callback: (workspaces: WorkspaceRecord[], firestoreSynced: boolean) => void
): () => void {
  const emitLocal = (synced = false) => callback(loadLocalWorkspaces(), synced);

  if (!shouldPersistToFirestore(uid) || !db || !uid) {
    emitLocal(false);
    if (typeof window === "undefined") return () => {};
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === LS_WORKSPACES_KEY) emitLocal(false);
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
        const title = String(data.title || data.name || (d.id === DEFAULT_WORKSPACE_ID ? DEFAULT_WORKSPACE_NAME : "Untitled Workspace"));
        return {
          id: d.id,
          name: title,
          title,
          description: String(data.description || ""),
          tags: Array.isArray(data.tags) ? data.tags : [],
          paperCount: typeof data.paperCount === "number" ? data.paperCount : 0,
          createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : Number(data.createdAt || Date.now()),
          updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Number(data.updatedAt || Date.now()),
          isDefault: d.id === DEFAULT_WORKSPACE_ID,
        };
      });
      // Merge with local-only entries created offline so nothing disappears silently
      const localOnly = loadLocalWorkspaces().filter((lw) => !remote.some((rw) => rw.id === lw.id));
      const merged = saveLocalWorkspaces([...remote, ...localOnly]);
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
    saveLocalWorkspaces([created, ...loadLocalWorkspaces()]);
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
  saveLocalWorkspaces([created, ...loadLocalWorkspaces()]);
  return created;
}

export async function deleteWorkspaceRecord(
  uid: string | null | undefined,
  workspaceId: string
): Promise<void> {
  const cleanId = sanitizeWorkspaceId(workspaceId);
  if (cleanId === DEFAULT_WORKSPACE_ID) return;

  if (shouldPersistToFirestore(uid) && db && uid) {
    try {
      await deleteDoc(doc(db, "users", uid, "projects", cleanId));
    } catch (err) {
      console.warn("Firestore workspace delete failed:", err);
    }
  }

  saveLocalWorkspaces(loadLocalWorkspaces().filter((w) => w.id !== cleanId));
  if (typeof window !== "undefined") {
    const keys = getWorkspaceStorageKeys(cleanId);
    try {
      localStorage.removeItem(keys.collectionsKey);
      localStorage.removeItem(keys.readingListKey);
      localStorage.removeItem(keys.savedPapersKey);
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

export async function loadRemoteWorkspaceLibrary(
  uid: string | null | undefined,
  workspaceId: string
): Promise<WorkspaceLibrarySnapshot | null> {
  if (!shouldPersistToFirestore(uid) || !db || !uid) return null;
  const cleanId = sanitizeWorkspaceId(workspaceId);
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
    return { collections, readingListIds, savedPapersMap };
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
  const uniquePaperIds = new Set<string>(snapshot.readingListIds);
  for (const col of snapshot.collections) {
    for (const pid of col.paperIds) uniquePaperIds.add(pid);
  }
  const paperCount = uniquePaperIds.size;

  // Keep local workspace metadata paperCount fresh
  const localList = loadLocalWorkspaces();
  const existingIdx = localList.findIndex((w) => w.id === cleanId);
  if (existingIdx >= 0) {
    localList[existingIdx] = {
      ...localList[existingIdx],
      paperCount,
      updatedAt: Date.now(),
    };
    saveLocalWorkspaces(localList);
  }

  if (!shouldPersistToFirestore(uid) || !db || !uid) return;
  try {
    const docRef = doc(db, "users", uid, "projects", cleanId);
    const label = workspaceName || localList[existingIdx]?.title || (cleanId === DEFAULT_WORKSPACE_ID ? DEFAULT_WORKSPACE_NAME : "Workspace");
    await setDoc(
      docRef,
      {
        name: label,
        title: label,
        collections: snapshot.collections,
        readingListIds: snapshot.readingListIds,
        savedPapers: compactSavedPapers(snapshot.savedPapersMap),
        paperCount,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore workspace library sync failed:", err);
  }
}

