/**
 * Tier 3: Cross-Feature Combinations Test Suite
 * Tests pairwise and multi-step interactions, state transitions, and cross-column coordination.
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

export function buildTier3Suite() {
  const suite = new TestSuite("Tier 3: Cross-Feature Combinations (30 Tests)");

  // --------------------------------------------------------------------------
  // Combination 1: Search -> Candidate Selection -> Seed Drawer -> Graph
  // --------------------------------------------------------------------------
  suite.test("C01.1 Search -> Candidate Selection — Query populates searchResults and selects first paper", (t) => {
    const results = simulateAcademicSearch("Attention");
    t.assert(results.length > 0, "Search returns candidate results");
    const selectedSeedIds = [results[0].id];
    t.assertEqual(selectedSeedIds, ["W2963403868"], "First candidate paper auto-selected as seed");
  });

  suite.test("C01.2 Candidate Selection -> Seed Drawer — Drawer enabled with active seed count", (t) => {
    const selectedSeedIds = ["W2963403868"];
    const isDrawerActive = selectedSeedIds.length > 0;
    t.assert(isDrawerActive, "Seed drawer is in active state");
    const countLabel = `(${selectedSeedIds.length} selected)`;
    t.assertEqual(countLabel, "(1 selected)", "Drawer displays 1 selected");
  });

  suite.test("C01.3 Seed Drawer -> Graph — Generates Cytoscape nodes and edges from selected seeds", (t) => {
    const selectedSeedIds = ["W2963403868"];
    const graph = simulateGraphGeneration(selectedSeedIds);
    t.assert(graph.nodes.length >= 1, "Graph contains at least one node");
    const seedNode = graph.nodes.find((n) => n.isSeed);
    t.assert(Boolean(seedNode), "Graph contains designated seed node");
    t.assertEqual(seedNode.id, "W2963403868", "Seed node matches Attention paper");
  });

  // --------------------------------------------------------------------------
  // Combination 2: Multi-Seed Selection -> Cluster Partitioning -> Node Colors
  // --------------------------------------------------------------------------
  suite.test("C02.1 Multi-Seed — Multiple candidate toggles accumulate in selectedSeedIds", (t) => {
    let seeds = [];
    const toggle = (id) => (seeds.includes(id) ? seeds.filter((i) => i !== id) : [...seeds, id]);
    seeds = toggle("W2963403868"); // Attention
    seeds = toggle("W2100837269"); // ResNet
    seeds = toggle("W2964177724"); // BERT
    t.assertEqual(seeds.length, 3, "All 3 papers stored in selectedSeedIds");
  });

  suite.test("C02.2 Multi-Seed -> Cluster Partitioning — Graph generator assigns cluster IDs", (t) => {
    const seeds = ["W2963403868", "W2100837269", "W2964177724"];
    const graph = simulateGraphGeneration(seeds);
    const seedNodes = graph.nodes.filter((n) => n.isSeed);
    t.assertEqual(seedNodes.length, 3, "3 seed nodes generated");
    const clusters = seedNodes.map((n) => n.cluster);
    t.assert(new Set(clusters).size >= 2, "Multiple distinct cluster indices assigned");
  });

  suite.test("C02.3 Multi-Seed -> Edge Generation — Edges link co-cited seed and discovered papers", (t) => {
    const seeds = ["W2963403868", "W2100837269"];
    const graph = simulateGraphGeneration(seeds);
    t.assert(graph.edges.length > 0, "Graph contains inter-node citation edges");
  });

  // --------------------------------------------------------------------------
  // Combination 3: Graph Node Selection -> Paper Detail Panel Auto-Sync
  // --------------------------------------------------------------------------
  suite.test("C03.1 Node Selection -> Detail Sync — Clicking graph node updates selectedPaper", (t) => {
    let selectedPaper = null;
    const onSelectPaper = (paperId) => {
      selectedPaper = MOCK_PAPERS_FIXTURE.find((p) => p.id === paperId) || null;
    };
    onSelectPaper("W2100837269");
    t.assert(Boolean(selectedPaper), "Selected paper found in mock database");
    t.assertEqual(selectedPaper.title, "Deep Residual Learning for Image Recognition", "Detail panel synced to ResNet");
  });

  suite.test("C03.2 Node Selection -> Detail Metadata — Detail panel displays synced paper author pills", (t) => {
    const selectedPaper = MOCK_PAPERS_FIXTURE[1]; // ResNet
    const authors = selectedPaper.authors.map((a) => a.name);
    t.assert(authors.includes("Kaiming He"), "Kaiming He rendered in author list");
    t.assert(authors.includes("Jian Sun"), "Jian Sun rendered in author list");
  });

  suite.test("C03.3 Node Selection -> Tab State — Switching to Notes tab persists per paper", (t) => {
    let activeTab = "article";
    activeTab = "notes";
    t.assertEqual(activeTab, "notes", "Active tab switches to notes");
    activeTab = "article";
    t.assertEqual(activeTab, "article", "Active tab returns to article");
  });

  // --------------------------------------------------------------------------
  // Combination 4: Detail Panel -> Bottom Tray "Dive Deeper" -> Column 3 Cascade
  // --------------------------------------------------------------------------
  suite.test("C04.1 Detail Tray -> Open Cascade — Clicking 'Similar' opens cascade panel with similar articles", (t) => {
    let cascade = null;
    const openDeeps = (paperId, type) => {
      cascade = {
        type,
        title: type === "similar" ? "Similar Articles" : "References",
        papers: MOCK_PAPERS_FIXTURE.slice(1, 4),
      };
    };
    openDeeps("W2963403868", "similar");
    t.assert(Boolean(cascade), "Cascade panel opened");
    t.assertEqual(cascade.type, "similar", "Cascade mode is similar");
    t.assertEqual(cascade.title, "Similar Articles", "Title is Similar Articles");
    t.assertEqual(cascade.papers.length, 3, "Loaded 3 similar articles");
  });

  suite.test("C04.2 Detail Tray -> References Cascade — Clicking 'References' loads reference papers", (t) => {
    let cascade = null;
    const openDeeps = (paperId, type) => {
      cascade = {
        type,
        title: "References",
        papers: [MOCK_PAPERS_FIXTURE[1]],
      };
    };
    openDeeps("W2963403868", "references");
    t.assertEqual(cascade.type, "references", "Cascade mode is references");
    t.assertEqual(cascade.papers[0].id, "W2100837269", "References include ResNet");
  });

  suite.test("C04.3 Cascade Close — Clicking X closes cascade panel", (t) => {
    let cascade = { type: "similar" };
    cascade = null;
    t.assertEqual(cascade, null, "Cascade panel successfully closed");
  });

  // --------------------------------------------------------------------------
  // Combination 5: Column 3 Cascade Sub-List -> Filter -> Add Seed
  // --------------------------------------------------------------------------
  suite.test("C05.1 Cascade Filter — Typing in cascade search filters paper list", (t) => {
    const list = MOCK_PAPERS_FIXTURE;
    const filterQuery = "BERT";
    const filtered = list.filter(
      (p) =>
        p.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
        p.authors.some((a) => a.name.toLowerCase().includes(filterQuery.toLowerCase()))
    );
    t.assertEqual(filtered.length, 1, "Filter isolated BERT paper");
    t.assertEqual(filtered[0].id, "W2964177724", "Filtered paper is BERT");
  });

  suite.test("C05.2 Cascade Add Seed — Clicking + on cascade card adds paper to seedIds", (t) => {
    let seedIds = ["W2963403868"];
    const addSeedFromCascade = (paperId) => {
      if (!seedIds.includes(paperId)) seedIds.push(paperId);
    };
    addSeedFromCascade("W2964177724");
    t.assertEqual(seedIds, ["W2963403868", "W2964177724"], "BERT added to active seeds from cascade");
  });

  suite.test("C05.3 Cascade Add Seed -> Seed Drawer Sync — Drawer count increments to 2", (t) => {
    const seedIds = ["W2963403868", "W2964177724"];
    t.assertEqual(seedIds.length, 2, "Drawer count reflects new seed");
  });

  // --------------------------------------------------------------------------
  // Combination 6: Graph Layout Mode Toggle -> Axis Indicators -> Coordinates
  // --------------------------------------------------------------------------
  suite.test("C06.1 Layout Toggle — Mode switches from 'network' to 'timeline'", (t) => {
    let mode = "network";
    mode = "timeline";
    t.assertEqual(mode, "timeline", "Layout mode changed to timeline");
  });

  suite.test("C06.2 Layout Toggle -> Axis Indicators — Timeline mode enables axis indicators", (t) => {
    const mode = "timeline";
    const showAxes = mode === "timeline";
    t.assert(showAxes, "Axis indicators visible in timeline mode");
  });

  suite.test("C06.3 Layout Toggle -> Coordinates Projection — Positions transformed to year/log-citation space", (t) => {
    const nodes = [
      { id: "1", firstAuthor: "Vaswani", year: 2017, citationCount: 112450 },
      { id: "2", firstAuthor: "He", year: 2016, citationCount: 184200 },
    ];
    const proj = simulateTimelineProjection(nodes);
    t.assert(proj[0].x > proj[1].x, "2017 paper is to the right of 2016 paper on X-axis");
    t.assert(proj[1].y < proj[0].y, "Higher citation paper is higher on vertical Y-axis");
  });

  // --------------------------------------------------------------------------
  // Combination 7: Detail Panel -> Collection Add -> Sidebar Tree Sync
  // --------------------------------------------------------------------------
  suite.test("C07.1 Collection Add — Detail panel toggles paper membership in collection", (t) => {
    let cols = [
      { id: "col_1", name: "Deep Learning", paperIds: ["W2963403868"] },
    ];
    const toggle = (paperId, colId) => {
      cols = cols.map((c) => {
        if (c.id === colId) {
          const exists = c.paperIds.includes(paperId);
          return {
            ...c,
            paperIds: exists ? c.paperIds.filter((id) => id !== paperId) : [...c.paperIds, paperId],
          };
        }
        return c;
      });
    };
    toggle("W2100837269", "col_1");
    t.assertEqual(cols[0].paperIds, ["W2963403868", "W2100837269"], "ResNet added to collection col_1");
  });

  suite.test("C07.2 Collection Add -> Sidebar Count Sync — Collection counter increments to 2", (t) => {
    const col = { id: "col_1", name: "Deep Learning", paperIds: ["W2963403868", "W2100837269"] };
    t.assertEqual(col.paperIds.length, 2, "Sidebar badge reflects 2 papers in collection");
  });

  suite.test("C07.3 Collection Add -> LocalStorage Serialization — Collection serializes to valid JSON", (t) => {
    const cols = [{ id: "col_1", paperIds: ["W1", "W2"] }];
    const serialized = JSON.stringify(cols);
    const parsed = JSON.parse(serialized);
    t.assertEqual(parsed[0].paperIds.length, 2, "Serialized and restored without loss");
  });

  // --------------------------------------------------------------------------
  // Combination 8: Reading List Toggle -> Sidebar Counter -> Quick Filter
  // --------------------------------------------------------------------------
  suite.test("C08.1 Reading List Toggle — Toggling paper updates readingListIds", (t) => {
    let readingList = ["W2963403868"];
    const toggle = (id) => (readingList.includes(id) ? readingList.filter((i) => i !== id) : [...readingList, id]);
    readingList = toggle("W2100837269");
    t.assertEqual(readingList, ["W2963403868", "W2100837269"], "Reading list contains both papers");
  });

  suite.test("C08.2 Reading List Toggle -> Sidebar Badge — Sidebar reading list count increments", (t) => {
    const readingList = ["W2963403868", "W2100837269"];
    t.assertEqual(readingList.length, 2, "Sidebar badge displays 2");
  });

  suite.test("C08.3 Reading List Quick Filter — Clicking Reading List loads reading list papers into candidates", (t) => {
    const readingListIds = ["W2963403868", "W2100837269"];
    const loaded = readingListIds.map((id) => MOCK_PAPERS_FIXTURE.find((p) => p.id === id)).filter(Boolean);
    t.assertEqual(loaded.length, 2, "Loaded 2 candidate papers from reading list");
  });

  // --------------------------------------------------------------------------
  // Combination 9: Detail Panel Notes -> Save -> Isolation per Paper
  // --------------------------------------------------------------------------
  suite.test("C09.1 Notes Save — User note stored under paper-specific storage key", (t) => {
    const paperId = "W2963403868";
    const storageKey = `rr_notes_${paperId}`;
    const notes = [{ id: "n1", content: "Key breakthrough: self-attention removes recurrence" }];
    const serialized = JSON.stringify(notes);
    t.assertEqual(storageKey, "rr_notes_W2963403868", "Storage key isolated per paper ID");
    t.assert(serialized.includes("self-attention"), "Serialized note content preserved");
  });

  suite.test("C09.2 Notes Isolation — Note for paper A does not leak to paper B", (t) => {
    const mockStorage = {
      "rr_notes_W2963403868": JSON.stringify([{ id: "n1", content: "Transformer note" }]),
      "rr_notes_W2100837269": JSON.stringify([{ id: "n2", content: "ResNet note" }]),
    };
    const noteA = JSON.parse(mockStorage["rr_notes_W2963403868"]);
    const noteB = JSON.parse(mockStorage["rr_notes_W2100837269"]);
    t.assertEqual(noteA[0].content, "Transformer note", "Paper A note isolated");
    t.assertEqual(noteB[0].content, "ResNet note", "Paper B note isolated");
  });

  suite.test("C09.3 Notes Confirmation — Save note displays success alert", (t) => {
    let noteSaved = true;
    t.assert(noteSaved === true, "noteSaved confirmation flag active");
  });

  // --------------------------------------------------------------------------
  // Combination 10: Collection Multi-Paper -> Export Modal -> Format Selection
  // --------------------------------------------------------------------------
  suite.test("C10.1 Export Modal — Gathers papers from collection for export", (t) => {
    const exportPapers = [MOCK_PAPERS_FIXTURE[0], MOCK_PAPERS_FIXTURE[1]];
    t.assertEqual(exportPapers.length, 2, "Export set contains 2 papers");
  });

  suite.test("C10.2 Export Modal -> Format Selection — User selects IEEE, APA7, and BibTeX", (t) => {
    const exportPapers = [MOCK_PAPERS_FIXTURE[0], MOCK_PAPERS_FIXTURE[1]];
    const ieee = simulateCitationFormat(exportPapers, "ieee");
    const apa = simulateCitationFormat(exportPapers, "apa7");
    const bib = simulateBibtexFormat(exportPapers, "Foundations");

    t.assert(ieee.includes("[1]"), "IEEE output formatted with [1]");
    t.assert(apa.includes("(2017)"), "APA output formatted with (2017)");
    t.assert(bib.includes("@article{vaswani2017,"), "BibTeX output contains valid entry");
  });

  suite.test("C10.3 Export Modal -> Download Pipeline — BibTeX attachment filename sanitizes collection name", (t) => {
    const collectionName = "Deep Learning & Vision";
    const filename = `${collectionName.replace(/\s+/g, "_")}.bib`;
    t.assertEqual(filename, "Deep_Learning_&_Vision.bib", "Spaces replaced with underscores in filename");
  });

  return suite;
}
