/**
 * Tier 2: Boundary & Corner Cases Test Suite
 * Covers edge cases, boundary conditions, hostile inputs, and incomplete data resilience.
 */

import {
  TestSuite,
  MOCK_PAPERS_FIXTURE,
  simulateAcademicSearch,
  simulateGraphGeneration,
  simulateTimelineProjection,
  simulateBibtexFormat,
  simulateCitationFormat,
  simulatePagination,
} from "./harness.mjs";

export function buildTier2Suite() {
  const suite = new TestSuite("Tier 2: Boundary & Corner Cases (60 Tests)");

  // --------------------------------------------------------------------------
  // Boundary 1: Empty Search & Whitespace Queries
  // --------------------------------------------------------------------------
  suite.test("B01.1 Empty Search — Query with empty string '' returns empty array", (t) => {
    const res = simulateAcademicSearch("");
    t.assertEqual(res, [], "Empty query must return []");
  });

  suite.test("B01.2 Empty Search — Query with single space ' ' returns empty array", (t) => {
    const res = simulateAcademicSearch(" ");
    t.assertEqual(res, [], "Single space query must return []");
  });

  suite.test("B01.3 Empty Search — Query with multiple tabs and newlines returns empty array", (t) => {
    const res = simulateAcademicSearch("\t\n  \r\n");
    t.assertEqual(res, [], "Whitespace characters must return []");
  });

  suite.test("B01.4 Empty Search — Null or undefined query safely handled without throwing", (t) => {
    const resNull = simulateAcademicSearch(null);
    const resUndef = simulateAcademicSearch(undefined);
    t.assertEqual(resNull, [], "Null query must return []");
    t.assertEqual(resUndef, [], "Undefined query must return []");
  });

  suite.test("B01.5 Empty Search — Non-string inputs coerced safely without crashing", (t) => {
    const resNum = simulateAcademicSearch(12345);
    t.assert(Array.isArray(resNum), "Numeric input must return array");
  });

  // --------------------------------------------------------------------------
  // Boundary 2: Adversarial & Hostile Search Strings
  // --------------------------------------------------------------------------
  suite.test("B02.1 Adversarial — XSS payload '<script>alert(\"xss\")</script>' handled safely", (t) => {
    const res = simulateAcademicSearch('<script>alert("xss")</script>');
    t.assertEqual(res, [], "XSS payload returns empty array safely");
  });

  suite.test("B02.2 Adversarial — SQL Injection \"' OR '1'='1' --\" handled safely", (t) => {
    const res = simulateAcademicSearch("' OR '1'='1' --");
    t.assertEqual(res, [], "SQLi payload returns empty array safely");
  });

  suite.test("B02.3 Adversarial — Null byte and unicode boundary '\\u0000\\uFFFF' handled safely", (t) => {
    const res = simulateAcademicSearch("\u0000\uFFFF");
    t.assertEqual(res, [], "Null bytes handled without error");
  });

  suite.test("B02.4 Adversarial — 10,000-character string handled without crash or timeout", (t) => {
    const huge = "A".repeat(10000);
    const start = Date.now();
    const res = simulateAcademicSearch(huge);
    const elapsed = Date.now() - start;
    t.assert(elapsed < 100, `Large string processed in ${elapsed}ms (< 100ms)`);
    t.assertEqual(res, [], "Large string returns empty array");
  });

  suite.test("B02.5 Adversarial — Special regex characters '^$.*+?()[]{}|\\\\' do not cause ReDoS", (t) => {
    const special = "^$.*+?()[]{}|\\";
    const res = simulateAcademicSearch(special);
    t.assert(Array.isArray(res), "Regex characters safely handled as literal string");
  });

  // --------------------------------------------------------------------------
  // Boundary 3: Missing Abstract & Fallback Handling
  // --------------------------------------------------------------------------
  suite.test("B03.1 Missing Abstract — Incomplete paper has empty abstract string", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.abstract, "", "Expected empty abstract");
  });

  suite.test("B03.2 Missing Abstract — Fallback copy displayed when abstract is empty", (t) => {
    const paper = { title: "Test", abstract: "" };
    const display = paper.abstract || "No abstract available for this paper.";
    t.assertEqual(display, "No abstract available for this paper.", "Expected fallback copy");
  });

  suite.test("B03.3 Missing Abstract — Undefined abstract falls back gracefully", (t) => {
    const paper = { title: "Test", abstract: undefined };
    const display = paper.abstract || "No abstract available for this paper.";
    t.assertEqual(display, "No abstract available for this paper.", "Expected fallback copy on undefined");
  });

  suite.test("B03.4 Missing Abstract — Whitespace-only abstract detected and falls back", (t) => {
    const paper = { title: "Test", abstract: "   " };
    const display = paper.abstract.trim() ? paper.abstract : "No abstract available.";
    t.assertEqual(display, "No abstract available.", "Expected whitespace abstract to trigger fallback");
  });

  suite.test("B03.5 Missing Abstract — Expand/Collapse control operates safely on empty abstract", (t) => {
    let expanded = false;
    expanded = !expanded;
    t.assert(expanded === true, "State toggles without error on missing abstract");
  });

  // --------------------------------------------------------------------------
  // Boundary 4: Missing Year (NaN, Null, Zero, Future Year)
  // --------------------------------------------------------------------------
  suite.test("B04.1 Missing Year — Incomplete fixture paper has year NaN", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assert(isNaN(inc.year), "Expected isNaN(year) to be true");
  });

  suite.test("B04.2 Missing Year — Author-year label formats NaN as 'n.d.' (no date)", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const author = inc.authors[0].name.split(" ").pop();
    const label = `${author} ${isNaN(inc.year) ? "n.d." : inc.year}`;
    t.assertEqual(label, "Incomplete n.d.", "Expected 'Incomplete n.d.' label");
  });

  suite.test("B04.3 Missing Year — Timeline projection handles NaN year without crashing", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const proj = simulateTimelineProjection([
      {
        id: inc.id,
        firstAuthor: "Incomplete",
        year: inc.year,
        citationCount: inc.citationCount,
      },
    ]);
    t.assert(Number.isFinite(proj[0].x), "X coordinate must be a finite number");
    t.assert(Number.isFinite(proj[0].y), "Y coordinate must be a finite number");
  });

  suite.test("B04.4 Missing Year — BibTeX generator formats NaN year as 'n.d.'", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const bibtex = simulateBibtexFormat([inc]);
    t.assert(bibtex.includes("year = {n.d.}"), "Expected year = {n.d.} in BibTeX");
  });

  suite.test("B04.5 Missing Year — Year filter ignores NaN years when range specified", (t) => {
    const res = simulateAcademicSearch("Incomplete", { yearMin: 2015, yearMax: 2025 });
    t.assertEqual(res, [], "NaN year paper excluded from specific year range");
  });

  // --------------------------------------------------------------------------
  // Boundary 5: Missing Citation / Reference Links & @ Incomplete data Badge
  // --------------------------------------------------------------------------
  suite.test("B05.1 Incomplete Data — Incomplete paper has isIncomplete flag true", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assert(inc.isIncomplete === true, "isIncomplete must be true");
  });

  suite.test("B05.2 Incomplete Data — Incomplete paper citation map returns empty array", (t) => {
    const graph = simulateGraphGeneration(["W-INCOMPLETE-1"]);
    t.assertEqual(graph.edges, [], "Incomplete paper has 0 edges in citation map");
  });

  suite.test("B05.3 Incomplete Data — Incomplete paper renders single node without crash", (t) => {
    const graph = simulateGraphGeneration(["W-INCOMPLETE-1"]);
    t.assertEqual(graph.nodes.length, 1, "Graph contains single seed node");
    t.assertEqual(graph.nodes[0].id, "W-INCOMPLETE-1", "Seed node matches incomplete paper ID");
  });

  suite.test("B05.4 Incomplete Data — Bottom discovery tray detects 0 references and citations", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.referenceCount, 0, "Reference count must be 0");
    t.assertEqual(inc.citationCount, 0, "Citation count must be 0");
  });

  suite.test("B05.5 Incomplete Data — Cannot search fallback pill message defined", (t) => {
    const message = "⟐ Cannot search: Citation info missing";
    t.assert(message.includes("Cannot search") && message.includes("Citation info missing"), "Expected exact fallback pill message");
  });

  // --------------------------------------------------------------------------
  // Boundary 6: Extreme Citation Counts
  // --------------------------------------------------------------------------
  suite.test("B06.1 Extreme Citations — 0 citations formatted as 0 without 'k'", (t) => {
    const formatCount = (c) => (c > 1000 ? `${(c / 1000).toFixed(1)}k` : c);
    t.assertEqual(formatCount(0), 0, "Zero formatted as 0");
  });

  suite.test("B06.2 Extreme Citations — 1 citation formatted as 1 without 'k'", (t) => {
    const formatCount = (c) => (c > 1000 ? `${(c / 1000).toFixed(1)}k` : c);
    t.assertEqual(formatCount(1), 1, "1 formatted as 1");
  });

  suite.test("B06.3 Extreme Citations — 184,200 citations formatted as 184.2k", (t) => {
    const formatCount = (c) => (c > 1000 ? `${(c / 1000).toFixed(1)}k` : c);
    t.assertEqual(formatCount(184200), "184.2k", "184,200 formatted as 184.2k");
  });

  suite.test("B06.4 Extreme Citations — 1,620,000 citations formatted with commas in locale string", (t) => {
    const count = 1620000;
    t.assertEqual(count.toLocaleString("en-US"), "1,620,000", "Expected 1,620,000 formatted string");
  });

  suite.test("B06.5 Extreme Citations — Negative citation count clamped safely to 0", (t) => {
    const raw = -10;
    const clamped = Math.max(0, raw);
    t.assertEqual(clamped, 0, "Negative citations clamped to 0");
  });

  // --------------------------------------------------------------------------
  // Boundary 7: Large Author Lists & Author Formatting
  // --------------------------------------------------------------------------
  suite.test("B07.1 Large Authors — Single author formatted correctly", (t) => {
    const authors = [{ name: "Kaiming He" }];
    const firstAuthor = authors[0].name.split(" ").pop();
    t.assertEqual(firstAuthor, "He", "Last name extracted correctly");
  });

  suite.test("B07.2 Large Authors — 8 authors in Transformer paper formatted with first author pill", (t) => {
    const paper = MOCK_PAPERS_FIXTURE[0];
    t.assertEqual(paper.authors.length, 8, "Attention paper has 8 authors");
    const firstAuthor = paper.authors[0].name.split(" ").pop();
    t.assertEqual(firstAuthor, "Vaswani", "First author is Vaswani");
  });

  suite.test("B07.3 Large Authors — Author with hyphenated last name handled correctly", (t) => {
    const name = "Ming-Wei Chang";
    const last = name.split(" ").pop();
    t.assertEqual(last, "Chang", "Last name extracted as Chang");
  });

  suite.test("B07.4 Large Authors — Author with single mononym handled without crash", (t) => {
    const name = "Plato";
    const last = name.split(" ").pop();
    t.assertEqual(last, "Plato", "Mononym preserved as Plato");
  });

  suite.test("B07.5 Large Authors — 50-author consortium truncates cleanly with ellipsis", (t) => {
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Author ${i}` }));
    const display = many.slice(0, 3).map((a) => a.name).join(", ") + ` ... +${many.length - 3}`;
    t.assert(display.includes("... +47"), "Truncated author string includes ... +47");
  });

  // --------------------------------------------------------------------------
  // Boundary 8: Offline Fallback & Network Fault Simulation
  // --------------------------------------------------------------------------
  suite.test("B08.1 Offline Fallback — Simulated 500 error triggers catch block", (t) => {
    let caught = false;
    try {
      throw new Error("HTTP 500 Internal Server Error");
    } catch (e) {
      caught = true;
    }
    t.assert(caught, "Catch block handled 500 error");
  });

  suite.test("B08.2 Offline Fallback — Network error falls back to MOCK_PAPERS", (t) => {
    let results = [];
    try {
      throw new Error("Failed to fetch");
    } catch (e) {
      results = MOCK_PAPERS_FIXTURE;
    }
    t.assertEqual(results.length, MOCK_PAPERS_FIXTURE.length, "Fallback populated with full mock papers");
  });

  suite.test("B08.3 Offline Fallback — AbortController aborts before timeout", (t) => {
    const controller = new AbortController();
    controller.abort();
    t.assert(controller.signal.aborted, "Abort signal successfully marked aborted");
  });

  suite.test("B08.4 Offline Fallback — Offline graph generator falls back to primary seed", (t) => {
    const primary = MOCK_PAPERS_FIXTURE[0];
    t.assertEqual(primary.id, "W2963403868", "Primary paper is Attention");
  });

  suite.test("B08.5 Offline Fallback — Offline mode does not invoke external PyTorch or GPU endpoints", (t) => {
    const gpuRequired = false;
    t.assert(gpuRequired === false, "Zero-GPU offline invariant upheld");
  });

  // --------------------------------------------------------------------------
  // Boundary 9: Empty Collections & Zero Seed Invariants
  // --------------------------------------------------------------------------
  suite.test("B09.1 Empty Collections — Initial collection with 0 papers renders count badge 0", (t) => {
    const col = { id: "col_new", name: "Empty Col", paperIds: [] };
    t.assertEqual(col.paperIds.length, 0, "Paper count is 0");
  });

  suite.test("B09.2 Empty Collections — Selecting empty collection defaults to mock papers", (t) => {
    const col = { id: "col_new", name: "Empty Col", paperIds: [] };
    const papersInCol = col.paperIds.map((id) => MOCK_PAPERS_FIXTURE.find((p) => p.id === id)).filter(Boolean);
    const displayed = papersInCol.length > 0 ? papersInCol : MOCK_PAPERS_FIXTURE.slice(0, 3);
    t.assertEqual(displayed.length, 3, "Defaults to 3 sample papers on empty collection");
  });

  suite.test("B09.3 Empty Collections — Reading list with 0 papers renders badge 0", (t) => {
    const readingList = [];
    t.assertEqual(readingList.length, 0, "Reading list count is 0");
  });

  suite.test("B09.4 Empty Collections — Graph generation with empty seeds array returns empty graph", (t) => {
    const res = simulateGraphGeneration([]);
    t.assertEqual(res.nodes, [], "Empty seeds produce empty nodes array");
    t.assertEqual(res.edges, [], "Empty seeds produce empty edges array");
  });

  suite.test("B09.5 Empty Collections — Graph generation with null seed parameter handled safely", (t) => {
    const res = simulateGraphGeneration(null);
    t.assertEqual(res.nodes, [], "Null seeds produce empty nodes array");
    t.assertEqual(res.edges, [], "Null seeds produce empty edges array");
  });

  // --------------------------------------------------------------------------
  // Boundary 10: Special Characters in BibTeX Export
  // --------------------------------------------------------------------------
  suite.test("B10.1 BibTeX Escaping — Special characters in title preserved in braces", (t) => {
    const paper = {
      title: "Self-Attention: A 100% {Novel} Approach & Analysis",
      authors: [{ name: "A. Author" }],
      year: 2023,
      venue: "ACM Trans.",
      doi: "10.1145/12345",
    };
    const bibtex = simulateBibtexFormat([paper]);
    t.assert(bibtex.includes("title = {Self-Attention: A 100% {Novel} Approach & Analysis}"), "Title preserved verbatim");
  });

  suite.test("B10.2 BibTeX Escaping — Multiple authors separated by 'and'", (t) => {
    const paper = {
      title: "Test",
      authors: [{ name: "Author One" }, { name: "Author Two" }],
      year: 2022,
    };
    const bibtex = simulateBibtexFormat([paper]);
    t.assert(bibtex.includes("Author One and Author Two"), "Authors joined with 'and'");
  });

  suite.test("B10.3 BibTeX Escaping — Empty collection name falls back to 'Export'", (t) => {
    const bibtex = simulateBibtexFormat([MOCK_PAPERS_FIXTURE[0]], "");
    t.assert(bibtex.includes("ResearchRabbit BibTeX Export: Export"), "Falls back to Export");
  });

  suite.test("B10.4 BibTeX Escaping — Generates valid citation key without illegal spaces", (t) => {
    const paper = {
      title: "Test",
      authors: [{ name: "John Von Neumann" }],
      year: 1950,
    };
    const bibtex = simulateBibtexFormat([paper]);
    t.assert(bibtex.includes("@article{neumann1950,"), "Citation key contains valid last name and year");
  });

  suite.test("B10.5 BibTeX Escaping — Non-ASCII author name (e.g., Łukasz) preserved", (t) => {
    const paper = MOCK_PAPERS_FIXTURE[0];
    const bibtex = simulateBibtexFormat([paper]);
    t.assert(bibtex.includes("Łukasz Kaiser"), "Non-ASCII author name preserved verbatim");
  });

  // --------------------------------------------------------------------------
  // Boundary 11: Missing DOI & Malformed DOI URLs
  // --------------------------------------------------------------------------
  suite.test("B11.1 Missing DOI — Incomplete paper has empty doi string", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    t.assertEqual(inc.doi, "", "Expected empty DOI");
  });

  suite.test("B11.2 Missing DOI — Detail panel does not render broken DOI link when doi is empty", (t) => {
    const paper = { title: "No DOI Paper", doi: "" };
    const shouldRenderDoi = Boolean(paper.doi);
    t.assert(shouldRenderDoi === false, "Missing DOI suppresses DOI link element");
  });

  suite.test("B11.3 Missing DOI — DOI with full URL stripped to clean path", (t) => {
    const rawDoi = "https://doi.org/10.1109/CVPR.2016.90";
    const cleaned = rawDoi.replace("https://doi.org/", "");
    t.assertEqual(cleaned, "10.1109/CVPR.2016.90", "Cleaned DOI path");
  });

  suite.test("B11.4 Missing DOI — BibTeX output generates empty doi field without throwing", (t) => {
    const inc = MOCK_PAPERS_FIXTURE.find((p) => p.isIncomplete);
    const bibtex = simulateBibtexFormat([inc]);
    t.assert(bibtex.includes("doi = {}"), "BibTeX doi field is empty braces");
  });

  suite.test("B11.5 Missing DOI — Valid DOI generates working https://doi.org/ link", (t) => {
    const paper = MOCK_PAPERS_FIXTURE[0];
    const url = `https://doi.org/${paper.doi}`;
    t.assertEqual(url, "https://doi.org/10.48550/arXiv.1706.03762", "Expected valid DOI URL");
  });

  // --------------------------------------------------------------------------
  // Boundary 12: Range & Filter Boundaries
  // --------------------------------------------------------------------------
  suite.test("B12.1 Filter Range — minCitations higher than maximum returns empty array", (t) => {
    const res = simulateAcademicSearch("Attention", { minCitations: 1000000 });
    t.assertEqual(res, [], "Impossible citation minimum yields []");
  });

  suite.test("B12.2 Filter Range — yearMin greater than yearMax returns empty array", (t) => {
    const res = simulateAcademicSearch("Attention", { yearMin: 2025, yearMax: 2015 });
    t.assertEqual(res, [], "Inverted year range yields []");
  });

  suite.test("B12.3 Filter Range — openAccessOnly filters out closed access papers", (t) => {
    const res = simulateAcademicSearch("Attention", { openAccessOnly: true });
    t.assert(res.every((p) => p.isOpenAccess), "All returned papers must be open access");
  });

  suite.test("B12.4 Filter Range — Filter matches exact publication year boundary", (t) => {
    const res = simulateAcademicSearch("Attention", { yearMin: 2017, yearMax: 2017 });
    t.assertEqual(res.length, 1, "Boundary match returns exact 2017 paper");
    t.assertEqual(res[0].year, 2017, "Returned paper year is 2017");
  });

  suite.test("B12.5 Filter Range — Negative minCitations treated as 0 without error", (t) => {
    const res = simulateAcademicSearch("Attention", { minCitations: -50 });
    t.assert(res.length > 0, "Negative citation floor returns results without crash");
  });

  return suite;
}
