const fs = require("fs");
const path = require("path");

const WEB_ROOT = path.resolve(__dirname, "..");
let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failCount++;
  }
}

console.log("===============================================================================");
console.log("  OVERLEAF CLONE & SCHOLARLY SUITE VERIFICATION TEST RUNNER                    ");
console.log("===============================================================================");

// 1. Verify Overleaf Component Files Exist
console.log("\n[1/5] Checking Overleaf Component Files...");
const overleafFiles = [
  "src/components/overleaf/OverleafTopBar.tsx",
  "src/components/overleaf/OverleafSidebar.tsx",
  "src/components/overleaf/OverleafCodeEditor.tsx",
  "src/components/overleaf/OverleafPdfViewer.tsx",
  "src/app/split-academic-workspace/page.tsx",
  "src/app/split/page.tsx",
];

for (const rel of overleafFiles) {
  const full = path.join(WEB_ROOT, rel);
  assert(fs.existsSync(full), `File exists: ${rel}`);
}

// 2. Verify Overleaf TopBar & Branding
console.log("\n[2/5] Checking Overleaf TopBar & UI Controls...");
const topBarSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafTopBar.tsx"), "utf-8");
assert(topBarSrc.includes("OverleafLeafGlyph"), "OverleafTopBar defines Overleaf green leaf glyph");
assert(topBarSrc.includes("#43b02a"), "Leaf glyph uses signature Overleaf green (#43b02a)");
assert(topBarSrc.includes("projectName"), "OverleafTopBar renders project title");
assert(topBarSrc.includes("Upgrade"), "OverleafTopBar renders Upgrade badge");
assert(topBarSrc.includes("Request edit access"), "OverleafTopBar renders 'Request edit access'");
assert(topBarSrc.includes("Share"), "OverleafTopBar renders green Share action button");
assert(topBarSrc.includes("History"), "OverleafTopBar renders version history modal trigger");

// 3. Verify Overleaf Sidebar (File Tree & Outline)
console.log("\n[3/5] Checking Overleaf Sidebar File Tree & Outline Hierarchy...");
const sidebarSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafSidebar.tsx"), "utf-8");
assert(sidebarSrc.includes("File tree"), "Sidebar renders 'File tree' header");
assert(sidebarSrc.includes("main.tex"), "Sidebar lists 'main.tex'");
assert(sidebarSrc.includes("references.bib"), "Sidebar lists 'references.bib'");
assert(sidebarSrc.includes("File outline"), "Sidebar renders 'File outline' section");
assert(sidebarSrc.includes("RESEARCHSATHI_OUTLINE"), "Sidebar defines ResearchSathi outline structure");
assert(sidebarSrc.includes("Introduction") && sidebarSrc.includes("Problem Statement"), "Outline contains Introduction and Problem Statement");
assert(sidebarSrc.includes("XLM-RoBERTa and Classification"), "Outline contains XLM-RoBERTa classification section");
assert(sidebarSrc.includes("System Architecture"), "Outline contains System Architecture");

// 4. Verify LaTeX Editor & Live PDF Viewer
console.log("\n[4/5] Checking LaTeX Code Editor & Dual-Column PDF Canvas...");
const editorSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafCodeEditor.tsx"), "utf-8");
assert(editorSrc.includes("DEFAULT_LATEX_CONTENT"), "Editor defines default LaTeX manuscript");
assert(editorSrc.includes("\\twocolumn[{%"), "LaTeX manuscript includes \\twocolumn format");
assert(editorSrc.includes("ResearchSathi: A Multilingual Academic Research Assistant"), "LaTeX contains ResearchSathi paper title");
assert(editorSrc.includes("XLM-RoBERTa"), "LaTeX contains XLM-RoBERTa section classification reference");
assert(editorSrc.includes("paraphrase-multilingual-MiniLM-L12-v2"), "LaTeX contains dense retriever embedding model");
assert(editorSrc.includes("Qwen2.5-1.5B-Instruct"), "LaTeX contains generative assistant model");
assert(editorSrc.includes("Code") && editorSrc.includes("Visual"), "Editor provides Code vs. Visual toggle pills");

const pdfViewerSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafPdfViewer.tsx"), "utf-8");
assert(pdfViewerSrc.includes("Recompile"), "PDF Viewer contains 'Recompile' button");
assert(pdfViewerSrc.includes("bg-[#059669]"), "Recompile button uses Overleaf emerald styling");
assert(pdfViewerSrc.includes("0 errors"), "PDF Viewer renders compilation status badge");
assert(pdfViewerSrc.includes("ZoomOut") && pdfViewerSrc.includes("ZoomIn"), "PDF Viewer renders zoom controls");
assert(pdfViewerSrc.includes("grid grid-cols-2"), "Rendered paper uses dual-column IEEE format");
assert(pdfViewerSrc.includes("I. INTRODUCTION"), "Paper renders Section I. INTRODUCTION");
assert(pdfViewerSrc.includes("B. Problem Statement"), "Paper renders Section B. Problem Statement");
assert(pdfViewerSrc.includes("C. Research Contributions"), "Paper renders Section C. Research Contributions");
assert(pdfViewerSrc.includes("[YOUR CONTRIBUTION HERE"), "Paper renders yellow contribution highlight box");

// 5. Verify Additional Scholarly Pages
console.log("\n[5/5] Checking Scholarly Suite Pages (/projects, /corpus, /benchmarks, /prisma, /sessions)...");
const suitePages = [
  { path: "src/app/projects/page.tsx", route: "/projects", title: "Your Research Workspaces" },
  { path: "src/app/corpus-search/page.tsx", route: "/corpus-search", title: "Academic Corpus & Document Search" },
  { path: "src/app/cross-lingual-model-evaluation/page.tsx", route: "/cross-lingual-model-evaluation", title: "Cross-Lingual Model Evaluation" },
  { path: "src/app/extracted-prisma-tasks/page.tsx", route: "/extracted-prisma-tasks", title: "PRISMA Task Checklist" },
  { path: "src/app/session-history/page.tsx", route: "/session-history", title: "Research Discussions & Session History" },
];

for (const { path: rel, route, title } of suitePages) {
  const full = path.join(WEB_ROOT, rel);
  assert(fs.existsSync(full), `Route page exists: ${route}`);
  const src = fs.readFileSync(full, "utf-8");
  assert(src.includes(title), `Route ${route} renders page title '${title}'`);
}

// Check Unified Navigation in Navbar
const navbarSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/layout/Navbar.tsx"), "utf-8");
assert(navbarSrc.includes("/split-academic-workspace"), "Navbar links to /split-academic-workspace");
assert(navbarSrc.includes("/projects"), "Navbar links to /projects");
assert(navbarSrc.includes("/corpus-search"), "Navbar links to /corpus-search");
assert(navbarSrc.includes("/cross-lingual-model-evaluation"), "Navbar links to /cross-lingual-model-evaluation");
assert(navbarSrc.includes("/extracted-prisma-tasks"), "Navbar links to /extracted-prisma-tasks");

console.log("\n===============================================================================");
console.log(`  OVERLEAF & SCHOLARLY SUITE TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log("===============================================================================");

if (failCount > 0) {
  process.exit(1);
} else {
  console.log(">>> ALL OVERLEAF & SCHOLARLY SUITE TESTS PASSED (100% SUCCESS) <<<");
  process.exit(0);
}

