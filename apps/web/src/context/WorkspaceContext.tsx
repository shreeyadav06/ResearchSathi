"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  ReactNode,
} from "react";
import { Paper, Collection, GraphData, WorkspaceColumns, WorkspaceState } from "@/types";
import { MOCK_PAPERS, getPaperById } from "@/lib/mock-data";
import { searchAcademicLiterature, ingestPapersToWorkspace } from "@/lib/apiAdapter";

export interface WorkspaceContextType extends WorkspaceState {
  // Enhanced Column Controls
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setCandidateListOpen: (open: boolean) => void;
  setColumns: React.Dispatch<React.SetStateAction<WorkspaceColumns>>;

  // Active View (Search vs Reading List)
  activeView: "search" | "reading-list";
  setActiveView: (view: "search" | "reading-list") => void;
  openReadingList: () => void;
  openSearchView: () => void;
  readingListPapers: Paper[];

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
  toggleCollection: (paperId: string, collectionId: string) => void;
  createCollection: (name: string) => void;

  // Graph Data & State
  graphData: GraphData;
  setGraphData: React.Dispatch<React.SetStateAction<GraphData>>;
  generateGraphFromSeeds: () => Promise<void>;

  // Modals & Context State
  authorModalName: string | null;
  setAuthorModalName: (name: string | null) => void;
  showShareModal: boolean;
  setShowShareModal: (show: boolean) => void;
  showSettingsModal: boolean;
  setShowSettingsModal: (show: boolean) => void;
  currentWorkspace: string;
  setCurrentWorkspace: (ws: string) => void;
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

  // Modals & UI helpers
  const [authorModalName, setAuthorModalName] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [currentWorkspace, setCurrentWorkspace] = useState("researchsathi");

  // Load from LocalStorage on Mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const storedCols = localStorage.getItem("rr_collections");
      if (storedCols) setCollections(JSON.parse(storedCols));

      const storedRead = localStorage.getItem("rr_reading_list");
      if (storedRead) setReadingListIds(JSON.parse(storedRead));

      const storedPapers = localStorage.getItem("rr_saved_papers");
      if (storedPapers) setSavedPapersMap(JSON.parse(storedPapers));
    } catch (e) {
      console.warn("Failed to read workspace state from localStorage", e);
    }
  }, []);

  // Save Collections
  const saveCollections = useCallback((cols: Collection[]) => {
    setCollections(cols);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("rr_collections", JSON.stringify(cols));
      } catch (e) {
        console.warn("Failed to save collections to localStorage", e);
      }
    }
  }, []);

  // Save Reading List
  const saveReadingList = useCallback((ids: string[]) => {
    setReadingListIds(ids);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("rr_reading_list", JSON.stringify(ids));
      } catch (e) {
        console.warn("Failed to save reading list to localStorage", e);
      }
    }
  }, []);

  // Computed Reading List Papers
  const readingListPapers = useMemo(() => {
    return readingListIds
      .map((id) => savedPapersMap[id] || searchResults.find((p) => p.id === id) || (getPaperById(id) as Paper | undefined))
      .filter((p): p is Paper => Boolean(p));
  }, [readingListIds, savedPapersMap, searchResults]);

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
        typeof paperOrId === "object"
          ? paperOrId
          : savedPapersMap[paperId] ||
            searchResults.find((p) => p.id === paperId) ||
            (activePaper?.id === paperId ? activePaper : undefined) ||
            (getPaperById(paperId) as Paper | undefined);

      const isAlreadySaved = readingListIds.includes(paperId);
      const nextIds = isAlreadySaved
        ? readingListIds.filter((id) => id !== paperId)
        : [...readingListIds, paperId];

      saveReadingList(nextIds);

      if (paperObj && !isAlreadySaved) {
        setSavedPapersMap((prev) => {
          const nextMap = { ...prev, [paperId]: paperObj };
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem("rr_saved_papers", JSON.stringify(nextMap));
            } catch (e) {
              console.warn("Failed to save papers map to localStorage", e);
            }
          }
          return nextMap;
        });
      }
    },
    [readingListIds, saveReadingList, savedPapersMap, searchResults, activePaper]
  );

  const addToReadingList = useCallback(
    (paper: Paper) => {
      if (!paper || !paper.id) return;
      const paperId = paper.id;
      setReadingListIds((prev) => {
        if (prev.includes(paperId)) return prev;
        const next = [...prev, paperId];
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("rr_reading_list", JSON.stringify(next));
          } catch (e) {
            console.warn("Failed to save reading list to localStorage", e);
          }
        }
        return next;
      });

      setSavedPapersMap((prev) => {
        const nextMap = { ...prev, [paperId]: paper };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("rr_saved_papers", JSON.stringify(nextMap));
          } catch (e) {
            console.warn("Failed to save papers map to localStorage", e);
          }
        }
        return nextMap;
      });
    },
    []
  );

  // View switchers
  const openReadingList = useCallback(() => {
    setActiveView("reading-list");
    setColumns((prev) => ({ ...prev, candidateListOpen: true }));
    triggerGraphResize();
  }, [triggerGraphResize]);

  const openSearchView = useCallback(() => {
    setActiveView("search");
    triggerGraphResize();
  }, [triggerGraphResize]);

  const toggleCollection = useCallback(
    (paperId: string, collectionId: string) => {
      const nextCols = collections.map((col) => {
        if (col.id === collectionId) {
          const exists = col.paperIds.includes(paperId);
          return {
            ...col,
            paperIds: exists ? col.paperIds.filter((id) => id !== paperId) : [...col.paperIds, paperId],
          };
        }
        return col;
      });
      saveCollections(nextCols);
    },
    [collections, saveCollections]
  );

  const createCollection = useCallback(
    (name: string) => {
      if (!name.trim()) return;
      const newCol: Collection = {
        id: `col_${Date.now()}`,
        name: name.trim(),
        paperIds: activePaper ? [activePaper.id] : [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveCollections([...collections, newCol]);
    },
    [activePaper, collections, saveCollections]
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
      activeView,
      setActiveView,
      openReadingList,
      openSearchView,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      toggleCollection,
      createCollection,
      graphData,
      setGraphData,
      generateGraphFromSeeds,
      authorModalName,
      setAuthorModalName,
      showShareModal,
      setShowShareModal,
      showSettingsModal,
      setShowSettingsModal,
      currentWorkspace,
      setCurrentWorkspace,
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
      activeView,
      setActiveView,
      openReadingList,
      openSearchView,
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
      addToReadingList,
      toggleCollection,
      createCollection,
      graphData,
      generateGraphFromSeeds,
      authorModalName,
      showShareModal,
      showSettingsModal,
      currentWorkspace,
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
