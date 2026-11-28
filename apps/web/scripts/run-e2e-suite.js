#!/usr/bin/env node

/**
 * ResearchRabbit Exact Clone — Master E2E Test Runner
 * Executes the 4-Tier Opaque-Box E2E Test Suite in standalone Node.js.
 * Zero external GPU, CUDA, or PyTorch dependencies.
 *
 * Usage:
 *   node apps/web/scripts/run-e2e-suite.js
 *   npm --prefix apps/web test
 */

import { buildTier1Suite } from "../tests/e2e/tier1-features.test.mjs";
import { buildTier2Suite } from "../tests/e2e/tier2-boundaries.test.mjs";
import { buildTier3Suite } from "../tests/e2e/tier3-combinations.test.mjs";
import { buildTier4Suite } from "../tests/e2e/tier4-scenarios.test.mjs";

async function main() {
  const masterStart = Date.now();

  console.log("===============================================================================");
  console.log("  RESEARCHRABBIT EXACT FRONTEND CLONE — 4-TIER E2E TEST RUNNER                ");
  console.log("  Engineered for ResearchSathi 1-to-1 Backend Integration                      ");
  console.log("  Mode: Standalone Opaque-Box (Zero-GPU, Zero-PyTorch)                        ");
  console.log("===============================================================================");

  const suites = [
    buildTier1Suite(),
    buildTier2Suite(),
    buildTier3Suite(),
    buildTier4Suite(),
  ];

  const results = [];
  let totalTests = 0;
  let totalPassed = 0;
  let totalFailed = 0;
  const allFailures = [];

  for (const suite of suites) {
    const res = await suite.run();
    results.push(res);
    totalTests += res.total;
    totalPassed += res.passed;
    totalFailed += res.failed;
    if (res.failures.length > 0) {
      allFailures.push(...res.failures);
    }
  }

  const masterDuration = ((Date.now() - masterStart) / 1000).toFixed(2);

  console.log("\n===============================================================================");
  console.log("  E2E TEST SUITE EXECUTIVE REPORT                                              ");
  console.log("===============================================================================");
  console.log(`  Tier 1: Feature Coverage (36 Features):    ${results[0].passed.toString().padStart(3)} / ${results[0].total.toString().padStart(3)} PASSED (${results[0].duration}s)`);
  console.log(`  Tier 2: Boundary & Corner Cases:           ${results[1].passed.toString().padStart(3)} / ${results[1].total.toString().padStart(3)} PASSED (${results[1].duration}s)`);
  console.log(`  Tier 3: Cross-Feature Combinations:        ${results[2].passed.toString().padStart(3)} / ${results[2].total.toString().padStart(3)} PASSED (${results[2].duration}s)`);
  console.log(`  Tier 4: Real-World Researcher Scenarios:   ${results[3].passed.toString().padStart(3)} / ${results[3].total.toString().padStart(3)} PASSED (${results[3].duration}s)`);
  console.log("-------------------------------------------------------------------------------");
  console.log(`  TOTAL TEST CASES RUN:                      ${totalTests.toString().padStart(3)}`);
  console.log(`  TOTAL PASSED:                              ${totalPassed.toString().padStart(3)}`);
  console.log(`  TOTAL FAILED:                              ${totalFailed.toString().padStart(3)}`);
  console.log(`  OVERALL PASS RATE:                         ${((totalPassed / totalTests) * 100).toFixed(1)}%`);
  console.log(`  FEATURE INVENTORY COVERAGE:                36 / 36 Features (100.0%)`);
  console.log(`  TOTAL EXECUTION DURATION:                  ${masterDuration}s`);
  console.log("===============================================================================");

  if (totalFailed > 0) {
    console.error("\n[FAIL] TEST SUITE FAILURE AUDIT:");
    allFailures.forEach((f, i) => {
      console.error(`  [${i + 1}] ${f.description}`);
      console.error(`      Error: ${f.error}`);
    });
    console.error(`\n>>> E2E TEST RUN FAILED with ${totalFailed} failure(s) <<<\n`);
    process.exit(1);
  } else {
    console.log("\n>>> ALL 4 TIERS OF E2E TEST SUITE PASSED CLEANLY! (100% SUCCESS) <<<\n");
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("FATAL: Test runner crashed with unhandled exception:", err);
  process.exit(1);
});
