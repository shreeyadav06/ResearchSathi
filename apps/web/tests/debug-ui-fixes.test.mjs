import fs from "fs";
import path from "path";
import assert from "assert";
import { fileURLToPath } from "url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;

function check(cond, msg) {
  if (cond) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  FAIL: ${msg}`);
    failed++;
  }
}

console.log("Running TDD checks for debug-UI fixes...");

// 1. ChatbotDrawer uses shared FormattedMarkdown instead of raw {m.text}
const formattedPath = path.join(WEB_ROOT, "src/components/common/FormattedMarkdown.tsx");
check(fs.existsSync(formattedPath), "Shared FormattedMarkdown.tsx component exists");

const chatbotSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/assistant/ChatbotDrawer.tsx"), "utf-8");
const chatRouterSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "backend", "app", "routers", "chat.py"), "utf-8");
check(chatbotSrc.includes("FormattedMarkdown"), "ChatbotDrawer renders messages with FormattedMarkdown");
check(!chatbotSrc.includes('<div className="whitespace-pre-wrap">{m.text}</div>'), "ChatbotDrawer no longer renders raw unformatted {m.text}");
check(
  chatRouterSrc.includes("is_greeting") && chatbotSrc.includes("/api/chat/query"),
  "ChatbotDrawer delegates cleanly to /api/chat/query and backend handles greetings without Analysis wrapper"
);
check(chatbotSrc.includes("isQuotaOrAuthExpiry") && chatbotSrc.includes("effectiveSessionId"), "ChatbotDrawer isolates default session per user and does not logout on generic 403");

const overleafCopilotSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafCopilot.tsx"), "utf-8");
check(overleafCopilotSrc.includes("FormattedMarkdown"), "OverleafCopilot reuses shared FormattedMarkdown component");

// 2. projectApi pollJob & DEFAULT_MANUSCRIPT_SOURCE & auth headers
const projectApiSrc = fs.readFileSync(path.join(WEB_ROOT, "src/services/projectApi.ts"), "utf-8");
check(projectApiSrc.includes("!jobId || jobId.startsWith"), "projectApi.pollJob guards !jobId before calling .startsWith()");
check(projectApiSrc.includes("data.id || (data as any).jobId") || projectApiSrc.includes("data.jobId"), "projectApi.generateReport normalizes backend jobId to id");
check(
  !projectApiSrc.includes("sample2026research") && !projectApiSrc.includes("vaswani2017attention") && projectApiSrc.includes("\\begin{document}"),
  "DEFAULT_MANUSCRIPT_SOURCE uses clean minimal LaTeX skeleton without hardcoded sample paper content"
);

// 3. compile & output.pdf path traversal + warning misclassification fixes
const compileRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/projects/[pid]/compile/route.ts"), "utf-8");
check(!compileRouteSrc.includes('diagnostics.push({\n      line: parseInt(match[1], 10),\n      severity: "error"'), "compile/route.ts skips Tectonic warning: lines in error regex");
check(compileRouteSrc.includes("^[a-zA-Z0-9_-]+$") || compileRouteSrc.includes("sanitizeProjectId") || compileRouteSrc.includes("startsWith"), "compile/route.ts validates projectId and path containment");

const pdfRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/projects/[pid]/compile/output.pdf/route.ts"), "utf-8");
check(pdfRouteSrc.includes("^[a-zA-Z0-9_-]+$") || pdfRouteSrc.includes("sanitizeProjectId"), "output.pdf route validates projectId safely");

// 4. session-history camelCase messageCount & persistence & resume
const sessHistSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/session-history/page.tsx"), "utf-8");
const apiAdapterSrc = fs.readFileSync(path.join(WEB_ROOT, "src/lib/apiAdapter.ts"), "utf-8");
const authTsSrc = fs.readFileSync(path.join(WEB_ROOT, "src/lib/auth.ts"), "utf-8");
const corpusSearchSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/corpus-search/page.tsx"), "utf-8");
check(sessHistSrc.includes("messageCount"), "session-history reads camelCase messageCount from backend");
check(sessHistSrc.includes("deleteChatSessionAPI") && apiAdapterSrc.includes('"DELETE"'), "session-history calls DELETE API on session removal");
check(sessHistSrc.includes("?session="), "session-history resume links with session id query param");
check(corpusSearchSrc.includes("fetchDocumentMatrix") && corpusSearchSrc.includes("selectedLang"), "corpus-search fetches live matrix and filters by language");
check(authTsSrc.includes("/api/auth/guest") && authTsSrc.includes("syncAuthHeadersAsync"), "auth.ts wires 1hr/day server guest token and auth headers");

// 5. /app removes bulky SeedSelectionDrawer middle column, fits 3 columns without horizontal clip, zero emojis, & scraper-first search
const appPageSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/app/page.tsx"), "utf-8");
const candidateColSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/candidates/CandidateListColumn.tsx"), "utf-8");
const canvasSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/layout/HorizontalCanvas.tsx"), "utf-8");
const emojiRe = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0F\u200D]/u;

check(!appPageSrc.includes("<SeedSelectionDrawer"), "/app does not mount bulky 4th column <SeedSelectionDrawer");
check(!appPageSrc.includes("flex-1 min-w-[420px] h-full relative shrink-0"), "/app CytoscapeGraph wrapper allows flexible shrinking without shrink-0 overflow");
check(canvasSrc.includes("lg:overflow-x-hidden"), "HorizontalCanvas disables desktop horizontal scroll overflow");
check(candidateColSrc.includes("Find Related Articles") && candidateColSrc.includes("Active Seeds"), "CandidateListColumn hosts compact seed action bar (Option A)");

check(!emojiRe.test(chatbotSrc), "ChatbotDrawer contains zero emojis");
check(!emojiRe.test(overleafCopilotSrc), "OverleafCopilot contains zero emojis");
check(!emojiRe.test(candidateColSrc), "CandidateListColumn contains zero emojis");

const scraperSearchRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/scraper/search/route.ts"), "utf-8");
check(scraperSearchRouteSrc.includes("/api/scraper/search"), "/api/scraper/search proxy forwards to backend scraper before /api/search fallback");
check(apiAdapterSrc.indexOf("/api/scraper/search") < apiAdapterSrc.indexOf("/api/search?q="), "apiAdapter searchAcademicLiterature prefers Python /api/scraper/search over Next /api/search");

const scraperPdfProxySrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/scraper/pdf/[docId]/route.ts"), "utf-8");
check(scraperPdfProxySrc.includes("authorization") && scraperPdfProxySrc.includes("^[a-zA-Z0-9_-]+$"), "/api/scraper/pdf/[docId] validates docId and forwards auth headers");

const recRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/recommendations/route.ts"), "utf-8");
check(recRouteSrc.includes(".length > 0"), "/api/recommendations checks .length > 0 instead of empty array truthiness");

const paperIdSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/papers/[id]/route.ts"), "utf-8");
check(paperIdSrc.includes("404"), "/api/papers/[id] returns 404 when paper is missing instead of MOCK_PAPERS[0]");

// 6. next.config.mjs security headers
const nextCfgSrc = fs.readFileSync(path.join(WEB_ROOT, "next.config.mjs"), "utf-8");
check(nextCfgSrc.includes("X-Frame-Options") && nextCfgSrc.includes("X-Content-Type-Options"), "next.config.mjs sets HTTP security headers");

// 7. Resizable workspace panels (Search Results, Graph, Detail/Cascade, Copilot Drawer)
const resizeHandlePath = path.join(WEB_ROOT, "src/components/layout/ResizeHandle.tsx");
check(fs.existsSync(resizeHandlePath), "Reusable ResizeHandle.tsx splitter component exists");
if (fs.existsSync(resizeHandlePath)) {
  const rhSrc = fs.readFileSync(resizeHandlePath, "utf-8");
  check(rhSrc.includes('role="separator"') && rhSrc.includes('aria-orientation="vertical"'), "ResizeHandle implements accessible vertical separator semantics");
  check(rhSrc.includes("onDoubleClick") && rhSrc.includes("cursor-col-resize"), "ResizeHandle supports col-resize drag and double-click reset");
}
check(
  appPageSrc.includes("ResizeHandle") && appPageSrc.includes("rs_panel_widths_v2"),
  "app/page.tsx wires ResizeHandle splitters and persisted panel widths"
);
check(
  appPageSrc.includes("openColCount") && appPageSrc.includes("equalColW"),
  "app/page.tsx computes equal default column width across open 3 or 4 sections"
);
const cytoSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/graph/CytoscapeGraph.tsx"), "utf-8");
check(
  cytoSrc.includes("ResizeObserver") && cytoSrc.includes(".resize()"),
  "CytoscapeGraph syncs canvas via direct ResizeObserver during live drag resize"
);
check(
  chatbotSrc.includes("widthPx") && candidateColSrc.includes("style"),
  "ChatbotDrawer and CandidateListColumn support interactive resized widths"
);

const detailPanelSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/panels/PaperDetailPanel.tsx"), "utf-8");
function walkTsFiles(dir) {
  let out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out = out.concat(walkTsFiles(p));
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p);
  }
  return out;
}
const sparklesFiles = walkTsFiles(path.join(WEB_ROOT, "src")).filter((p) =>
  /\bSparkles\b/.test(fs.readFileSync(p, "utf-8"))
);
check(
  !candidateColSrc.includes("Sparkles") && !detailPanelSrc.includes("Sparkles") && sparklesFiles.length === 0,
  `Active frontend source removes all Sparkles emoji icons (remaining: ${sparklesFiles.map((p) => path.relative(WEB_ROOT, p)).join(", ") || "none"})`
);

// 9. Collections viewer in /app & separate Workspaces switcher/creator (Firestore + localStorage)
const firebaseSrc = fs.readFileSync(path.join(WEB_ROOT, "src/lib/firebase.ts"), "utf-8");
check(
  firebaseSrc.includes("getFirestore") && firebaseSrc.includes("export { app, auth, db }"),
  "firebase.ts initializes and exports Firestore client db alongside auth"
);

const firestoreWsPath = path.join(WEB_ROOT, "src/lib/firestoreWorkspaces.ts");
check(fs.existsSync(firestoreWsPath), "firestoreWorkspaces.ts module exists");
if (fs.existsSync(firestoreWsPath)) {
  const fwSrc = fs.readFileSync(firestoreWsPath, "utf-8");
  check(
    fwSrc.includes('"users"') && fwSrc.includes('"projects"') && fwSrc.includes("shouldPersistToFirestore"),
    "firestoreWorkspaces.ts scopes Firestore writes to authenticated non-guest users/{uid}/projects"
  );
  check(
    fwSrc.includes("getWorkspaceStorageKeys") && fwSrc.includes("rs_collections_"),
    "firestoreWorkspaces.ts isolates storage keys per workspace using rs_collections_ prefix"
  );
}

const wsCtxSrc = fs.readFileSync(path.join(WEB_ROOT, "src/context/WorkspaceContext.tsx"), "utf-8");
check(
  wsCtxSrc.includes("activeCollectionPapers") &&
  wsCtxSrc.includes("selectWorkspace") &&
  wsCtxSrc.includes("createWorkspace") &&
  wsCtxSrc.includes("openCollectionsView"),
  "WorkspaceContext exposes activeCollectionPapers, openCollectionsView, and workspace CRUD/switching"
);
check(
  wsCtxSrc.includes("toggleCollection") && wsCtxSrc.includes("saveSavedPapersMap") && wsCtxSrc.includes("rs_active_project_id"),
  "WorkspaceContext caches full paper metadata inside toggleCollection and syncs rs_active_project_id"
);

check(
  candidateColSrc.includes("Collections") &&
  candidateColSrc.includes("activeCollectionPapers") &&
  candidateColSrc.includes("setActiveCollectionId"),
  "CandidateListColumn renders Library Collections switcher and collection papers view"
);

const wsModalPath = path.join(WEB_ROOT, "src/components/panels/WorkspaceModal.tsx");
check(fs.existsSync(wsModalPath), "WorkspaceModal.tsx popup component exists");
check(
  appPageSrc.includes("WorkspaceModal") && appPageSrc.includes("workspace"),
  "app/page.tsx mounts WorkspaceModal and honors ?workspace= URL param"
);

const projectsPageSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/projects/page.tsx"), "utf-8");
check(
  projectsPageSrc.includes("?workspace=") && projectsPageSrc.includes("firestoreWorkspaces"),
  "projects/page.tsx syncs with firestoreWorkspaces and opens desired /app?workspace= target"
);
check(
  projectsPageSrc.includes("getGuestUsageStatus") && projectsPageSrc.includes("/signup"),
  "projects/page.tsx enforces active user or guest session before rendering workspaces"
);

const authCardSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/auth/auth-card.tsx"), "utf-8");
check(
  authCardSrc.includes('return "/projects";'),
  "auth-card.tsx defaults post-login redirect to /projects Workspace Hub"
);

const homePageSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/page.tsx"), "utf-8");
check(
  homePageSrc.includes('currentUser ? "/projects" : "/signup?redirect=/projects"') &&
  homePageSrc.includes('router.push("/projects")') &&
  !homePageSrc.includes("ThemeSwitcher") &&
  (homePageSrc.includes("Mascot") || homePageSrc.includes("PandaMascot")) &&
  !homePageSrc.includes("500,000+ researchers") &&
  !homePageSrc.includes("Dr. Elena Rostova") &&
  !homePageSrc.includes("Marcus Chen"),
  "Landing page routes cleanly to /projects, renders Companion Panda mascot, and removes ThemeSwitcher/fake metrics"
);

const wsModalSrc = fs.readFileSync(wsModalPath, "utf-8");
check(
  !projectsPageSrc.includes("Synced to Firestore") && !wsModalSrc.includes("Synced to Firestore"),
  "projects/page.tsx and WorkspaceModal omit Synced to Firestore status badge"
);

// 10. Unslop, Performance & Accessibility Hardening
const globalsCssSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/globals.css"), "utf-8");
check(
  !globalsCssSrc.includes("fonts.googleapis.com"),
  "globals.css avoids duplicate render-blocking external Google Fonts @import"
);
check(
  appPageSrc.includes('from "next/dynamic"') && appPageSrc.includes("CytoscapeGraph = dynamic("),
  "app/page.tsx code-splits CytoscapeGraph and modals via next/dynamic"
);
const emptyOnbSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/onboarding/EmptyOnboarding.tsx"), "utf-8");
const authorModalSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/panels/AuthorModal.tsx"), "utf-8");
check(
  !emptyOnbSrc.includes("#ede9fe") && emptyOnbSrc.includes("onKeyDown"),
  "EmptyOnboarding replaces purple slop/sketchy SVGs and supports keyboard activation"
);
check(
  !authorModalSrc.includes("145,000+") && authorModalSrc.includes('"Escape"'),
  "AuthorModal removes fake placeholder citations and supports Escape key close"
);
check(
  wsModalSrc.includes('"Escape"') && (projectsPageSrc.includes("onKeyDown") || projectsPageSrc.includes("<button")),
  "WorkspaceModal and /projects workspace cards support keyboard navigation"
);
check(
  fs.existsSync(path.join(WEB_ROOT, "..", "..", "DESIGN.md")),
  "DESIGN.md Design Context document exists at repository root"
);

check(
  candidateColSrc.includes("libraryFilter") && candidateColSrc.includes("Clear filter"),
  "CandidateListColumn isolates libraryFilter from searchQuery and exposes Clear filter state"
);
check(
  apiAdapterSrc.includes("buildStableScrapedPaperId") && !apiAdapterSrc.includes("paper_${Date.now()}"),
  "apiAdapter generates deterministic canonical IDs for scraped papers instead of Date.now()"
);
const fwLibSrc = fs.readFileSync(path.join(WEB_ROOT, "src/lib/firestoreWorkspaces.ts"), "utf-8");
const wsLibSrc = fs.readFileSync(path.join(WEB_ROOT, "src/context/WorkspaceContext.tsx"), "utf-8");
check(
  fwLibSrc.includes("sanitizeAuthor") && wsLibSrc.includes("buildFallbackSavedPaper"),
  "Firestore savedPapers strips undefined fields and WorkspaceContext recovers legacy saved IDs"
);
check(
  candidateColSrc.includes("data-paper-id") &&
  candidateColSrc.includes("scrollIntoView") &&
  candidateColSrc.includes("rr:locate-paper") &&
  appPageSrc.includes("rr:locate-paper"),
  "Graph node selection auto-paginates and scrolls left list to highlight clicked paper"
);

const splitPageSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/split-academic-workspace/page.tsx"), "utf-8");
const overleafWsSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafWorkspace.tsx"), "utf-8");
const latexSyncSrc = fs.readFileSync(path.join(WEB_ROOT, "src/utils/latexSync.ts"), "utf-8");
const overleafCssSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/overleaf.css"), "utf-8");
check(
  splitPageSrc.includes("overleaf.css") &&
  overleafCssSrc.includes(".ol-preview-header") &&
  overleafCssSrc.includes(".ol-ref-view-banner"),
  "Split Overleaf route statically loads overleaf.css and defines preview/reference header styles"
);
check(
  projectApiSrc.includes("\\documentclass[conference]{IEEEtran}") &&
  projectApiSrc.includes("\\bibliographystyle{IEEEtran}") &&
  latexSyncSrc.includes("\\documentclass[conference]{IEEEtran}"),
  "Frontend manuscript templates and latexSync strictly use IEEEtran architecture"
);
check(
  overleafWsSrc.includes("syncAuthHeadersAsync") &&
  overleafWsSrc.includes("loginAsGuest") &&
  projectApiSrc.includes("/references/query"),
  "OverleafWorkspace auto-bootstraps guest auth and projectApi exposes references/query"
);
const aiAuthorSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "backend", "app", "ai_author.py"), "utf-8");
const mascotCompSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/mascot/Mascot.tsx"), "utf-8");
const layoutTsxSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/layout.tsx"), "utf-8");
const dotGridSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/common/DotGrid.tsx"), "utf-8");
check(
  globalsCssSrc.includes("#FFFFFF") &&
  globalsCssSrc.includes("#EEE4D1") &&
  globalsCssSrc.includes("#C4452D") &&
  globalsCssSrc.includes("#141413") &&
  !globalsCssSrc.includes("#D9C9A5") &&
  !globalsCssSrc.includes('data-theme="minimalist"') &&
  !globalsCssSrc.includes('data-theme="dark-glass"') &&
  globalsCssSrc.includes("rs-m-wave-arm") &&
  globalsCssSrc.includes("prefers-reduced-motion") &&
  mascotCompSrc.includes("rs-m-wave-arm") &&
  layoutTsxSrc.includes("<DotGrid") &&
  dotGridSrc.includes("webgl2"),
  "Unified Neo-Brutalist palette (#FFFFFF+DotGrid/#EEE4D1/#C4452D/#141413) and Concept B Mascot animations configured"
);
check(
  projectApiSrc.includes("Department / Institution") &&
  projectApiSrc.includes("Email: author@institution.edu") &&
  aiAuthorSrc.includes("_find_header_span") &&
  aiAuthorSrc.includes('op_kind == "header"'),
  "Default IEEEtran author header boilerplate and dynamic Copilot header rewrite wired"
);

// 11. Crisp HiDPI PDF Preview rendering
const overleafPreviewSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/overleaf/OverleafPreview.tsx"), "utf-8");
check(
  overleafPreviewSrc.includes("outputScale") &&
  overleafPreviewSrc.includes("devicePixelRatio") &&
  overleafPreviewSrc.includes("transform:"),
  "OverleafPreview PdfPageCard renders with HiDPI outputScale transform for crisp text"
);

// 12. Google Multi-Account Auth Hardening
check(
  nextCfgSrc.includes("FIREBASE_API_KEY") && nextCfgSrc.includes("NEXT_PUBLIC_FIREBASE_API_KEY"),
  "next.config.mjs bridges root .env FIREBASE_API_KEY fallback into NEXT_PUBLIC_FIREBASE_API_KEY"
);
check(
  firebaseSrc.includes(".trim()") &&
  firebaseSrc.includes("if (!isFirebaseConfigured)") &&
  firebaseSrc.includes("getCurrentFirebaseToken(forceRefresh: boolean = false)"),
  "firebase.ts trims config values, guards signInWithGooglePopup, and supports forceRefresh token fetch"
);
check(
  authTsSrc.includes("getCurrentFirebaseToken(forceRefresh)") &&
  authTsSrc.includes('!(user && !user.isGuest && user.authProvider !== "guest")') &&
  authTsSrc.includes("apiToken: current?.id === fbUser.uid ? current.apiToken : undefined"),
  "auth.ts refreshes Firebase tokens without guest fallback downgrade and preserves apiToken on state sync"
);
check(
  authCardSrc.includes("auth/invalid-api-key") && authCardSrc.includes("auth/unauthorized-domain"),
  "auth-card.tsx translates Firebase API key and unauthorized domain errors clearly"
);

// 13. ChatbotDrawer & OverleafCopilot: Web Scraping, Reference Upload/Picker & Unified Drafting
check(
  overleafCopilotSrc.includes("/rewrite") &&
  overleafCopilotSrc.includes("/expand") &&
  overleafCopilotSrc.includes("/cite") &&
  overleafCopilotSrc.includes("/generate-report"),
  "OverleafCopilot preserves LaTeX slash commands exclusively in Split Academic Workspace"
);
check(
  !chatbotSrc.includes("/rewrite") && !chatbotSrc.includes("/generate-report"),
  "ChatbotDrawer keeps LaTeX slash commands scoped out of /app drawer"
);
check(
  overleafCopilotSrc.includes("Summarize") &&
  overleafCopilotSrc.includes("Scrape Papers") &&
  overleafCopilotSrc.includes("Write Paper"),
  "OverleafCopilot exposes Summarize, Scrape Papers, and Write Paper quick actions"
);
check(
  chatbotSrc.includes("searchAcademicLiterature") &&
  overleafCopilotSrc.includes("searchAcademicLiterature"),
  "Both chatbots share the live searchAcademicLiterature web scraper pipeline"
);
check(
  chatbotSrc.includes('accept=".pdf"') &&
  overleafCopilotSrc.includes('accept=".pdf"') &&
  chatbotSrc.includes("uploadReferences") &&
  overleafCopilotSrc.includes("uploadReferences"),
  "Both chatbots provide inline PDF reference upload wired to ingestion APIs"
);
check(
  projectApiSrc.includes("/references/from-scraped") &&
  projectApiSrc.includes("importScrapedReferences") &&
  chatbotSrc.includes("importScrapedReferences") &&
  overleafCopilotSrc.includes("importScrapedReferences"),
  "Both chatbots persist scraped papers as citable project references via importScrapedReferences"
);
check(
  chatbotSrc.includes("projectApi.saveManuscript") &&
  chatbotSrc.includes("referenceIds") &&
  chatbotSrc.includes("inlineReferences"),
  "ChatbotDrawer passes referenceIds/inlineReferences and persists drafted LaTeX via projectApi.saveManuscript"
);
check(
  chatbotSrc.includes("latexSource") &&
  chatbotSrc.includes("projectApi.saveManuscript(pid, latex, bib)") &&
  chatbotSrc.includes("draftManuscript!.bib"),
  "ChatbotDrawer preserves backend IEEEtran latexSource and refs.bib when loading draft into Overleaf IDE"
);

// 14. Phase 2 VibeSec Hardening
const scraperPdfRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/scraper/pdf/[docId]/route.ts"), "utf-8");
check(
  compileRouteSrc.includes("write18") && compileRouteSrc.includes("catcode"),
  "compile/route.ts blocks dangerous LaTeX primitives before calling tectonic"
);
check(
  !scraperPdfRouteSrc.includes("${err?.message}") && !scraperPdfRouteSrc.includes("err?.message"),
  "scraper/pdf/[docId]/route.ts avoids leaking internal error messages in HTTP 500 responses"
);
check(
  nextCfgSrc.includes("Content-Security-Policy") &&
  nextCfgSrc.includes("frame-ancestors 'self'") &&
  nextCfgSrc.includes("object-src 'none'"),
  "next.config.mjs defines Content-Security-Policy framing and plugin restrictions"
);

// 15. Phase 2 UI Unslop Polish (font-extrabold / transition-all / uppercase tracking-wider removal & honest labels)
const unslopTargets = [
  "src/app/cross-lingual-model-evaluation/page.tsx",
  "src/app/corpus-search/page.tsx",
  "src/app/extracted-prisma-tasks/page.tsx",
  "src/app/projects/page.tsx",
  "src/app/session-history/page.tsx",
  "src/components/assistant/ChatbotDrawer.tsx",
];
for (const relPath of unslopTargets) {
  const fileSrc = fs.readFileSync(path.join(WEB_ROOT, relPath), "utf-8");
  check(
    !/font-extrabold|transition-all|uppercase\s+tracking-wider|tracking-wider\s+uppercase/.test(fileSrc),
    `${relPath} avoids AI-slop weight/transition/tracking classes (font-extrabold, transition-all, uppercase tracking-wider)`
  );
}
const evalPageSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/cross-lingual-model-evaluation/page.tsx"), "utf-8");
check(
  evalPageSrc.includes("tabular-nums") && evalPageSrc.includes("getEvalResults") && !evalPageSrc.includes("bg-purple-100"),
  "cross-lingual-model-evaluation/page.tsx uses tabular-nums, calm neutral/teal accents, and live /api/eval/results provenance"
);

// 16. Reference Delete/Reorder & Performance Waterfalls Eliminated
const refOrderPath = path.join(WEB_ROOT, "src/utils/referenceOrder.ts");
check(fs.existsSync(refOrderPath), "Shared src/utils/referenceOrder.ts helper exists for chatbot reference reordering");

const pkgJsonSrc = fs.readFileSync(path.join(WEB_ROOT, "package.json"), "utf-8");
check(
  pkgJsonSrc.includes("--turbopack") && nextCfgSrc.includes("optimizePackageImports"),
  "Next.js dev script uses --turbopack and next.config.mjs optimizes heavy package imports"
);
check(
  authTsSrc.includes("inFlightAuthSync") && projectApiSrc.includes("inFlightHealthCheck") && projectApiSrc.includes("inFlightRefs"),
  "auth.ts and projectApi.ts deduplicate concurrent auth/health/reference requests"
);
check(
  overleafWsSrc.includes("bootstrappedKeyRef") && overleafWsSrc.includes("user?.id"),
  "OverleafWorkspace deduplicates workspace/manuscript/reference initial fetches across auth state refresh"
);
check(
  overleafCopilotSrc.includes("deleteReference") &&
  overleafCopilotSrc.includes("reorderReferences") &&
  overleafCopilotSrc.includes("Remove reference") &&
  overleafCopilotSrc.includes("Move reference up") &&
  overleafCopilotSrc.includes("mergeReferences"),
  "OverleafCopilot supports deleting, reordering, and zero-refetch merging of reference papers"
);
check(
  chatbotSrc.includes("reorderItems") &&
  chatbotSrc.includes("deleteReference") &&
  chatbotSrc.includes("Remove reference") &&
  chatbotSrc.includes("Move reference up"),
  "ChatbotDrawer supports deleting and reordering reference papers"
);

// 17. Slash Command Palette & Chatbot UI Polish
const slashCmdsPath = path.join(WEB_ROOT, "src/utils/slashCommands.ts");
const slashMenuPath = path.join(WEB_ROOT, "src/components/common/SlashCommandMenu.tsx");
check(fs.existsSync(slashCmdsPath), "Shared src/utils/slashCommands.ts registry & resolver exists");
check(fs.existsSync(slashMenuPath), "Shared src/components/common/SlashCommandMenu.tsx component exists");
if (fs.existsSync(slashCmdsPath)) {
  const slashCmdsSrc = fs.readFileSync(slashCmdsPath, "utf-8");
  for (const cmd of ["/Summarize", "/Scrape Papers", "/Write Paper", "/Upload Reference PDF", "/rewrite", "/expand", "/cite", "/generate-report"]) {
    check(slashCmdsSrc.includes(cmd), `slashCommands.ts registers ${cmd}`);
  }
  const transpiledSlash = ts.transpileModule(slashCmdsSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const slashMod = await import(
    `data:text/javascript;base64,${Buffer.from(transpiledSlash, "utf-8").toString("base64")}`
  );
  const fAll = slashMod.getSlashFilterState("/", slashMod.OVERLEAF_SLASH_COMMANDS);
  check(fAll.isOpen && fAll.matches.length === 8, "Typing '/' opens all 8 slash commands in Overleaf scope");
  const fDrawer = slashMod.getSlashFilterState("/", slashMod.DRAWER_SLASH_COMMANDS);
  check(fDrawer.isOpen && fDrawer.matches.length === 4, "Typing '/' opens the 4 scoped commands in Discovery Drawer");
  const fRewritePrompt = slashMod.getSlashFilterState("/rewrite the title of our drafted research paper", slashMod.OVERLEAF_SLASH_COMMANDS);
  check(
    !fRewritePrompt.isOpen && fRewritePrompt.activeCommand?.command === "/rewrite",
    "Typing trailing prompt after '/rewrite ' closes menu and tracks active command"
  );
  const subRewrite = slashMod.resolveSlashSubmission("/rewrite the title of our drafted research paper", slashMod.OVERLEAF_SLASH_COMMANDS);
  check(
    subRewrite.kind === "prompt" && subRewrite.promptText === "/rewrite the title of our drafted research paper",
    "Submitting '/rewrite <prompt>' preserves exact instruction ahead of command"
  );
  const subScrape = slashMod.resolveSlashSubmission("/Scrape Papers autonomous ocean cleanup", slashMod.DRAWER_SLASH_COMMANDS);
  check(
    subScrape.kind === "scrape" && subScrape.query === "autonomous ocean cleanup",
    "Submitting '/Scrape Papers <query>' dispatches live web scrape query"
  );
  const subUpload = slashMod.resolveSlashSubmission("/Upload Reference PDF", slashMod.DRAWER_SLASH_COMMANDS);
  check(subUpload.kind === "upload_pdf", "Submitting '/Upload Reference PDF' triggers upload picker");
}
if (fs.existsSync(slashMenuPath)) {
  const slashMenuSrc = fs.readFileSync(slashMenuPath, "utf-8");
  check(
    slashMenuSrc.includes('role="listbox"') &&
    slashMenuSrc.includes('role="option"') &&
    slashMenuSrc.includes("aria-selected") &&
    slashMenuSrc.includes("ArrowDown") &&
    slashMenuSrc.includes("ArrowUp") &&
    slashMenuSrc.includes("Escape"),
    "SlashCommandMenu exposes accessible listbox semantics and keyboard navigation"
  );
}
check(
  overleafCopilotSrc.includes("SlashCommandMenu") &&
  overleafCopilotSrc.includes("useSlashCommandInput") &&
  overleafCopilotSrc.includes("handleInputKeyDown") &&
  overleafCopilotSrc.includes("resolveSlashSubmission") &&
  overleafCopilotSrc.includes("OVERLEAF_SLASH_COMMANDS"),
  "OverleafCopilot wires SlashCommandMenu with shared keyboard hook and OVERLEAF_SLASH_COMMANDS"
);
check(
  chatbotSrc.includes("SlashCommandMenu") &&
  chatbotSrc.includes("useSlashCommandInput") &&
  chatbotSrc.includes("handleInputKeyDown") &&
  chatbotSrc.includes("resolveSlashSubmission") &&
  chatbotSrc.includes("DRAWER_SLASH_COMMANDS"),
  "ChatbotDrawer wires SlashCommandMenu with shared keyboard hook and scoped DRAWER_SLASH_COMMANDS"
);
check(
  overleafCssSrc.includes(".ol-slash-popover") &&
  overleafCssSrc.includes(".ol-slash-item") &&
  !overleafCssSrc.includes("rgba(124, 58, 237") &&
  /\.ol-copilot-tool-strip\s*\{[^}]*flex-wrap:\s*wrap/.test(overleafCssSrc),
  "overleaf.css styles polished slash popover, prevents tool-strip overlap with wrap, and removes hardcoded purple accents"
);
check(
  overleafWsSrc.includes("ResizeHandle") &&
  overleafWsSrc.includes("copilotWidth") &&
  overleafCopilotSrc.includes("widthPx"),
  "OverleafWorkspace wires ResizeHandle for resizing OverleafCopilot panel width"
);
const manuscriptStoreSrc = fs.readFileSync(path.join(WEB_ROOT, "src/store/manuscriptStore.ts"), "utf-8");
check(
  manuscriptStoreSrc.includes("appliedPatches") &&
  overleafCopilotSrc.includes("appliedPatches") &&
  overleafCopilotSrc.includes("Edit Applied to .tex") &&
  overleafCopilotSrc.includes("disabled={isPatchApplied || isPatchStaged}"),
  "Applied LaTeX edits lock the Copilot apply button permanently once applied"
);

const rootPkgSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "package.json"), "utf-8");
const devJsSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "dev.js"), "utf-8");
const chatRouteSrc = fs.readFileSync(path.join(WEB_ROOT, "src/app/api/chat/query/route.ts"), "utf-8");
check(
  rootPkgSrc.includes('"dev": "node dev.js"') &&
  devJsSrc.includes("execFileSync") &&
  devJsSrc.includes("taskkill") &&
  devJsSrc.includes("BACKEND_PORT") &&
  devJsSrc.includes("FRONTEND_PORT"),
  "Root npm run dev launches backend + frontend via dev.js with synchronous process-tree shutdown"
);
check(
  !chatRouteSrc.includes("if (backendRes.status === 401 || backendRes.status === 403)") &&
  chatRouteSrc.includes("status: backendRes.status") &&
  chatbotSrc.includes("syncAuthHeadersAsync(true)"),
  "Chat proxy forwards actual backend HTTP error status and ChatbotDrawer retries 401 with refreshed auth"
);
const publicWorkerBuf = fs.readFileSync(path.join(WEB_ROOT, "public/pdf.worker.min.mjs"));
const nmWorkerBuf = fs.readFileSync(path.join(WEB_ROOT, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"));
const normWorker = (buf) => buf.toString("utf-8").replace(/\r\n/g, "\n");
check(
  Buffer.compare(publicWorkerBuf, nmWorkerBuf) === 0 || normWorker(publicWorkerBuf) === normWorker(nmWorkerBuf),
  "apps/web/public/pdf.worker.min.mjs matches pdfjs-dist worker version byte-for-byte"
);
const backendWorkspaceSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "backend/app/routers/workspace.py"), "utf-8");
const backendChatSrc = fs.readFileSync(path.join(WEB_ROOT, "..", "..", "backend/app/routers/chat.py"), "utf-8");
check(
  backendWorkspaceSrc.includes('("default", "manuscript")') &&
  backendChatSrc.includes('("default", "manuscript")') &&
  authTsSrc.includes('sessionStorage.removeItem("rs_active_project_id")') &&
  (manuscriptStoreSrc.includes("getErrorStatus(err) === 403") || manuscriptStoreSrc.includes("err?.status === 403")),
  "Shared logical default/manuscript workspaces are per-user namespaced and stale 403 workspace IDs auto-recover"
);
check(
  !overleafCssSrc.includes("#0f172a") &&
  overleafCssSrc.includes(".ol-ref-view-badge") &&
  overleafPreviewSrc.includes("ol-ref-view-badge"),
  "OverleafPreview reference banner uses Neo-Brutalism styling instead of legacy dark slate bar"
);
check(
  /\.ol-chat-bubble\.user\s*\{[^}]*#C4452D/i.test(overleafCssSrc) &&
  /\.ol-chat-bubble\s*\{[^}]*border-radius:\s*0/.test(overleafCssSrc) &&
  !overleafCssSrc.includes("color: #38bdf8"),
  "OverleafCopilot user chat bubble and inline code use Neo-Brutalism styling instead of legacy green/cyan"
);
check(
  projectApiSrc.includes("getInlineReferenceDetails") &&
  projectApiSrc.includes("checkBackendOnline(true)") &&
  projectApiSrc.includes("unsyncedClientRefs") &&
  overleafCopilotSrc.includes("projectApi.getInlineReferenceDetails"),
  "projectApi refreshes online probe on upload, merges client references, and OverleafCopilot forwards cached sections inline"
);
check(
  projectApiSrc.includes("getCopilotHistory") &&
  projectApiSrc.includes("saveClientCopilotMessages") &&
  projectApiSrc.includes("rs_copilot_msgs_") &&
  overleafCopilotSrc.includes("projectApi.getCopilotHistory") &&
  overleafCopilotSrc.includes("projectApi.saveClientCopilotMessages") &&
  backendWorkspaceSrc.includes('@router.get("/api/projects/{pid}/ai/chat")'),
  "OverleafCopilot persists and restores conversation history across tab switches via localStorage and backend GET /ai/chat"
);
check(
  compileRouteSrc.includes("!hasBibCmd") &&
  compileRouteSrc.includes("\\\\bibliography{refs}") &&
  compileRouteSrc.includes("bibInsert"),
  "Next.js compile/route.ts auto-injects bibliography refs when citations exist without explicit \\bibliography{refs}"
);

check(
  authTsSrc.includes("inMemoryApiToken") &&
    authTsSrc.includes("const { apiToken: _omitToken, ...safeUser } = user") &&
    authTsSrc.includes('fetch("/api/auth/logout"'),
  "auth.ts keeps tokens out of localStorage and invalidates HttpOnly cookie on logout"
);
check(
  compileRouteSrc.includes("verifyNextRequestUser") &&
    compileRouteSrc.includes("resolveOwnedLocalProjectDir") &&
    pdfRouteSrc.includes("verifyNextRequestUser"),
  "Next.js compile and output.pdf routes enforce authenticated user and workspace ownership"
);

const safeUrlPath = path.join(WEB_ROOT, "src/lib/safeUrl.ts");
check(fs.existsSync(safeUrlPath), "safeUrl.ts helper exists for strict URL protocol sanitization");
const safeUrlSrc = fs.readFileSync(safeUrlPath, "utf-8");
const candidateLinkSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/candidates/CandidateListColumn.tsx"), "utf-8");
const detailLinkSrc = fs.readFileSync(path.join(WEB_ROOT, "src/components/panels/PaperDetailPanel.tsx"), "utf-8");
const firestoreRulesSrc = fs.readFileSync(path.resolve(WEB_ROOT, "../../firestore.rules"), "utf-8");
check(
  safeUrlSrc.includes("getSafeExternalHref") &&
    safeUrlSrc.includes("getSafeDoiHref") &&
    candidateLinkSrc.includes("getSafeExternalHref(") &&
    detailLinkSrc.includes("getSafeExternalHref(") &&
    detailLinkSrc.includes("getSafeDoiHref("),
  "Frontend PDF and DOI links sanitize external URLs against javascript:/data: schemes"
);
check(
  firestoreRulesSrc.includes("sign_in_provider != 'anonymous'") &&
    firestoreRulesSrc.includes("allow read, write: if false;"),
  "firestore.rules blocks anonymous auth providers and sets explicit default deny"
);

const settingsModalStorageSrc = fs.readFileSync(
  path.join(WEB_ROOT, "src/components/panels/SettingsModal.tsx"),
  "utf-8"
);
check(
  projectApiSrc.includes("getStorageScope") &&
    projectApiSrc.includes("scopedKey(") &&
    projectApiSrc.includes("getStorageUsage") &&
    projectApiSrc.includes("eraseAccountData") &&
    authTsSrc.includes("isPrevScoped") &&
    settingsModalStorageSrc.includes("Server Storage & Quota") &&
    settingsModalStorageSrc.includes("Erase All Server Data"),
  "Client caches are user-scoped, purged on logout, and Settings UI exposes Storage Usage + GDPR Erasure"
);

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
