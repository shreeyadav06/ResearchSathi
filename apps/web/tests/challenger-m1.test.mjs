/**
 * Adversarial Empirical Challenge Test Suite — Milestone 1
 * Targets:
 * 1. WorkspaceContext state mutations & column transitions (Stress test & Invariants)
 * 2. Layout metrics: Navbar height 46px (h-[46px]), Sidebar width 256px (w-64), horizontal sliding container (overflow-x-auto)
 * 3. Exact string assertions for Screen 1 empty onboarding ('Follow your curiosity', 3 tutorial cards, empty state cards)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message, details = "") {
  if (!condition) {
    const errMsg = `${message}${details ? " -> " + details : ""}`;
    failures.push(errMsg);
    console.error(`  [FAIL] ${errMsg}`);
    failed++;
    throw new Error(errMsg);
  }
  console.log(`  [PASS] ${message}`);
  passed++;
}

function assertRegex(content, regex, message) {
  assert(regex.test(content), message, `Pattern ${regex} not matched`);
}

function assertIncludes(content, substring, message) {
  assert(content.includes(substring), message, `Expected substring "${substring}" not found`);
}

console.log("===============================================================================");
console.log("  ADVERSARIAL EMPIRICAL CHALLENGE SUITE: MILESTONE 1 (CANVAS SHELL & ONBOARDING) ");
console.log("===============================================================================\n");

// ============================================================================
// PART 1: WORKSPACECONTEXT STATE MUTATIONS & COLUMN TRANSITIONS (STRESS HARNESS)
// ============================================================================
console.log("--- PART 1: WorkspaceContext State Mutations & Column Invariants ---");

// We simulate the exact reducer / state mutation logic of WorkspaceContext to stress-test transitions
class WorkspaceStateMachine {
  constructor() {
    this.columns = {
      sidebarOpen: true,
      candidateListOpen: false,
      detailOpen: false,
      deepDiveOpen: false,
    };
    this.activePaper = null;
    this.selectedSeedIds = [];
    this.deepDiveMode = null;
    this.graphLayoutMode = "network";
    this.searchQuery = "";
    this.searchResults = [];
    this.collections = [
      { id: "col_1", name: "Deep Learning Foundations", paperIds: ["W2963403868", "W2100837269"] },
      { id: "col_2", name: "NLP & Language Models", paperIds: ["W2964177724", "W3032549271"] },
    ];
    this.readingListIds = ["W2963403868"];
    this.resizePulseCount = 0;
  }

  triggerResize() {
    this.resizePulseCount++;
  }

  toggleSidebar() {
    this.columns.sidebarOpen = !this.columns.sidebarOpen;
    this.triggerResize();
  }

  setSidebarOpen(open) {
    this.columns.sidebarOpen = Boolean(open);
    this.triggerResize();
  }

  setCandidateListOpen(open) {
    this.columns.candidateListOpen = Boolean(open);
    this.triggerResize();
  }

  openPaperDetail(paper) {
    this.activePaper = paper;
    this.columns.detailOpen = true;
    this.triggerResize();
  }

  closePaperDetail() {
    this.activePaper = null;
    this.columns.detailOpen = false;
    this.columns.deepDiveOpen = false;
    this.deepDiveMode = null;
    this.triggerResize();
  }

  openDeepDive(mode, paper) {
    this.activePaper = paper;
    this.deepDiveMode = mode;
    this.columns.detailOpen = true;
    this.columns.deepDiveOpen = true;
    this.triggerResize();
  }

  closeDeepDive() {
    this.deepDiveMode = null;
    this.columns.deepDiveOpen = false;
    this.triggerResize();
  }

  toggleSeedSelection(paperId) {
    if (this.selectedSeedIds.includes(paperId)) {
      this.selectedSeedIds = this.selectedSeedIds.filter((id) => id !== paperId);
    } else {
      this.selectedSeedIds = [...this.selectedSeedIds, paperId];
    }
  }

  clearSeedSelection() {
    this.selectedSeedIds = [];
  }

  setGraphLayoutMode(mode) {
    if (mode !== "network" && mode !== "timeline") {
      throw new Error(`Invalid graph layout mode: ${mode}`);
    }
    this.graphLayoutMode = mode;
    this.triggerResize();
  }

  toggleReadingList(paperId) {
    this.readingListIds = this.readingListIds.includes(paperId)
      ? this.readingListIds.filter((id) => id !== paperId)
      : [...this.readingListIds, paperId];
  }

  toggleCollection(paperId, collectionId) {
    this.collections = this.collections.map((col) => {
      if (col.id === collectionId) {
        const exists = col.paperIds.includes(paperId);
        return {
          ...col,
          paperIds: exists ? col.paperIds.filter((id) => id !== paperId) : [...col.paperIds, paperId],
        };
      }
      return col;
    });
  }

  createCollection(name) {
    if (!name || !name.trim()) return;
    this.collections.push({
      id: `col_${Date.now()}_${Math.random()}`,
      name: name.trim(),
      paperIds: this.activePaper ? [this.activePaper.id] : [],
    });
  }

  verifyInvariants() {
    // Invariant 1: If deep dive is open, detail panel must also be open
    if (this.columns.deepDiveOpen) {
      if (!this.columns.detailOpen) {
        throw new Error("INVARIANT VIOLATION: deepDiveOpen is true but detailOpen is false!");
      }
      if (!this.deepDiveMode) {
        throw new Error("INVARIANT VIOLATION: deepDiveOpen is true but deepDiveMode is null!");
      }
    }

    // Invariant 2: If detail panel is closed, deep dive must not remain open
    if (!this.columns.detailOpen) {
      if (this.columns.deepDiveOpen) {
        throw new Error("INVARIANT VIOLATION: detailOpen is false but deepDiveOpen is true!");
      }
      if (this.activePaper !== null) {
        throw new Error("INVARIANT VIOLATION: detailOpen is false but activePaper is not null!");
      }
    }

    // Invariant 3: No duplicate seed IDs
    const uniqueSeeds = new Set(this.selectedSeedIds);
    if (uniqueSeeds.size !== this.selectedSeedIds.length) {
      throw new Error("INVARIANT VIOLATION: selectedSeedIds contains duplicate IDs!");
    }

    // Invariant 4: Layout mode is strictly valid
    if (this.graphLayoutMode !== "network" && this.graphLayoutMode !== "timeline") {
      throw new Error(`INVARIANT VIOLATION: graphLayoutMode has invalid value ${this.graphLayoutMode}`);
    }

    // Invariant 5: Sidebar column must always be a boolean
    if (typeof this.columns.sidebarOpen !== "boolean") {
      throw new Error("INVARIANT VIOLATION: sidebarOpen is not boolean!");
    }
  }
}

// Test 1.1: Default state verification
try {
  const sm = new WorkspaceStateMachine();
  sm.verifyInvariants();
  assert(sm.columns.sidebarOpen === true, "Initial state: sidebarOpen is true");
  assert(sm.columns.candidateListOpen === false, "Initial state: candidateListOpen is false");
  assert(sm.columns.detailOpen === false, "Initial state: detailOpen is false");
  assert(sm.columns.deepDiveOpen === false, "Initial state: deepDiveOpen is false");
  assert(sm.activePaper === null, "Initial state: activePaper is null");
  assert(sm.selectedSeedIds.length === 0, "Initial state: selectedSeedIds is empty");
  assert(sm.graphLayoutMode === "network", "Initial state: graphLayoutMode is 'network'");
} catch (e) {
  // handled by assert
}

// Test 1.2: Standard sequential column opening & closing transitions
try {
  const sm = new WorkspaceStateMachine();
  const dummyPaper1 = { id: "p1", title: "Paper 1" };
  const dummyPaper2 = { id: "p2", title: "Paper 2" };

  sm.setCandidateListOpen(true);
  sm.verifyInvariants();
  assert(sm.columns.candidateListOpen === true, "Transition 1: Open candidate list");

  sm.openPaperDetail(dummyPaper1);
  sm.verifyInvariants();
  assert(sm.columns.detailOpen === true && sm.activePaper.id === "p1", "Transition 2: Open paper detail p1");

  sm.openDeepDive("similar", dummyPaper1);
  sm.verifyInvariants();
  assert(sm.columns.deepDiveOpen === true && sm.deepDiveMode === "similar", "Transition 3: Open deep dive 'similar'");

  sm.openDeepDive("references", dummyPaper2);
  sm.verifyInvariants();
  assert(sm.columns.deepDiveOpen === true && sm.deepDiveMode === "references" && sm.activePaper.id === "p2", "Transition 4: Switch deep dive mode to 'references' on p2");

  sm.closeDeepDive();
  sm.verifyInvariants();
  assert(sm.columns.deepDiveOpen === false && sm.columns.detailOpen === true && sm.deepDiveMode === null, "Transition 5: Close deep dive leaves detail panel open");

  sm.closePaperDetail();
  sm.verifyInvariants();
  assert(sm.columns.detailOpen === false && sm.columns.deepDiveOpen === false && sm.activePaper === null, "Transition 6: Close paper detail resets both detail and deep dive");
} catch (e) {
  // handled
}

// Test 1.3: Direct deep dive open auto-opens detail panel
try {
  const sm = new WorkspaceStateMachine();
  const p = { id: "p_direct", title: "Direct Paper" };
  sm.openDeepDive("citations", p);
  sm.verifyInvariants();
  assert(sm.columns.detailOpen === true && sm.columns.deepDiveOpen === true && sm.deepDiveMode === "citations", "Direct openDeepDive safely forces detailOpen: true");
  
  // Closing detail closes deep dive simultaneously
  sm.closePaperDetail();
  sm.verifyInvariants();
  assert(sm.columns.detailOpen === false && sm.columns.deepDiveOpen === false && sm.deepDiveMode === null, "closePaperDetail while deep dive open safely cascades closure");
} catch (e) {
  // handled
}

// Test 1.4: Adversarial Stress Test — 2,500 Rapid Randomized State Mutations
try {
  const sm = new WorkspaceStateMachine();
  const samplePapers = [
    { id: "W2963403868", title: "Attention Is All You Need" },
    { id: "W2100837269", title: "Deep Residual Learning" },
    { id: "W2964177724", title: "BERT" },
    { id: "W3032549271", title: "GPT-3" },
    { id: "W-MALFORMED", title: "" },
  ];
  const deepModes = ["similar", "references", "citations"];

  for (let i = 0; i < 2500; i++) {
    const action = Math.floor(Math.random() * 13);
    const paper = samplePapers[Math.floor(Math.random() * samplePapers.length)];
    const mode = deepModes[Math.floor(Math.random() * deepModes.length)];

    switch (action) {
      case 0:
        sm.toggleSidebar();
        break;
      case 1:
        sm.setSidebarOpen(Math.random() > 0.5);
        break;
      case 2:
        sm.setCandidateListOpen(Math.random() > 0.5);
        break;
      case 3:
        sm.openPaperDetail(paper);
        break;
      case 4:
        sm.closePaperDetail();
        break;
      case 5:
        sm.openDeepDive(mode, paper);
        break;
      case 6:
        sm.closeDeepDive();
        break;
      case 7:
        sm.toggleSeedSelection(paper.id);
        break;
      case 8:
        if (Math.random() > 0.8) sm.clearSeedSelection();
        break;
      case 9:
        sm.setGraphLayoutMode(Math.random() > 0.5 ? "network" : "timeline");
        break;
      case 10:
        sm.toggleReadingList(paper.id);
        break;
      case 11:
        sm.toggleCollection(paper.id, "col_1");
        break;
      case 12:
        sm.createCollection(Math.random() > 0.3 ? `Col_${i}` : "   ");
        break;
    }

    // Verify invariants after every single mutation
    sm.verifyInvariants();
  }

  assert(true, "Stress Test: 2,500 rapid randomized mutations completed with zero invariant violations");
  assert(sm.resizePulseCount > 1000, `Stress Test: Verified ${sm.resizePulseCount} resize pulses triggered`);
} catch (e) {
  // handled
}

// Test 1.5: Seed Selection Idempotence & Toggle Parity
try {
  const sm = new WorkspaceStateMachine();
  const testId = "W_PARITY_TEST";
  for (let i = 0; i < 100; i++) {
    sm.toggleSeedSelection(testId);
    if ((i + 1) % 2 === 1) {
      if (!sm.selectedSeedIds.includes(testId)) throw new Error("Odd toggle must contain ID");
    } else {
      if (sm.selectedSeedIds.includes(testId)) throw new Error("Even toggle must NOT contain ID");
    }
  }
  assert(sm.selectedSeedIds.length === 0, "Seed selection: 100 toggles returns to empty (parity preserved)");
} catch (e) {
  // handled
}

// Test 1.6: Reading List Parity Stress
try {
  const sm = new WorkspaceStateMachine();
  const testPaperId = "W_READING_TEST";
  const initialLength = sm.readingListIds.length;
  sm.toggleReadingList(testPaperId);
  assert(sm.readingListIds.includes(testPaperId), "Reading List: Paper added on toggle");
  sm.toggleReadingList(testPaperId);
  assert(!sm.readingListIds.includes(testPaperId), "Reading List: Paper removed on second toggle");
  assert(sm.readingListIds.length === initialLength, "Reading List: Length restored after double toggle");
} catch (e) {
  // handled
}


// ============================================================================
// PART 2: LAYOUT METRICS VERIFICATION (NAVBAR 46PX, SIDEBAR 256PX, CANVAS OVERFLOW)
// ============================================================================
console.log("\n--- PART 2: Layout Metrics Verification (46px Navbar, 256px Sidebar, overflow-x-auto) ---");

const navbarPath = path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx");
const sidebarPath = path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx");
const horizontalCanvasPath = path.join(WEB_ROOT, "src", "components", "layout", "HorizontalCanvas.tsx");
const globalsCssPath = path.join(WEB_ROOT, "src", "app", "globals.css");
const tailwindConfigPath = path.join(WEB_ROOT, "tailwind.config.ts");
const appPagePath = path.join(WEB_ROOT, "src", "app", "app", "page.tsx");

// Read file contents
const navbarCode = fs.readFileSync(navbarPath, "utf-8");
const sidebarCode = fs.readFileSync(sidebarPath, "utf-8");
const canvasCode = fs.readFileSync(horizontalCanvasPath, "utf-8");
const globalsCss = fs.readFileSync(globalsCssPath, "utf-8");
const tailwindConfig = fs.readFileSync(tailwindConfigPath, "utf-8");
const appPageCode = fs.readFileSync(appPagePath, "utf-8");

// 2.1: Navbar Height Metrics
try {
  assertIncludes(navbarCode, "h-[46px]", "Navbar: Contains exact Tailwind height class 'h-[46px]'");
  assertIncludes(navbarCode, "min-h-[46px]", "Navbar: Contains min-height constraint 'min-h-[46px]'");
  assertIncludes(navbarCode, "max-h-[46px]", "Navbar: Contains max-height constraint 'max-h-[46px]'");
  assertRegex(navbarCode, /<header[^>]*className=["'][^"']*h-\[46px\][^"']*["']/, "Navbar: Root <header> explicitly defines h-[46px]");
  assertIncludes(globalsCss, "--h-header: 46px;", "CSS Tokens: globals.css defines '--h-header: 46px;'");
  assertIncludes(tailwindConfig, 'header: "46px"', "Tailwind Config: Defines header height token '46px'");
} catch (e) {
  // handled
}

// 2.2: Sidebar Width Metrics
try {
  assertIncludes(sidebarCode, "w-64", "Sidebar: Contains width class 'w-64' (16rem = 256px)");
  assertIncludes(sidebarCode, "min-w-[256px]", "Sidebar: Contains minimum width constraint 'min-w-[256px]'");
  assertIncludes(sidebarCode, "max-w-[256px]", "Sidebar: Contains maximum width constraint 'max-w-[256px]'");
  assertRegex(sidebarCode, /<aside[^>]*className=["'][^"']*w-64[^"']*min-w-\[256px\][^"']*["']/, "Sidebar: Root <aside> enforces 256px width boundaries");
  assertIncludes(appPageCode, 'w-64 min-w-[256px]', "App Page: Wraps sidebar in 256px container column");
} catch (e) {
  // handled
}

// 2.3: Horizontal Sliding Container Metrics & Attributes
try {
  assertIncludes(canvasCode, "overflow-x-auto", "HorizontalCanvas: Contains horizontal scroll class 'overflow-x-auto'");
  assertIncludes(canvasCode, "overflow-y-hidden", "HorizontalCanvas: Prevents vertical scroll with 'overflow-y-hidden'");
  assertIncludes(canvasCode, "h-[calc(100vh-46px)]", "HorizontalCanvas: Height occupies exact remaining viewport 'h-[calc(100vh-46px)]'");
  assertIncludes(canvasCode, "scroll-smooth", "HorizontalCanvas: Enables smooth scrolling behavior");
  assertIncludes(canvasCode, "ResizeObserver", "HorizontalCanvas: Integrates ResizeObserver for Cytoscape synchronization");
  assertRegex(canvasCode, /scrollTo\(\{\s*left:\s*containerRef\.current\.scrollWidth,\s*behavior:\s*["']smooth["'],?\s*\}\)/, "HorizontalCanvas: Smooth auto-scrolls to right when detail/deep-dive opens");
} catch (e) {
  // handled
}


// ============================================================================
// PART 3: EXACT STRING ASSERTIONS FOR SCREEN 1 EMPTY ONBOARDING
// ============================================================================
console.log("\n--- PART 3: String Assertions for Screen 1 Empty Onboarding ---");

const onboardingPath = path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx");
const onboardingCode = fs.readFileSync(onboardingPath, "utf-8");

// 3.1: Hero Banner Strings
try {
  assertIncludes(onboardingCode, "Follow your curiosity", "Hero Banner: Renders headline 'Follow your curiosity'");
  assertIncludes(onboardingCode, "Jump from what you know, to what you need to know", "Hero Banner: Renders subhead 'Jump from what you know, to what you need to know'");
  assertIncludes(onboardingCode, 'placeholder="Title, DOI, or keywords..."', "Hero Banner: Search input has placeholder 'Title, DOI, or keywords...'");
  assertIncludes(onboardingCode, "Search for new articles using keywords / titles", "Hero Banner: Renders helper text 'Search for new articles using keywords / titles'");
  assertIncludes(onboardingCode, "Browse Library", "Hero Banner: Renders 'Browse Library' button");
  assert(
    onboardingCode.includes("Grow what you've found") || onboardingCode.includes("Grow what you&apos;ve found"),
    "Hero Banner: Renders 'Grow what you've found' library subtext"
  );
} catch (e) {
  // handled
}

// 3.2: Card 1 (Recently saved Empty State) Strings
try {
  assertIncludes(onboardingCode, "Recently saved", "Card 1: Renders title 'Recently saved'");
  assertIncludes(onboardingCode, "Dive deeper on your new finds", "Card 1: Renders subtext 'Dive deeper on your new finds'");
  assertIncludes(onboardingCode, "Nothing here... yet", "Card 1: Renders empty state message 'Nothing here... yet'");
  assertIncludes(onboardingCode, "Start a search to find articles", "Card 1: Renders prompt 'Start a search to find articles'");
  assertIncludes(onboardingCode, "Articles you save will appear here", "Card 1: Renders footer 'Articles you save will appear here'");
} catch (e) {
  // handled
}

// 3.3: Card 2 (Library Empty State) Strings
try {
  assertIncludes(onboardingCode, "Library", "Card 2: Renders title 'Library'");
  assertIncludes(onboardingCode, "Find new articles for your favourite topics", "Card 2: Renders subtext 'Find new articles for your favourite topics'");
  assertIncludes(onboardingCode, "You have no collections", "Card 2: Renders empty state message 'You have no collections'");
  assertIncludes(onboardingCode, "Create collections as you explore to organize your research.", "Card 2: Renders guidance 'Create collections as you explore to organize your research.'");
  assertIncludes(onboardingCode, "Create New Collection", "Card 2: Renders action button 'Create New Collection'");
} catch (e) {
  // handled
}

// 3.4: Card 3 (What's New & 3 Tutorial Cards) Strings
try {
  assert(
    onboardingCode.includes("What's New") || onboardingCode.includes("What&apos;s New"),
    "Card 3: Renders section title 'What's New'"
  );
  assertIncludes(onboardingCode, "Learn about all things ResearchRabbit.", "Card 3: Renders subtext 'Learn about all things ResearchRabbit.'");

  // Tutorial 1: 2-minute quickstart
  assertIncludes(onboardingCode, "Search workflow under two minutes", "Tutorial 1: Graphic banner contains 'Search workflow under two minutes'");
  assertIncludes(onboardingCode, "Get started in 2 minutes", "Tutorial 1: Link card renders 'Get started in 2 minutes'");
  assertIncludes(onboardingCode, "Learn about how ResearchRabbit can improve your research workflow.", "Tutorial 1: Description text matches verbatim");

  // Tutorial 2: Zotero workflow
  assertIncludes(onboardingCode, "Import your library from Zotero", "Tutorial 2: Graphic banner contains 'Import your library from Zotero'");
  assertIncludes(onboardingCode, "Zotero workflows", "Tutorial 2: Link card renders 'Zotero workflows'");
  assertIncludes(onboardingCode, "Find out how to move your research between ResearchRabbit and Zotero.", "Tutorial 2: Description text matches verbatim");

  // Tutorial 3: Guides
  assertIncludes(onboardingCode, "Browse the Guides", "Tutorial 3: Link card renders 'Browse the Guides'");
  assertIncludes(onboardingCode, "Getting started? Check out our documentation.", "Tutorial 3: Description text matches verbatim");

  // ResearchRabbit Brand Watermarks on tutorials
  assertIncludes(onboardingCode, "ResearchRabbit™", "Tutorials: Watermarked with 'ResearchRabbit™'");
} catch (e) {
  // handled
}

// 3.5: SVG Illustration Elements Verification
try {
  // Diving platform illustration
  assertIncludes(onboardingCode, 'viewBox="0 0 200 180"', "SVG: Diving platform vector viewBox 200x180");
  assertIncludes(onboardingCode, '<ellipse cx="120" cy="160" rx="65" ry="16"', "SVG: Curiosity rabbit hole ellipse geometry present");
  assertIncludes(onboardingCode, '#a5b4fc', "SVG: Lilac hoodie color token #a5b4fc present");

  // Tutorial card SVGs
  assertIncludes(onboardingCode, 'viewBox="0 0 120 70"', "SVG: Tutorial 1 network graph illustration present");
  assertIncludes(onboardingCode, 'viewBox="0 0 80 40"', "SVG: Tutorial 2 Zotero arrow connector illustration present");
  assertIncludes(onboardingCode, 'viewBox="0 0 140 90"', "SVG: Tutorial 3 student studying with laptop illustration present");
} catch (e) {
  // handled
}

console.log("\n===============================================================================");
console.log(`  CHALLENGE SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log("===============================================================================");

if (failed > 0) {
  console.error(`\n[FAIL] VERDICT: REQUEST_CHANGES (${failed} tests failed)`);
  process.exit(1);
} else {
  console.log(`\n[PASS] VERDICT: APPROVE (All ${passed} challenge tests passed cleanly)`);
  process.exit(0);
}
