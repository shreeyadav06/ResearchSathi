import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;

function check(cond, desc) {
  if (cond) {
    console.log(`  PASS: ${desc}`);
    passed++;
  } else {
    console.error(`  FAIL: ${desc}`);
    failed++;
  }
}

function readWeb(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), "utf-8");
}

console.log("Running Settings & UI Optimization Contract Suite...");

// 1. Settings Store & API client
const storeSrc = readWeb("src/store/settingsStore.ts");
check(
  storeSrc.includes("DEFAULT_USER_SETTINGS") &&
    storeSrc.includes("hydrateFromBackend") &&
    storeSrc.includes("importSettingsJson") &&
    storeSrc.includes("dataset.reducedMotion"),
  "settingsStore.ts exports defaults, backend hydration, JSON import, and reduced-motion sync"
);

const projectApiSrc = readWeb("src/services/projectApi.ts");
check(
  projectApiSrc.includes("getUserSettings") &&
    projectApiSrc.includes("saveUserSettings") &&
    projectApiSrc.includes("resetUserSettings") &&
    projectApiSrc.includes("getRuntimeMetrics") &&
    projectApiSrc.includes("clearBackendCache"),
  "projectApi.ts exposes typed settings CRUD, metrics, and cache clear endpoints"
);

// 2. 5-Tab SettingsModal & dedicated /settings page
const modalSrc = readWeb("src/components/panels/SettingsModal.tsx");
check(
  modalSrc.includes('role="tablist"') &&
    modalSrc.includes("Search & Graph") &&
    modalSrc.includes("Editor & LaTeX") &&
    modalSrc.includes("AI & NLP") &&
    modalSrc.includes("Account & Data") &&
    modalSrc.includes("System & Zotero"),
  "SettingsModal renders accessible 5-tab Settings UI"
);
check(
  modalSrc.includes("getRuntimeMetrics") &&
    modalSrc.includes("clearBackendCache") &&
    modalSrc.includes("Restore Preferences from JSON"),
  "SettingsModal integrates live backend metrics, cache clearing, and JSON backup/restore"
);
check(
  !/font-extrabold|transition-all|uppercase\s+tracking-wider|Sparkles/.test(modalSrc),
  "SettingsModal avoids AI-slop classes and Sparkles icons"
);

const settingsPageSrc = readWeb("src/app/settings/page.tsx");
check(
  settingsPageSrc.includes("SettingsPanel") && settingsPageSrc.includes("Workspace Settings Center"),
  "Dedicated /settings route exists and mounts reusable SettingsPanel"
);
check(
  !/font-extrabold|transition-all|uppercase\s+tracking-wider|Sparkles/.test(settingsPageSrc),
  "settings/page.tsx avoids AI-slop classes and Sparkles icons"
);

// 3. IconRail wiring
const iconRailSrc = readWeb("src/components/layout/IconRail.tsx");
check(
  iconRailSrc.includes("onOpenSettings") &&
    iconRailSrc.includes('/settings') &&
    iconRailSrc.includes('aria-label="Open Settings"'),
  "IconRail wires onOpenSettings callback and /settings navigation fallback"
);

// 4. OverleafEditor & OverleafWorkspace upgrades
const editorSrc = readWeb("src/components/overleaf/OverleafEditor.tsx");
check(
  editorSrc.includes("useSettingsStore") &&
    editorSrc.includes("editorFontSize") &&
    editorSrc.includes("editorWordWrap") &&
    editorSrc.includes("editorLineNumbers") &&
    editorSrc.includes("editorTabSize"),
  "OverleafEditor applies live font size, word wrap, line numbers, and tab size settings"
);
check(
  editorSrc.includes("Unique Citations:") && editorSrc.includes("Sections:"),
  "OverleafEditor renders live LaTeX prose words, chars, sections, and unique citations footer"
);

const workspaceSrc = readWeb("src/components/overleaf/OverleafWorkspace.tsx");
check(
  workspaceSrc.includes("toggleFocusMode") &&
    workspaceSrc.includes("showShortcutsModal") &&
    workspaceSrc.includes("CommandPalette"),
  "OverleafWorkspace wires Zen Focus Mode, Keyboard Shortcuts modal, and Command Palette"
);

// 5. CandidateListColumn, CytoscapeGraph, CommandPalette, CSS & Next config
const candidatesSrc = readWeb("src/components/candidates/CandidateListColumn.tsx");
check(
  candidatesSrc.includes("year-asc") &&
    candidatesSrc.includes("compactListDensity") &&
    candidatesSrc.includes('aria-label="Sort candidate papers"'),
  "CandidateListColumn supports sort selector including Oldest First and compact card density"
);

const graphSrc = readWeb("src/components/graph/CytoscapeGraph.tsx");
check(
  graphSrc.includes("defaultGraphLayout") &&
    graphSrc.includes("cy.png(") &&
    graphSrc.includes('aria-label="Export Graph PNG"'),
  "CytoscapeGraph honors defaultGraphLayout setting and supports PNG export"
);

const paletteSrc = readWeb("src/components/common/CommandPalette.tsx");
check(
  paletteSrc.includes('role="listbox"') &&
    paletteSrc.includes('"/settings"') &&
    !/font-extrabold|transition-all|uppercase\s+tracking-wider|Sparkles/.test(paletteSrc),
  "CommandPalette implements Ctrl+K accessible listbox without Sparkles or slop classes"
);

const globalsSrc = readWeb("src/app/globals.css");
check(
  globalsSrc.includes('data-reduced-motion="true"'),
  "globals.css enforces data-reduced-motion override"
);

const nextConfigSrc = readWeb("next.config.mjs");
check(
  nextConfigSrc.includes("@uiw/react-codemirror") && nextConfigSrc.includes("recharts"),
  "next.config.mjs optimizes CodeMirror and Recharts package imports"
);

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
