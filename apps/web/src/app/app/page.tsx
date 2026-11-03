"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Check, Sparkles, SlidersHorizontal } from "lucide-react";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { HorizontalCanvas } from "@/components/layout/HorizontalCanvas";
import { EmptyOnboarding } from "@/components/onboarding/EmptyOnboarding";
import { CandidateListColumn } from "@/components/candidates/CandidateListColumn";
import { SeedSelectionDrawer } from "@/components/candidates/SeedSelectionDrawer";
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
} from "@/lib/mock-data";
import { getStoredUser, logoutUser, User } from "@/lib/auth";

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

  // Auth User
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (u) setUser(u);
  }, []);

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
  } = useWorkspace();

  // Compatibility state & tab mapping for multi-column navigation
  type ActiveNavTab = "onboarding" | "candidates" | "graph";
  const [activeTab, setActiveTab] = useState<ActiveNavTab>("onboarding");
  const selectedPaper = activePaper;
  const setSelectedPaper = openPaperDetail;

  // Initial search from URL query parameter
  useEffect(() => {
    if (initialQ) {
      performSearch(initialQ);
      setActiveTab("candidates");
    }
  }, [initialQ, performSearch]);

  // Keep activeTab aligned with column states
  useEffect(() => {
    if (searchResults.length > 0 || columns.candidateListOpen) {
      setActiveTab("candidates");
    } else {
      setActiveTab("onboarding");
    }
  }, [searchResults.length, columns.candidateListOpen]);

  const showOnboarding = searchResults.length === 0 && !isSearching && !columns.candidateListOpen && activeTab === "onboarding";

  // Build effective graph data if not yet fetched from recommendations
  const effectiveGraphData = useMemo(() => {
    if (graphData.nodes.length > 0) return graphData;
    const source = searchResults.length > 0 ? searchResults : MOCK_PAPERS;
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
      edges: [
        { id: "e1", source: source[0]?.id || "W2963403868", target: source[1]?.id || "W2100837269", type: "cites" as const },
        { id: "e2", source: source[0]?.id || "W2963403868", target: source[2]?.id || "W2964177724", type: "cites" as const },
        { id: "e3", source: source[1]?.id || "W2100837269", target: source[3]?.id || "W3032549271", type: "similar" as const },
      ],
    };
  }, [graphData, searchResults, selectedSeedIds]);

  // Deep dive papers resolution
  const deepDivePapers = useMemo(() => {
    if (!activePaper || !deepDiveMode) return [];
    if (deepDiveMode === "similar") {
      const res = getSimilarPapers(activePaper.id);
      return res.length > 0 ? res : MOCK_PAPERS.slice(1, 6);
    }
    if (deepDiveMode === "references") {
      const res = getReferencesForPaper(activePaper.id);
      return res.length > 0 ? res : MOCK_PAPERS.slice(0, 4);
    }
    if (deepDiveMode === "citations") {
      const res = getCitationsForPaper(activePaper.id);
      return res.length > 0 ? res : MOCK_PAPERS.slice(2, 7);
    }
    return [];
  }, [activePaper, deepDiveMode]);

  const handleGenerateGraph = async () => {
    if (selectedSeedIds.length === 0) return;
    try {
      await generateGraphFromSeeds();
      setActiveTab("graph");
      setSelectedPaper(activePaper || MOCK_PAPERS[0]);
    } catch (e) {
      setSearchResults(MOCK_PAPERS);
      const primary = MOCK_PAPERS[0];
      setSelectedPaper(primary);
      setActiveTab("graph");
    }
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">
      {/* 1. Header (Fixed 46px ResearchRabbit Navbar) */}
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      {/* 2. Signature Multi-Column Sliding Canvas */}
      <HorizontalCanvas className="flex-1 flex overflow-hidden">
        {/* Column 0: Left Sidebar (w-64, 256px fixed) */}
        {columns.sidebarOpen && (
          <div className="w-64 min-w-[256px] h-full shrink-0">
            <Sidebar
              collections={collections}
              activeCollectionId={activeCollectionId}
              onSelectCollection={(col) => {
                setActiveCollectionId(col.id);
                const colPapers = col.paperIds
                  .map((id) => MOCK_PAPERS.find((p) => p.id === id))
                  .filter(Boolean) as MockPaper[];
                if (colPapers.length > 0) {
                  openPaperDetail(colPapers[0]);
                }
                setCandidateListOpen(true);
                setActiveTab("candidates");
              }}
              onCreateCollection={(name) => createCollection(name)}
              readingListIds={readingListIds}
              onSelectReadingList={() => {
                setActiveCollectionId(null);
                const readPapers = readingListIds
                  .map((id) => MOCK_PAPERS.find((p) => p.id === id))
                  .filter(Boolean) as MockPaper[];
                if (readPapers.length > 0) {
                  openPaperDetail(readPapers[0]);
                }
                setCandidateListOpen(true);
                setActiveTab("candidates");
              }}
              onSelectTopic={(topic) => {
                performSearch(topic);
                setActiveTab("candidates");
              }}
            />
          </div>
        )}

        {/* Column 1: Screen 1 Onboarding OR Candidate Cards List (w-96, 384px fixed) */}
        {showOnboarding ? (
          <div className="flex-1 h-full overflow-y-auto">
            <EmptyOnboarding
              onSearch={(q) => {
                performSearch(q);
                setActiveTab("candidates");
              }}
              onBrowseLibrary={() => {
                setCandidateListOpen(true);
                setActiveTab("candidates");
                if (searchResults.length === 0) {
                  performSearch("Attention Is All You Need");
                }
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
            {/* Column 1: Candidate List Column (w-96 min-w-[384px] max-w-[384px]) */}
            <CandidateListColumn
              className="w-96 min-w-[384px] max-w-[384px]"
              onOpenSettings={() => setShowSettingsModal(true)}
            />

            {/* Next Search Seed Selection Drawer & Panel */}
            <SeedSelectionDrawer
              className="w-96 min-w-[340px] max-w-[384px]"
              onSearch={handleGenerateGraph}
            />
          </>
        )}

        {/* Graph Pane (Cytoscape network/timeline) */}
        {!showOnboarding && (
          <div className="flex-1 min-w-[500px] h-full relative shrink-0 transition-all duration-300 ease-in-out overflow-hidden">
            <CytoscapeGraph
              data={effectiveGraphData}
              selectedPaperId={activePaper?.id}
              onSelectPaper={(paperId) => {
                const p = searchResults.find((i) => i.id === paperId) || MOCK_PAPERS.find((i) => i.id === paperId);
                if (p) openPaperDetail(p);
              }}
            />
          </div>
        )}

        {/* Column 2: Article Detail Panel (w-[420px]) */}
        {columns.detailOpen && activePaper && (
          <div className="w-[420px] min-w-[420px] max-w-[420px] h-full border-r border-gray-200 bg-white flex flex-col shrink-0 z-20 shadow-lg animate-in slide-in-from-right-4 duration-300 transition-all">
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
        )}

        {/* Column 3: Cascade Sub-List Panel (w-96) */}
        {columns.deepDiveOpen && activePaper && deepDiveMode && (
          <div className="w-96 min-w-[384px] max-w-[384px] h-full border-r border-gray-200 bg-white flex flex-col shrink-0 z-30 shadow-2xl animate-in slide-in-from-right-8 duration-300 transition-all">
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
        )}
      </HorizontalCanvas>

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
