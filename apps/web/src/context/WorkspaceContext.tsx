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
import { MOCK_PAPERS } from "@/lib/mock-data";
import { searchAcademicLiterature, ingestPapersToWorkspace } from "@/lib/apiAdapter";

export interface WorkspaceContextType extends WorkspaceState {
  // Enhanced Column Controls
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setCandidateListOpen: (open: boolean) => void;
  setColumns: React.Dispatch<React.SetStateAction<WorkspaceColumns>>;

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
  toggleReadingList: (paperId: string) => void;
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

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Paper[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Resize pulse counter
  const [resizeCounter, setResizeCounter] = useState(0);

  // Collections & Reading list
  const [collections, setCollections] = useState<Collection[]>(DEFAULT_COLLECTIONS);
  const [readingListIds, setReadingListIds] = useState<string[]>([]);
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
      setColumns((prev) => ({ ...prev, candidateListOpen: true }));

      try {
        const results = await searchAcademicLiterature({ query: queryText });
        if (results && results.length > 0) {
          setSearchResults(results);
          setSelectedSeedIds([results[0].id]);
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
        body: JSON.stringify({ seedIds: selectedSeedIds }),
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

  // Collection Actions
  const toggleReadingList = useCallback(
    (paperId: string) => {
      const next = readingListIds.includes(paperId)
        ? readingListIds.filter((id) => id !== paperId)
        : [...readingListIds, paperId];
      saveReadingList(next);
    },
    [readingListIds, saveReadingList]
  );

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
      activeCollectionId,
      setActiveCollectionId,
      toggleReadingList,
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
      clearSeedSelection,
      isSearching,
      performSearch,
      resizeCounter,
      triggerGraphResize,
      collections,
      readingListIds,
      activeCollectionId,
      toggleReadingList,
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

export function useWorkspace(): WorkspaceContextType {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}
