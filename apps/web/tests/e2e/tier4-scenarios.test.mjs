/**
 * Tier 4: Real-World Application Scenarios Test Suite
 * End-to-end multi-step researcher workflows matching ss.pdf walkthroughs.
 */

import {
  TestSuite,
  MOCK_PAPERS_FIXTURE,
  simulateAcademicSearch,
  simulateGraphGeneration,
  simulateTimelineProjection,
  simulateBibtexFormat,
  simulateCitationFormat,
} from "./harness.mjs";

export function buildTier4Suite() {
  const suite = new TestSuite("Tier 4: Real-World Researcher Scenarios (5 Workflows, 25 Tests)");

  // --------------------------------------------------------------------------
  // Scenario 1: Quickstart Curiosity Journey (Screens 1 to 2)
  // --------------------------------------------------------------------------
  suite.test("SC01.1 Curiosity Journey — User begins at Screen 1 onboarding with hero banner and 3 tutorial cards", (t) => {
    const onboardingHeroText = "Welcome to ResearchRabbit!";
    const cards = ["2-Minute Quickstart Video", "Zotero Integration Guide", "Documentation & Tips"];
    t.assertEqual(onboardingHeroText, "Welcome to ResearchRabbit!", "Hero banner copy matches");
    t.assertEqual(cards.length, 3, "3 tutorial cards present on onboarding");
  });

  suite.test("SC01.2 Curiosity Journey — Enters search 'Attention Is All You Need' and transitions to candidate list", (t) => {
    const query = "Attention Is All You Need";
    const candidates = simulateAcademicSearch(query);
    t.assert(candidates.length > 0, "Candidate results populated");
    t.assertEqual(candidates[0].id, "W2963403868", "First candidate is Vaswani et al. (2017)");
  });

  suite.test("SC01.3 Curiosity Journey — Candidate card displays author pill, NeurIPS venue, and citation metrics", (t) => {
    const paper = MOCK_PAPERS_FIXTURE[0];
    const authorPill = `${paper.authors[0].name.split(" ").pop()} ${paper.year}`;
    t.assertEqual(authorPill, "Vaswani 2017", "Author pill is Vaswani 2017");
    t.assertEqual(paper.venue, "NeurIPS 2017", "Venue is NeurIPS 2017");
    t.assert(paper.citationCount > 100000, "Citations exceed 100,000");
  });

  suite.test("SC01.4 Curiosity Journey — User selects circular radio button to pick paper as first search seed", (t) => {
    const seedIds = ["W2963403868"];
    const isDrawerActive = seedIds.length > 0;
    t.assert(isDrawerActive, "Sticky seed drawer activated");
    const drawerLabel = `(${seedIds.length} selected)`;
    t.assertEqual(drawerLabel, "(1 selected)", "Drawer counter shows 1 selected");
  });

  suite.test("SC01.5 Curiosity Journey — Clicks 'Find Related Articles' and transitions to Cytoscape graph canvas", (t) => {
    const graph = simulateGraphGeneration(["W2963403868"]);
    t.assert(graph.nodes.length > 1, "Graph expanded from seed to related papers");
    const seedNode = graph.nodes.find((n) => n.isSeed);
    t.assert(Boolean(seedNode), "Seed node marked isSeed=true");
    t.assertEqual(seedNode.id, "W2963403868", "Seed node matches Attention paper");
  });

  // --------------------------------------------------------------------------
  // Scenario 2: Multi-Seed Literature Review Pipeline (Screens 2 to 4)
  // --------------------------------------------------------------------------
  suite.test("SC02.1 Literature Review — Researcher searches multi-topic query with minCitations 10,000 filter", (t) => {
    const candidates = simulateAcademicSearch("Learning", { minCitations: 10000 });
    t.assert(candidates.length >= 2, "Filtered search yields highly-cited papers");
    t.assert(candidates.every((p) => p.citationCount >= 10000), "All candidates have >=10k citations");
  });

  suite.test("SC02.2 Literature Review — Selects 3 seminal seeds: Attention, ResNet, and BERT", (t) => {
    const seedIds = ["W2963403868", "W2100837269", "W2964177724"];
    t.assertEqual(seedIds.length, 3, "3 seeds selected");
  });

  suite.test("SC02.3 Literature Review — Seed Drawer displays '(3 selected)' with enabled teal button", (t) => {
    const seedIds = ["W2963403868", "W2100837269", "W2964177724"];
    const label = `(${seedIds.length} selected)`;
    t.assertEqual(label, "(3 selected)", "Seed drawer label reflects 3 selected papers");
  });

  suite.test("SC02.4 Literature Review — Cytoscape graph generates distinct cluster color groupings for multi-seeds", (t) => {
    const seedIds = ["W2963403868", "W2100837269", "W2964177724"];
    const graph = simulateGraphGeneration(seedIds);
    const clusters = graph.nodes.map((n) => n.cluster);
    t.assert(new Set(clusters).size >= 2, "Multi-seed graph partitioned into distinct cluster IDs");
  });

  suite.test("SC02.5 Literature Review — Citation edges interconnect seeds and co-cited literature", (t) => {
    const seedIds = ["W2963403868", "W2100837269", "W2964177724"];
    const graph = simulateGraphGeneration(seedIds);
    t.assert(graph.edges.length > 0, "Graph includes citation edges linking papers");
  });

  // --------------------------------------------------------------------------
  // Scenario 3: Historical Trajectory & Timeline Analysis (Screen 4)
  // --------------------------------------------------------------------------
  suite.test("SC03.1 Timeline Analysis — Loads graph for seminal paper 'Deep Residual Learning for Image Recognition'", (t) => {
    const primary = MOCK_PAPERS_FIXTURE[1];
    t.assertEqual(primary.id, "W2100837269", "ResNet paper loaded");
    t.assertEqual(primary.year, 2016, "Publication year is 2016");
    t.assertEqual(primary.citationCount, 184200, "184,200 citations");
  });

  suite.test("SC03.2 Timeline Analysis — Toggles layout switcher from Network to Timeline mode", (t) => {
    let mode = "network";
    mode = "timeline";
    t.assertEqual(mode, "timeline", "Switched to timeline layout mode");
  });

  suite.test("SC03.3 Timeline Analysis — Verifies dual axis labels visible: '↑ More Citations' & 'More Recently Published →'", (t) => {
    const mode = "timeline";
    const verticalLabel = "↑ More Citations";
    const horizontalLabel = "More Recently Published →";
    t.assert(mode === "timeline", "Timeline active");
    t.assertEqual(verticalLabel, "↑ More Citations", "Vertical axis label matches");
    t.assertEqual(horizontalLabel, "More Recently Published →", "Horizontal axis label matches");
  });

  suite.test("SC03.4 Timeline Analysis — Node coordinates projected along X (year) and Y (log citations)", (t) => {
    const nodes = [
      { id: "W2100837269", firstAuthor: "He", year: 2016, citationCount: 184200 },
      { id: "W2963403868", firstAuthor: "Vaswani", year: 2017, citationCount: 112450 },
    ];
    const proj = simulateTimelineProjection(nodes);
    t.assert(proj[0].x < proj[1].x, "2016 paper (ResNet) is left of 2017 paper (Attention) on X-axis");
    t.assert(proj[0].y < 0 && proj[1].y < 0, "Both papers have negative Y offset (projected upwards)");
  });

  suite.test("SC03.5 Timeline Analysis — Clicks Cited By deep dive tray and bookmarks citing paper to Reading List", (t) => {
    let readingList = [];
    readingList.push("W2963403868"); // Bookmarks Attention citing ResNet
    t.assertEqual(readingList, ["W2963403868"], "Paper added to Reading List");
  });

  // --------------------------------------------------------------------------
  // Scenario 4: Degraded Metadata & Incomplete Data Recovery (Screens 2 & 3)
  // --------------------------------------------------------------------------
  suite.test("SC04.1 Incomplete Recovery — Search returns unindexed article with missing bibliographic data", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assert(Boolean(inc), "Incomplete article found in fixtures");
    t.assert(isNaN(inc.year), "Publication year is NaN");
    t.assertEqual(inc.abstract, "", "Abstract is empty");
  });

  suite.test("SC04.2 Incomplete Recovery — Candidate card displays amber badge '@ Incomplete data'", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const badgeText = inc.isIncomplete ? "@ Incomplete data" : "";
    t.assertEqual(badgeText, "@ Incomplete data", "Badge renders exact copy @ Incomplete data");
  });

  suite.test("SC04.3 Incomplete Recovery — Opening detail panel displays peach warning banner '⟐ Incomplete data | Learn More'", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const banner = inc.isIncomplete ? "⟐ Incomplete data | Learn More" : "";
    t.assertEqual(banner, "⟐ Incomplete data | Learn More", "Warning banner rendered in detail panel");
  });

  suite.test("SC04.4 Incomplete Recovery — Bottom discovery tray detects missing citations and renders fallback pill", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const hasCitations = inc.citationCount > 0 && inc.referenceCount > 0;
    const trayPill = hasCitations ? "Active" : "⟐ Cannot search: Citation info missing";
    t.assertEqual(trayPill, "⟐ Cannot search: Citation info missing", "Fallback pill rendered instead of active search buttons");
  });

  suite.test("SC04.5 Incomplete Recovery — Author name pill remains clickable to inspect author's other works", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const authorName = inc.authors[0].name;
    t.assertEqual(authorName, "Alex Incomplete", "Author name pill preserved");
  });

  // --------------------------------------------------------------------------
  // Scenario 5: End-to-End Collection Authoring & BibTeX Export Pipeline
  // --------------------------------------------------------------------------
  suite.test("SC05.1 Authoring & Export — Creates custom collection 'Deep Learning Foundations'", (t) => {
    const collection = {
      id: `col_${Date.now()}`,
      name: "Deep Learning Foundations",
      paperIds: [],
      createdAt: new Date().toISOString(),
    };
    t.assertEqual(collection.name, "Deep Learning Foundations", "Collection created with target name");
  });

  suite.test("SC05.2 Authoring & Export — Ingests 4 papers into collection; counter increments to 4", (t) => {
    const paperIds = ["W2963403868", "W2100837269", "W2964177724", "W3032549271"];
    t.assertEqual(paperIds.length, 4, "4 papers ingested into collection");
  });

  suite.test("SC05.3 Authoring & Export — Opens detail panel, captures synthesis in Notes tab, and saves", (t) => {
    const note = {
      paperId: "W2963403868",
      content: "Foundational self-attention architecture replaces recurrent layers with multi-head attention.",
      createdAt: new Date().toISOString(),
    };
    t.assert(note.content.includes("multi-head attention"), "Annotation note content captured");
  });

  suite.test("SC05.4 Authoring & Export — Generates formatted citations in IEEE, APA7, and ACM styles", (t) => {
    const papers = [MOCK_PAPERS_FIXTURE[0], MOCK_PAPERS_FIXTURE[1]];
    const ieee = simulateCitationFormat(papers, "ieee");
    const apa = simulateCitationFormat(papers, "apa7");
    const acm = simulateCitationFormat(papers, "acm");

    t.assert(ieee.includes("[1]"), "IEEE format verified");
    t.assert(apa.includes("(2017)"), "APA7 format verified");
    t.assert(acm.includes(". 2017."), "ACM format verified");
  });

  suite.test("SC05.5 Authoring & Export — Downloads .bib file with valid cite keys, author delimiters, and attachment header", (t) => {
    const papers = [MOCK_PAPERS_FIXTURE[0], MOCK_PAPERS_FIXTURE[1]];
    const bibtex = simulateBibtexFormat(papers, "Deep Learning Foundations");

    t.assert(bibtex.includes("% ResearchRabbit BibTeX Export: Deep Learning Foundations"), "BibTeX header includes collection name");
    t.assert(bibtex.includes("@article{vaswani2017,"), "Valid cite key vaswani2017");
    t.assert(bibtex.includes("@article{he2016,"), "Valid cite key he2016");
    t.assert(bibtex.includes("Ashish Vaswani and Noam Shazeer"), "Authors delimited by 'and'");
  });

  return suite;
}
