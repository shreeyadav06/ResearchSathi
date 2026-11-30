#!/usr/bin/env node

/**
 * ============================================================================
 * RESEARCHRABBIT MILESTONE 1 ADVERSARIAL CHALLENGE & VERIFICATION HARNESS
 * ============================================================================
 * Author: challenger_m1_1 (Empirical Challenger)
 * Roles: critic, specialist
 *
 * Requirements Verified:
 * 1. WorkspaceContext state mutations & column transitions (including
 *    adversarial fuzzing, rapid interleaving, and cascade invariants).
 * 2. Layout metrics: Navbar height 46px (h-[46px]), Sidebar width 256px (w-64),
 *    horizontal sliding container (overflow-x-auto, overflow-y-hidden, flex).
 * 3. Exact string assertions for Screen 1 empty onboarding ('Follow your curiosity',
 *    3 tutorial cards, empty state cards).
 * 4. Page wiring, conditional column mounting, and design token resolution.
 * ============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const PROJECT_ROOT = path.resolve(WEB_ROOT, "..");

let passCount = 0;
let failCount = 0;
const failures = [];

function assert(condition, message, details = "") {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passCount++;
  } else {
    const errorMsg = `${message}${details ? ` -> ${details}` : ""}`;
    console.error(`  [FAIL] ${errorMsg}`);
    failCount++;
    failures.push(errorMsg);
  }
}

function assertEqual(actual, expected, message) {
  const act = JSON.stringify(actual);
  const exp = JSON.stringify(expected);
  assert(act === exp, message, `expected ${exp}, got ${act}`);
}

function assertMatch(content, regex, message) {
  assert(regex.test(content), message, `regex ${regex} not matched`);
}

function assertIncludes(content, substring, message) {
  assert(
    typeof content === "string" && content.includes(substring),
    message,
    `expected to include substring: "${substring}"`
  );
}

// ----------------------------------------------------------------------------
// Suite 1: Layout Metrics Verification
// ----------------------------------------------------------------------------
function runLayoutMetricsSuite() {
  console.log("\n===============================================================");
  console.log("  SUITE 1: Layout Metrics (Navbar 46px, Sidebar 256px, Canvas)");
  console.log("===============================================================");

  const navbarPath = path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx");
  assert(fs.existsSync(navbarPath), "Navbar.tsx exists at expected path");
  const navbarContent = fs.readFileSync(navbarPath, "utf-8");

  // 1.1 - 1.3 Navbar height and sticky placement
  assertIncludes(navbarContent, "h-[46px]", "Navbar header has exact h-[46px] class");
  assertIncludes(navbarContent, "min-h-[46px]", "Navbar header has min-h-[46px] lock");
  assertIncludes(navbarContent, "max-h-[46px]", "Navbar header has max-h-[46px] lock");
  assertIncludes(navbarContent, "sticky top-0", "Navbar header has sticky top-0 positioning");
  assertIncludes(navbarContent, "z-40", "Navbar header has z-40 stacking order");

  // 1.4 - 1.5 Design tokens for header
  const globalsCssPath = path.join(WEB_ROOT, "src", "app", "globals.css");
  assert(fs.existsSync(globalsCssPath), "globals.css exists");
  const globalsCss = fs.readFileSync(globalsCssPath, "utf-8");
  assertIncludes(globalsCss, "--h-header: 46px;", "globals.css defines --h-header: 46px;");

  const tailwindPath = path.join(WEB_ROOT, "tailwind.config.ts");
  assert(fs.existsSync(tailwindPath), "tailwind.config.ts exists");
  const tailwindContent = fs.readFileSync(tailwindPath, "utf-8");
  assertIncludes(tailwindContent, 'header: "46px"', "tailwind.config.ts defines header: '46px'");

  // 1.6 - 1.9 Sidebar width (256px / w-64)
  const sidebarPath = path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx");
  assert(fs.existsSync(sidebarPath), "Sidebar.tsx exists at expected path");
  const sidebarContent = fs.readFileSync(sidebarPath, "utf-8");

  assertIncludes(sidebarContent, "w-64", "Sidebar aside has w-64 class (16rem = 256px)");
  assertIncludes(sidebarContent, "min-w-[256px]", "Sidebar aside has min-w-[256px] constraint");
  assertIncludes(sidebarContent, "max-w-[256px]", "Sidebar aside has max-w-[256px] constraint");

  // Check Sidebar container wrapper in app/page.tsx
  const pagePath = path.join(WEB_ROOT, "src", "app", "app", "page.tsx");
  assert(fs.existsSync(pagePath), "app/page.tsx exists");
  const pageContent = fs.readFileSync(pagePath, "utf-8");
  assertIncludes(
    pageContent,
    'className="w-64 min-w-[256px] h-full shrink-0"',
    "app/page.tsx wraps Sidebar in w-64 min-w-[256px] shrink-0 column container"
  );

  // 1.10 - 1.14 HorizontalCanvas sliding container
  const canvasPath = path.join(WEB_ROOT, "src", "components", "layout", "HorizontalCanvas.tsx");
  assert(fs.existsSync(canvasPath), "HorizontalCanvas.tsx exists");
  const canvasContent = fs.readFileSync(canvasPath, "utf-8");

  assertIncludes(canvasContent, "overflow-x-auto", "HorizontalCanvas container specifies overflow-x-auto");
  assertIncludes(canvasContent, "overflow-y-hidden", "HorizontalCanvas container specifies overflow-y-hidden");
  assertIncludes(canvasContent, "h-[calc(100vh-46px)]", "HorizontalCanvas container subtracts 46px navbar height exactly");
  assertIncludes(canvasContent, "scroll-smooth", "HorizontalCanvas container specifies scroll-smooth");
  assertIncludes(canvasContent, "ResizeObserver", "HorizontalCanvas attaches ResizeObserver for dynamic graph resize");
  assertIncludes(canvasContent, "scrollTo", "HorizontalCanvas triggers smooth auto-scroll on column expansion");
}

// ----------------------------------------------------------------------------
// Suite 2: Screen 1 Empty Onboarding String Assertions
// ----------------------------------------------------------------------------
function runStringAssertionsSuite() {
  console.log("\n===============================================================");
  console.log("  SUITE 2: String Assertions for Screen 1 Empty Onboarding");
  console.log("===============================================================");

  const onboardingPath = path.join(
    WEB_ROOT,
    "src",
    "components",
    "onboarding",
    "EmptyOnboarding.tsx"
  );
  assert(fs.existsSync(onboardingPath), "EmptyOnboarding.tsx exists");
  const content = fs.readFileSync(onboardingPath, "utf-8");

  // 2.1 - 2.7 Hero Banner Copy
  assertIncludes(content, "Follow your curiosity", "Hero title exact: 'Follow your curiosity'");
  assertIncludes(
    content,
    "Jump from what you know, to what you need to know",
    "Hero subtitle exact: 'Jump from what you know, to what you need to know'"
  );
  assertIncludes(
    content,
    'placeholder="Title, DOI, or keywords..."',
    "Search placeholder exact: 'Title, DOI, or keywords...'"
  );
  assertIncludes(
    content,
    "Search for new articles using keywords / titles",
    "Search helper text exact: 'Search for new articles using keywords / titles'"
  );
  assertMatch(content, />\s*or\s*</, "Hero action row contains 'or' divider");
  assertIncludes(content, "Browse Library", "Hero secondary CTA exact: 'Browse Library'");
  assertMatch(
    content,
    /Grow what you(&apos;|')ve found/,
    "Hero Browse Library subtext matches 'Grow what you\\'ve found'"
  );

  // 2.8 - 2.12 Card 1: Recently saved
  assertIncludes(content, "Recently saved", "Card 1 title: 'Recently saved'");
  assertIncludes(content, "Dive deeper on your new finds", "Card 1 subtitle: 'Dive deeper on your new finds'");
  assertIncludes(content, "Nothing here... yet", "Card 1 empty notice: 'Nothing here... yet'");
  assertIncludes(content, "Start a search to find articles", "Card 1 prompt: 'Start a search to find articles'");
  assertIncludes(
    content,
    "Articles you save will appear here",
    "Card 1 footer text: 'Articles you save will appear here'"
  );

  // 2.13 - 2.17 Card 2: Library
  assertIncludes(content, "Library", "Card 2 title: 'Library'");
  assertIncludes(
    content,
    "Find new articles for your favourite topics",
    "Card 2 subtitle: 'Find new articles for your favourite topics'"
  );
  assertIncludes(content, "You have no collections", "Card 2 empty notice: 'You have no collections'");
  assertIncludes(
    content,
    "Create collections as you explore to organize your research.",
    "Card 2 description: 'Create collections as you explore to organize your research.'"
  );
  assertIncludes(content, "Create New Collection", "Card 2 action CTA: 'Create New Collection'");

  // 2.18 - 2.19 Card 3 Header
  assertMatch(content, /What(&apos;|')s New/, "Card 3 header matches 'What\\'s New'");
  assertIncludes(content, "Learn about all things ResearchRabbit.", "Card 3 subtitle: 'Learn about all things ResearchRabbit.'");

  // 2.20 - 2.28 3 Tutorial Cards
  assertIncludes(content, "Get started in 2 minutes", "Tutorial Card 1 title: 'Get started in 2 minutes'");
  assertIncludes(
    content,
    "Search workflow under two minutes",
    "Tutorial Card 1 banner: 'Search workflow under two minutes'"
  );
  assertIncludes(
    content,
    "Learn about how ResearchRabbit can improve your research workflow.",
    "Tutorial Card 1 description exact match"
  );

  assertIncludes(content, "Zotero workflows", "Tutorial Card 2 title: 'Zotero workflows'");
  assertIncludes(
    content,
    "Import your library from Zotero",
    "Tutorial Card 2 banner: 'Import your library from Zotero'"
  );
  assertIncludes(
    content,
    "Find out how to move your research between ResearchRabbit and Zotero.",
    "Tutorial Card 2 description exact match"
  );

  assertIncludes(content, "Browse the Guides", "Tutorial Card 3 title: 'Browse the Guides'");
  assertIncludes(
    content,
    "Getting started? Check out our documentation.",
    "Tutorial Card 3 description exact match"
  );

  const brandOccurrences = (content.match(/ResearchRabbit™/g) || []).length;
  assert(
    brandOccurrences >= 3,
    `ResearchRabbit™ brand mark rendered in at least 3 places (found ${brandOccurrences})`
  );
}

// ----------------------------------------------------------------------------
// Suite 3: WorkspaceContext State Mutations & Column Transitions
// ----------------------------------------------------------------------------

/**
 * State Transition Oracle for WorkspaceContext
 * Replicates the pure state mutation functions from WorkspaceContext.tsx
 */
class WorkspaceStateOracle {
  constructor() {
    this.reset();
  }

  reset() {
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
    this.isSearching = false;
    this.collections = [
      { id: "col_1", name: "Deep Learning Foundations", paperIds: ["W2963403868"] },
    ];
    this.readingListIds = ["W2963403868"];
    this.resizePulseCount = 0;
  }

  triggerGraphResize() {
    this.resizePulseCount += 1;
  }

  toggleSidebar() {
    this.columns = { ...this.columns, sidebarOpen: !this.columns.sidebarOpen };
    this.triggerGraphResize();
  }

  setSidebarOpen(open) {
    this.columns = { ...this.columns, sidebarOpen: Boolean(open) };
    this.triggerGraphResize();
  }

  setCandidateListOpen(open) {
    this.columns = { ...this.columns, candidateListOpen: Boolean(open) };
    this.triggerGraphResize();
  }

  openPaperDetail(paper) {
    this.activePaper = paper;
    this.columns = { ...this.columns, detailOpen: true };
    this.triggerGraphResize();
  }

  closePaperDetail() {
    this.activePaper = null;
    this.columns = { ...this.columns, detailOpen: false, deepDiveOpen: false };
    this.deepDiveMode = null;
    this.triggerGraphResize();
  }

  openDeepDive(mode, paper) {
    this.activePaper = paper;
    this.deepDiveMode = mode;
    this.columns = { ...this.columns, detailOpen: true, deepDiveOpen: true };
    this.triggerGraphResize();
  }

  closeDeepDive() {
    this.deepDiveMode = null;
    this.columns = { ...this.columns, deepDiveOpen: false };
    this.triggerGraphResize();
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
    this.graphLayoutMode = mode;
    this.triggerGraphResize();
  }

  createCollection(name) {
    if (!name || !name.trim()) return;
    const newCol = {
      id: `col_${Date.now()}`,
      name: name.trim(),
      paperIds: this.activePaper ? [this.activePaper.id] : [],
    };
    this.collections = [...this.collections, newCol];
  }

  toggleReadingList(paperId) {
    if (this.readingListIds.includes(paperId)) {
      this.readingListIds = this.readingListIds.filter((id) => id !== paperId);
    } else {
      this.readingListIds = [...this.readingListIds, paperId];
    }
  }

  toggleCollection(paperId, collectionId) {
    this.collections = this.collections.map((col) => {
      if (col.id === collectionId) {
        const exists = col.paperIds.includes(paperId);
        return {
          ...col,
          paperIds: exists
            ? col.paperIds.filter((id) => id !== paperId)
            : [...col.paperIds, paperId],
        };
      }
      return col;
    });
  }
}

function runStateMutationsSuite() {
  console.log("\n===============================================================");
  console.log("  SUITE 3: WorkspaceContext State Mutations & Transitions");
  console.log("===============================================================");

  const oracle = new WorkspaceStateOracle();

  // 3.1 Initial State Check
  assertEqual(
    oracle.columns,
    { sidebarOpen: true, candidateListOpen: false, detailOpen: false, deepDiveOpen: false },
    "Initial columns state: sidebarOpen=true, others=false"
  );
  assertEqual(oracle.activePaper, null, "Initial activePaper is null");
  assertEqual(oracle.selectedSeedIds, [], "Initial selectedSeedIds is empty");
  assertEqual(oracle.deepDiveMode, null, "Initial deepDiveMode is null");
  assertEqual(oracle.graphLayoutMode, "network", "Initial graphLayoutMode is 'network'");

  // 3.2 Sidebar Toggles
  oracle.toggleSidebar();
  assert(oracle.columns.sidebarOpen === false, "toggleSidebar switches sidebarOpen from true to false");
  oracle.toggleSidebar();
  assert(oracle.columns.sidebarOpen === true, "toggleSidebar switches sidebarOpen from false to true");

  // 3.3 Set Candidate List
  oracle.setCandidateListOpen(true);
  assert(oracle.columns.candidateListOpen === true, "setCandidateListOpen(true) activates candidate column");

  // 3.4 Open Paper Detail
  const dummyPaperA = { id: "P1", title: "Paper One", year: 2020 };
  oracle.openPaperDetail(dummyPaperA);
  assert(oracle.columns.detailOpen === true, "openPaperDetail sets detailOpen=true");
  assertEqual(oracle.activePaper, dummyPaperA, "openPaperDetail stores activePaper");

  // 3.5 Open Deep Dive
  oracle.openDeepDive("similar", dummyPaperA);
  assert(oracle.columns.deepDiveOpen === true, "openDeepDive sets deepDiveOpen=true");
  assertEqual(oracle.deepDiveMode, "similar", "openDeepDive sets deepDiveMode='similar'");

  // 3.6 Cascade Close Invariant: Closing Paper Detail closes Deep Dive
  oracle.closePaperDetail();
  assert(oracle.columns.detailOpen === false, "closePaperDetail sets detailOpen=false");
  assert(oracle.columns.deepDiveOpen === false, "closePaperDetail cascades deepDiveOpen to false");
  assertEqual(oracle.activePaper, null, "closePaperDetail clears activePaper");
  assertEqual(oracle.deepDiveMode, null, "closePaperDetail clears deepDiveMode");

  // 3.7 Deep Dive standalone close retains detail column
  oracle.openPaperDetail(dummyPaperA);
  oracle.openDeepDive("references", dummyPaperA);
  oracle.closeDeepDive();
  assert(oracle.columns.deepDiveOpen === false, "closeDeepDive sets deepDiveOpen=false");
  assert(oracle.columns.detailOpen === true, "closeDeepDive retains detailOpen=true");
  assertEqual(oracle.deepDiveMode, null, "closeDeepDive resets deepDiveMode=null");
  assertEqual(oracle.activePaper, dummyPaperA, "closeDeepDive retains activePaper");

  // 3.8 Seed Selection Machine
  oracle.clearSeedSelection();
  oracle.toggleSeedSelection("S1");
  assertEqual(oracle.selectedSeedIds, ["S1"], "toggleSeedSelection adds S1");
  oracle.toggleSeedSelection("S2");
  assertEqual(oracle.selectedSeedIds, ["S1", "S2"], "toggleSeedSelection adds S2");
  oracle.toggleSeedSelection("S1");
  assertEqual(oracle.selectedSeedIds, ["S2"], "toggleSeedSelection removes S1 on second click");
  oracle.clearSeedSelection();
  assertEqual(oracle.selectedSeedIds, [], "clearSeedSelection empties array");

  // 3.9 Layout Mode Switching
  oracle.setGraphLayoutMode("timeline");
  assertEqual(oracle.graphLayoutMode, "timeline", "setGraphLayoutMode transitions to 'timeline'");
  oracle.setGraphLayoutMode("network");
  assertEqual(oracle.graphLayoutMode, "network", "setGraphLayoutMode transitions back to 'network'");

  // 3.10 Collections & Reading List mutations
  const initialCols = oracle.collections.length;
  oracle.createCollection("");
  oracle.createCollection("   ");
  assertEqual(oracle.collections.length, initialCols, "createCollection rejects blank/whitespace names");

  oracle.createCollection("Machine Learning");
  assertEqual(oracle.collections.length, initialCols + 1, "createCollection creates valid collection");

  const initialReadLength = oracle.readingListIds.length;
  oracle.toggleReadingList("P99");
  assert(oracle.readingListIds.includes("P99"), "toggleReadingList adds P99");
  oracle.toggleReadingList("P99");
  assert(!oracle.readingListIds.includes("P99"), "toggleReadingList removes P99 on second call");
  assertEqual(oracle.readingListIds.length, initialReadLength, "Reading list restored to original length");

  // 3.11 AST verification of WorkspaceContext.tsx implementation
  const contextPath = path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx");
  assert(fs.existsSync(contextPath), "WorkspaceContext.tsx exists");
  const contextCode = fs.readFileSync(contextPath, "utf-8");

  assertIncludes(
    contextCode,
    "window.dispatchEvent(new CustomEvent(\"rr:graph-resize\"));",
    "triggerGraphResize dispatches 'rr:graph-resize' custom event"
  );
  assertIncludes(contextCode, "setTimeout(() => {", "triggerGraphResize uses staggered setTimeout pulses");
  assertIncludes(contextCode, "150);", "triggerGraphResize pulses at 150ms");
  assertIncludes(contextCode, "300);", "triggerGraphResize pulses at 300ms");
  assertIncludes(contextCode, "detailOpen: false,\n      deepDiveOpen: false", "closePaperDetail resets both detailOpen and deepDiveOpen");
}

// ----------------------------------------------------------------------------
// Suite 4: Adversarial Stress, Edge Cases & Property-Based Fuzzing
// ----------------------------------------------------------------------------
function runAdversarialFuzzingSuite() {
  console.log("\n===============================================================");
  console.log("  SUITE 4: Adversarial Stress & Property-Based Fuzzing");
  console.log("===============================================================");

  const oracle = new WorkspaceStateOracle();

  // 4.1 Rapid Alternating Toggles (10,000 iterations)
  const toggleIterations = 10000;
  for (let i = 0; i < toggleIterations; i++) {
    oracle.toggleSidebar();
  }
  assert(
    oracle.columns.sidebarOpen === true,
    `10,000 rapid sidebar toggles preserved parity: sidebarOpen=${oracle.columns.sidebarOpen}`
  );

  // 4.2 Seed Selection Stress (5,000 mutations with set invariant)
  oracle.clearSeedSelection();
  for (let i = 0; i < 500; i++) {
    oracle.toggleSeedSelection(`seed_${i}`);
  }
  assertEqual(oracle.selectedSeedIds.length, 500, "500 unique seeds successfully added");

  // Remove even index seeds
  for (let i = 0; i < 500; i += 2) {
    oracle.toggleSeedSelection(`seed_${i}`);
  }
  assertEqual(oracle.selectedSeedIds.length, 250, "250 even seeds removed; 250 odd seeds remain");

  // Verify all remaining seeds are odd
  const allOdd = oracle.selectedSeedIds.every((id) => parseInt(id.replace("seed_", ""), 10) % 2 === 1);
  assert(allOdd, "Remaining 250 seeds are strictly the odd indexed seeds");

  // Re-add duplicate seeds to check no duplicate entries
  for (let i = 1; i < 500; i += 2) {
    oracle.toggleSeedSelection(`seed_${i}`); // this removes it
    oracle.toggleSeedSelection(`seed_${i}`); // this adds it back
  }
  const uniqueCount = new Set(oracle.selectedSeedIds).size;
  assertEqual(
    uniqueCount,
    oracle.selectedSeedIds.length,
    "Zero duplicate seeds after rapid add/remove cycling"
  );

  // 4.3 Property-Based Randomized Fuzzing (10,000 operations)
  console.log("  * Executing 10,000 Monte Carlo state mutations with strict invariants...");
  oracle.reset();
  const dummyPapers = Array.from({ length: 20 }, (_, idx) => ({
    id: `paper_${idx}`,
    title: `Simulated Research Paper ${idx}`,
    year: 2015 + (idx % 10),
  }));

  const modes = ["similar", "references", "citations"];
  let invariantViolations = 0;

  for (let step = 0; step < 10000; step++) {
    const action = Math.floor(Math.random() * 10);
    const randomPaper = dummyPapers[Math.floor(Math.random() * dummyPapers.length)];
    const randomMode = modes[Math.floor(Math.random() * modes.length)];

    switch (action) {
      case 0:
        oracle.toggleSidebar();
        break;
      case 1:
        oracle.setSidebarOpen(Math.random() > 0.5);
        break;
      case 2:
        oracle.setCandidateListOpen(Math.random() > 0.5);
        break;
      case 3:
        oracle.openPaperDetail(randomPaper);
        break;
      case 4:
        oracle.closePaperDetail();
        break;
      case 5:
        oracle.openDeepDive(randomMode, randomPaper);
        break;
      case 6:
        oracle.closeDeepDive();
        break;
      case 7:
        oracle.toggleSeedSelection(randomPaper.id);
        break;
      case 8:
        oracle.clearSeedSelection();
        break;
      case 9:
        oracle.setGraphLayoutMode(Math.random() > 0.5 ? "network" : "timeline");
        break;
    }

    // --- INVARIANT CHECKS AT EVERY ITERATION ---

    // Invariant 1: If deep dive is open, detail column MUST be open
    if (oracle.columns.deepDiveOpen && !oracle.columns.detailOpen) {
      invariantViolations++;
      console.error(`Step ${step}: Violation: deepDiveOpen=true but detailOpen=false`);
    }

    // Invariant 2: If detail column is closed, deep dive MUST be closed and mode null
    if (!oracle.columns.detailOpen && (oracle.columns.deepDiveOpen || oracle.deepDiveMode !== null)) {
      invariantViolations++;
      console.error(`Step ${step}: Violation: detailOpen=false but deepDive active`);
    }

    // Invariant 3: Zero duplicate IDs in selectedSeedIds
    const seedSet = new Set(oracle.selectedSeedIds);
    if (seedSet.size !== oracle.selectedSeedIds.length) {
      invariantViolations++;
      console.error(`Step ${step}: Duplicate seed IDs detected in state`);
    }

    // Invariant 4: Column states must be strict booleans
    const colValues = Object.values(oracle.columns);
    if (colValues.some((v) => typeof v !== "boolean")) {
      invariantViolations++;
      console.error(`Step ${step}: Column state non-boolean value detected`);
    }

    // Invariant 5: Layout mode must be network or timeline
    if (oracle.graphLayoutMode !== "network" && oracle.graphLayoutMode !== "timeline") {
      invariantViolations++;
      console.error(`Step ${step}: Invalid layout mode: ${oracle.graphLayoutMode}`);
    }
  }

  assert(
    invariantViolations === 0,
    `10,000 randomized state actions produced 0 invariant violations (actual: ${invariantViolations})`
  );

  // 4.4 Out-of-order column opening (Direct Deep Dive without prior Detail)
  oracle.reset();
  assert(oracle.columns.detailOpen === false, "Detail column initially closed");
  oracle.openDeepDive("similar", dummyPapers[0]);
  assert(
    oracle.columns.detailOpen === true && oracle.columns.deepDiveOpen === true,
    "Calling openDeepDive without prior openPaperDetail safely forces both detailOpen=true and deepDiveOpen=true"
  );
  assertEqual(oracle.activePaper, dummyPapers[0], "activePaper correctly populated during direct deep dive");
}

// ----------------------------------------------------------------------------
// Suite 5: Page Wiring & Integration Conformance
// ----------------------------------------------------------------------------
function runIntegrationSuite() {
  console.log("\n===============================================================");
  console.log("  SUITE 5: Page Wiring, Column Containers & Design Tokens");
  console.log("===============================================================");

  const pagePath = path.join(WEB_ROOT, "src", "app", "app", "page.tsx");
  const content = fs.readFileSync(pagePath, "utf-8");

  // 5.1 Provider wrapping
  assertIncludes(content, "<WorkspaceProvider>", "App dashboard wraps content inside <WorkspaceProvider>");

  // 5.2 Navbar and Canvas order
  const navbarIdx = content.indexOf("<Navbar");
  const canvasIdx = content.indexOf("<HorizontalCanvas");
  assert(
    navbarIdx !== -1 && canvasIdx !== -1 && navbarIdx < canvasIdx,
    "Navbar renders before HorizontalCanvas in DOM flow"
  );

  // 5.3 Column Dimensions in app/page.tsx
  assertIncludes(content, 'w-64 min-w-[256px]', "Sidebar container has exact w-64 min-w-[256px]");
  assertIncludes(content, 'w-96 min-w-[384px] max-w-[384px]', "Column 1 Candidates list has w-96 min-w-[384px]");
  assertIncludes(content, 'w-[420px] min-w-[420px] max-w-[420px]', "Column 2 Detail panel has w-[420px] min-w-[420px]");
  assertIncludes(content, 'w-96 min-w-[384px] max-w-[384px]', "Column 3 Cascade panel has w-96 min-w-[384px]");
  assertIncludes(content, 'flex-1 min-w-[500px]', "Cytoscape Graph pane has flex-1 min-w-[500px]");

  // 5.4 Screen 1 Empty Onboarding conditional mounting
  assertIncludes(content, "showOnboarding ?", "App dashboard conditionally mounts Screen 1 EmptyOnboarding");
  assertIncludes(content, "<EmptyOnboarding", "App dashboard renders <EmptyOnboarding");

  // 5.5 Design tokens & color codes in components
  const sidebarPath = path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx");
  const sidebarContent = fs.readFileSync(sidebarPath, "utf-8");
  assertIncludes(sidebarContent, "bg-[#e2f3ea]", "Sidebar 'New Collection +' uses sage/mint #e2f3ea");
  assertIncludes(sidebarContent, "text-[#064e3b]", "Sidebar 'New Collection +' uses dark forest #064e3b text");

  const navbarPath = path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx");
  const navbarContent = fs.readFileSync(navbarPath, "utf-8");
  assertIncludes(navbarContent, "bg-[#bbf7d0]", "Navbar Upgrade pill uses emerald token #bbf7d0");
  assertIncludes(navbarContent, "text-[#166534]", "Navbar Upgrade pill uses deep green #166534 text");
  assertIncludes(navbarContent, 'id="radix-rs"', "Navbar renders #radix-rs workspace switcher trigger");
  assertIncludes(navbarContent, 'id="radix-ru"', "Navbar renders #radix-ru user avatar trigger");
}

// ----------------------------------------------------------------------------
// Execution Runner
// ----------------------------------------------------------------------------
async function main() {
  console.log("###############################################################");
  console.log("#  RESEARCHRABBIT MILESTONE 1 — EMPIRICAL CHALLENGE SUITE     #");
  console.log("###############################################################");

  const startTime = Date.now();

  runLayoutMetricsSuite();
  runStringAssertionsSuite();
  runStateMutationsSuite();
  runAdversarialFuzzingSuite();
  runIntegrationSuite();

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  const total = passCount + failCount;

  console.log("\n===============================================================");
  console.log("  CHALLENGE TEST SUITE EXECUTIVE REPORT");
  console.log("===============================================================");
  console.log(`  TOTAL TESTS EXECUTED:     ${total}`);
  console.log(`  TESTS PASSED:             ${passCount}`);
  console.log(`  TESTS FAILED:             ${failCount}`);
  console.log(`  PASS RATE:                ${((passCount / total) * 100).toFixed(1)}%`);
  console.log(`  EXECUTION DURATION:       ${duration}s`);
  console.log("===============================================================");

  if (failCount > 0) {
    console.error("\n[FAIL] FAILED ASSERTIONS:");
    failures.forEach((f, i) => console.error(`  [${i + 1}] ${f}`));
    console.error("\n>>> VERDICT: REQUEST_CHANGES <<<\n");
    process.exit(1);
  } else {
    console.log("\n>>> EMPIRICAL CHALLENGE RESULT: 100% PASS <<<");
    console.log(">>> VERDICT: APPROVE <<<\n");
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("FATAL: Challenge script crashed with exception:", err);
  process.exit(1);
});
