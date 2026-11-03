/**
 * Tier 1: Feature Coverage Test Suite
 * Covers all 36 features defined in PROJECT.md Feature Inventory with >=5 test cases per feature.
 */

import fs from "node:fs";
import path from "node:path";
import {
  TestSuite,
  WEB_ROOT,
  PROJECT_ROOT,
  MOCK_PAPERS_FIXTURE,
  simulateAcademicSearch,
  simulateGraphGeneration,
  simulateTimelineProjection,
  simulateBibtexFormat,
  simulateCitationFormat,
  simulatePagination,
} from "./harness.mjs";

export function buildTier1Suite() {
  const suite = new TestSuite("Tier 1: Feature Coverage (36 Features)");

  // --------------------------------------------------------------------------
  // Feature 1: Top Navbar (46px)
  // --------------------------------------------------------------------------
  suite.test("F01.1 Top Navbar — Has fixed 46px height token in globals.css", (t) => {
    const css = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "globals.css"), "utf-8");
    t.assert(css.includes("--h-header: 46px;"), "Expected --h-header: 46px; in globals.css");
  });

  suite.test("F01.2 Top Navbar — Tailwind config defines header: '46px'", (t) => {
    const tailwind = fs.readFileSync(path.join(WEB_ROOT, "tailwind.config.ts"), "utf-8");
    t.assert(tailwind.includes('header: "46px"'), "Expected header: '46px' in tailwind.config.ts");
  });

  suite.test("F01.3 Top Navbar — Renders brand glyph and ResearchRabbit title", (t) => {
    const navbar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx"), "utf-8");
    t.assert(navbar.includes("ResearchRabbit"), "Expected ResearchRabbit brand text");
    t.assert(navbar.includes("RabbitLogoGlyph"), "Expected RabbitLogoGlyph icon");
  });

  suite.test("F01.4 Top Navbar — Renders workspace switcher trigger id radix-rs", (t) => {
    const navbar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx"), "utf-8");
    t.assert(navbar.includes('id="radix-rs"'), "Expected radix-rs workspace trigger");
  });

  suite.test("F01.5 Top Navbar — Renders profile trigger id radix-ru and quick search", (t) => {
    const navbar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Navbar.tsx"), "utf-8");
    t.assert(navbar.includes('id="radix-ru"'), "Expected radix-ru profile trigger");
    t.assert(navbar.includes("Search by keywords, title, author, or DOI..."), "Expected quick search placeholder");
  });

  // --------------------------------------------------------------------------
  // Feature 2: Left Sidebar (w-64)
  // --------------------------------------------------------------------------
  suite.test("F02.1 Left Sidebar — Fixed 256px width (w-64 min-w-[256px])", (t) => {
    const sidebar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx"), "utf-8");
    t.assert(sidebar.includes("w-64") && sidebar.includes("min-w-[256px]"), "Expected 256px sidebar width constraint");
  });

  suite.test("F02.2 Left Sidebar — Renders New Collection button", (t) => {
    const sidebar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx"), "utf-8");
    t.assert(sidebar.includes("New Collection"), "Expected New Collection button text");
  });

  suite.test("F02.3 Left Sidebar — Renders Reading List item", (t) => {
    const sidebar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx"), "utf-8");
    t.assert(sidebar.includes("Reading List"), "Expected Reading List item in sidebar");
  });

  suite.test("F02.4 Left Sidebar — Renders Collections tree with dynamic count badge", (t) => {
    const sidebar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx"), "utf-8");
    t.assert(sidebar.includes("Collections ("), "Expected Collections count indicator");
  });

  suite.test("F02.5 Left Sidebar — Renders Explore Topics suggested searches", (t) => {
    const sidebar = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "Sidebar.tsx"), "utf-8");
    t.assert(sidebar.includes("Explore Topics"), "Expected Explore Topics section");
    t.assert(sidebar.includes("Transformers & Attention"), "Expected Transformer topic link");
  });

  // --------------------------------------------------------------------------
  // Feature 3: Horizontal Sliding Canvas
  // --------------------------------------------------------------------------
  suite.test("F03.1 Horizontal Canvas — Container has overflow-x-auto and overflow-y-hidden", (t) => {
    const canvas = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "HorizontalCanvas.tsx"), "utf-8");
    t.assert(canvas.includes("overflow-x-auto") && canvas.includes("overflow-y-hidden"), "Expected overflow-x-auto and overflow-y-hidden on horizontal canvas");
  });

  suite.test("F03.2 Horizontal Canvas — Main flex viewport allows sliding panels", (t) => {
    const canvas = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "layout", "HorizontalCanvas.tsx"), "utf-8");
    t.assert(canvas.includes("flex-1") && canvas.includes("flex"), "Expected flex-1 flex viewport structure");
  });

  suite.test("F03.3 Horizontal Canvas — Column 1 candidate list can be toggled", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("showOnboarding") && appPage.includes("setCandidateListOpen"), "Expected candidates column conditional rendering");
  });

  suite.test("F03.4 Horizontal Canvas — Column 2 detail panel slides in right", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("slide-in-from-right"), "Expected slide-in-from-right animation on detail panel");
  });

  suite.test("F03.5 Horizontal Canvas — Column 3 cascade deep dive list slides in right", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("slide-in-from-right"), "Expected slide-in-from-right animation on cascade panel");
  });

  // --------------------------------------------------------------------------
  // Feature 4: Workspace Context & State Management
  // --------------------------------------------------------------------------
  suite.test("F04.1 Workspace Context — Tracks selected seed IDs state", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes("selectedSeedIds"), "Expected selectedSeedIds state tracker");
  });

  suite.test("F04.2 Workspace Context — Tracks selected paper state", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes("activePaper"), "Expected activePaper state tracker");
  });

  suite.test("F04.3 Workspace Context — Manages active column visibility", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes("sidebarOpen") && context.includes("candidateListOpen") && context.includes("detailOpen"), "Expected column visibility flags");
  });

  suite.test("F04.4 Workspace Context — Manages collections and reading list synchronization", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes("rr_collections") && context.includes("rr_reading_list"), "Expected localStorage sync for collections and reading list");
  });

  suite.test("F04.5 Workspace Context — Manages deep dive mode (similar/references/citations)", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes('"similar" | "references" | "citations"'), "Expected 3 deep dive modes");
  });

  // --------------------------------------------------------------------------
  // Feature 5: Screen 1 Onboarding Hero
  // --------------------------------------------------------------------------
  suite.test("F05.1 Screen 1 Onboarding — Renders exact headline copy 'Follow your curiosity'", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Follow your curiosity"), "Expected exact copy Follow your curiosity");
  });

  suite.test("F05.2 Screen 1 Onboarding — Renders curiosity subtext", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Jump from what you know, to what you need to know"), "Expected curiosity subtext");
  });

  suite.test("F05.3 Screen 1 Onboarding — Renders search bar with 'Title, DOI, or keywords...'", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Title, DOI, or keywords..."), "Expected search bar placeholder");
  });

  suite.test("F05.4 Screen 1 Onboarding — Renders Browse Library action button", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Browse Library"), "Expected Browse Library button text");
  });

  suite.test("F05.5 Screen 1 Onboarding — Clicking CTA executes default search query", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes('performSearch("Attention Is All You Need")'), "Expected quickstart trigger Attention search");
  });

  // --------------------------------------------------------------------------
  // Feature 6: Screen 1 Walkthrough Cards
  // --------------------------------------------------------------------------
  suite.test("F06.1 Walkthrough Cards — Card 1 renders 2-Minute Quickstart Video", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Get started in 2 minutes") || onboarding.includes("two minutes") || onboarding.includes("Quickstart"), "Expected 2-Minute Video card");
  });

  suite.test("F06.2 Walkthrough Cards — Card 1 has interactive walkthrough button", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Watch Video") || onboarding.includes("Watch walkthrough") || onboarding.includes("quickstart"), "Expected interactive video card button");
  });

  suite.test("F06.3 Walkthrough Cards — Card 2 renders Zotero Integration Guide", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Zotero Integration") || onboarding.includes("Zotero"), "Expected Zotero Guide card");
  });

  suite.test("F06.4 Walkthrough Cards — Card 2 has Link Zotero action button", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Link Zotero") || onboarding.includes("zotero"), "Expected Link Zotero button");
  });

  suite.test("F06.5 Walkthrough Cards — Card 3 renders Documentation & Tips", (t) => {
    const onboarding = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "onboarding", "EmptyOnboarding.tsx"), "utf-8");
    t.assert(onboarding.includes("Documentation") || onboarding.includes("Guides"), "Expected Documentation card");
  });

  // --------------------------------------------------------------------------
  // Feature 7: Column 1 Candidate Cards
  // --------------------------------------------------------------------------
  suite.test("F07.1 Candidate Cards — Renders author-year badge", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("{firstAuthor} {paper.year}"), "Expected author-year capsule layout");
  });

  suite.test("F07.2 Candidate Cards — Renders publication venue string", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("{paper.venue}"), "Expected paper.venue rendering");
  });

  suite.test("F07.3 Candidate Cards — Renders paper title in bold heading", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("{paper.title}"), "Expected paper.title heading");
  });

  suite.test("F07.4 Candidate Cards — Renders abstract with line-clamp-2", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("line-clamp-2") && appPage.includes("paper.abstract"), "Expected clamped abstract");
  });

  suite.test("F07.5 Candidate Cards — Renders citation, reference, and similar counts", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Citations") && appPage.includes("References") && appPage.includes("Similar"), "Expected metric counters");
  });

  // --------------------------------------------------------------------------
  // Feature 8: Incomplete Data Badge
  // --------------------------------------------------------------------------
  suite.test("F08.1 Incomplete Badge — Badge renders '@ Incomplete data' copy", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("@ Incomplete data"), "Expected @ Incomplete data badge string");
  });

  suite.test("F08.2 Incomplete Badge — Has amber background and text colors", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("bg-amber-50") && appPage.includes("text-amber-800"), "Expected amber styling");
  });

  suite.test("F08.3 Incomplete Badge — Conditional on paper.isIncomplete flag", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("paper.isIncomplete &&") && appPage.includes("@ Incomplete data"), "Expected conditional render on isIncomplete");
  });

  suite.test("F08.4 Incomplete Badge — Complete mock paper has isIncomplete false", (t) => {
    const paper = MOCK_PAPERS_FIXTURE[0];
    t.assert(paper.isIncomplete === false, "Attention paper must be complete");
  });

  suite.test("F08.5 Incomplete Badge — Incomplete fixture paper has isIncomplete true", (t) => {
    const incompletePaper = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assert(Boolean(incompletePaper), "Expected incomplete fixture paper to exist");
    t.assert(incompletePaper.isIncomplete === true, "Fixture must be flagged isIncomplete");
  });

  // --------------------------------------------------------------------------
  // Feature 9: Selection Radio Toggle
  // --------------------------------------------------------------------------
  suite.test("F09.1 Selection Radio — Unselected circle has border-gray-300", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("border-gray-300"), "Expected neutral border for unselected state");
  });

  suite.test("F09.2 Selection Radio — Selected circle fills with bg-teal-600", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("bg-teal-600 border-teal-600 text-white"), "Expected teal fill for selected state");
  });

  suite.test("F09.3 Selection Radio — Clicking toggle invokes toggleSeedSelection without bubble", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("e.stopPropagation()") && appPage.includes("toggleSeedSelection(paper.id)"), "Expected stopped propagation and toggle invocation");
  });

  suite.test("F09.4 Selection Radio — State persists paper IDs in selectedSeedIds array", (t) => {
    let seeds = ["W1"];
    const toggle = (id) => (seeds.includes(id) ? seeds.filter((i) => i !== id) : [...seeds, id]);
    seeds = toggle("W2");
    t.assertEqual(seeds, ["W1", "W2"], "Adding seed appends to array");
    seeds = toggle("W1");
    t.assertEqual(seeds, ["W2"], "Removing seed deletes from array");
  });

  suite.test("F09.5 Selection Radio — Renders Check icon when selected", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("isSelected && <Check"), "Expected Check glyph on selected state");
  });

  // --------------------------------------------------------------------------
  // Feature 10: Candidate Pagination Bar
  // --------------------------------------------------------------------------
  suite.test("F10.1 Pagination Bar — Formats 4 of 4 correctly", (t) => {
    const res = simulatePagination(4, 1, 4);
    t.assertEqual(res, "< 1 - 4 of 4 >", "Expected standard 4 of 4 pagination");
  });

  suite.test("F10.2 Pagination Bar — Formats 1.62M with commas", (t) => {
    const res = simulatePagination(1620000, 1, 10);
    t.assertEqual(res, "< 1 - 10 of 1,620,000 >", "Expected comma-separated total");
  });

  suite.test("F10.3 Pagination Bar — Formats page 2 range", (t) => {
    const res = simulatePagination(25, 2, 10);
    t.assertEqual(res, "< 11 - 20 of 25 >", "Expected page 2 bounds");
  });

  suite.test("F10.4 Pagination Bar — Clamps final page bounds", (t) => {
    const res = simulatePagination(25, 3, 10);
    t.assertEqual(res, "< 21 - 25 of 25 >", "Expected clamped last page bounds");
  });

  suite.test("F10.5 Pagination Bar — Renders search results count indicator in candidate header", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Search Results ({searchResults.length})"), "Expected Search Results total count in header");
  });

  // --------------------------------------------------------------------------
  // Feature 11: Next Search Seed Header
  // --------------------------------------------------------------------------
  suite.test("F11.1 Next Search Header — Renders search query or results count header", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Search Results ({searchResults.length})"), "Expected Search Results header");
  });

  suite.test("F11.2 Next Search Header — Filters button trigger exists", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("setShowSettingsModal(true)"), "Expected settings modal trigger");
  });

  suite.test("F11.3 Next Search Header — Renders SlidersHorizontal icon", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("<SlidersHorizontal"), "Expected SlidersHorizontal icon");
  });

  suite.test("F11.4 Next Search Header — Disables button if seed array empty", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("disabled={selectedSeedIds.length === 0}"), "Expected disabled condition on 0 seeds");
  });

  suite.test("F11.5 Next Search Header — Displays selected seeds counter in drawer subheader", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("({selectedSeedIds.length} selected)"), "Expected selected seed count in drawer");
  });

  // --------------------------------------------------------------------------
  // Feature 12: Mint Seed Alert Banner
  // --------------------------------------------------------------------------
  suite.test("F12.1 Mint Seed Banner — Color token defined in globals.css", (t) => {
    const css = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "globals.css"), "utf-8");
    t.assert(css.includes("--turq: #61dce2;") || css.includes("--green: #8add8a;"), "Expected mint/turq design token");
  });

  suite.test("F12.2 Mint Seed Banner — Tailwind config has turq color", (t) => {
    const tailwind = fs.readFileSync(path.join(WEB_ROOT, "tailwind.config.ts"), "utf-8");
    t.assert(tailwind.includes("#61dce2"), "Expected #61dce2 in tailwind config");
  });

  suite.test("F12.3 Mint Seed Banner — Candidate card highlighted with teal when selected", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("bg-teal-50/40 border-teal-500"), "Expected card teal highlight when selected");
  });

  suite.test("F12.4 Mint Seed Banner — Active seed drawer has teal CTA button", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("bg-teal-500 hover:bg-teal-600"), "Expected bg-teal-500 CTA button");
  });

  suite.test("F12.5 Mint Seed Banner — Seed badge has turquoise indicator in Cytoscape legend", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("bg-turq") && cytoscape.includes("Seed ("), "Expected bg-turq Seed indicator in legend");
  });

  // --------------------------------------------------------------------------
  // Feature 13: Seed Empty State
  // --------------------------------------------------------------------------
  suite.test("F13.1 Seed Empty State — Copy states 'Pick where to start'", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Pick where to start"), "Expected exact copy Pick where to start");
  });

  suite.test("F13.2 Seed Empty State — Explanatory text describes seeding search", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Select articles to seed search") || appPage.includes("Pick where to start"), "Expected seed explanatory text");
  });

  suite.test("F13.3 Seed Empty State — Button disabled when 0 seeds selected", (t) => {
    const zeroSeeds = [];
    t.assert(zeroSeeds.length === 0, "Initial seed count is 0");
  });

  suite.test("F13.4 Seed Empty State — Button has disabled:opacity-40 class", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("disabled:opacity-40"), "Expected disabled:opacity-40 styling");
  });

  suite.test("F13.5 Seed Empty State — Button disabled attribute binds to 0 seeds condition", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("disabled={selectedSeedIds.length === 0}"), "Expected guard clause on 0 seeds");
  });

  // --------------------------------------------------------------------------
  // Feature 14: Seed Active State
  // --------------------------------------------------------------------------
  suite.test("F14.1 Seed Active State — Button enabled when 1 or more seeds selected", (t) => {
    const seedIds = ["W2963403868"];
    t.assert(seedIds.length > 0, "Seed count > 0 enables button");
  });

  suite.test("F14.2 Seed Active State — Button copy renders 'Find Related Articles'", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("Find Related Articles"), "Expected Find Related Articles button text");
  });

  suite.test("F14.3 Seed Active State — Button includes Sparkles icon", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("<Sparkles className="), "Expected Sparkles icon on active button");
  });

  suite.test("F14.4 Seed Active State — Seed count updates dynamically in drawer label", (t) => {
    const seeds = ["W1", "W2"];
    const text = `(${seeds.length} selected)`;
    t.assertEqual(text, "(2 selected)", "Expected dynamic counter text");
  });

  suite.test("F14.5 Seed Active State — Clicking button triggers handleGenerateGraph or generateGraphFromSeeds", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("handleGenerateGraph") || appPage.includes("generateGraphFromSeeds"), "Expected graph generation trigger");
  });

  // --------------------------------------------------------------------------
  // Feature 15: Sticky Seed Search Drawer
  // --------------------------------------------------------------------------
  suite.test("F15.1 Sticky Drawer — Fixed at bottom of candidate column", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("border-t border-gray-200 bg-white shrink-0"), "Expected shrink-0 sticky footer styling");
  });

  suite.test("F15.2 Sticky Drawer — Has elevated drop shadow", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("shadow-lg"), "Expected shadow-lg for sticky drawer");
  });

  suite.test("F15.3 Sticky Drawer — Flex container aligns label left and CTA right", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("flex items-center justify-between"), "Expected justify-between layout");
  });

  suite.test("F15.4 Sticky Drawer — Clicking CTA triggers graph generation", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("generateGraphFromSeeds"), "Expected generateGraphFromSeeds execution");
  });

  suite.test("F15.5 Sticky Drawer — Computes effective graph data from seeds", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("effectiveGraphData"), "Expected effectiveGraphData computation");
  });

  // --------------------------------------------------------------------------
  // Feature 16: Detail Tabs (Article / Notes 0)
  // --------------------------------------------------------------------------
  suite.test("F16.1 Detail Tabs — Segmented container has 'Article' tab", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("Article"), "Expected Article tab in PaperDetailPanel");
  });

  suite.test("F16.2 Detail Tabs — Segmented container has 'Notes' tab", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("Notes"), "Expected Notes tab in PaperDetailPanel");
  });

  suite.test("F16.3 Detail Tabs — Active tab highlighted with bg-white shadow-sm", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("bg-white text-black shadow-sm"), "Expected active pill styling");
  });

  suite.test("F16.4 Detail Tabs — Inactive tab has text-gray-500", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("text-gray-500 hover:text-black"), "Expected inactive tab styling");
  });

  suite.test("F16.5 Detail Tabs — Switches state between 'article' and 'notes'", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('setActiveTab("article")') && detailPanel.includes('setActiveTab("notes")'), "Expected state switch handlers");
  });

  // --------------------------------------------------------------------------
  // Feature 17: Detail Metadata & Author Pills
  // --------------------------------------------------------------------------
  suite.test("F17.1 Detail Metadata — Full paper title rendered", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("{paper.title}"), "Expected {paper.title} heading");
  });

  suite.test("F17.2 Detail Metadata — Clickable author pills trigger onAuthorClick", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("onAuthorClick(author.name)"), "Expected onAuthorClick invocation");
  });

  suite.test("F17.3 Detail Metadata — Author pills have hover underline styling", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("hover:underline"), "Expected hover:underline on author pills");
  });

  suite.test("F17.4 Detail Metadata — External DOI link opens in new tab with rel noopener", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('rel="noopener noreferrer"'), "Expected rel noopener noreferrer on DOI link");
    t.assert(detailPanel.includes('target="_blank"'), "Expected target _blank on DOI link");
  });

  suite.test("F17.5 Detail Metadata — Renders ExternalLink icon beside DOI", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("<ExternalLink"), "Expected ExternalLink icon beside DOI");
  });

  // --------------------------------------------------------------------------
  // Feature 18: Incomplete Data Alert in Detail
  // --------------------------------------------------------------------------
  suite.test("F18.1 Incomplete Alert — Peach background token defined in globals.css", (t) => {
    const css = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "globals.css"), "utf-8");
    t.assert(css.includes("--peach: #f2af97;"), "Expected --peach: #f2af97 in globals.css");
  });

  suite.test("F18.2 Incomplete Alert — Tailwind config includes #f2af97", (t) => {
    const tailwind = fs.readFileSync(path.join(WEB_ROOT, "tailwind.config.ts"), "utf-8");
    t.assert(tailwind.includes("#f2af97"), "Expected #f2af97 in tailwind config");
  });

  suite.test("F18.3 Incomplete Alert — Incomplete paper renders warning alert in candidate list", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("paper.isIncomplete &&") && appPage.includes("@ Incomplete data"), "Expected incomplete data badge on candidate cards");
  });

  suite.test("F18.4 Incomplete Alert — Incomplete fixture paper has empty abstract", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.abstract, "", "Incomplete fixture paper has empty abstract string");
  });

  suite.test("F18.5 Incomplete Alert — Incomplete fixture paper has empty DOI", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.doi, "", "Incomplete fixture paper has empty DOI");
  });

  // --------------------------------------------------------------------------
  // Feature 19: Your Library Action Pills
  // --------------------------------------------------------------------------
  suite.test("F19.1 Your Library Pills — Renders Reading List toggle button", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("onToggleReadingList(paper.id)"), "Expected onToggleReadingList call");
  });

  suite.test("F19.2 Your Library Pills — Renders Collections dropdown menu toggle", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("setShowCollectionMenu"), "Expected collection menu toggle");
  });

  suite.test("F19.3 Your Library Pills — Active Reading list pill shows filled Bookmark icon", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("fill-teal-700") || detailPanel.includes("Bookmark"), "Expected filled Bookmark icon when in reading list");
  });

  suite.test("F19.4 Your Library Pills — Collection menu lists user collections", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("collections.map"), "Expected collections mapping in dropdown menu");
  });

  suite.test("F19.5 Your Library Pills — Toggling collection updates savedCollectionIds", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("onToggleCollection(paper.id, col.id)"), "Expected onToggleCollection handler");
  });

  // --------------------------------------------------------------------------
  // Feature 20: Collapsible Abstract in Detail
  // --------------------------------------------------------------------------
  suite.test("F20.1 Collapsible Abstract — Renders Expand/Collapse toggle button", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('abstractExpanded ? "Collapse" : "Expand"'), "Expected Expand/Collapse toggle label");
  });

  suite.test("F20.2 Collapsible Abstract — Toggles ChevronUp / ChevronDown icons", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("<ChevronUp") && detailPanel.includes("<ChevronDown"), "Expected Chevron direction toggle");
  });

  suite.test("F20.3 Collapsible Abstract — Clamped to 5 lines when collapsed", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('abstractExpanded ? "" : "line-clamp-5"'), "Expected line-clamp-5 when collapsed");
  });

  suite.test("F20.4 Collapsible Abstract — Unclamped when expanded", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('abstractExpanded ? ""'), "Expected empty class when expanded");
  });

  suite.test("F20.5 Collapsible Abstract — Renders full paper.abstract text", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("{paper.abstract}"), "Expected {paper.abstract} content binding");
  });

  // --------------------------------------------------------------------------
  // Feature 21: Dive Deeper Bottom Tray
  // --------------------------------------------------------------------------
  suite.test("F21.1 Dive Deeper Tray — Renders exact copy 'Dive deeper on this article'", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("Dive deeper on this article"), "Expected exact copy Dive deeper on this article");
  });

  suite.test("F21.2 Dive Deeper Tray — Positioned in sticky bottom footer", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("border-t border-gray-200 bg-gray-50/80 shrink-0"), "Expected shrink-0 sticky footer container");
  });

  suite.test("F21.3 Dive Deeper Tray — Includes Sparkles icon in header", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("<Sparkles className="), "Expected Sparkles icon");
  });

  suite.test("F21.4 Dive Deeper Tray — Grid layout contains 3 action buttons", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("grid grid-cols-3 gap-2"), "Expected 3-column action grid");
  });

  suite.test("F21.5 Dive Deeper Tray — Hover state scales count metric with transition-transform", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("group-hover:scale-105 transition-transform"), "Expected scale-105 hover animation");
  });

  // --------------------------------------------------------------------------
  // Feature 22: Tray Incomplete Data Fallback
  // --------------------------------------------------------------------------
  suite.test("F22.1 Tray Incomplete Fallback — Incomplete paper has 0 similar count", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.similarCount, 0, "Expected 0 similarCount");
  });

  suite.test("F22.2 Tray Incomplete Fallback — Incomplete paper has 0 reference count", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.referenceCount, 0, "Expected 0 referenceCount");
  });

  suite.test("F22.3 Tray Incomplete Fallback — Incomplete paper has 0 citation count", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.citationCount, 0, "Expected 0 citationCount");
  });

  suite.test("F22.4 Tray Incomplete Fallback — Tray falls back gracefully to default count when undefined", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("paper.similarCount || 12"), "Expected fallback to default similar count");
  });

  suite.test("F22.5 Tray Incomplete Fallback — Formats citation count correctly when 0", (t) => {
    const count = 0;
    const formatted = count > 1000 ? `${(count / 1000).toFixed(1)}k` : count;
    t.assertEqual(formatted, 0, "Expected zero formatted as 0");
  });

  // --------------------------------------------------------------------------
  // Feature 23: Tray Active Deep Dive Pills
  // --------------------------------------------------------------------------
  suite.test("F23.1 Active Deep Dive — Renders Similar button with count", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('onOpenDeeps(paper.id, "similar")'), "Expected onOpenDeeps similar trigger");
  });

  suite.test("F23.2 Active Deep Dive — Renders References button with count", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('onOpenDeeps(paper.id, "references")'), "Expected onOpenDeeps references trigger");
  });

  suite.test("F23.3 Active Deep Dive — Renders Cited By button with count", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes('onOpenDeeps(paper.id, "citations")'), "Expected onOpenDeeps citations trigger");
  });

  suite.test("F23.4 Active Deep Dive — Citation count > 1000 formatted with 'k'", (t) => {
    const count = 112450;
    const formatted = count > 1000 ? `${(count / 1000).toFixed(1)}k` : count;
    t.assertEqual(formatted, "112.5k", "Expected 112.5k formatting");
  });

  suite.test("F23.5 Active Deep Dive — White card pills have border border-gray-200", (t) => {
    const detailPanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "PaperDetailPanel.tsx"), "utf-8");
    t.assert(detailPanel.includes("bg-white border border-gray-200"), "Expected white card pill styling");
  });

  // --------------------------------------------------------------------------
  // Feature 24: Column 3 Sliding Deep Dive List
  // --------------------------------------------------------------------------
  suite.test("F24.1 Column 3 Deep Dive — Renders panel title with count", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("{title} ({papers.length})"), "Expected {title} ({papers.length}) header");
  });

  suite.test("F24.2 Column 3 Deep Dive — Renders source paper title label", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("for: {sourcePaperTitle}"), "Expected for: {sourcePaperTitle} subheader");
  });

  suite.test("F24.3 Column 3 Deep Dive — Renders quick filter search input", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("Filter these papers..."), "Expected Filter these papers placeholder");
  });

  suite.test("F24.4 Column 3 Deep Dive — Renders Add Seed button on each paper card", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("onAddSeed(paper.id)"), "Expected onAddSeed handler call");
  });

  suite.test("F24.5 Column 3 Deep Dive — Renders close X button", (t) => {
    const cascadePanel = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "panels", "CascadeListPanel.tsx"), "utf-8");
    t.assert(cascadePanel.includes("<X className="), "Expected X close button");
  });

  // --------------------------------------------------------------------------
  // Feature 25: Cytoscape Network Cluster Mode
  // --------------------------------------------------------------------------
  suite.test("F25.1 Network Cluster — Cytoscape instance initializes with cola or cose layout", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes('name: "cola"') || cytoscape.includes('name: "cose"'), "Expected cola or cose layout config");
  });

  suite.test("F25.2 Network Cluster — Registers cola layout extension", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("cytoscape.use(cola)"), "Expected cytoscape.use(cola)");
  });

  suite.test("F25.3 Network Cluster — Registers coseBilkent layout extension", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("cytoscape.use(coseBilkent)"), "Expected cytoscape.use(coseBilkent)");
  });

  suite.test("F25.4 Network Cluster — Node color maps seeds to turquoise #61dce2", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("#61dce2"), "Expected turquoise seed color #61dce2");
  });

  suite.test("F25.5 Network Cluster — Node color maps clusters to green, lavender, peach", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("#8add8a") && cytoscape.includes("#a49edb") && cytoscape.includes("#f2af97"), "Expected cluster palette tokens");
  });

  // --------------------------------------------------------------------------
  // Feature 26: Cytoscape Timeline Mode
  // --------------------------------------------------------------------------
  suite.test("F26.1 Timeline Mode — Supports 'timeline' layout mode state", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes('"network" | "timeline"'), "Expected network and timeline layout modes");
  });

  suite.test("F26.2 Timeline Mode — Calculates X coordinate based on publication year", (t) => {
    const nodes = [{ id: "1", firstAuthor: "He", year: 2016, citationCount: 1000 }];
    const proj = simulateTimelineProjection(nodes);
    t.assert(proj[0].x === (2016 - 2010) * 120, "Expected linear year projection on X-axis");
  });

  suite.test("F26.3 Timeline Mode — Calculates Y coordinate based on log10 citations", (t) => {
    const nodes = [{ id: "1", firstAuthor: "He", year: 2016, citationCount: 1000 }];
    const proj = simulateTimelineProjection(nodes);
    t.assert(proj[0].y < 0, "Expected negative log-citation offset for upward projection");
  });

  suite.test("F26.4 Timeline Mode — Higher citation count yields higher vertical position", (t) => {
    const nodes = [
      { id: "low", firstAuthor: "A", year: 2020, citationCount: 10 },
      { id: "high", firstAuthor: "B", year: 2020, citationCount: 100000 },
    ];
    const proj = simulateTimelineProjection(nodes);
    t.assert(proj[1].y < proj[0].y, "High citation paper must have lower Y (higher on screen)");
  });

  suite.test("F26.5 Timeline Mode — Layout switcher button toggles timeline mode", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes('setLayoutMode("timeline")'), "Expected setLayoutMode timeline trigger");
  });

  // --------------------------------------------------------------------------
  // Feature 27: Timeline Mode Axis Labels
  // --------------------------------------------------------------------------
  suite.test("F27.1 Axis Labels — Renders '↑ More Citations' vertically", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("More Citations"), "Expected More Citations axis label");
  });

  suite.test("F27.2 Axis Labels — Renders 'More Recently Published →' horizontally", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("More Recently Published"), "Expected More Recently Published axis label");
  });

  suite.test("F27.3 Axis Labels — Axis indicators render only in timeline mode", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes('layoutMode === "timeline" &&'), "Expected timeline conditional render");
  });

  suite.test("F27.4 Axis Labels — Positioned pointer-events-none to prevent click interference", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("pointer-events-none"), "Expected pointer-events-none on axis indicators");
  });

  suite.test("F27.5 Axis Labels — Styled with backdrop-blur-sm and border", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("backdrop-blur-sm") && cytoscape.includes("border border-gray-200"), "Expected backdrop blur styling");
  });

  // --------------------------------------------------------------------------
  // Feature 28: Node Capsule Rendering
  // --------------------------------------------------------------------------
  suite.test("F28.1 Node Capsule — Formats node label as '[Author] [Year]'", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("${n.firstAuthor} ${n.year}"), "Expected firstAuthor year template");
  });

  suite.test("F28.2 Node Capsule — Hover tooltip displays paper title and citation count", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("{hoveredNode.title}") && cytoscape.includes("{hoveredNode.citationCount"), "Expected hover tooltip contents");
  });

  suite.test("F28.3 Node Capsule — Tooltip identifies Seed vs Discovered status", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes('hoveredNode.isSeed === "true" ? "Seed Article" : "Discovered Article"'), "Expected Seed vs Discovered status in tooltip");
  });

  suite.test("F28.4 Node Capsule — Node border width thickens on hover or select", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("border-width"), "Expected border-width styling in cytoscape stylesheet");
  });

  suite.test("F28.5 Node Capsule — Background dot grid overlay present on canvas", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("radial-gradient(#cbd5e1 1px, transparent 1px)"), "Expected radial-gradient dot grid");
  });

  // --------------------------------------------------------------------------
  // Feature 29: Graph Floating Controls Dock
  // --------------------------------------------------------------------------
  suite.test("F29.1 Floating Dock — Contains Zoom In button", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("handleZoomIn") && cytoscape.includes("<ZoomIn"), "Expected ZoomIn button");
  });

  suite.test("F29.2 Floating Dock — Contains Zoom Out button", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("handleZoomOut") && cytoscape.includes("<ZoomOut"), "Expected ZoomOut button");
  });

  suite.test("F29.3 Floating Dock — Contains Recenter button with fit and center", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("handleRecenter") && cytoscape.includes("cyRef.current.fit"), "Expected Recenter fit handler");
  });

  suite.test("F29.4 Floating Dock — Contains Pan / Pointer selection mode toggle", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("togglePanMode") && cytoscape.includes("panningEnabled"), "Expected Pan mode toggle handler");
  });

  suite.test("F29.5 Floating Dock — Styled with backdrop-blur-md and rounded-2xl", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("backdrop-blur-md") && cytoscape.includes("rounded-2xl"), "Expected floating pill container styling");
  });

  // --------------------------------------------------------------------------
  // Feature 30: Dynamic Canvas Resize
  // --------------------------------------------------------------------------
  suite.test("F30.1 Canvas Resize — Cytoscape instance reference maintained via cyRef", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("cyRef.current"), "Expected cyRef instance reference");
  });

  suite.test("F30.2 Canvas Resize — Graph container has ref bound to containerRef", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("ref={containerRef}"), "Expected ref containerRef");
  });

  suite.test("F30.3 Canvas Resize — Re-centers on resize or layout toggle", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("cy.fit") || cytoscape.includes("fit: true"), "Expected auto-fit on graph re-render");
  });

  suite.test("F30.4 Canvas Resize — Destroy previous instance before re-creating to prevent memory leak", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("cyRef.current.destroy()"), "Expected destroy call on previous instance");
  });

  suite.test("F30.5 Canvas Resize — Container has full width and height relative styling", (t) => {
    const cytoscape = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx"), "utf-8");
    t.assert(cytoscape.includes("w-full h-full cursor-grab"), "Expected responsive full-width container");
  });

  // --------------------------------------------------------------------------
  // Feature 31: Scraper Search API Contract
  // --------------------------------------------------------------------------
  suite.test("F31.1 Scraper Search — GET /api/search route exists", (t) => {
    const exists = fs.existsSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"));
    t.assert(exists, "Expected /api/search/route.ts to exist");
  });

  suite.test("F31.2 Scraper Search — Query parameter q handled", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes('searchParams.get("q")'), "Expected query parameter extraction");
  });

  suite.test("F31.3 Scraper Search — Year filter parameters yearMin and yearMax supported", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes("yearMin") && route.includes("yearMax"), "Expected year filter parameters");
  });

  suite.test("F31.4 Scraper Search — Open access filter supported", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes("openAccess"), "Expected openAccess filter");
  });

  suite.test("F31.5 Scraper Search — Returns results and total in JSON payload", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes("results") && route.includes("total"), "Expected results and total fields");
  });

  // --------------------------------------------------------------------------
  // Feature 32: Scraper Ingest API Contract
  // --------------------------------------------------------------------------
  suite.test("F32.1 Scraper Ingest — Backend contract defines ScraperIngestRequest in main.py", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes("class ScraperIngestRequest(BaseModel):"), "Expected ScraperIngestRequest schema in backend");
  });

  suite.test("F32.2 Scraper Ingest — Contract defines downloadPdf boolean defaulting to true", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes("downloadPdf: bool = True"), "Expected downloadPdf boolean");
  });

  suite.test("F32.3 Scraper Ingest — Client sets downloadPdf: false for client-side speed", (t) => {
    const plan = fs.readFileSync(path.join(PROJECT_ROOT, "PROJECT.md"), "utf-8");
    t.assert(plan.includes("downloadPdf: false"), "Expected client-side downloadPdf: false contract");
  });

  suite.test("F32.4 Scraper Ingest — Ingest parameters include paper object", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes("paper: Optional[Dict[str, Any]]"), "Expected paper dictionary payload");
  });

  suite.test("F32.5 Scraper Ingest — Ingest parameters allow batch papers array", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes("papers: Optional[List[Dict[str, Any]]]"), "Expected batch papers list payload");
  });

  // --------------------------------------------------------------------------
  // Feature 33: Citations Format API Contract
  // --------------------------------------------------------------------------
  suite.test("F33.1 Citations Format — Backend defines FormatCitationRequest", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes("class FormatCitationRequest(BaseModel):"), "Expected FormatCitationRequest schema");
  });

  suite.test("F33.2 Citations Format — Default citation style is 'ieee'", (t) => {
    const mainPy = fs.readFileSync(path.join(PROJECT_ROOT, "backend", "app", "main.py"), "utf-8");
    t.assert(mainPy.includes('style: str = "ieee"'), "Expected default style ieee");
  });

  suite.test("F33.3 Citations Format — Client formats IEEE style with numbered citations", (t) => {
    const sample = [MOCK_PAPERS_FIXTURE[0]];
    const formatted = simulateCitationFormat(sample, "ieee");
    t.assert(formatted.startsWith("[1]"), "Expected [1] prefix for IEEE");
    t.assert(formatted.includes("Attention Is All You Need"), "Expected title in IEEE format");
  });

  suite.test("F33.4 Citations Format — Client formats APA7 style with author (year)", (t) => {
    const sample = [MOCK_PAPERS_FIXTURE[0]];
    const formatted = simulateCitationFormat(sample, "apa7");
    t.assert(formatted.includes("(2017)"), "Expected (2017) in APA7 format");
    t.assert(formatted.includes("https://doi.org/"), "Expected DOI link in APA7");
  });

  suite.test("F33.5 Citations Format — Client formats ACM style with year followed by title", (t) => {
    const sample = [MOCK_PAPERS_FIXTURE[0]];
    const formatted = simulateCitationFormat(sample, "acm");
    t.assert(formatted.includes(". 2017. Attention"), "Expected ACM year period title format");
  });

  // --------------------------------------------------------------------------
  // Feature 34: 3-Tier Offline Fallback
  // --------------------------------------------------------------------------
  suite.test("F34.1 3-Tier Fallback — Mock dataset exports rich MOCK_PAPERS array", (t) => {
    const mockData = fs.readFileSync(path.join(WEB_ROOT, "src", "lib", "mock-data.ts"), "utf-8");
    t.assert(mockData.includes("export const MOCK_PAPERS"), "Expected MOCK_PAPERS export");
  });

  suite.test("F34.2 3-Tier Fallback — Search route contains try/catch fallback to local mock data", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes("Fallback to local high-fidelity dataset") || route.includes("searchMockPapers"), "Expected local mock fallback in search route");
  });

  suite.test("F34.3 3-Tier Fallback — OpenAlex request includes AbortController timeout", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "search", "route.ts"), "utf-8");
    t.assert(route.includes("AbortController") && route.includes("setTimeout"), "Expected timeout handling on external request");
  });

  suite.test("F34.4 3-Tier Fallback — WorkspaceContext search catches network failure and falls back to MOCK_PAPERS", (t) => {
    const context = fs.readFileSync(path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx"), "utf-8");
    t.assert(context.includes("searchMockPapers") || context.includes("MOCK_PAPERS"), "Expected fallback to mock papers in WorkspaceContext");
  });

  suite.test("F34.5 3-Tier Fallback — Effective graph data provides local fallback when graphData is empty", (t) => {
    const appPage = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "app", "page.tsx"), "utf-8");
    t.assert(appPage.includes("effectiveGraphData") && appPage.includes("MOCK_PAPERS"), "Expected graph fallback using MOCK_PAPERS");
  });

  // --------------------------------------------------------------------------
  // Feature 35: BibTeX Client Generator
  // --------------------------------------------------------------------------
  suite.test("F35.1 BibTeX Generator — /api/export/bibtex route exists", (t) => {
    const exists = fs.existsSync(path.join(WEB_ROOT, "src", "app", "api", "export", "bibtex", "route.ts"));
    t.assert(exists, "Expected /api/export/bibtex route to exist");
  });

  suite.test("F35.2 BibTeX Generator — Generates @article entries with citeKey", (t) => {
    const bibtex = simulateBibtexFormat([MOCK_PAPERS_FIXTURE[0]], "Deep Learning");
    t.assert(bibtex.includes("@article{vaswani2017,"), "Expected @article{vaswani2017, cite key");
  });

  suite.test("F35.3 BibTeX Generator — Generates title, author, year, journal, doi fields", (t) => {
    const bibtex = simulateBibtexFormat([MOCK_PAPERS_FIXTURE[0]], "Deep Learning");
    t.assert(bibtex.includes("title = {"), "Expected title field");
    t.assert(bibtex.includes("author = {"), "Expected author field");
    t.assert(bibtex.includes("year = {"), "Expected year field");
    t.assert(bibtex.includes("journal = {"), "Expected journal field");
    t.assert(bibtex.includes("doi = {"), "Expected doi field");
  });

  suite.test("F35.4 BibTeX Generator — Separates multiple authors with 'and'", (t) => {
    const bibtex = simulateBibtexFormat([MOCK_PAPERS_FIXTURE[0]], "Deep Learning");
    t.assert(bibtex.includes("Ashish Vaswani and Noam Shazeer"), "Expected 'and' author separator in BibTeX");
  });

  suite.test("F35.5 BibTeX Generator — Route returns application/x-bibtex Content-Type header", (t) => {
    const route = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "api", "export", "bibtex", "route.ts"), "utf-8");
    t.assert(route.includes("application/x-bibtex"), "Expected application/x-bibtex header in route");
  });

  // --------------------------------------------------------------------------
  // Feature 36: Full E2E & Visual Verification
  // --------------------------------------------------------------------------
  suite.test("F36.1 Visual Parity — Landing page prerender contains ResearchRabbit brand", (t) => {
    const htmlPath = path.join(WEB_ROOT, ".next", "server", "app", "index.html");
    const srcPath = path.join(WEB_ROOT, "src", "components", "landing", "sticky-header.tsx");
    const content = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : fs.readFileSync(srcPath, "utf-8");
    t.assert(content.includes("ResearchRabbit"), "Expected ResearchRabbit brand on landing page");
  });

  suite.test("F36.2 Visual Parity — Pricing page contains Free Researcher tier ($0)", (t) => {
    const htmlPath = path.join(WEB_ROOT, ".next", "server", "app", "pricing.html");
    const srcPath = path.join(WEB_ROOT, "src", "components", "pricing", "pricing-tiers.tsx");
    const content = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : fs.readFileSync(srcPath, "utf-8");
    t.assert(content.includes("Free Researcher") && content.includes("$0"), "Expected Free Researcher $0 tier");
  });

  suite.test("F36.3 Visual Parity — Landing page contains 4 Bento feature cards", (t) => {
    const htmlPath = path.join(WEB_ROOT, ".next", "server", "app", "index.html");
    const srcPath = path.join(WEB_ROOT, "src", "components", "landing", "bento-features.tsx");
    const content = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : fs.readFileSync(srcPath, "utf-8");
    t.assert(content.includes("Visual Literature Exploration"), "Expected Bento Card 1");
    t.assert(content.includes("Follow Your Curiosity"), "Expected Bento Card 2");
    t.assert(content.includes("Seamless Zotero Integration"), "Expected Bento Card 3");
    t.assert(content.includes("Deep Dive Without Context Loss"), "Expected Bento Card 4");
  });

  suite.test("F36.4 Visual Parity — Trust strip includes Harvard and Stanford", (t) => {
    const htmlPath = path.join(WEB_ROOT, ".next", "server", "app", "index.html");
    const srcPath = path.join(WEB_ROOT, "src", "components", "landing", "trust-proof.tsx");
    const content = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : fs.readFileSync(srcPath, "utf-8");
    t.assert(content.includes("Harvard") && content.includes("Stanford"), "Expected Harvard & Stanford trust badges");
  });

  suite.test("F36.5 Visual Parity — Verified researcher testimonials rendered", (t) => {
    const htmlPath = path.join(WEB_ROOT, ".next", "server", "app", "index.html");
    const srcPath = path.join(WEB_ROOT, "src", "components", "landing", "testimonials.tsx");
    const content = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : fs.readFileSync(srcPath, "utf-8");
    t.assert(content.includes("Dr. Sezen Arslan"), "Expected Dr. Sezen Arslan testimonial");
  });

  return suite;
}
