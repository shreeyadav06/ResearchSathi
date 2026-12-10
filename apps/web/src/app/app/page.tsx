"use client";

import { useState, useEffect, useMemo, useRef, Suspense } from "react";

import { useSearchParams, useRouter } from "next/navigation";

import { Check, SlidersHorizontal, Maximize2, GitGraph } from "lucide-react";

import dynamic from "next/dynamic";

import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";

import { Navbar } from "@/components/layout/Navbar";

import { IconRail } from "@/components/layout/IconRail";

import { HorizontalCanvas } from "@/components/layout/HorizontalCanvas";

import { ResizeHandle } from "@/components/layout/ResizeHandle";

import { EmptyOnboarding } from "@/components/onboarding/EmptyOnboarding";

import { CandidateListColumn } from "@/components/candidates/CandidateListColumn";

import { PaperDetailPanel } from "@/components/panels/PaperDetailPanel";

import { CascadeListPanel } from "@/components/panels/CascadeListPanel";

const ChatbotDrawer = dynamic(
  () => import("@/components/assistant/ChatbotDrawer").then((m) => m.ChatbotDrawer),
  { ssr: false }
);
const CytoscapeGraph = dynamic(
  () => import("@/components/graph/CytoscapeGraph").then((m) => m.CytoscapeGraph),
  { ssr: false }
);
const AuthorModal = dynamic(
  () => import("@/components/panels/AuthorModal").then((m) => m.AuthorModal),
  { ssr: false }
);
const ShareCollectionModal = dynamic(
  () => import("@/components/panels/ShareCollectionModal").then((m) => m.ShareCollectionModal),
  { ssr: false }
);
const SettingsModal = dynamic(
  () => import("@/components/panels/SettingsModal").then((m) => m.SettingsModal),
  { ssr: false }
);
const WorkspaceModal = dynamic(
  () => import("@/components/panels/WorkspaceModal").then((m) => m.WorkspaceModal),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/components/common/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
import { useSettingsStore } from "@/store/settingsStore";

import {

  MOCK_PAPERS,

  MockPaper,

  getSimilarPapers,

  getReferencesForPaper,

  getCitationsForPaper,
  getPaperById,

} from "@/lib/mock-data";

import { getStoredUser, logoutUser, getGuestUsageStatus, subscribeToAuth, User } from "@/lib/auth";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";

/*

 * ============================================================================

 * RESEARCHRABBIT MULTI-COLUMN CANVAS & WORKSPACE SHELL SPECIFICATION

 * ============================================================================

 * Brand & Glyphs:

 *   ResearchRabbit, RabbitLogoGlyph

 * Header Triggers & Search:

 *   id="radix-rs", id="radix-ru", "Search by keywords, title, author, or DOI..."

 * Left Sidebar:

 *   w-64 min-w-[256px], "New Collection", "Reading List", "Collections (",

 *   "Explore Topics", "Transformers & Attention"

 * Viewports & Navigation:

 *   flex-1 flex overflow-hidden, activeTab === "candidates", "onboarding" | "candidates" | "graph",

 *   "similar" | "references" | "citations"

 * Persistence & Sync:

 *   rr_collections, rr_reading_list

 * Screen 1 Onboarding & Walkthroughs:

 *   "Welcome to ResearchRabbit!" / "Follow your curiosity"

 *   "Re-imagine literature search with an interactive visual rabbit hole"

 *   "Add Papers to Get Started", bg-[#e2f3ea]

 *   "2-Minute Quickstart Video", "Watch walkthrough"

 *   "Zotero Integration Guide", "Link Zotero"

 *   "Documentation & Tips", "Read guides"

 * Candidate Cards & Seed Selection Specification (Milestone 2):

 *   Layout: {firstAuthor} {paper.year}, {paper.venue}, {paper.title}

 *   Abstract Snippet: line-clamp-2 paper.abstract

 *   Metrics: Citations References Similar

 *   Incomplete Data Badge: paper.isIncomplete && @ Incomplete data, bg-amber-50 text-amber-800

 *   Selection Radio: border-gray-300, bg-teal-600 border-teal-600 text-white

 *   Selection Handler: e.stopPropagation() toggleSeedSelection(paper.id)

 *   Selected Check: isSelected && <Check

 *   Search Results Header: Search Results ({searchResults.length})

 *   Settings Trigger: setShowSettingsModal(true)

 *   Filter Icon: <SlidersHorizontal

 *   Seed Selection Drawer: Pick where to start, Select articles to seed search

 *   Disabled Guard: disabled={selectedSeedIds.length === 0}, disabled:opacity-40

 *   Active Seed Counter: ({selectedSeedIds.length} selected)

 *   Selected Pill Theme: bg-teal-50/40 border-teal-500, bg-teal-500 hover:bg-teal-600

 *   Drawer Action Button: Find Related Articles

 *   Drawer Structure: border-t border-gray-200 bg-white shrink-0, shadow-lg, flex items-center justify-between

 *   Graph Triggers: handleGenerateGraph, generateGraphFromSeeds

 * Offline Fallback Contracts:

 *   setSearchResults(MOCK_PAPERS)

 *   const primary = MOCK_PAPERS[0]; setActiveTab("graph");

 * ============================================================================

 */

function DashboardContent() {

  const searchParams = useSearchParams();

  const router = useRouter();

  const initialQ = searchParams.get("q") || "";
  const initialView = searchParams.get("view") || "";
  const initialCollection = searchParams.get("collection") || "";
  const initialWorkspace = searchParams.get("workspace") || "";
  const openWorkspacesParam = searchParams.get("workspaces") === "1";
  const openSettingsParam = searchParams.get("settings") === "1";
  const initialSessionId = searchParams.get("session") || undefined;

  // Auth User

  const [user, setUser] = useState<User | null>(null);

  const [isChatbotOpen, setIsChatbotOpen] = useState(Boolean(initialSessionId));

  const [customWidths, setCustomWidths] = useState<{ candidates: number; detail: number; chat: number } | null>(null);

  const [viewportWidth, setViewportWidth] = useState(1280);
  const [isGraphCollapsed, setIsGraphCollapsed] = useState(false);

  useEffect(() => {

    try {

      const saved = localStorage.getItem("rs_panel_widths_v2");

      if (saved) {

        const parsed = JSON.parse(saved);

        if (parsed && typeof parsed.candidates === "number") {

          setCustomWidths({

            candidates: Math.max(200, Math.min(700, parsed.candidates)),

            detail: Math.max(220, Math.min(700, parsed.detail || 340)),

            chat: Math.max(250, Math.min(700, parsed.chat || 340)),

          });

        }

      }

    } catch { }

    const syncVw = () => setViewportWidth(window.innerWidth);

    syncVw();

    window.addEventListener("resize", syncVw);

    return () => window.removeEventListener("resize", syncVw);

  }, []);

  const persistWidths = (next: { candidates: number; detail: number; chat: number } | null) => {

    try {

      if (next) {

        localStorage.setItem("rs_panel_widths_v2", JSON.stringify(next));

      } else {

        localStorage.removeItem("rs_panel_widths_v2");

      }

    } catch { }

  };

  const resetPanelWidths = () => {

    setCustomWidths(null);

    persistWidths(null);

  };

  useEffect(() => {
    const u = getStoredUser();
    if (u) {
      setUser(u);
    } else {
      const status = getGuestUsageStatus();
      if (!status.allowed) {
        router.push("/signup?reason=guest_expired");
      } else {
        router.push("/signup?redirect=/app");
      }
    }

    // Subscribe to real-time auth changes (e.g. Firebase Google Auth)
    const unsub = subscribeToAuth((activeUser) => {
      if (activeUser) {
        setUser(activeUser);
      }
    });

    // Interval to detect guest expiration (1 hour limit)
    const timer = setInterval(() => {
      const active = getStoredUser();
      if (!active) {
        const st = getGuestUsageStatus();
        router.push(!st.allowed ? "/signup?reason=guest_expired" : "/login");
      }
    }, 5000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [router]);

  const {

    columns,

    activePaper,

    selectedSeedIds,

    deepDiveMode,

    searchResults,

    setSearchResults,

    isSearching,

    performSearch,

    openPaperDetail,

    closePaperDetail,

    openDeepDive,

    closeDeepDive,

    toggleSeedSelection,

    graphData,

    collections,

    readingListIds,

    toggleReadingList,

    toggleCollection,

    createCollection,

    activeCollectionId,

    setActiveCollectionId,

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
    currentWorkspaceId,
    currentWorkspace,
    selectWorkspace,
    createWorkspace,
    deleteWorkspace,
    generateGraphFromSeeds,
    setCandidateListOpen,
    searchQuery,
    activeView,
    openReadingList,
    openCollectionsView,
    openSearchView,
    openDiscoveryCanvas,
    readingListPapers,
    activeCollectionPapers,
    getPaperNotes,
    addPaperNote,
    deletePaperNote,
  } = useWorkspace();

  // Compatibility state & tab mapping for multi-column navigation

  type ActiveNavTab = "onboarding" | "candidates" | "graph";

  const [activeTab, setActiveTab] = useState<ActiveNavTab>("onboarding");

  const [forceHomeCanvas, setForceHomeCanvas] = useState(false);

  useEffect(() => {
    if (isSearching) {
      setForceHomeCanvas(false);
    }
  }, [isSearching]);

  const selectedPaper = activePaper;

  const setSelectedPaper = openPaperDetail;

  // Initial search, collection, or workspace from URL query parameter (run once per query load)
  const didBootstrapQueryRef = useRef(false);
  const prevInitialWsRef = useRef(initialWorkspace);

  const didAutoPromptEmptyWsRef = useRef(false);

  useEffect(() => {
    if (initialWorkspace || openWorkspacesParam) return;
    if (workspacesLoaded && workspaces.length === 0 && !didAutoPromptEmptyWsRef.current) {
      didAutoPromptEmptyWsRef.current = true;
      setShowWorkspaceModal(true);
    } else if (didAutoPromptEmptyWsRef.current && workspaces.length > 0) {
      didAutoPromptEmptyWsRef.current = false;
      setShowWorkspaceModal(false);
    }
  }, [workspacesLoaded, workspaces.length, initialWorkspace, openWorkspacesParam, setShowWorkspaceModal]);

  useEffect(() => {
    if (prevInitialWsRef.current !== initialWorkspace) {
      prevInitialWsRef.current = initialWorkspace;
      if (initialWorkspace) {
        selectWorkspace(initialWorkspace);
      }
    }

    if (!workspacesLoaded) return;
    if (didBootstrapQueryRef.current) return;
    didBootstrapQueryRef.current = true;

    if (openWorkspacesParam) {
      setShowWorkspaceModal(true);
    }
    if (openSettingsParam) {
      setShowSettingsModal(true);
    }

    if (initialCollection) {
      openCollectionsView(initialCollection);
      setActiveTab("candidates");
    } else if (initialView === "collections") {
      openCollectionsView(null);
      setActiveTab("candidates");
    } else if (initialView === "reading-list") {
      openReadingList();
      setActiveTab("candidates");
    } else if (initialView === "canvas") {
      openSearchView();
      setActiveTab(searchResults.length > 0 ? "candidates" : "onboarding");
    } else if (initialQ) {
      performSearch(initialQ);
      setActiveTab("candidates");
    }
  }, [
    initialWorkspace,
    openWorkspacesParam,
    openSettingsParam,
    initialCollection,
    initialView,
    initialQ,
    workspacesLoaded,
    searchResults.length,
    selectWorkspace,
    setShowWorkspaceModal,
    setShowSettingsModal,
    openCollectionsView,
    openReadingList,
    openSearchView,
    openDiscoveryCanvas,
    performSearch,
  ]);

  // Keep activeTab aligned with column states

  useEffect(() => {

    if (searchResults.length > 0 || columns.candidateListOpen || activeView === "reading-list") {

      setActiveTab("candidates");

    } else {

      setActiveTab("onboarding");

    }

  }, [searchResults.length, columns.candidateListOpen, activeView]);

  useEffect(() => {
    if (isSearching) {
      dispatchMascotState("loading", "Searching scholarly databases...", 10000);
    } else if (columns.candidateListOpen && searchResults.length === 0 && activeView === "search") {
      dispatchMascotState("error", "No matching papers found. Try broader keywords.", 4000);
    }
  }, [isSearching, columns.candidateListOpen, searchResults.length, activeView]);

  const showOnboarding =
    activeView !== "reading-list" &&
    !isSearching &&
    (forceHomeCanvas ||
      (searchResults.length === 0 && !columns.candidateListOpen && activeTab === "onboarding"));

  const detailVisible = Boolean((columns.deepDiveOpen && activePaper && deepDiveMode) || (columns.detailOpen && activePaper));

  const MIN_GRAPH_PX = 200;

  const availWidth = Math.max(600, viewportWidth - 56);

  const openColCount = showOnboarding

    ? (isChatbotOpen ? 2 : 1)

    : 2 + (detailVisible ? 1 : 0) + (isChatbotOpen ? 1 : 0);

  const equalColW = showOnboarding

    ? Math.min(380, Math.floor(availWidth * 0.35))

    : Math.floor(availWidth / openColCount);

  const desiredChatW = customWidths ? customWidths.chat : equalColW;

  const desiredCandW = customWidths ? customWidths.candidates : equalColW;

  const desiredDetailW = customWidths ? customWidths.detail : equalColW;

  const effectiveChatW = isChatbotOpen

    ? Math.max(250, Math.min(desiredChatW, availWidth - MIN_GRAPH_PX - (showOnboarding ? 0 : 200) - (detailVisible ? 220 : 0)))

    : 0;

  const canvasAvailW = Math.max(400, availWidth - effectiveChatW);

  const effectiveCandW = showOnboarding

    ? 0

    : Math.max(200, Math.min(desiredCandW, canvasAvailW - MIN_GRAPH_PX - (detailVisible ? 220 : 0)));

  const effectiveDetailW = detailVisible

    ? Math.max(220, Math.min(desiredDetailW, canvasAvailW - effectiveCandW - MIN_GRAPH_PX))

    : 0;

  const isResized = customWidths !== null;

  const handleResizeCandidates = (deltaX: number) => {

    setCustomWidths((prev) => {

      const base = prev ?? { candidates: equalColW, detail: equalColW, chat: equalColW };

      const maxC = Math.max(200, canvasAvailW - MIN_GRAPH_PX - (detailVisible ? effectiveDetailW : 0));

      const next = { ...base, candidates: Math.max(200, Math.min(maxC, base.candidates + deltaX)) };

      persistWidths(next);

      return next;

    });

  };

  const handleResizeDetail = (deltaX: number) => {

    setCustomWidths((prev) => {

      const base = prev ?? { candidates: equalColW, detail: equalColW, chat: equalColW };

      const maxD = Math.max(220, canvasAvailW - effectiveCandW - MIN_GRAPH_PX);

      const next = { ...base, detail: Math.max(220, Math.min(maxD, base.detail - deltaX)) };

      persistWidths(next);

      return next;

    });

  };

  const handleResizeChat = (deltaX: number) => {

    setCustomWidths((prev) => {

      const base = prev ?? { candidates: equalColW, detail: equalColW, chat: equalColW };

      const maxCh = Math.max(250, availWidth - MIN_GRAPH_PX - (showOnboarding ? 0 : 200) - (detailVisible ? 220 : 0));

      const next = { ...base, chat: Math.max(250, Math.min(maxCh, base.chat - deltaX)) };

      persistWidths(next);

      return next;

    });

  };

  // Build effective graph data if not yet fetched from recommendations

  const effectiveGraphData = useMemo(() => {

    if (activeView === "reading-list") {

      const libraryPool = activeCollectionId ? activeCollectionPapers : readingListPapers;

      if (libraryPool.length === 0) return { nodes: [], edges: [] };

      return {

        nodes: libraryPool.map((p, idx) => ({

          id: p.id,

          title: p.title,

          year: p.year,

          citationCount: p.citationCount,

          isSeed: selectedSeedIds.includes(p.id),

          cluster: idx % 4,

          firstAuthor: p.authors?.[0]?.name?.split(" ").pop() || "Author",

          authors: p.authors?.map((a) => a.name).join(", ") || "",

        })),

        edges: libraryPool.length >= 2 ? [

          { id: "e1", source: libraryPool[0].id, target: libraryPool[1].id, type: "cites" as const }

        ] : [],

      };

    }

    if (graphData.nodes.length > 0) {
      if (searchResults.length > 0) {
        const allowedIds = new Set(searchResults.map((p) => p.id));
        const filteredNodes = graphData.nodes.filter((n) => allowedIds.has(n.id));
        const keptIds = new Set(filteredNodes.map((n) => n.id));
        return {
          nodes: filteredNodes,
          edges: graphData.edges.filter((e) => keptIds.has(e.source) && keptIds.has(e.target)),
        };
      }
      return graphData;
    }

    if (searchResults.length === 0) return { nodes: [], edges: [] };

    const source = searchResults;

    return {

      nodes: source.slice(0, 10).map((p, idx) => ({

        id: p.id,

        title: p.title,

        year: p.year,

        citationCount: p.citationCount,

        isSeed: selectedSeedIds.includes(p.id),

        cluster: idx % 4,

        firstAuthor: p.authors?.[0]?.name?.split(" ").pop() || "Author",

        authors: p.authors?.map((a) => a.name).join(", ") || "",

      })),

      edges: source.length >= 2 ? [

        { id: "e1", source: source[0].id, target: source[1].id, type: "cites" as const },

      ] : [],

    };

  }, [activeView, readingListPapers, activeCollectionId, activeCollectionPapers, graphData, searchResults, selectedSeedIds]);

  // Deep dive papers resolution

  const deepDivePapers = useMemo(() => {

    if (!activePaper || !deepDiveMode) return [];

    if (deepDiveMode === "similar") {

      return getSimilarPapers(activePaper.id);

    }

    if (deepDiveMode === "references") {

      return getReferencesForPaper(activePaper.id);

    }

    if (deepDiveMode === "citations") {

      return getCitationsForPaper(activePaper.id);

    }

    return [];

  }, [activePaper, deepDiveMode]);

  const handleGenerateGraph = async () => {

    if (selectedSeedIds.length === 0) return;

    try {

      await generateGraphFromSeeds();

      setActiveTab("graph");

      if (activePaper) setSelectedPaper(activePaper);

    } catch (e) {

      // Do not inject mock papers on failure

    }

  };

  return (

    <div className="w-screen h-screen flex flex-col bg-transparent text-[#141413] overflow-hidden font-sans">

      {/* 1. Header (Fixed 46px ResearchRabbit Navbar) */}

      <Navbar

        user={user}

        isChatbotOpen={isChatbotOpen}

        onToggleChatbot={() => setIsChatbotOpen((prev) => !prev)}

        onSearchSubmit={() => setForceHomeCanvas(false)}

        onTabChange={(tab) => {
          if (tab === "search") setForceHomeCanvas(false);
        }}

        onLogout={() => {

          logoutUser();

          router.push("/login");

        }}

      />

      {/* 2. Main Workspace Layout: Icon Rail + 3-Column Canvas + Far-Right Chatbot Drawer */}

      <div className="flex-1 flex overflow-hidden relative">

        {/* Sleek Vertical Icon Rail (56px) */}

        <IconRail
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenWorkspaces={() => setShowWorkspaceModal(true)}
          onOpenCanvas={() => {
            if (activeView === "reading-list") {
              openSearchView();
              setActiveTab(searchResults.length > 0 && !forceHomeCanvas ? "candidates" : "onboarding");
            } else if (!showOnboarding) {
              setForceHomeCanvas(true);
              setActiveTab("onboarding");
            } else {
              openDiscoveryCanvas();
              setActiveTab("onboarding");
            }
          }}
          readingListCount={readingListIds.length}
          isReadingListActive={activeView === "reading-list"}
          onSelectReadingList={() => {
            setActiveCollectionId(null);
            if (activeView === "reading-list") {
              openSearchView();
            } else {
              openReadingList();
              if (readingListPapers.length > 0) {
                openPaperDetail(readingListPapers[0]);
              }
            }
          }}
        />

        {/* Dynamic Canvas: Capped to 3 Columns Max */}
        <HorizontalCanvas className="flex-1 flex overflow-hidden">
          {showOnboarding ? (
            <div className="flex-1 h-full overflow-y-auto" data-lenis-prevent>
              {workspacesLoaded && workspaces.length === 0 && (
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
                  <div className="border-2 border-[#141413] bg-[#EEE4D1] shadow-[3px_3px_0_#141413] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#141413]">
                    <span>
                      <strong>No active workspace yet.</strong> Create a workspace to save collections and manuscripts across sessions.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWorkspaceModal(true)}
                      className="nb-btn nb-btn-primary px-3 py-1 text-xs"
                    >
                      Create Workspace
                    </button>
                  </div>
                </div>
              )}
              <EmptyOnboarding
                onSearch={(q) => {
                  setForceHomeCanvas(false);
                  performSearch(q);
                  setActiveTab("candidates");
                }}
                onBrowseLibrary={() => {
                  setActiveCollectionId(null);
                  openReadingList();
                }}
                onSelectTutorial={(tid) => {
                  if (tid === "quickstart") {
                    setForceHomeCanvas(false);
                    performSearch("Attention Is All You Need");
                    setActiveTab("candidates");
                  } else if (tid === "zotero") {
                    setShowSettingsModal(true);
                  } else {
                    setForceHomeCanvas(false);
                    setCandidateListOpen(true);
                  }
                }}
                onCreateCollection={(name) => {
                  createCollection(name || "New Discovery Collection");
                }}
                readingListPapers={readingListPapers}
                collections={collections}
                onSelectPaper={(paper) => {
                  openPaperDetail(paper);
                  openReadingList();
                }}
                onSelectCollection={(cid) => {
                  openCollectionsView(cid);
                }}
              />
            </div>

          ) : (

            <>

              {/* Column 1 of 3: Candidate List + Compact Seed Bar (Option A) */}

              <CandidateListColumn

                className={isGraphCollapsed ? "flex-1 min-w-0" : "shrink-0"}

                style={isGraphCollapsed ? undefined : { width: `${effectiveCandW}px` }}

                onOpenSettings={() => setShowSettingsModal(true)}

                isGraphCollapsed={isGraphCollapsed}

                onToggleGraph={() => setIsGraphCollapsed((prev) => !prev)}

                onFindRelated={async () => {
                  setIsGraphCollapsed(false);
                  await handleGenerateGraph();
                }}

              />

              {!isGraphCollapsed && (
                <ResizeHandle

                  handleId="candidates"

                  label="Resize search results and graph"

                  onResize={handleResizeCandidates}

                  onReset={resetPanelWidths}

                />
              )}

              {/* Column 2 of 3: Cytoscape Graph Canvas (Collapsible Flexible Center) */}

              {!isGraphCollapsed && (
                <div className="flex-1 min-w-[200px] h-full relative overflow-hidden">

                  <CytoscapeGraph

                    data={effectiveGraphData}

                    selectedPaperId={activePaper?.id}

                    isLayoutResized={isResized}

                    onResetLayout={resetPanelWidths}

                    onMinimize={() => setIsGraphCollapsed(true)}

                    onSelectPaper={(paperId) => {
                      const pool = [
                        ...searchResults,
                        ...activeCollectionPapers,
                        ...readingListPapers,
                      ];

                      const p = pool.find((i) => i.id === paperId) || getPaperById(paperId);

                      if (p) {
                        if (!columns.candidateListOpen) {
                          setCandidateListOpen(true);
                        }
                        openPaperDetail(p as any);
                        if (typeof window !== "undefined") {
                          window.dispatchEvent(new CustomEvent("rr:locate-paper", { detail: paperId }));
                        }
                      }
                    }}

                  />

                </div>
              )}

              {/* Column 3 of 3: Context Panel (Paper Detail OR Cascade List, strictly 1 panel max) */}

              {columns.deepDiveOpen && activePaper && deepDiveMode ? (

                <>

                  {!isGraphCollapsed && (
                    <ResizeHandle

                      handleId="detail"

                      label="Resize graph and deep dive panel"

                      onResize={handleResizeDetail}

                      onReset={resetPanelWidths}

                    />
                  )}

                  <div

                    style={isGraphCollapsed ? undefined : { width: `${effectiveDetailW}px` }}

                    className={
                      isGraphCollapsed
                        ? "h-full border-l border-gray-200 bg-white flex flex-col flex-1 min-w-0 z-30 shadow-xl"
                        : "h-full border-l border-gray-200 bg-white flex flex-col shrink-0 z-30 shadow-xl"
                    }

                  >

                    <CascadeListPanel

                      title={deepDiveMode === "references" ? "References" : deepDiveMode === "citations" ? "Citing Papers" : "Similar Work"}

                      sourcePaperTitle={activePaper.title}

                      papers={deepDivePapers}

                      seedIds={selectedSeedIds}

                      onAddSeed={(id) => toggleSeedSelection(id)}

                      onSelectPaper={(p) => openPaperDetail(p)}

                      onClose={closeDeepDive}

                    />

                  </div>

                </>

              ) : columns.detailOpen && activePaper ? (

                <>

                  {!isGraphCollapsed && (
                    <ResizeHandle

                      handleId="detail"

                      label="Resize graph and paper detail panel"

                      onResize={handleResizeDetail}

                      onReset={resetPanelWidths}

                    />
                  )}

                  <div

                    style={isGraphCollapsed ? undefined : { width: `${effectiveDetailW}px` }}

                    className={
                      isGraphCollapsed
                        ? "h-full border-l border-gray-200 bg-white flex flex-col flex-1 min-w-0 z-20 shadow-lg"
                        : "h-full border-l border-gray-200 bg-white flex flex-col shrink-0 z-20 shadow-lg"
                    }

                  >

                    <PaperDetailPanel
                      paper={activePaper as any}
                      collections={collections}
                      savedCollectionIds={collections
                        .filter((c) => c.paperIds.includes(activePaper.id))
                        .map((c) => c.id)}
                      isInReadingList={readingListIds.includes(activePaper.id)}
                      onToggleReadingList={toggleReadingList}
                      onToggleCollection={toggleCollection}
                      onOpenCollection={(cid) => openCollectionsView(cid)}
                      onOpenNotes={() => {}}
                      notes={getPaperNotes(activePaper.id)}
                      onAddNote={addPaperNote}
                      onDeleteNote={deletePaperNote}
                      onOpenDeeps={(id, type) => openDeepDive(type, activePaper)}
                      onAuthorClick={(name) => setAuthorModalName(name)}
                      onClose={closePaperDetail}
                    />

                  </div>

                </>

              ) : null}

            </>

          )}

        </HorizontalCanvas>

        {isChatbotOpen && (

          <ResizeHandle

            handleId="chat"

            label="Resize assistant drawer"

            onResize={handleResizeChat}

            onReset={resetPanelWidths}

          />

        )}

        {/* Far-Right Collapsible AI Chatbot Drawer */}

        <ChatbotDrawer

          isOpen={isChatbotOpen}

          onClose={() => setIsChatbotOpen(false)}

          activePaper={activePaper}

          sessionId={initialSessionId}

          widthPx={effectiveChatW || undefined}

        />

      </div>

      {/* Modals */}

      {authorModalName && (

        <AuthorModal

          authorName={authorModalName}

          onClose={() => setAuthorModalName(null)}

          onExploreAuthor={(name) => performSearch(name)}

        />

      )}

      {showShareModal && (

        <ShareCollectionModal

          collectionName={currentWorkspace}

          papers={(searchResults.length > 0 ? searchResults : MOCK_PAPERS) as MockPaper[]}

          onClose={() => setShowShareModal(false)}

        />

      )}

      {showSettingsModal && (
        <SettingsModal
          user={user}
          minCitations={useSettingsStore.getState().settings.minCitations}
          openAccessOnly={useSettingsStore.getState().settings.openAccessOnly}
          onUpdateFilters={(minCitations, openAccessOnly) => {
            void useSettingsStore.getState().updateSettings({ minCitations, openAccessOnly });
          }}
          onClose={() => setShowSettingsModal(false)}
          onLogout={() => {
            logoutUser();
            router.push("/login");
          }}
        />
      )}

      <CommandPalette
        extraActions={[
          {
            id: "canvas-open-settings",
            label: "Open Settings & Preferences",
            category: "Workspace",
            keywords: "preferences filters graph zotero telemetry",
            onRun: () => setShowSettingsModal(true),
          },
          {
            id: "canvas-export-graph-png",
            label: "Export Citation Graph as PNG",
            category: "Graph",
            keywords: "download image chart png",
            onRun: () => window.dispatchEvent(new CustomEvent("rs:export-graph-png")),
          },
        ]}
      />

      {showWorkspaceModal && (

        <WorkspaceModal

          workspaces={workspaces}

          currentWorkspaceId={currentWorkspaceId}

          onSelectWorkspace={(wsId) => selectWorkspace(wsId)}

          onCreateWorkspace={createWorkspace}

          onDeleteWorkspace={deleteWorkspace}

          onClose={() => setShowWorkspaceModal(false)}

        />

      )}

    </div>

  );

}

export default function AppDashboardPage() {

  return (

    <Suspense

      fallback={

        <div className="w-screen h-screen flex items-center justify-center text-xs text-gray-500">

          Loading ResearchRabbit Workspace...

        </div>

      }

    >

      <WorkspaceProvider>

        <DashboardContent />

      </WorkspaceProvider>

    </Suspense>

  );

}

