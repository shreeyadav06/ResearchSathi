"use client";

import { useState, useEffect, useMemo, Suspense } from "react";

import { useSearchParams, useRouter } from "next/navigation";

import { Check, Sparkles, SlidersHorizontal } from "lucide-react";

import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";

import { Navbar } from "@/components/layout/Navbar";

import { IconRail } from "@/components/layout/IconRail";

import { ChatbotDrawer } from "@/components/assistant/ChatbotDrawer";

import { HorizontalCanvas } from "@/components/layout/HorizontalCanvas";

import { EmptyOnboarding } from "@/components/onboarding/EmptyOnboarding";

import { CandidateListColumn } from "@/components/candidates/CandidateListColumn";

import { CytoscapeGraph } from "@/components/graph/CytoscapeGraph";

import { PaperDetailPanel } from "@/components/panels/PaperDetailPanel";

import { CascadeListPanel } from "@/components/panels/CascadeListPanel";

import { AuthorModal } from "@/components/panels/AuthorModal";

import { ShareCollectionModal } from "@/components/panels/ShareCollectionModal";

import { SettingsModal } from "@/components/panels/SettingsModal";

import {

  MOCK_PAPERS,

  MockPaper,

  getSimilarPapers,

  getReferencesForPaper,

  getCitationsForPaper,
  getPaperById,

} from "@/lib/mock-data";

import { getStoredUser, logoutUser, getGuestUsageStatus, subscribeToAuth, User } from "@/lib/auth";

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

 *   Drawer Action Button: Find Related Articles, <Sparkles className=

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
  const initialView = searchParams.get("view");
  const initialSessionId = searchParams.get("session") || undefined;

  // Auth User

  const [user, setUser] = useState<User | null>(null);

  const [isChatbotOpen, setIsChatbotOpen] = useState(Boolean(initialSessionId));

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

    currentWorkspace,

    generateGraphFromSeeds,

    setCandidateListOpen,

    searchQuery,

    activeView,

    openReadingList,

    openSearchView,

    readingListPapers,

  } = useWorkspace();

  // Compatibility state & tab mapping for multi-column navigation

  type ActiveNavTab = "onboarding" | "candidates" | "graph";

  const [activeTab, setActiveTab] = useState<ActiveNavTab>("onboarding");

  const selectedPaper = activePaper;

  const setSelectedPaper = openPaperDetail;

  // Initial search from URL query parameter

  useEffect(() => {

    if (initialView === "reading-list") {

      openReadingList();

      setActiveTab("candidates");

    } else if (initialQ) {

      performSearch(initialQ);

      setActiveTab("candidates");

    }

  }, [initialView, initialQ, openReadingList, performSearch]);

  // Keep activeTab aligned with column states

  useEffect(() => {

    if (searchResults.length > 0 || columns.candidateListOpen || activeView === "reading-list") {

      setActiveTab("candidates");

    } else {

      setActiveTab("onboarding");

    }

  }, [searchResults.length, columns.candidateListOpen, activeView]);

  const showOnboarding = activeView !== "reading-list" && searchResults.length === 0 && !isSearching && !columns.candidateListOpen && activeTab === "onboarding";

  // Build effective graph data if not yet fetched from recommendations

  const effectiveGraphData = useMemo(() => {

    if (activeView === "reading-list") {

      if (readingListPapers.length === 0) return { nodes: [], edges: [] };

      return {

        nodes: readingListPapers.map((p, idx) => ({

          id: p.id,

          title: p.title,

          year: p.year,

          citationCount: p.citationCount,

          isSeed: selectedSeedIds.includes(p.id),

          cluster: idx % 4,

          firstAuthor: p.authors?.[0]?.name?.split(" ").pop() || "Author",

          authors: p.authors?.map((a) => a.name).join(", ") || "",

        })),

        edges: readingListPapers.length >= 2 ? [

          { id: "e1", source: readingListPapers[0].id, target: readingListPapers[1].id, type: "cites" as const }

        ] : [],

      };

    }

    if (graphData.nodes.length > 0) return graphData;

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

  }, [activeView, readingListPapers, graphData, searchResults, selectedSeedIds]);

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

    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">

      {/* 1. Header (Fixed 46px ResearchRabbit Navbar) */}

      <Navbar

        user={user}

        isChatbotOpen={isChatbotOpen}

        onToggleChatbot={() => setIsChatbotOpen((prev) => !prev)}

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

          isChatbotOpen={isChatbotOpen}

          onToggleChatbot={() => setIsChatbotOpen((prev) => !prev)}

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

              <EmptyOnboarding

                onSearch={(q) => {

                  performSearch(q);

                  setActiveTab("candidates");

                }}

                onBrowseLibrary={() => {

                  setCandidateListOpen(true);

                  setActiveTab("candidates");

                }}

                onSelectTutorial={(tid) => {

                  if (tid === "quickstart") {

                    performSearch("Attention Is All You Need");

                    setActiveTab("candidates");

                  } else if (tid === "zotero") {

                    setShowSettingsModal(true);

                  } else {

                    performSearch("Deep Residual Learning");

                    setActiveTab("candidates");

                  }

                }}

                onCreateCollection={() => createCollection("New Discovery Collection")}

              />

            </div>

          ) : (

            <>

              {/* Column 1 of 3: Candidate List + Compact Seed Bar (Option A) */}

              <CandidateListColumn

                className={isChatbotOpen ? "w-[260px] 2xl:w-[305px] shrink-0" : "w-[275px] xl:w-[315px] shrink-0"}

                onOpenSettings={() => setShowSettingsModal(true)}

                onFindRelated={handleGenerateGraph}

              />

              {/* Column 2 of 3: Cytoscape Graph Canvas (Flexible Center) */}

              <div className="flex-1 min-w-[240px] h-full relative transition-all duration-300 ease-in-out overflow-hidden">

                <CytoscapeGraph

                  data={effectiveGraphData}

                  selectedPaperId={activePaper?.id}

                  onSelectPaper={(paperId) => {

                    const pool = activeView === "reading-list" ? readingListPapers : searchResults;

                    const p = pool.find((i) => i.id === paperId) || getPaperById(paperId);

                    if (p) openPaperDetail(p as any);

                  }}

                />

              </div>

              {/* Column 3 of 3: Context Panel (Paper Detail OR Cascade List, strictly 1 panel max) */}

              {columns.deepDiveOpen && activePaper && deepDiveMode ? (

                <div className={`${isChatbotOpen ? "w-[285px] 2xl:w-[340px]" : "w-[300px] xl:w-[350px]"} h-full border-l border-gray-200 bg-white flex flex-col shrink-0 z-30 shadow-xl transition-all duration-300 animate-in slide-in-from-right-4 duration-200`}>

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

              ) : columns.detailOpen && activePaper ? (

                <div className={`${isChatbotOpen ? "w-[290px] 2xl:w-[345px]" : "w-[300px] xl:w-[355px]"} h-full border-l border-gray-200 bg-white flex flex-col shrink-0 z-20 shadow-lg transition-all duration-300 animate-in slide-in-from-right-4 duration-200`}>

                  <PaperDetailPanel

                    paper={activePaper as any}

                    collections={collections}

                    savedCollectionIds={collections

                      .filter((c) => c.paperIds.includes(activePaper.id))

                      .map((c) => c.id)}

                    isInReadingList={readingListIds.includes(activePaper.id)}

                    onToggleReadingList={toggleReadingList}

                    onToggleCollection={toggleCollection}

                    onOpenNotes={() => {}}

                    onOpenDeeps={(id, type) => openDeepDive(type, activePaper)}

                    onAuthorClick={(name) => setAuthorModalName(name)}

                    onClose={closePaperDetail}

                  />

                </div>

              ) : null}

            </>

          )}

        </HorizontalCanvas>

        {/* Far-Right Collapsible AI Chatbot Drawer */}

        <ChatbotDrawer

          isOpen={isChatbotOpen}

          onClose={() => setIsChatbotOpen(false)}

          activePaper={activePaper}

          sessionId={initialSessionId}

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

          minCitations={0}

          openAccessOnly={false}

          onUpdateFilters={() => {}}

          onClose={() => setShowSettingsModal(false)}

          onLogout={() => {
            logoutUser();
            router.push("/login");
          }}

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

