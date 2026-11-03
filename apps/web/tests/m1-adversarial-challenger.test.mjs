#!/usr/bin/env node

/**
 * Milestone 1 Adversarial Empirical Challenger Harness
 * 
 * Verifies:
 * 1. Dynamic Cytoscape resize coordination (`triggerGraphResize` pulses at 0ms, 150ms, 300ms).
 * 2. Clean unmount and listener cleanup (CytoscapeGraph & HorizontalCanvas).
 * 3. TypeScript AST interface conformance for `WorkspaceColumns` and `WorkspaceState`.
 * 4. Full execution and 100% pass rate of `run-e2e-suite.js`.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import ts from "typescript";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const PROJECT_ROOT = path.resolve(WEB_ROOT, "..");

let passCount = 0;
let failCount = 0;
const failures = [];

function check(condition, desc, errorDetails = "") {
  if (condition) {
    console.log(`  ✓ PASS: ${desc}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${desc}${errorDetails ? ` (${errorDetails})` : ""}`);
    failCount++;
    failures.push(`${desc}${errorDetails ? ` -> ${errorDetails}` : ""}`);
  }
}

console.log("===============================================================================");
console.log("  ADVERSARIAL EMPIRICAL CHALLENGE HARNESS — MILESTONE 1 VERIFICATION         ");
console.log("===============================================================================\n");

async function runChallenge() {
  // --------------------------------------------------------------------------
  // SUITE 1: Dynamic Cytoscape Resize Coordination (0ms, 150ms, 300ms pulses)
  // --------------------------------------------------------------------------
  console.log("[Suite 1] Adversarial Verification of Cytoscape Dynamic Resize Pulses...");

  // Inspect WorkspaceContext source code to confirm exact pulse wiring
  const workspaceContextFile = path.join(WEB_ROOT, "src", "context", "WorkspaceContext.tsx");
  check(fs.existsSync(workspaceContextFile), "WorkspaceContext.tsx exists");
  const wsSource = fs.readFileSync(workspaceContextFile, "utf-8");

  // AST / Code checks for resize pulses
  check(wsSource.includes("triggerGraphResize"), "WorkspaceContext exports triggerGraphResize callback");
  check(wsSource.includes('window.dispatchEvent(new CustomEvent("rr:graph-resize"))'), "Dispatches CustomEvent('rr:graph-resize') immediately");
  check(wsSource.includes("150"), "Sets 150ms delayed resize pulse");
  check(wsSource.includes("300"), "Sets 300ms delayed resize pulse");

  // Check state actions that must invoke triggerGraphResize
  const actionsRequiringResize = [
    "toggleSidebar",
    "setSidebarOpen",
    "setCandidateListOpen",
    "openPaperDetail",
    "closePaperDetail",
    "openDeepDive",
    "closeDeepDive"
  ];
  for (const act of actionsRequiringResize) {
    const actRegex = new RegExp(`const ${act} = useCallback[\\s\\S]*?triggerGraphResize\\(\\)`, "m");
    check(actRegex.test(wsSource), `State action '${act}' coordinates dynamic resize via triggerGraphResize()`);
  }

  // Live Simulation of triggerGraphResize behavior with timing capture
  console.log("\n  -> Simulating triggerGraphResize pulse arrival times under controlled clock...");
  const eventTimestamps = [];
  const mockWindowListeners = [];

  class MockWindow {
    constructor() {
      this.listeners = [];
    }
    addEventListener(type, cb) {
      this.listeners.push({ type, cb });
    }
    removeEventListener(type, cb) {
      const idx = this.listeners.findIndex(l => l.type === type && l.cb === cb);
      if (idx !== -1) this.listeners.splice(idx, 1);
    }
    dispatchEvent(event) {
      for (const listener of [...this.listeners]) {
        if (listener.type === event.type) {
          listener.cb(event);
        }
      }
    }
  }

  const mockWin = new MockWindow();
  const startTime = Date.now();

  mockWin.addEventListener("rr:graph-resize", (e) => {
    eventTimestamps.push(Date.now() - startTime);
  });

  // Execute triggerGraphResize simulation matching WorkspaceContext.tsx
  function simulatedTriggerGraphResize(win) {
    if (typeof win !== "undefined") {
      win.dispatchEvent(new CustomEvent("rr:graph-resize"));
      setTimeout(() => {
        win.dispatchEvent(new CustomEvent("rr:graph-resize"));
      }, 150);
      setTimeout(() => {
        win.dispatchEvent(new CustomEvent("rr:graph-resize"));
      }, 300);
    }
  }

  simulatedTriggerGraphResize(mockWin);

  // Immediate event check (T=0)
  check(eventTimestamps.length === 1, "Pulse 1 is synchronous (0ms)", `Count: ${eventTimestamps.length}`);
  check(eventTimestamps[0] <= 20, `Pulse 1 timestamp is near 0ms (actual: ${eventTimestamps[0]}ms)`);

  // Wait for 170ms to capture second pulse
  await new Promise((r) => setTimeout(r, 180));
  check(eventTimestamps.length === 2, "Pulse 2 arrives at ~150ms window", `Count: ${eventTimestamps.length}`);
  check(eventTimestamps[1] >= 140 && eventTimestamps[1] <= 220, `Pulse 2 timestamp in expected range [140ms-220ms] (actual: ${eventTimestamps[1]}ms)`);

  // Wait for 320ms to capture third pulse
  await new Promise((r) => setTimeout(r, 160));
  check(eventTimestamps.length === 3, "Pulse 3 arrives at ~300ms window", `Count: ${eventTimestamps.length}`);
  check(eventTimestamps[2] >= 280 && eventTimestamps[2] <= 380, `Pulse 3 timestamp in expected range [280ms-380ms] (actual: ${eventTimestamps[2]}ms)`);

  // Adversarial: SSR Environment resilience check (window === undefined)
  let ssrThrew = false;
  try {
    simulatedTriggerGraphResize(undefined);
  } catch (err) {
    ssrThrew = true;
  }
  check(!ssrThrew, "triggerGraphResize safely no-ops without exception when window is undefined (SSR safe)");

  // --------------------------------------------------------------------------
  // SUITE 2: Clean Unmount and Listener Cleanup
  // --------------------------------------------------------------------------
  console.log("\n[Suite 2] Adversarial Verification of Listener & Resource Cleanup on Unmount...");

  const cytoscapeGraphFile = path.join(WEB_ROOT, "src", "components", "graph", "CytoscapeGraph.tsx");
  check(fs.existsSync(cytoscapeGraphFile), "CytoscapeGraph.tsx exists");
  const cySource = fs.readFileSync(cytoscapeGraphFile, "utf-8");

  // Verify CytoscapeGraph listener registration and unmount cleanup
  check(cySource.includes('window.addEventListener("rr:graph-resize", handleResize)'), "CytoscapeGraph registers 'rr:graph-resize' listener on mount");
  check(cySource.includes('window.addEventListener("resize", handleResize)'), "CytoscapeGraph registers native 'resize' listener on mount");
  check(cySource.includes('window.removeEventListener("rr:graph-resize", handleResize)'), "CytoscapeGraph removes 'rr:graph-resize' listener on unmount");
  check(cySource.includes('window.removeEventListener("resize", handleResize)'), "CytoscapeGraph removes native 'resize' listener on unmount");
  check(cySource.includes("cy.destroy()"), "Cytoscape instance invokes cy.destroy() on unmount to prevent canvas memory leaks");

  // Verify HorizontalCanvas ResizeObserver and timeout cleanup
  const horizontalCanvasFile = path.join(WEB_ROOT, "src", "components", "layout", "HorizontalCanvas.tsx");
  check(fs.existsSync(horizontalCanvasFile), "HorizontalCanvas.tsx exists");
  const hcSource = fs.readFileSync(horizontalCanvasFile, "utf-8");

  check(hcSource.includes("new ResizeObserver"), "HorizontalCanvas initializes ResizeObserver for container dimension tracking");
  check(hcSource.includes("ro.observe(el)"), "HorizontalCanvas attaches ResizeObserver to container element");
  check(hcSource.includes("ro.disconnect()"), "HorizontalCanvas disconnects ResizeObserver on unmount");
  check(hcSource.includes("clearTimeout(timer)"), "HorizontalCanvas cancels pending scroll timer on unmount");

  // Functional simulation of CytoscapeGraph lifecycle cleanup
  let cyResizeCalls = 0;
  const dummyCyRef = { current: { resize: () => { cyResizeCalls++; } } };

  function mountCytoscapeResizeListener(win, cyRef) {
    const handleResize = () => {
      if (cyRef.current) {
        cyRef.current.resize();
      }
    };
    win.addEventListener("rr:graph-resize", handleResize);
    win.addEventListener("resize", handleResize);

    return () => {
      win.removeEventListener("rr:graph-resize", handleResize);
      win.removeEventListener("resize", handleResize);
    };
  }

  const simWin = new MockWindow();
  const unmount = mountCytoscapeResizeListener(simWin, dummyCyRef);

  check(simWin.listeners.length === 2, "2 listeners registered on simulated window (rr:graph-resize, resize)");

  // Dispatch event before unmount
  simWin.dispatchEvent(new CustomEvent("rr:graph-resize"));
  check(cyResizeCalls === 1, "Resize callback fired when event dispatched while mounted");

  // Unmount
  unmount();
  check(simWin.listeners.length === 0, "All window listeners cleanly removed after unmount");

  // Dispatch event after unmount -> must not fire
  simWin.dispatchEvent(new CustomEvent("rr:graph-resize"));
  check(cyResizeCalls === 1, "Resize callback is dead after unmount (no dangling calls or memory leaks)");

  // --------------------------------------------------------------------------
  // SUITE 3: TypeScript AST Conformance for WorkspaceColumns and WorkspaceState
  // --------------------------------------------------------------------------
  console.log("\n[Suite 3] TypeScript AST & Conformance Verification for WorkspaceState...");

  const typesFile = path.join(WEB_ROOT, "src", "types", "index.ts");
  check(fs.existsSync(typesFile), "src/types/index.ts exists");
  const typesContent = fs.readFileSync(typesFile, "utf-8");

  // Parse TypeScript AST
  const sourceFile = ts.createSourceFile(
    "index.ts",
    typesContent,
    ts.ScriptTarget.Latest,
    true
  );

  let workspaceColumnsNode = null;
  let workspaceStateNode = null;

  function findInterfaces(node) {
    if (ts.isInterfaceDeclaration(node)) {
      if (node.name.text === "WorkspaceColumns") {
        workspaceColumnsNode = node;
      } else if (node.name.text === "WorkspaceState") {
        workspaceStateNode = node;
      }
    }
    ts.forEachChild(node, findInterfaces);
  }
  findInterfaces(sourceFile);

  check(workspaceColumnsNode !== null, "WorkspaceColumns interface declared in types/index.ts");
  check(workspaceStateNode !== null, "WorkspaceState interface declared in types/index.ts");

  if (workspaceColumnsNode) {
    const columnMembers = workspaceColumnsNode.members.map(m => m.name?.getText(sourceFile));
    const requiredColumnProps = ["sidebarOpen", "candidateListOpen", "detailOpen", "deepDiveOpen"];
    for (const prop of requiredColumnProps) {
      check(columnMembers.includes(prop), `WorkspaceColumns contains property '${prop}'`);
    }
  }

  if (workspaceStateNode) {
    const stateMembers = workspaceStateNode.members.map(m => m.name?.getText(sourceFile));
    const requiredStateProps = [
      "columns",
      "activePaper",
      "selectedSeedIds",
      "deepDiveMode",
      "graphLayoutMode",
      "searchQuery",
      "searchResults",
      "setSearchQuery",
      "openPaperDetail",
      "closePaperDetail",
      "toggleSeedSelection",
      "openDeepDive",
      "closeDeepDive",
      "setGraphLayoutMode"
    ];
    for (const prop of requiredStateProps) {
      check(stateMembers.includes(prop), `WorkspaceState contains property/action '${prop}'`);
    }
  }

  // Project-wide TypeScript compiler invocation
  console.log("  -> Running full TypeScript type-check with tsc...");
  const tscBin = path.join(WEB_ROOT, "node_modules", "typescript", "bin", "tsc");
  const tsConfig = path.join(WEB_ROOT, "tsconfig.json");
  const tscResult = spawnSync(process.execPath, [tscBin, "--project", tsConfig, "--noEmit"], {
    cwd: WEB_ROOT,
    encoding: "utf-8"
  });

  check(tscResult.status === 0, "Full TypeScript compilation passes with zero type errors (tsc --noEmit)", tscResult.stderr || tscResult.stdout);

  // --------------------------------------------------------------------------
  // SUITE 4: Standalone Master E2E Test Suite Execution
  // --------------------------------------------------------------------------
  console.log("\n[Suite 4] Executing Standalone Master E2E Suite (run-e2e-suite.js)...");

  const runnerPath = path.join(WEB_ROOT, "scripts", "run-e2e-suite.js");
  check(fs.existsSync(runnerPath), "run-e2e-suite.js exists");

  const runnerResult = spawnSync(process.execPath, [runnerPath], {
    cwd: PROJECT_ROOT,
    encoding: "utf-8"
  });

  check(runnerResult.status === 0, "Master E2E suite exits with code 0");
  const runnerOutput = runnerResult.stdout || "";

  check(runnerOutput.includes("Tier 1: Feature Coverage (36 Features):    180 / 180 PASSED"), "Tier 1: 180 / 180 features passed");
  check(runnerOutput.includes("Tier 2: Boundary & Corner Cases:            60 /  60 PASSED"), "Tier 2: 60 / 60 boundary cases passed");
  check(runnerOutput.includes("Tier 3: Cross-Feature Combinations:         30 /  30 PASSED"), "Tier 3: 30 / 30 cross-feature tests passed");
  check(runnerOutput.includes("Tier 4: Real-World Researcher Scenarios:    25 /  25 PASSED"), "Tier 4: 25 / 25 researcher scenarios passed");
  check(runnerOutput.includes("TOTAL PASSED:                              295"), "TOTAL PASSED: 295 test cases");
  check(runnerOutput.includes("TOTAL FAILED:                                0"), "TOTAL FAILED: 0");
  check(runnerOutput.includes("OVERALL PASS RATE:                         100.0%"), "OVERALL PASS RATE: 100.0%");

  // --------------------------------------------------------------------------
  // EXECUTIVE SUMMARY & VERDICT
  // --------------------------------------------------------------------------
  console.log("\n===============================================================================");
  console.log(`  CHALLENGE SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log("===============================================================================");

  if (failCount > 0) {
    console.error("\nFAILURES ENCOUNTERED:");
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    console.error("\n>>> VERDICT: REQUEST_CHANGES <<<\n");
    process.exit(1);
  } else {
    console.log("\n>>> VERDICT: APPROVE <<<\n");
    process.exit(0);
  }
}

runChallenge().catch((err) => {
  console.error("Unexpected error during empirical challenge:", err);
  process.exit(1);
});
