"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  ReactNode,
} from "react";
import { Paper, Collection, GraphData, WorkspaceColumns, WorkspaceState } from "@/types";
import { MOCK_PAPERS, getPaperById } from "@/lib/mock-data";
import { searchAcademicLiterature, ingestPapersToWorkspace } from "@/lib/apiAdapter";
import { getStoredUser } from "@/lib/auth";
import { getCurrentFirebaseUid, subscribeToFirebaseAuthState } from "@/lib/firebase";
import {
  DEFAULT_WORKSPACE_ID,
  DEFAULT_WORKSPACE_NAME,
  WorkspaceRecord,
  createWorkspaceRecord,
  deleteWorkspaceRecord,
  loadRemoteWorkspaceLibrary,
  readLocalWorkspaceLibrary,
  sanitizeWorkspaceId,
  subscribeWorkspaces,
  syncWorkspaceLibraryToFirestore,
  writeLocalWorkspaceLibrary,
} from "@/lib/firestoreWorkspaces";

export interface WorkspaceContextType extends WorkspaceState {
  // Enhanced Column Controls
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setCandidateListOpen: (open: boolean) => void;
  setColumns: React.Dispatch<React.SetStateAction<WorkspaceColumns>>;

  // Active View (Search vs Library: Reading List & Collections)
  activeView: "search" | "reading-list";
  setActiveView: (view: "search" | "reading-list") => void;
  openReadingList: () => void;
  openCollectionsView: (collectionId?: string | null) => void;
  openSearchView: () => void;
  readingListPapers: Paper[];
  activeCollectionPapers: Paper[];
  savedPapersMap: Record<string, Paper>;

  // Selection & Search Helpers
  setSelectedSeedIds: React.Dispatch<React.SetStateAction<string[]>>;
  clearSeedSelection: () => void;
  setSearchResults: (papers: Paper[]) => void;
  isSearching: boolean;
  setIsSearching: (isSearching: boolean) => void;
  performSearch: (query: string) => Promise<void>;

  // Cytoscape Resize Coordination
  resizeCounter: number;
  triggerGraphResize: () => void;

  // Collections & Reading List Persistence
  collections: Collection[];
  readingListIds: string[];
  activeCollectionId: string | null;
  setActiveCollectionId: (id: string | null) => void;
  toggleReadingList: (paperOrId: string | Paper) => void;
  addToReadingList: (paper: Paper) => void;
  toggleCollection: (paperOrId: string | Paper, collectionId: string) => void;
  createCollection: (name: string) => string | undefined;
  deleteCollection: (collectionId: string) => void;

  // Graph Data & State
  graphData: GraphData;
  setGraphData: React.Dispatch<React.SetStateAction<GraphData>>;
  generateGraphFromSeeds: () => Promise<void>;

  // Modals & Multi-Workspace Management
  authorModalName: string | null;
  setAuthorModalName: (name: string | null) => void;
  showShareModal: boolean;
  setShowShareModal: (show: boolean) => void;
  showSettingsModal: boolean;
  setShowSettingsModal: (show: boolean) => void;
  showWorkspaceModal: boolean;
  setShowWorkspaceModal: (show: boolean) => void;
  workspaces: WorkspaceRecord[];
  firestoreSynced: boolean;
  currentWorkspaceId: string;
  currentWorkspace: string;
  setCurrentWorkspace: (ws: string) => void;
  selectWorkspace: (idOrName: string) => void;
  createWorkspace: (input: { name: string; description?: string; tags?: string[] }) => Promise<WorkspaceRecord>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | null>(null);

const DEFAULT_COLLECTIONS: Collection[] = [];

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  // Column visibility states
  const [columns, setColumns] = useState<WorkspaceColumns>({
    sidebarOpen: true,
    candidateListOpen: false,
    detailOpen: false,
    deepDiveOpen: false,
  });

  // Active items & selection
  const [activePaper, setActivePaper] = useState<Paper | null>(null);
  const [selectedSeedIds, setSelectedSeedIds] = useState<string[]>([]);
  const [deepDiveMode, setDeepDiveMode] = useState<"similar" | "references" | "citations" | null>(null);
  const [graphLayoutMode, setGraphLayoutModeState] = useState<"network" | "timeline">("network");

  // Active View Mode: Search vs Reading List
  const [activeView, setActiveView] = useState<"search" | "reading-list">("search");

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Paper[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Resize pulse counter
  const [resizeCounter, setResizeCounter] = useState(0);

  // Collections & Reading list
  const [collections, setCollections] = useState<Collection[]>(DEFAULT_COLLECTIONS);
  const [readingListIds, setReadingListIds] = useState<string[]>([]);
  const [savedPapersMap, setSavedPapersMap] = useState<Record<string, Paper>>({});
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);

  // Graph data
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [] });

  // Modals & Multi-Workspace UI helpers
  const [authorModalName, setAuthorModalName] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [firestoreSynced, setFirestoreSynced] = useState(false);
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string>(DEFAULT_WORKSPACE_ID);
  const workspacesRef = useRef<WorkspaceRecord[]>([]);
  workspacesRef.current = workspaces;
  const collectionsRef = useRef<Collection[]>([]);
  collectionsRef.current = collections;
  const readingListIdsRef = useRef<string[]>([]);
  readingListIdsRef.current = readingListIds;
  const savedPapersMapRef = useRef<Record<string, Paper>>({});
  savedPapersMapRef.current = savedPapersMap;
  const activeCollectionIdRef = useRef<string | null>(null);
  activeCollectionIdRef.current = activeCollectionId;

  const currentWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === currentWorkspaceId)?.title ||
      (currentWorkspaceId === DEFAULT_WORKSPACE_ID ? DEFAULT_WORKSPACE_NAME : currentWorkspaceId),
    [workspaces, currentWorkspaceId]
  );

  // Resolve active user UID from stored session & Firebase Auth state
  useEffect(() => {
    const syncUid = () => {
      const fbUid = getCurrentFirebaseUid();
      const stored = getStoredUser();
      setActiveUid(fbUid || stored?.id || null);
    };
    syncUid();
    const unsub = subscribeToFirebaseAuthState((fbUser) => {
      const stored = getStoredUser();
      setActiveUid(fbUser?.uid || stored?.id || null);
    });
    return () => unsub();
  }, []);

  // Resolve active workspace ID from URL query or sessionStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramWs = params.get("workspace");
    let initialId = DEFAULT_WORKSPACE_ID;
    if (paramWs) {
      initialId = sanitizeWorkspaceId(paramWs);
    } else {
      try {
        const storedWs = sessionStorage.getItem("rs_active_project_id");
        if (storedWs) initialId = sanitizeWorkspaceId(storedWs);
      } catch {}
    }
    setCurrentWorkspaceId(initialId);
    try {
      sessionStorage.setItem("rs_active_project_id", initialId);
    } catch {}
  }, []);

  // Subscribe to workspaces (Firestore for signed-in users, localStorage fallback for guests)
  useEffect(() => {
    const unsub = subscribeWorkspaces(activeUid, (list, synced) => {
      setWorkspaces(list);
      setFirestoreSynced(synced);
    });
    return () => unsub();
  }, [activeUid]);

  // Load workspace-scoped library from LocalStorage & Firestore on workspace switch
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const local = readLocalWorkspaceLibrary(currentWorkspaceId);
    setCollections(local.collections);
    setReadingListIds(local.readingListIds);
    setSavedPapersMap(local.savedPapersMap);

    void loadRemoteWorkspaceLibrary(activeUid, currentWorkspaceId).then((remote) => {
      if (cancelled || !remote) return;
      const mergedMap = { ...local.savedPapersMap, ...remote.savedPapersMap };
      const mergedRead = Array.from(new Set([...remote.readingListIds, ...local.readingListIds]));
      const colById = new Map<string, Collection>();
      for (const c of remote.collections) colById.set(c.id, c);
      for (const c of local.collections) {
        const prev = colById.get(c.id);
        colById.set(
          c.id,
          prev ? { ...prev, ...c, paperIds: Array.from(new Set([...prev.paperIds, ...c.paperIds])) } : c
        );
      }
      const mergedCols = Array.from(colById.values());
      setCollections(mergedCols);
      setReadingListIds(mergedRead);
      setSavedPapersMap(mergedMap);
      writeLocalWorkspaceLibrary(currentWorkspaceId, {
        collections: mergedCols,
        readingListIds: mergedRead,
        savedPapersMap: mergedMap,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentWorkspaceId, activeUid]);

  const persistSnapshot = useCallback(
    (nextCols: Collection[], nextRead: string[], nextMap: Record<string, Paper>) => {
      const snap = { collections: nextCols, readingListIds: nextRead, savedPapersMap: nextMap };
      writeLocalWorkspaceLibrary(currentWorkspaceId, snap);
      void syncWorkspaceLibraryToFirestore(activeUid, currentWorkspaceId, snap, currentWorkspace);
    },
    [currentWorkspaceId, activeUid, currentWorkspace]
  );

  // Save Collections
  const saveCollections = useCallback(
    (cols: Collection[], overrideMap?: Record<string, Paper>) => {
      collectionsRef.current = cols;
      setCollections(cols);
      const nextMap = overrideMap ?? savedPapersMapRef.current;
      if (overrideMap) {
        savedPapersMapRef.current = overrideMap;
      }
      persistSnapshot(cols, readingListIdsRef.current, nextMap);
    },
    [persistSnapshot]
  );

  // Save Reading List
  const saveReadingList = useCallback(
    (ids: string[], overrideMap?: Record<string, Paper>) => {
      readingListIdsRef.current = ids;
      setReadingListIds(ids);
      const nextMap = overrideMap ?? savedPapersMapRef.current;
      if (overrideMap) {
        savedPapersMapRef.current = overrideMap;
      }
      persistSnapshot(collectionsRef.current, ids, nextMap);
    },
    [persistSnapshot]
  );

  // Save Saved Papers Map
  const saveSavedPapersMap = useCallback(
    (nextMap: Record<string, Paper>) => {
      savedPapersMapRef.current = nextMap;
      setSavedPapersMap(nextMap);
      persistSnapshot(collectionsRef.current, readingListIdsRef.current, nextMap);
    },
    [persistSnapshot]
  );

  const resolvePaperById = useCallback(
    (paperId: string): Paper | undefined =>
      savedPapersMap[paperId] ||
      searchResults.find((p) => p.id === paperId) ||
      (activePaper?.id === paperId ? activePaper : undefined) ||
      (getPaperById(paperId) as Paper | undefined),
    [savedPapersMap, searchResults, activePaper]
  );

  const buildFallbackSavedPaper = useCallback((paperId: string): Paper => {
    let paperUrl: string | undefined;
    let pdfUrl: string | undefined;
    let venue = "Saved Library";
    let title = `Saved Article (${paperId})`;

    if (paperId.startsWith("arxiv_")) {
      const arxivId = paperId.slice("arxiv_".length).replace(/_/g, ".");
      venue = "arXiv";
      title = `arXiv:${arxivId}`;
      paperUrl = `https://arxiv.org/abs/${arxivId}`;
      pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;
    } else if (paperId.startsWith("doi_")) {
      const doiSlug = paperId.slice("doi_".length).replace(/_/g, "/");
      venue = "DOI Record";
      title = `DOI: ${doiSlug}`;
      paperUrl = `https://doi.org/${doiSlug}`;
    }

    return {
      id: paperId,
      title,
      authors: [{ name: "Saved Record" }],
      year: new Date().getFullYear(),
      venue,
      doi: "",
      citationCount: 0,
      referenceCount: 0,
      similarCount: 0,
      abstract: "Saved metadata snapshot unavailable; open the source link to view the full record.",
      paperUrl,
      pdfUrl,
      isOpenAccess: Boolean(pdfUrl),
      isIncomplete: true,
    };
  }, []);

  // Computed Reading List Papers
  const readingListPapers = useMemo(() => {
    return readingListIds.map((id) => resolvePaperById(id) || buildFallbackSavedPaper(id));
  }, [readingListIds, resolvePaperById, buildFallbackSavedPaper]);

  // Computed Papers for Currently Selected Collection
  const activeCollectionPapers = useMemo(() => {
    if (!activeCollectionId) return [];
    const target = collections.find((c) => c.id === activeCollectionId);
    if (!target) return [];
    return target.paperIds.map((id) => resolvePaperById(id) || buildFallbackSavedPaper(id));
  }, [activeCollectionId, collections, resolvePaperById, buildFallbackSavedPaper]);

  // Cytoscape Resize Pulse Coordinator
  const triggerGraphResize = useCallback(() => {
    setResizeCounter((prev) => prev + 1);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("rr:graph-resize"));
      // Pulse after CSS transitions settle (150ms and 300ms)
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("rr:graph-resize"));
      }, 150);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("rr:graph-resize"));
      }, 300);
    }
  }, []);

  // Sidebar controls
  const toggleSidebar = useCallback(() => {
    setColumns((prev) => ({ ...prev, sidebarOpen: !prev.sidebarOpen }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  const setSidebarOpen = useCallback((open: boolean) => {
    setColumns((prev) => ({ ...prev, sidebarOpen: open }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  const setCandidateListOpen = useCallback((open: boolean) => {
    setColumns((prev) => ({ ...prev, candidateListOpen: open }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  // Paper Detail Actions
  const openPaperDetail = useCallback(
    (paper: Paper) => {
      setActivePaper(paper);
      setColumns((prev) => ({
        ...prev,
        detailOpen: true,
      }));
      triggerGraphResize();
    },
    [triggerGraphResize]
  );

  const closePaperDetail = useCallback(() => {
    setActivePaper(null);
    setColumns((prev) => ({
      ...prev,
      detailOpen: false,
      deepDiveOpen: false,
    }));
    setDeepDiveMode(null);
    triggerGraphResize();
  }, [triggerGraphResize]);

  // Deep Dive Actions
  const openDeepDive = useCallback(
    (mode: "similar" | "references" | "citations", paper: Paper) => {
      setActivePaper(paper);
      setDeepDiveMode(mode);
      setColumns((prev) => ({
        ...prev,
        detailOpen: true,
        deepDiveOpen: true,
      }));
      triggerGraphResize();
    },
    [triggerGraphResize]
  );

  const closeDeepDive = useCallback(() => {
    setDeepDiveMode(null);
    setColumns((prev) => ({
      ...prev,
      deepDiveOpen: false,
    }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  // Seed Selection
  const toggleSeedSelection = useCallback((paperId: string) => {
    setSelectedSeedIds((prev) =>
      prev.includes(paperId) ? prev.filter((id) => id !== paperId) : [...prev, paperId]
    );
  }, []);

  const clearSeedSelection = useCallback(() => {
    setSelectedSeedIds([]);
  }, []);

  // Graph Layout Mode
  const setGraphLayoutMode = useCallback(
    (mode: "network" | "timeline") => {
      setGraphLayoutModeState(mode);
      triggerGraphResize();
    },
    [triggerGraphResize]
  );

  // Search Action
  const performSearch = useCallback(
    async (queryText: string) => {
      if (!queryText.trim()) return;
      setIsSearching(true);
      setSearchQuery(queryText);
      setActiveView("search");
      setColumns((prev) => ({ ...prev, candidateListOpen: true }));

      try {
        const results = await searchAcademicLiterature({ query: queryText });
        if (results && results.length > 0) {
          setSearchResults(results);
          setSelectedSeedIds([results[0].id]);
          setActivePaper(results[0]);

          // Automatically build real-time interactive graph from discovered papers
          try {
            const recRes = await fetch("/api/recommendations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ seedIds: [results[0].id], papers: results }),
            });
            if (recRes.ok) {
              const recData = await recRes.json();
              if (recData.graph) {
                setGraphData(recData.graph);
              }
            }
          } catch (graphErr) {
            console.warn("Failed to generate graph from search results:", graphErr);
          }
        } else {
          throw new Error("No results from search");
        }
      } catch (e) {
        // Fallback to MOCK_PAPERS filtered by query
        const q = queryText.toLowerCase();
        const matched = MOCK_PAPERS.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.authors.some((a) => a.name.toLowerCase().includes(q)) ||
            (p.abstract && p.abstract.toLowerCase().includes(q))
        );
        const results = matched;
        setSearchResults(results);
        if (results.length > 0) {
          setSelectedSeedIds([results[0].id]);
          setActivePaper(results[0]);
        } else {
          setSelectedSeedIds([]);
        }
      } finally {
        setIsSearching(false);
        triggerGraphResize();
      }
    },
    [triggerGraphResize]
  );

  // Generate Graph Action
  const generateGraphFromSeeds = useCallback(async () => {
    if (selectedSeedIds.length === 0) return;
    setIsSearching(true);

    try {
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedIds: selectedSeedIds, papers: searchResults }),
      });
      if (res.ok) {
        const data = await res.json();
        setGraphData(data.graph || { nodes: [], edges: [] });
        const primary = data.seeds?.[0] || searchResults.find((p) => p.id === selectedSeedIds[0]) || null;
        if (primary) setActivePaper(primary);
        setColumns((prev) => ({ ...prev, candidateListOpen: true }));
      }
    } catch (e) {
      const primary = searchResults.find((p) => p.id === selectedSeedIds[0]) || null;
      if (primary) setActivePaper(primary);
    } finally {
      setIsSearching(false);
      triggerGraphResize();
    }
  }, [selectedSeedIds, searchResults, triggerGraphResize]);

  // Enhanced Toggle Reading List with Paper metadata persistence
  const toggleReadingList = useCallback(
    (paperOrId: string | Paper) => {
      const paperId = typeof paperOrId === "string" ? paperOrId : paperOrId.id;
      const paperObj: Paper | undefined =
        typeof paperOrId === "object" ? paperOrId : resolvePaperById(paperId);

      const currentIds = readingListIdsRef.current;
      const currentMap = savedPapersMapRef.current;
      const isAlreadySaved = currentIds.includes(paperId);
      const nextIds = isAlreadySaved
        ? currentIds.filter((id) => id !== paperId)
        : [...currentIds, paperId];

      let nextMap = currentMap;
      if (paperObj && !isAlreadySaved) {
        nextMap = { ...currentMap, [paperId]: paperObj };
        savedPapersMapRef.current = nextMap;
        setSavedPapersMap(nextMap);
      }
      saveReadingList(nextIds, nextMap);
    },
    [saveReadingList, resolvePaperById]
  );

  const addToReadingList = useCallback(
    (paper: Paper) => {
      if (!paper || !paper.id) return;
      const paperId = paper.id;
      const currentIds = readingListIdsRef.current;
      const nextIds = currentIds.includes(paperId) ? currentIds : [...currentIds, paperId];
      const nextMap = { ...savedPapersMapRef.current, [paperId]: paper };
      savedPapersMapRef.current = nextMap;
      setSavedPapersMap(nextMap);
      saveReadingList(nextIds, nextMap);
    },
    [saveReadingList]
  );

  // View switchers
  const openReadingList = useCallback(() => {
    setActiveView("reading-list");
    setColumns((prev) => ({ ...prev, candidateListOpen: true }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  const openCollectionsView = useCallback(
    (collectionId?: string | null) => {
      setActiveView("reading-list");
      setColumns((prev) => ({ ...prev, candidateListOpen: true }));
      if (collectionId !== undefined) {
        setActiveCollectionId(collectionId);
      } else if (!activeCollectionIdRef.current && collectionsRef.current.length > 0) {
        setActiveCollectionId(collectionsRef.current[0].id);
      }
      triggerGraphResize();
    },
    [triggerGraphResize]
  );

  const openSearchView = useCallback(() => {
    setActiveView("search");
    triggerGraphResize();
  }, [triggerGraphResize]);

  const toggleCollection = useCallback(
    (paperOrId: string | Paper, collectionId: string) => {
      const paperId = typeof paperOrId === "string" ? paperOrId : paperOrId.id;
      const paperObj: Paper | undefined =
        typeof paperOrId === "object" ? paperOrId : resolvePaperById(paperId);

      const currentCols = collectionsRef.current;
      const currentMap = savedPapersMapRef.current;
      let nextMap = currentMap;
      const targetCol = currentCols.find((c) => c.id === collectionId);
      const isAdding = Boolean(targetCol && !targetCol.paperIds.includes(paperId));
      if (isAdding && paperObj) {
        nextMap = { ...currentMap, [paperId]: paperObj };
        savedPapersMapRef.current = nextMap;
        setSavedPapersMap(nextMap);
      }

      const nextCols = currentCols.map((col) => {
        if (col.id === collectionId) {
          const exists = col.paperIds.includes(paperId);
          return {
            ...col,
            paperIds: exists ? col.paperIds.filter((id) => id !== paperId) : [...col.paperIds, paperId],
            updatedAt: new Date().toISOString(),
          };
        }
        return col;
      });
      saveCollections(nextCols, nextMap);
    },
    [saveCollections, resolvePaperById]
  );

  const createCollection = useCallback(
    (name: string): string | undefined => {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      const newId = `col_${Date.now()}`;
      let nextMap = savedPapersMapRef.current;
      if (activePaper) {
        nextMap = { ...nextMap, [activePaper.id]: activePaper };
        savedPapersMapRef.current = nextMap;
        setSavedPapersMap(nextMap);
      }
      const newCol: Collection = {
        id: newId,
        name: trimmed,
        paperIds: activePaper ? [activePaper.id] : [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveCollections([...collectionsRef.current, newCol], nextMap);
      return newId;
    },
    [activePaper, saveCollections]
  );

  const deleteCollection = useCallback(
    (collectionId: string) => {
      const nextCols = collectionsRef.current.filter((c) => c.id !== collectionId);
      saveCollections(nextCols);
      if (activeCollectionIdRef.current === collectionId) {
        setActiveCollectionId(nextCols[0]?.id ?? null);
      }
    },
    [saveCollections]
  );

  const selectWorkspace = useCallback(
    (idOrName: string) => {
      const matched = workspacesRef.current.find(
        (w) => w.id === idOrName || w.title === idOrName || w.name === idOrName
      );
      const nextId = sanitizeWorkspaceId(matched ? matched.id : idOrName);
      setCurrentWorkspaceId(nextId);
      try {
        sessionStorage.setItem("rs_active_project_id", nextId);
      } catch {}
      setActiveCollectionId(null);
      setActiveView("search");
      setActivePaper(null);
      setDeepDiveMode(null);
      setSelectedSeedIds([]);
      setSearchResults([]);
      setSearchQuery("");
      setGraphData({ nodes: [], edges: [] });
      setColumns((prev) => ({
        ...prev,
        candidateListOpen: false,
        detailOpen: false,
        deepDiveOpen: false,
      }));
      if (typeof window !== "undefined" && window.location.pathname === "/app") {
        const url = new URL(window.location.href);
        if (nextId === DEFAULT_WORKSPACE_ID) {
          url.searchParams.delete("workspace");
        } else {
          url.searchParams.set("workspace", nextId);
        }
        url.searchParams.delete("view");
        url.searchParams.delete("collection");
        window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
      }
      triggerGraphResize();
    },
    [triggerGraphResize]
  );

  const createWorkspace = useCallback(
    async (input: { name: string; description?: string; tags?: string[] }) => {
      const created = await createWorkspaceRecord(activeUid, input);
      setWorkspaces((prev) => {
        if (prev.some((w) => w.id === created.id)) return prev;
        return [created, ...prev];
      });
      return created;
    },
    [activeUid]
  );

  const deleteWorkspace = useCallback(
    async (workspaceId: string) => {
      const cleanId = sanitizeWorkspaceId(workspaceId);
      if (cleanId === DEFAULT_WORKSPACE_ID) return;
      await deleteWorkspaceRecord(activeUid, cleanId);
      setWorkspaces((prev) => prev.filter((w) => w.id !== cleanId));
      if (currentWorkspaceId === cleanId) {
        selectWorkspace(DEFAULT_WORKSPACE_ID);
      }
    },
    [activeUid, currentWorkspaceId, selectWorkspace]
  );

  const value = useMemo<WorkspaceContextType>(
    () => ({
      columns,
      activePaper,
      selectedSeedIds,
      deepDiveMode,
      graphLayoutMode,
      searchQuery,
      searchResults,
      setSearchQuery,
      openPaperDetail,
      closePaperDetail,
      toggleSeedSelection,
      openDeepDive,
      closeDeepDive,
      setGraphLayoutMode,
      // Enhanced
      toggleSidebar,
      setSidebarOpen,
      setCandidateListOpen,
      setColumns,
      setSelectedSeedIds,
      clearSeedSelection,
      setSearchResults,
      isSearching,
      setIsSearching,
      performSearch,
      resizeCounter,
      triggerGraphResize,
      collections,
      readingListIds,
      readingListPapers,
      activeCollectionPapers,
      savedPapersMap,
      activeView,
      setActiveView,
      openReadingList,
      openCollectionsView,
      openSearchView,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      toggleCollection,
      createCollection,
      deleteCollection,
      graphData,
      setGraphData,
      generateGraphFromSeeds,
      authorModalName,
      setAuthorModalName,
      showShareModal,
      setShowShareModal,
      showSettingsModal,
      setShowSettingsModal,
      showWorkspaceModal,
      setShowWorkspaceModal,
      workspaces,
      firestoreSynced,
      currentWorkspaceId,
      currentWorkspace,
      setCurrentWorkspace: selectWorkspace,
      selectWorkspace,
      createWorkspace,
      deleteWorkspace,
    }),
    [
      columns,
      activePaper,
      selectedSeedIds,
      deepDiveMode,
      graphLayoutMode,
      searchQuery,
      searchResults,
      openPaperDetail,
      closePaperDetail,
      toggleSeedSelection,
      openDeepDive,
      closeDeepDive,
      setGraphLayoutMode,
      toggleSidebar,
      setSidebarOpen,
      setCandidateListOpen,
      setColumns,
      setSelectedSeedIds,
      clearSeedSelection,
      setSearchResults,
      isSearching,
      setIsSearching,
      performSearch,
      resizeCounter,
      triggerGraphResize,
      collections,
      readingListIds,
      readingListPapers,
      activeCollectionPapers,
      savedPapersMap,
      activeView,
      setActiveView,
      openReadingList,
      openCollectionsView,
      openSearchView,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      toggleCollection,
      createCollection,
      deleteCollection,
      graphData,
      generateGraphFromSeeds,
      authorModalName,
      showShareModal,
      showSettingsModal,
      showWorkspaceModal,
      workspaces,
      firestoreSynced,
      currentWorkspaceId,
      currentWorkspace,
      selectWorkspace,
      createWorkspace,
      deleteWorkspace,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
