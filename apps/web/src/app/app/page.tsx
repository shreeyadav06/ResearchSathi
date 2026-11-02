"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Plus,
  Folder,
  FolderPlus,
  Bookmark,
  Share2,
  Settings,
  LogOut,
  ChevronRight,
  ChevronDown,
  Sparkles,
  BookOpen,
  Filter,
  Check,
  ExternalLink,
  SlidersHorizontal,
  Video,
  FileText,
  Layers,
  ArrowRight,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { MockPaper, MOCK_PAPERS } from "@/lib/mock-data";
import { getStoredUser, logoutUser, User } from "@/lib/auth";
import { GraphData, Collection } from "@/types";
import { CytoscapeGraph } from "@/components/graph/CytoscapeGraph";
import { PaperDetailPanel } from "@/components/panels/PaperDetailPanel";
import { CascadeListPanel } from "@/components/panels/CascadeListPanel";
import { AuthorModal } from "@/components/panels/AuthorModal";
import { ShareCollectionModal } from "@/components/panels/ShareCollectionModal";
import { SettingsModal } from "@/components/panels/SettingsModal";
import { RabbitLogoGlyph } from "@/components/landing/sticky-header";

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQ = searchParams.get("q") || "";

  // Auth User
  const [user, setUser] = useState<User | null>(null);

  // App Navigation States
  const [searchQuery, setSearchQuery] = useState(initialQ);
  const [activeTab, setActiveTab] = useState<"onboarding" | "candidates" | "graph">("onboarding");

  // Search candidate papers (Screen 2 from ss.pdf)
  const [searchResults, setSearchResults] = useState<MockPaper[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedSeedIds, setSelectedSeedIds] = useState<string[]>([]);

  // Collections & Reading List (Module 9)
  const [collections, setCollections] = useState<Collection[]>([
    {
      id: "col_1",
      name: "Deep Learning Foundations",
      paperIds: ["W2963403868", "W2100837269"],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "col_2",
      name: "NLP & Language Models",
      paperIds: ["W2964177724", "W3032549271"],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ]);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [readingListIds, setReadingListIds] = useState<string[]>(["W2963403868"]);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [showNewCollectionInput, setShowNewCollectionInput] = useState(false);

  // Graph state (Module 6)
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [] });
  const [selectedPaper, setSelectedPaper] = useState<MockPaper | null>(null);

  // Cascading Tray State (Module 7)
  const [cascadePanel, setCascadePanel] = useState<{
    type: "similar" | "references" | "citations";
    title: string;
    papers: MockPaper[];
  } | null>(null);

  // Modals
  const [authorModalName, setAuthorModalName] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showWorkspaceDropdown, setShowWorkspaceDropdown] = useState(false);
  const [workspaces, setWorkspaces] = useState(["Personal Workspace", "Lab Research"]);
  const [currentWorkspace, setCurrentWorkspace] = useState("Personal Workspace");

  // Filters
  const [minCitations, setMinCitations] = useState(0);
  const [openAccessOnly, setOpenAccessOnly] = useState(false);

  // Load User & Persistent Collections on Mount
  useEffect(() => {
    const u = getStoredUser();
    setUser(u);

    try {
      const storedCols = localStorage.getItem("rr_collections");
      if (storedCols) setCollections(JSON.parse(storedCols));

      const storedRead = localStorage.getItem("rr_reading_list");
      if (storedRead) setReadingListIds(JSON.parse(storedRead));
    } catch (e) {}
  }, []);

  // Sync collections to LocalStorage
  const saveCollections = (cols: Collection[]) => {
    setCollections(cols);
    try {
      localStorage.setItem("rr_collections", JSON.stringify(cols));
    } catch (e) {}
  };

  const saveReadingList = (ids: string[]) => {
    setReadingListIds(ids);
    try {
      localStorage.setItem("rr_reading_list", JSON.stringify(ids));
    } catch (e) {}
  };

  // Perform Academic Paper Search
  const performSearch = useCallback(
    async (queryText: string) => {
      if (!queryText.trim()) return;
      setIsSearching(true);
      setActiveTab("candidates");

      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(queryText)}&minCitations=${minCitations}&openAccess=${openAccessOnly}`
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
          // Auto select first paper if none selected
          if (data.results && data.results.length > 0) {
            setSelectedSeedIds([data.results[0].id]);
          }
        }
      } catch (e) {
        // Fallback to local
        setSearchResults(MOCK_PAPERS);
        setSelectedSeedIds([MOCK_PAPERS[0].id]);
      } finally {
        setIsSearching(false);
      }
    },
    [minCitations, openAccessOnly]
  );

  // If initial query exists in URL on mount, trigger search
  useEffect(() => {
    if (initialQ) {
      performSearch(initialQ);
    }
  }, [initialQ, performSearch]);

  // Seed Selection Toggles (Screen 2 from ss.pdf)
  const toggleSeedSelection = (id: string) => {
    setSelectedSeedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Generate Interactive Graph from Seed Papers (Module 5 -> Module 6)
  const handleGenerateGraph = async () => {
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
        setGraphData(data.graph);
        const primary = data.seeds?.[0] || searchResults.find((p) => p.id === selectedSeedIds[0]) || MOCK_PAPERS[0];
        setSelectedPaper(primary);
        setActiveTab("graph");
      }
    } catch (e) {
      // Local fallback graph
      const primary = MOCK_PAPERS[0];
      setSelectedPaper(primary);
      setActiveTab("graph");
    } finally {
      setIsSearching(false);
    }
  };

  // Handle opening deep dive cascades (Similar, References, Cited-by)
  const handleOpenDeeps = async (paperId: string, type: "similar" | "references" | "citations") => {
    const currentPaper = searchResults.find((p) => p.id === paperId) || MOCK_PAPERS.find((p) => p.id === paperId) || selectedPaper;
    if (!currentPaper) return;

    try {
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedIds: [paperId] }),
      });
      if (res.ok) {
        const data = await res.json();
        let list: MockPaper[] = [];
        let label = "Similar Work";
        if (type === "references") {
          list = data.references || [];
          label = "References";
        } else if (type === "citations") {
          list = data.citations || [];
          label = "Citing Papers";
        } else {
          list = data.similar || [];
          label = "Similar Articles";
        }

        setCascadePanel({
          type,
          title: label,
          papers: list.length > 0 ? list : MOCK_PAPERS.slice(1, 6),
        });
      }
    } catch (e) {}
  };

  // Toggle Reading List
  const handleToggleReadingList = (paperId: string) => {
    const next = readingListIds.includes(paperId)
      ? readingListIds.filter((id) => id !== paperId)
      : [...readingListIds, paperId];
    saveReadingList(next);
  };

  // Toggle Collection Membership
  const handleToggleCollection = (paperId: string, collectionId: string) => {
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
  };

  // Create New Collection
  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    const newCol: Collection = {
      id: `col_${Date.now()}`,
      name: newCollectionName.trim(),
      paperIds: selectedPaper ? [selectedPaper.id] : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveCollections([...collections, newCol]);
    setNewCollectionName("");
    setShowNewCollectionInput(false);
  };

  // Select Collection from Sidebar
  const handleSelectCollection = (col: Collection) => {
    setActiveCollectionId(col.id);
    const papersInCol = col.paperIds
      .map((id) => MOCK_PAPERS.find((p) => p.id === id))
      .filter(Boolean) as MockPaper[];

    setSearchResults(papersInCol.length > 0 ? papersInCol : MOCK_PAPERS.slice(0, 3));
    setSelectedSeedIds(col.paperIds);
    if (papersInCol.length > 0) {
      setSelectedPaper(papersInCol[0]);
    }
    setActiveTab("candidates");
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">
      {/* 1. Header (Fixed 46px ResearchRabbit Navbar) */}
      <header className="h-[46px] min-h-[46px] max-h-[46px] border-b border-gray-200 bg-white px-4 flex items-center justify-between z-30 select-none">
        {/* Left: Brand Glyph & Workspace Switcher */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-7 h-7 rounded-lg bg-[#e2f3ea] flex items-center justify-center">
              <RabbitLogoGlyph className="w-4 h-4 text-black group-hover:scale-105 transition-transform" />
            </div>
            <span className="font-extrabold text-sm tracking-tight text-gray-950">ResearchRabbit</span>
          </Link>

          <span className="text-gray-300">/</span>

          {/* Workspace Switcher Popover (#radix-«rs») */}
          <div className="relative">
            <button
              type="button"
              id="radix-rs"
              onClick={() => setShowWorkspaceDropdown(!showWorkspaceDropdown)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-gray-800 hover:bg-gray-100 transition-colors"
            >
              <span>{currentWorkspace}</span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            </button>

            {showWorkspaceDropdown && (
              <div className="absolute left-0 top-9 w-48 bg-white rounded-xl shadow-rr-m border border-gray-200 p-1.5 z-40 animate-in fade-in zoom-in-95 duration-100">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                  Workspaces
                </div>
                {workspaces.map((ws, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setCurrentWorkspace(ws);
                      setShowWorkspaceDropdown(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      currentWorkspace === ws ? "bg-teal-50 text-teal-900 font-bold" : "text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <span>{ws}</span>
                    {currentWorkspace === ws && <Check className="w-3.5 h-3.5 text-teal-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Center: Quick Search Input Bar */}
        <div className="flex-1 max-w-xl mx-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              performSearch(searchQuery);
            }}
            className="flex items-center gap-2 px-3 py-1 bg-gray-100 hover:bg-gray-200/80 focus-within:bg-white focus-within:border-black focus-within:ring-1 focus-within:ring-black border border-transparent rounded-full transition-all text-xs"
          >
            <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by keywords, title, author, or DOI..."
              className="w-full bg-transparent outline-none text-xs text-gray-900 placeholder:text-gray-400"
            />
            {isSearching && <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin" />}
          </form>
        </div>

        {/* Right: Actions, Upgrade & Profile Dropdown (#radix-«ru») */}
        <div className="flex items-center gap-2">
          {/* Share / Export Collection Button */}
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            title="Share & Export Collection"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export / Share</span>
          </button>

          {/* Settings Filter Button */}
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="Search & Graph Settings"
            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {/* User Profile Popover (#radix-«ru») */}
          <div className="relative">
            <button
              type="button"
              id="radix-ru"
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="flex items-center gap-2 p-1 rounded-full hover:bg-gray-100 transition-colors"
            >
              <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-900 font-extrabold text-[11px] flex items-center justify-center border border-teal-200 shadow-sm">
                {user?.fullName?.slice(0, 2) || "ED"}
              </div>
            </button>

            {showUserDropdown && (
              <div className="absolute right-0 top-9 w-56 bg-white rounded-2xl shadow-rr-m border border-gray-200 p-2 z-40 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-2 border-b border-gray-100">
                  <div className="text-xs font-bold text-gray-900 truncate">
                    {user?.fullName || "Emperor Devs"}
                  </div>
                  <div className="text-[11px] text-gray-500 truncate">{user?.email}</div>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(true);
                      setShowUserDropdown(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-700 hover:bg-gray-100 text-left transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-gray-400" />
                    Account Settings
                  </button>
                  <Link
                    href="/pricing"
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-700 hover:bg-gray-100 text-left transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    Upgrade to Institutional
                  </Link>
                </div>

                <div className="pt-1 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => {
                      logoutUser();
                      router.push("/login");
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-600 hover:bg-red-50 text-left transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 text-red-500" />
                    Log Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Main Body: Left Sidebar + Cascading 3-Panel Viewport */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar (Collections, Reading List, Searches) */}
        <aside className="w-64 min-w-[256px] max-w-[256px] border-r border-gray-200 bg-white flex flex-col justify-between shrink-0 select-none">
          {/* Top Section */}
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            {/* New Collection Button */}
            <button
              type="button"
              onClick={() => setShowNewCollectionInput(true)}
              className="w-full py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5 text-teal-700" />
              New Collection
            </button>

            {/* Inline New Collection Creator */}
            {showNewCollectionInput && (
              <form onSubmit={handleCreateCollection} className="flex flex-col gap-1.5 p-2 bg-gray-50 rounded-xl border border-gray-200">
                <input
                  type="text"
                  autoFocus
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Collection name..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-lg outline-none focus:border-black"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewCollectionInput(false)}
                    className="px-2 py-1 text-[11px] text-gray-500 hover:text-black"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-[11px] font-bold bg-black text-white rounded-lg"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {/* Reading List Item */}
            <div>
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
                Library
              </div>
              <button
                type="button"
                onClick={() => {
                  const readingPapers = readingListIds
                    .map((id) => MOCK_PAPERS.find((p) => p.id === id))
                    .filter(Boolean) as MockPaper[];
                  setSearchResults(readingPapers.length > 0 ? readingPapers : MOCK_PAPERS.slice(0, 2));
                  setSelectedSeedIds(readingListIds);
                  setActiveTab("candidates");
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-800 hover:bg-gray-100 transition-colors group"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-teal-600" />
                  <span>Reading List</span>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-bold group-hover:bg-white">
                  {readingListIds.length}
                </span>
              </button>
            </div>

            {/* Collections Tree */}
            <div>
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
                Collections ({collections.length})
              </div>
              <div className="flex flex-col gap-0.5">
                {collections.map((col) => {
                  const isActive = activeCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => handleSelectCollection(col)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-colors ${
                        isActive
                          ? "bg-teal-50 text-teal-900 font-bold"
                          : "text-gray-700 hover:bg-gray-100"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Folder className={`w-3.5 h-3.5 ${isActive ? "text-teal-600" : "text-gray-400"}`} />
                        <span className="truncate">{col.name}</span>
                      </div>
                      <span className="text-[11px] px-1.5 py-0.2 rounded-md bg-gray-100 text-gray-600 font-medium">
                        {col.paperIds.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Suggested Searches */}
            <div>
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
                Explore Topics
              </div>
              <div className="flex flex-col gap-1">
                {["Transformers & Attention", "Graph Neural Networks", "Protein Folding", "Diffusion Models"].map((topic, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setSearchQuery(topic);
                      performSearch(topic);
                    }}
                    className="text-left text-xs text-gray-600 hover:text-black px-2 py-1 rounded-lg hover:bg-gray-50 truncate transition-colors"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Sidebar Info */}
          <div className="p-3 border-t border-gray-100 bg-gray-50/50 flex flex-col gap-1 text-[11px] text-gray-500">
            <div className="flex items-center justify-between font-medium">
              <span>Indexed Papers:</span>
              <strong className="text-gray-900 font-bold">320M+</strong>
            </div>
            <div className="text-[10px] text-gray-400">Connected to OpenAlex & Crossref</div>
          </div>
        </aside>

        {/* Center Canvas / Content Viewport */}
        <main className="flex-1 flex overflow-hidden relative">
          {/* View 1: Onboarding Mode (Screen 1 from ss.pdf) */}
          {activeTab === "onboarding" && (
            <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center justify-center max-w-4xl mx-auto text-center">
              <div className="w-16 h-16 rounded-3xl bg-[#e2f3ea] flex items-center justify-center mb-6 shadow-sm">
                <RabbitLogoGlyph className="w-10 h-10 text-black" />
              </div>

              <h1 className="text-3xl font-extrabold text-gray-950 mb-2">
                Welcome to ResearchRabbit!
              </h1>
              <p className="text-sm text-gray-600 max-w-lg mb-8 leading-relaxed">
                Re-imagine literature search with an interactive visual rabbit hole. Add your first
                papers to start discovering related citations, authors, and networks.
              </p>

              {/* 3 Onboarding Cards (from ss.pdf Screen 1) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full mb-8 text-left">
                <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center mb-3">
                      <Video className="w-4 h-4" />
                    </div>
                    <h3 className="text-xs font-bold text-gray-950 mb-1">
                      2-Minute Quickstart Video
                    </h3>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Learn how to seed collections and jump across citation graphs in under two minutes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => performSearch("Attention Is All You Need")}
                    className="mt-4 text-xs font-bold text-teal-800 hover:underline flex items-center gap-1"
                  >
                    Watch walkthrough <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-800 flex items-center justify-center mb-3">
                      <Layers className="w-4 h-4" />
                    </div>
                    <h3 className="text-xs font-bold text-gray-950 mb-1">
                      Zotero Integration Guide
                    </h3>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Sync your entire reference library seamlessly with bidirectional tag updates.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    className="mt-4 text-xs font-bold text-purple-800 hover:underline flex items-center gap-1"
                  >
                    Link Zotero <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center mb-3">
                      <FileText className="w-4 h-4" />
                    </div>
                    <h3 className="text-xs font-bold text-gray-950 mb-1">
                      Documentation & Tips
                    </h3>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Master advanced co-authorship graphs, timeline views, and BibTeX exports.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => performSearch("Deep Residual Learning")}
                    className="mt-4 text-xs font-bold text-blue-800 hover:underline flex items-center gap-1"
                  >
                    Read guides <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Start Search Trigger CTA */}
              <button
                type="button"
                onClick={() => performSearch("Attention Is All You Need")}
                className="py-3 px-8 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs sm:text-sm shadow-rr-s hover:shadow-rr-m transition-all flex items-center gap-2"
              >
                <Search className="w-4 h-4" />
                Add Papers to Get Started
              </button>
            </div>
          )}

          {/* View 2: Candidate Paper Search & Seed Selection (Screen 2 from ss.pdf) */}
          {activeTab === "candidates" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Top Filter Bar */}
              <div className="p-4 border-b border-gray-200 bg-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-900">
                    Search Results ({searchResults.length})
                  </span>
                  {searchQuery && (
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px]">
                      &ldquo;{searchQuery}&rdquo;
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    className="flex items-center gap-1 text-gray-600 hover:text-black font-semibold"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Filters
                  </button>
                </div>
              </div>

              {/* Candidate Paper Cards List */}
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                {searchResults.map((paper) => {
                  const isSelected = selectedSeedIds.includes(paper.id);
                  const firstAuthor = paper.authors?.[0]?.name?.split(" ").pop() || "Author";

                  return (
                    <div
                      key={paper.id}
                      onClick={() => setSelectedPaper(paper)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 ${
                        isSelected
                          ? "bg-teal-50/40 border-teal-500 shadow-sm"
                          : "bg-white border-gray-200 hover:border-black"
                      }`}
                    >
                      {/* Selection Radio / Checkbox Circle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSeedSelection(paper.id);
                        }}
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? "bg-teal-600 border-teal-600 text-white"
                            : "border-gray-300 hover:border-black"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>

                      {/* Paper Metadata */}
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 text-[11px] font-bold">
                            {firstAuthor} {paper.year}
                          </span>
                          <span className="text-xs text-gray-500 truncate max-w-sm">
                            {paper.venue}
                          </span>
                          {paper.isIncomplete && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              @ Incomplete data
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-gray-950 leading-snug">
                          {paper.title}
                        </h3>

                        <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                          {paper.abstract}
                        </p>

                        <div className="flex items-center gap-4 text-[11px] text-gray-500 pt-1">
                          <span>{paper.citationCount.toLocaleString()} Citations</span>
                          <span>•</span>
                          <span>{paper.referenceCount} References</span>
                          <span>•</span>
                          <span>{paper.similarCount} Similar Papers</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selection Bottom Drawer ("Pick where to start" - Screen 2 from ss.pdf) */}
              <div className="p-4 border-t border-gray-200 bg-white shrink-0 flex items-center justify-between shadow-lg">
                <div>
                  <div className="text-xs font-extrabold text-gray-950">
                    Pick where to start
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Select articles that you want to &ldquo;seed&rdquo; the next search with ({selectedSeedIds.length} selected)
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedSeedIds.length === 0}
                  onClick={handleGenerateGraph}
                  className="py-2.5 px-6 rounded-full bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Find Related Articles
                </button>
              </div>
            </div>
          )}

          {/* View 3: Interactive Cytoscape Citation Graph & Network Explorer (Screens 3 & 4 from ss.pdf) */}
          {activeTab === "graph" && (
            <div className="flex-1 flex overflow-hidden relative">
              {/* Cytoscape Graph Canvas Viewport */}
              <div className="flex-1 h-full relative">
                <CytoscapeGraph
                  data={graphData}
                  selectedPaperId={selectedPaper?.id}
                  onSelectPaper={(paperId) => {
                    const p = searchResults.find((i) => i.id === paperId) || MOCK_PAPERS.find((i) => i.id === paperId);
                    if (p) setSelectedPaper(p);
                  }}
                />
              </div>

              {/* Panel 2: Paper Detail Panel (Slide-in right) */}
              {selectedPaper && (
                <PaperDetailPanel
                  paper={selectedPaper}
                  collections={collections}
                  savedCollectionIds={collections
                    .filter((c) => c.paperIds.includes(selectedPaper.id))
                    .map((c) => c.id)}
                  isInReadingList={readingListIds.includes(selectedPaper.id)}
                  onToggleReadingList={handleToggleReadingList}
                  onToggleCollection={handleToggleCollection}
                  onOpenNotes={() => {}}
                  onOpenDeeps={handleOpenDeeps}
                  onAuthorClick={(name) => setAuthorModalName(name)}
                />
              )}

              {/* Panel 3: Cascade Sub-List Panel (Slide-in from right for Similar, Refs, Citations) */}
              {cascadePanel && (
                <CascadeListPanel
                  title={cascadePanel.title}
                  sourcePaperTitle={selectedPaper?.title || "Current Paper"}
                  papers={cascadePanel.papers}
                  seedIds={selectedSeedIds}
                  onAddSeed={(paperId) => {
                    toggleSeedSelection(paperId);
                  }}
                  onSelectPaper={(p) => setSelectedPaper(p)}
                  onClose={() => setCascadePanel(null)}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Author Profile Modal (Module 8) */}
      {authorModalName && (
        <AuthorModal
          authorName={authorModalName}
          onClose={() => setAuthorModalName(null)}
          onExploreAuthor={(name) => {
            setSearchQuery(name);
            performSearch(name);
          }}
        />
      )}

      {/* Share / Export BibTeX Modal (Module 10) */}
      {showShareModal && (
        <ShareCollectionModal
          collectionName={currentWorkspace}
          papers={searchResults.length > 0 ? searchResults : MOCK_PAPERS}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {/* Settings Modal (Module 11) */}
      {showSettingsModal && (
        <SettingsModal
          user={user}
          minCitations={minCitations}
          openAccessOnly={openAccessOnly}
          onUpdateFilters={(minC, oa) => {
            setMinCitations(minC);
            setOpenAccessOnly(oa);
            if (searchQuery) performSearch(searchQuery);
          }}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}

export default function AppDashboardPage() {
  return (
    <Suspense fallback={<div className="w-screen h-screen flex items-center justify-center text-xs text-gray-500">Loading ResearchRabbit Workspace...</div>}>
      <DashboardContent />
    </Suspense>
  );
}

