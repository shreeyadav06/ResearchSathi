#!/usr/bin/env node

/**
 * Module 1 Verification Script
 * Validates Design Tokens, CSS Variables, Typography,
 * Prerendered Route HTML, and Navigation Elements.
 */

const fs = require("fs");
const path = require("path");

const WEB_ROOT = path.resolve(__dirname, "..");
let passCount = 0;
let failCount = 0;

function assert(condition, testName, details = "") {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${testName}${details ? ` -> ${details}` : ""}`);
    failCount++;
  }
}

console.log("=================================================");
console.log("  ResearchRabbit Clone — Module 1 Verification  ");
console.log("=================================================\n");

// 1. Verify Design Tokens in globals.css
console.log("[1/5] Checking CSS variables in globals.css...");
const globalsCssPath = path.join(WEB_ROOT, "src", "app", "globals.css");
assert(fs.existsSync(globalsCssPath), "globals.css exists");
const globalsCss = fs.readFileSync(globalsCssPath, "utf-8");

const requiredCssVars = [
  "--h-header: 46px;",
  "--primary: #000000;",
  "--secondary: #333333;",
  "--tertiary: #777777;",
  "--turq: #61dce2;",
  "--green: #8add8a;",
  "--lavender: #a49edb;",
  "--peach: #f2af97;",
  "--grey-bg1: #f9fafa;",
  "--ui-bg: #f2f2f2;",
  "--shadow-s:",
  "--shadow-m:",
  "--shadow-l:",
];

for (const cssVar of requiredCssVars) {
  assert(
    globalsCss.includes(cssVar),
    `CSS variable '${cssVar.split(":")[0]}' defined with expected value`,
    `Expected pattern: ${cssVar}`
  );
}

// 2. Verify Tailwind Config Tokens
console.log("\n[2/5] Checking Tailwind configuration...");
const tailwindConfigPath = path.join(WEB_ROOT, "tailwind.config.ts");
assert(fs.existsSync(tailwindConfigPath), "tailwind.config.ts exists");
const tailwindConfig = fs.readFileSync(tailwindConfigPath, "utf-8");

const tailwindRequiredTokens = [
  'header: "46px"',
  "#61dce2",
  "#8add8a",
  "#a49edb",
  "#f2af97",
  '"rr-s"',
  '"rr-m"',
  '"rr-l"',
  "Plus Jakarta Sans",
];

for (const token of tailwindRequiredTokens) {
  assert(
    tailwindConfig.includes(token),
    `Tailwind config defines ${token}`
  );
}

// 3. Verify Layout and Font Configuration
console.log("\n[3/5] Checking Root Layout & Typography...");
const layoutPath = path.join(WEB_ROOT, "src", "app", "layout.tsx");
assert(fs.existsSync(layoutPath), "layout.tsx exists");
const layoutContent = fs.readFileSync(layoutPath, "utf-8");
assert(
  layoutContent.includes("Plus_Jakarta_Sans") &&
    layoutContent.includes("next/font/google"),
  "Plus Jakarta Sans font loaded via next/font/google"
);
assert(
  layoutContent.includes("globals.css"),
  "globals.css imported in RootLayout"
);

// 4. Verify Route Generation & Prerendered Content
console.log("\n[4/5] Checking Prerendered HTML Routes...");
const serverAppPath = path.join(WEB_ROOT, ".next", "server", "app");

const routesToCheck = [
  { file: "index.html", route: "/" },
  { file: "pricing.html", route: "/pricing" },
  { file: "login.html", route: "/login" },
  { file: "signup.html", route: "/signup" },
];

for (const { file, route } of routesToCheck) {
  const filePath = path.join(serverAppPath, file);
  assert(fs.existsSync(filePath), `Static HTML generated for route ${route}`);
}

const indexHtml = fs.readFileSync(path.join(serverAppPath, "index.html"), "utf-8");
assert(
  indexHtml.includes("ResearchRabbit"),
  "Landing page renders 'ResearchRabbit' brand title"
);
assert(
  indexHtml.includes("Re-imagine research with an interactive"),
  "Landing page renders Curiosity headline"
);
assert(
  indexHtml.includes("Free Forever for Researchers"),
  "Landing page renders 'Free Forever for Researchers' badge"
);
assert(
  indexHtml.includes("Visual Literature Exploration"),
  "Landing page renders Bento Card 1 (Citation Graphs)"
);
assert(
  indexHtml.includes("Follow Your Curiosity"),
  "Landing page renders Bento Card 2 (Personalized Recommendations)"
);
assert(
  indexHtml.includes("Seamless Zotero Integration"),
  "Landing page renders Bento Card 3 (Zotero Sync)"
);
assert(
  indexHtml.includes("Deep Dive Without Context Loss"),
  "Landing page renders Bento Card 4 (Deep Dive Trays)"
);
assert(
  indexHtml.includes("Harvard University") && indexHtml.includes("Stanford University"),
  "Landing page renders University Trust Strip"
);
assert(
  indexHtml.includes("Dr. Sezen Arslan"),
  "Landing page renders Verified Researcher Testimonials"
);

const pricingHtml = fs.readFileSync(path.join(serverAppPath, "pricing.html"), "utf-8");
assert(
  pricingHtml.includes("Free Researcher") && pricingHtml.includes("$0"),
  "Pricing page renders Free Researcher Tier ($0 / forever)"
);
assert(
  pricingHtml.includes("Campus &amp; Lab Teams") || pricingHtml.includes("Campus & Lab Teams"),
  "Pricing page renders Institutional & Labs Tier"
);
assert(
  pricingHtml.includes("Compare Features in Detail"),
  "Pricing page renders Feature Comparison Matrix"
);
assert(
  pricingHtml.includes("Frequently Asked Questions"),
  "Pricing page renders Pricing FAQs"
);

// 5. Verify Navigation Anchor Consistency in Prerendered DOM
console.log("\n[5/5] Checking Navigation Link Consistency...");
const requiredNavHrefs = [
  'href="/pricing"',
  'href="/login"',
  'href="/signup"',
];

for (const href of requiredNavHrefs) {
  assert(
    indexHtml.includes(href),
    `Landing page DOM contains rendered navigation link ${href}`
  );
}

console.log("\n=================================================");
console.log(`  Results: ${passCount} PASSED, ${failCount} FAILED`);
console.log("=================================================");

if (failCount > 0) {
  process.exit(1);
} else {
  console.log(">>> All Module 1 Verification Checks Succeeded! <<<");
  process.exit(0);
}
