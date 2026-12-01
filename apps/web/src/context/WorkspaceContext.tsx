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
import { reorderItems } from "@/utils/referenceOrder";
import {
  PaperNote,
  WorkspaceRecord,
  createWorkspaceRecord,
  deleteWorkspaceRecord,
  getUserStorageScope,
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
  openDiscoveryCanvas: () => void;
  readingListPapers: Paper[];
  activeCollectionPapers: Paper[];
  savedPapersMap: Record<string, Paper>;
  paperNotes: Record<string, PaperNote[]>;
  getPaperNotes: (paperId: string) => PaperNote[];
  addPaperNote: (paperId: string, content: string) => PaperNote | null;
  deletePaperNote: (paperId: string, noteId: string) => void;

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
  reorderReadingList: (fromIndex: number, toIndex: number) => void;
  toggleCollection: (paperOrId: string | Paper, collectionId: string) => void;
  savePapersToCollection: (papers: (string | Paper)[], collectionId: string) => number;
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
  workspacesLoaded: boolean;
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
  const [paperNotes, setPaperNotes] = useState<Record<string, PaperNote[]>>({});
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
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const [firestoreSynced, setFirestoreSynced] = useState(false);
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string>("");
  const currentWorkspaceIdRef = useRef<string>("");
  currentWorkspaceIdRef.current = currentWorkspaceId;
  const workspacesRef = useRef<WorkspaceRecord[]>([]);
  workspacesRef.current = workspaces;
  const collectionsRef = useRef<Collection[]>([]);
  collectionsRef.current = collections;
  const readingListIdsRef = useRef<string[]>([]);
  readingListIdsRef.current = readingListIds;
  const savedPapersMapRef = useRef<Record<string, Paper>>({});
  savedPapersMapRef.current = savedPapersMap;
  const paperNotesRef = useRef<Record<string, PaperNote[]>>({});
  paperNotesRef.current = paperNotes;
  const activeCollectionIdRef = useRef<string | null>(null);
  activeCollectionIdRef.current = activeCollectionId;
  const prevActiveUidRef = useRef<string | null>(null);
  const restoredSearchWsRef = useRef<string>("");

  const currentWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === currentWorkspaceId)?.title ||
      (currentWorkspaceId ? currentWorkspaceId : "No Workspace"),
    [workspaces, currentWorkspaceId]
  );

  const resetUserScopedUiState = useCallback(() => {
    restoredSearchWsRef.current = "";
    setActivePaper(null);
    setDeepDiveMode(null);
    setSelectedSeedIds([]);
    setSearchResults([]);
    setSearchQuery("");
    setGraphData({ nodes: [], edges: [] });
    setCollections([]);
    collectionsRef.current = [];
    setReadingListIds([]);
    readingListIdsRef.current = [];
    setSavedPapersMap({});
    savedPapersMapRef.current = {};
    setPaperNotes({});
    paperNotesRef.current = {};
    setActiveCollectionId(null);
    setActiveView("search");
    setColumns((prev) => ({
      ...prev,
      candidateListOpen: false,
      detailOpen: false,
      deepDiveOpen: false,
    }));
  }, []);

  // Resolve active user UID from stored session & Firebase Auth state
  useEffect(() => {
    const applyUid = (nextUid: string | null) => {
      if (prevActiveUidRef.current !== nextUid) {
        prevActiveUidRef.current = nextUid;
        setWorkspacesLoaded(false);
        resetUserScopedUiState();
      }
      setActiveUid(nextUid);
    };

    const fbUid = getCurrentFirebaseUid();
    const stored = getStoredUser();
    applyUid(fbUid || stored?.id || null);

    const unsub = subscribeToFirebaseAuthState((fbUser) => {
      const currentStored = getStoredUser();
      applyUid(fbUser?.uid || currentStored?.id || null);
    });
    return () => unsub();
  }, [resetUserScopedUiState]);

  // Subscribe to workspaces (Firestore for signed-in users, UID-scoped localStorage for guests)
  useEffect(() => {
    const unsub = subscribeWorkspaces(activeUid, (list, synced) => {
      setWorkspaces(list);
      setFirestoreSynced(synced);
      setWorkspacesLoaded(true);

      if (list.length === 0) {
        setCurrentWorkspaceId("");
        try {
          sessionStorage.removeItem("rs_active_project_id");
        } catch {}
        return;
      }

      const active = currentWorkspaceIdRef.current;
      if (active && list.some((w) => w.id === active)) {
        return;
      }

      let preferred = "";
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const paramWs = sanitizeWorkspaceId(params.get("workspace"));
        if (paramWs && list.some((w) => w.id === paramWs)) {
          preferred = paramWs;
        } else {
          try {
            const storedWs = sanitizeWorkspaceId(sessionStorage.getItem("rs_active_project_id"));
            if (storedWs && list.some((w) => w.id === storedWs)) {
              preferred = storedWs;
            }
          } catch {}
        }
      }

      const nextId = preferred || list[0].id;
      setCurrentWorkspaceId(nextId);
      try {
        sessionStorage.setItem("rs_active_project_id", nextId);
      } catch {}
    });
    return () => unsub();
  }, [activeUid]);

  // Load workspace-scoped library from LocalStorage & Firestore on workspace switch
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!currentWorkspaceId) {
      setCollections([]);
      collectionsRef.current = [];
      setReadingListIds([]);
      readingListIdsRef.current = [];
      setSavedPapersMap({});
      savedPapersMapRef.current = {};
      setPaperNotes({});
      paperNotesRef.current = {};
      return;
    }

    let cancelled = false;
    const local = readLocalWorkspaceLibrary(currentWorkspaceId, activeUid);
    const localNotes = local.paperNotes || {};
    collectionsRef.current = local.collections;
    readingListIdsRef.current = local.readingListIds;
    savedPapersMapRef.current = local.savedPapersMap;
    paperNotesRef.current = localNotes;
    setCollections(local.collections);
    setReadingListIds(local.readingListIds);
    setSavedPapersMap(local.savedPapersMap);
    setPaperNotes(localNotes);

    // Restore active in-session search state (results, graph, seeds, active paper) across route navigation
    const sessionKey = `rs_search_session_${getUserStorageScope(activeUid)}_${currentWorkspaceId}`;
    if (restoredSearchWsRef.current !== sessionKey) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (!params.get("q")) {
          const rawSession = sessionStorage.getItem(sessionKey);
          if (rawSession) {
            const parsed = JSON.parse(rawSession);
            if (Array.isArray(parsed.searchResults) && parsed.searchResults.length > 0) {
              setSearchQuery(String(parsed.searchQuery || ""));
              setSearchResults(parsed.searchResults);
              if (parsed.graphData && Array.isArray(parsed.graphData.nodes)) {
                setGraphData(parsed.graphData);
              }
              if (Array.isArray(parsed.selectedSeedIds)) {
                setSelectedSeedIds(parsed.selectedSeedIds);
              }
              if (parsed.activePaperId) {
                const matchedPaper = parsed.searchResults.find((p: Paper) => p.id === parsed.activePaperId);
                if (matchedPaper) {
                  setActivePaper(matchedPaper);
                  setColumns((prev) => ({ ...prev, candidateListOpen: true, detailOpen: true }));
                }
              } else {
                setColumns((prev) => ({ ...prev, candidateListOpen: true }));
              }
            }
          }
        }
      } catch {}
      restoredSearchWsRef.current = sessionKey;
    }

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
      const mergedNotes: Record<string, PaperNote[]> = { ...(remote.paperNotes || {}) };
      for (const [pid, localArr] of Object.entries(localNotes)) {
        const existing = mergedNotes[pid] || [];
        const byId = new Map(existing.map((n) => [n.id, n]));
        for (const n of localArr) byId.set(n.id, n);
        mergedNotes[pid] = Array.from(byId.values());
      }
      collectionsRef.current = mergedCols;
      readingListIdsRef.current = mergedRead;
      savedPapersMapRef.current = mergedMap;
      paperNotesRef.current = mergedNotes;
      setCollections(mergedCols);
      setReadingListIds(mergedRead);
      setSavedPapersMap(mergedMap);
      setPaperNotes(mergedNotes);
      writeLocalWorkspaceLibrary(
        currentWorkspaceId,
        {
          collections: mergedCols,
          readingListIds: mergedRead,
          savedPapersMap: mergedMap,
          paperNotes: mergedNotes,
        },
        activeUid
      );
    });

    return () => {
      cancelled = true;
    };
  }, [currentWorkspaceId, activeUid]);

  // Persist active in-session search state across route navigation (e.g. Overleaf LaTeX -> Discovery Canvas)
  useEffect(() => {
    if (typeof window === "undefined" || !currentWorkspaceId) return;
    const sessionKey = `rs_search_session_${getUserStorageScope(activeUid)}_${currentWorkspaceId}`;
    if (restoredSearchWsRef.current !== sessionKey) return;
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          searchQuery,
          searchResults,
          graphData,
          selectedSeedIds,
          activePaperId: activePaper?.id || null,
        })
      );
    } catch {}
  }, [currentWorkspaceId, activeUid, searchQuery, searchResults, graphData, selectedSeedIds, activePaper]);

  const persistSnapshot = useCallback(
    (
      nextCols: Collection[],
      nextRead: string[],
      nextMap: Record<string, Paper>,
      overrideNotes?: Record<string, PaperNote[]>
    ) => {
      if (!currentWorkspaceId) return;
      const nextNotes = overrideNotes ?? paperNotesRef.current;
      const snap = {
        collections: nextCols,
        readingListIds: nextRead,
        savedPapersMap: nextMap,
        paperNotes: nextNotes,
      };
      writeLocalWorkspaceLibrary(currentWorkspaceId, snap, activeUid);
      void syncWorkspaceLibraryToFirestore(activeUid, currentWorkspaceId, snap, currentWorkspace);
    },
    [currentWorkspaceId, activeUid, currentWorkspace]
  );

  const getPaperNotes = useCallback(
    (paperId: string): PaperNote[] => paperNotes[paperId] || [],
    [paperNotes]
  );

  const addPaperNote = useCallback(
    (paperId: string, content: string): PaperNote | null => {
      const clean = content.trim();
      if (!paperId || !clean) return null;
      const note: PaperNote = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        content: clean,
        createdAt: new Date().toISOString(),
      };
      const existing = paperNotesRef.current[paperId] || [];
      const nextNotesMap = {
        ...paperNotesRef.current,
        [paperId]: [note, ...existing],
      };
      paperNotesRef.current = nextNotesMap;
      setPaperNotes(nextNotesMap);
      persistSnapshot(
        collectionsRef.current,
        readingListIdsRef.current,
        savedPapersMapRef.current,
        nextNotesMap
      );
      return note;
    },
    [persistSnapshot]
  );

  const deletePaperNote = useCallback(
    (paperId: string, noteId: string) => {
      const existing = paperNotesRef.current[paperId] || [];
      const filtered = existing.filter((n) => n.id !== noteId);
      const nextNotesMap = { ...paperNotesRef.current, [paperId]: filtered };
      if (filtered.length === 0) delete nextNotesMap[paperId];
      paperNotesRef.current = nextNotesMap;
      setPaperNotes(nextNotesMap);
      persistSnapshot(
        collectionsRef.current,
        readingListIdsRef.current,
        savedPapersMapRef.current,
        nextNotesMap
      );
    },
    [persistSnapshot]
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
                const matchedIds = new Set(results.map((r) => r.id));
                const filteredNodes = (recData.graph.nodes || []).filter((n: any) =>
                  matchedIds.has(n.id)
                );
                const keptIds = new Set(filteredNodes.map((n: any) => n.id));
                const filteredEdges = (recData.graph.edges || []).filter(
                  (e: any) => keptIds.has(e.source) && keptIds.has(e.target)
                );
                setGraphData({ nodes: filteredNodes, edges: filteredEdges });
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
    setActiveView("search");

    const poolMap = new Map<string, Paper>();
    for (const p of searchResults) {
      if (p?.id) poolMap.set(p.id, p);
    }
    for (const p of Object.values(savedPapersMapRef.current)) {
      if (p?.id && !poolMap.has(p.id)) poolMap.set(p.id, p);
    }
    if (activePaper?.id && !poolMap.has(activePaper.id)) {
      poolMap.set(activePaper.id, activePaper);
    }
    const candidatePool = Array.from(poolMap.values());

    try {
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedIds: selectedSeedIds, papers: candidatePool }),
      });
      if (res.ok) {
        const data = await res.json();
        setGraphData(data.graph || { nodes: [], edges: [] });

        const mergedResultsMap = new Map<string, Paper>();
        for (const p of data.seeds || []) {
          if (p?.id) mergedResultsMap.set(p.id, p);
        }
        for (const p of data.relatedPapers || []) {
          if (p?.id && !mergedResultsMap.has(p.id)) mergedResultsMap.set(p.id, p);
        }
        for (const p of searchResults) {
          if (p?.id && !mergedResultsMap.has(p.id)) mergedResultsMap.set(p.id, p);
        }
        const nextResults = Array.from(mergedResultsMap.values());
        if (nextResults.length > 0) {
          setSearchResults(nextResults);
        }

        const primary =
          data.seeds?.[0] ||
          candidatePool.find((p) => p.id === selectedSeedIds[0]) ||
          nextResults[0] ||
          null;
        if (primary) setActivePaper(primary);
        setColumns((prev) => ({ ...prev, candidateListOpen: true }));
      }
    } catch {
      const primary = candidatePool.find((p) => p.id === selectedSeedIds[0]) || null;
      if (primary) setActivePaper(primary);
    } finally {
      setIsSearching(false);
      triggerGraphResize();
    }
  }, [selectedSeedIds, searchResults, activePaper, triggerGraphResize]);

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

  const reorderReadingList = useCallback(
    (fromIndex: number, toIndex: number) => {
      const nextIds = reorderItems(readingListIdsRef.current, fromIndex, toIndex);
      if (nextIds !== readingListIdsRef.current) {
        saveReadingList(nextIds);
      }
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

  const openDiscoveryCanvas = useCallback(() => {
    setActiveView("search");
    setDeepDiveMode(null);
    setActivePaper(null);
    setColumns((prev) => ({
      ...prev,
      sidebarOpen: true,
      candidateListOpen: searchResults.length > 0,
      detailOpen: false,
      deepDiveOpen: false,
    }));
    triggerGraphResize();
  }, [searchResults.length, triggerGraphResize]);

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

  const savePapersToCollection = useCallback(
    (papers: (string | Paper)[], collectionId: string): number => {
      const currentCols = collectionsRef.current;
      const targetCol = currentCols.find((c) => c.id === collectionId);
      if (!targetCol || papers.length === 0) return 0;

      const currentMap = savedPapersMapRef.current;
      let nextMap = { ...currentMap };
      let addedCount = 0;
      const nextIds = new Set(targetCol.paperIds);

      for (const item of papers) {
        const paperId = typeof item === "string" ? item : item.id;
        if (!paperId) continue;
        const paperObj = typeof item === "object" ? item : resolvePaperById(paperId);
        if (paperObj) {
          nextMap[paperId] = paperObj;
        }
        if (!nextIds.has(paperId)) {
          nextIds.add(paperId);
          addedCount += 1;
        }
      }

      if (addedCount > 0 || Object.keys(nextMap).length !== Object.keys(currentMap).length) {
        savedPapersMapRef.current = nextMap;
        setSavedPapersMap(nextMap);
      }

      const nextCols = currentCols.map((col) =>
        col.id === collectionId
          ? {
              ...col,
              paperIds: Array.from(nextIds),
              updatedAt: new Date().toISOString(),
            }
          : col
      );
      saveCollections(nextCols, nextMap);
      return addedCount;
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
        if (nextId) sessionStorage.setItem("rs_active_project_id", nextId);
        else sessionStorage.removeItem("rs_active_project_id");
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
        if (!nextId) {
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
      if (!currentWorkspaceIdRef.current) {
        setCurrentWorkspaceId(created.id);
        try {
          sessionStorage.setItem("rs_active_project_id", created.id);
        } catch {}
      }
      return created;
    },
    [activeUid]
  );

  const deleteWorkspace = useCallback(
    async (workspaceId: string) => {
      const cleanId = sanitizeWorkspaceId(workspaceId);
      if (!cleanId) return;
      const remaining = workspacesRef.current.filter((w) => w.id !== cleanId);
      await deleteWorkspaceRecord(activeUid, cleanId);
      setWorkspaces(remaining);
      if (currentWorkspaceId === cleanId) {
        selectWorkspace(remaining[0]?.id || "");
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
      paperNotes,
      getPaperNotes,
      addPaperNote,
      deletePaperNote,
      activeView,
      setActiveView,
      openReadingList,
      openCollectionsView,
      openSearchView,
      openDiscoveryCanvas,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      reorderReadingList,
      toggleCollection,
      savePapersToCollection,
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
      workspacesLoaded,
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
      paperNotes,
      getPaperNotes,
      addPaperNote,
      deletePaperNote,
      activeView,
      setActiveView,
      openReadingList,
      openCollectionsView,
      openSearchView,
      openDiscoveryCanvas,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      reorderReadingList,
      toggleCollection,
      savePapersToCollection,
      createCollection,
      deleteCollection,
      graphData,
      generateGraphFromSeeds,
      authorModalName,
      showShareModal,
      showSettingsModal,
      showWorkspaceModal,
      workspaces,
      workspacesLoaded,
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
