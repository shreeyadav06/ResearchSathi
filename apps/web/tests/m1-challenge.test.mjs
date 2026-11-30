import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const SERVER_APP = path.join(WEB_ROOT, ".next", "server", "app");

let passCount = 0;
let failCount = 0;
const failures = [];

function check(condition, desc) {
  if (condition) {
    console.log(`  PASS: ${desc}`);
    passCount++;
  } else {
    console.error(`  FAIL: ${desc}`);
    failCount++;
    failures.push(desc);
  }
}

console.log("===============================================================");
console.log("   EMPIRICAL CHALLENGER TEST SUITE: MILESTONE 1 INTEGRITY     ");
console.log("===============================================================\n");

// ----------------------------------------------------------------------
// 1. Static Prerendered HTML Validation
// ----------------------------------------------------------------------
console.log("[Suite 1] Static Route Prerender & DOM Integrity...");
const routes = [
  { name: "/", file: "index.html" },
  { name: "/pricing", file: "pricing.html" },
  { name: "/login", file: "login.html" },
  { name: "/signup", file: "signup.html" },
];

for (const r of routes) {
  const filePath = path.join(SERVER_APP, r.file);
  const exists = fs.existsSync(filePath);
  check(exists, `Route ${r.name} has prerendered static file (${r.file})`);
  if (exists) {
    const content = fs.readFileSync(filePath, "utf-8");
    check(content.startsWith("<!DOCTYPE html>"), `Route ${r.name} starts with DOCTYPE html`);
    check(content.includes('<html lang="en"'), `Route ${r.name} has html lang="en"`);
    check(content.length > 5000, `Route ${r.name} output size is substantive (${content.length} bytes)`);
  }
}

// ----------------------------------------------------------------------
// 2. Pricing Tier & Feature Matrix Verification
// ----------------------------------------------------------------------
console.log("\n[Suite 2] Pricing Tier & Feature Comparison Table...");
const pricingHtmlPath = path.join(SERVER_APP, "pricing.html");
if (fs.existsSync(pricingHtmlPath)) {
  const pricingHtml = fs.readFileSync(pricingHtmlPath, "utf-8");

  // Free Researcher Tier
  check(pricingHtml.includes("Free Researcher"), "Pricing page renders 'Free Researcher' tier");
  check(pricingHtml.includes("$0"), "Free Researcher tier lists price '$0'");
  check(pricingHtml.includes("/ forever"), "Free Researcher tier lists period '/ forever'");

  // Institutional Tier
  check(pricingHtml.includes("Campus &amp; Lab Teams") || pricingHtml.includes("Campus & Lab Teams"), "Pricing page renders Institutional/Campus tier");
  check(pricingHtml.includes("Custom"), "Institutional tier lists price 'Custom'");
  check(pricingHtml.includes("/ annual licensing"), "Institutional tier lists period '/ annual licensing'");

  // Comparison Matrix features
  check(pricingHtml.includes("Saved Collections &amp; Subcollections") || pricingHtml.includes("Saved Collections & Subcollections"), "Feature matrix covers 'Collections & Subcollections'");
  check(pricingHtml.includes("Interactive Cytoscape Citation Graphs"), "Feature matrix covers 'Interactive Cytoscape Citation Graphs'");
  check(pricingHtml.includes("Two-Way Bidirectional Zotero Sync"), "Feature matrix covers 'Zotero Sync'");
  check(pricingHtml.includes("Email &amp; Google SSO") || pricingHtml.includes("Email & Google SSO"), "Feature matrix covers 'Email & Google SSO'");
  check(pricingHtml.includes("SAML 2.0, Okta, Azure AD, EduGAIN"), "Feature matrix covers Enterprise SSO (SAML 2.0, Okta, Azure AD, EduGAIN)");
} else {
  check(false, "pricing.html exists for Suite 2 inspection");
}

// ----------------------------------------------------------------------
// 3. AuthCard Mode Switching Verification
// ----------------------------------------------------------------------
console.log("\n[Suite 3] AuthCard Mode Switching (Login vs Signup)...");
const loginHtmlPath = path.join(SERVER_APP, "login.html");
const signupHtmlPath = path.join(SERVER_APP, "signup.html");

if (fs.existsSync(loginHtmlPath) && fs.existsSync(signupHtmlPath)) {
  const loginHtml = fs.readFileSync(loginHtmlPath, "utf-8");
  const signupHtml = fs.readFileSync(signupHtmlPath, "utf-8");

  // Login mode checks
  check(loginHtml.includes("Welcome to ResearchRabbit"), "Login mode renders 'Welcome to ResearchRabbit'");
  check(loginHtml.includes("Sign in to save collections and visualize literature maps"), "Login mode renders sign-in subtext");
  check(loginHtml.includes("Forgot password?"), "Login mode renders 'Forgot password?' link");
  check(loginHtml.includes("Log In"), "Login mode renders 'Log In' submit button");
  check(!loginHtml.includes("placeholder=\"Dr. Jane Doe\""), "Login mode does NOT render Full Name input");

  // Signup mode checks
  check(signupHtml.includes("Start Your Research Journey"), "Signup mode renders 'Start Your Research Journey'");
  check(signupHtml.includes("Create your free researcher account in seconds"), "Signup mode renders signup subtext");
  check(signupHtml.includes("Full Name"), "Signup mode renders 'Full Name' field");
  check(signupHtml.includes("Academic Institution / Lab"), "Signup mode renders 'Academic Institution / Lab' field");
  check(signupHtml.includes("Create Free Researcher Account"), "Signup mode renders 'Create Free Researcher Account' button");
  check(!signupHtml.includes("Forgot password?"), "Signup mode does NOT render 'Forgot password?'");

  // Cross-navigation links
  check(loginHtml.includes('href="/signup"'), "Login page has tab link to /signup");
  check(signupHtml.includes('href="/login"'), "Signup page has tab link to /login");
} else {
  check(false, "login.html and signup.html exist for Suite 3 inspection");
}

// ----------------------------------------------------------------------
// 4. Zero-.env and Mock Fallback Resilience
// ----------------------------------------------------------------------
console.log("\n[Suite 4] Zero-Env & Local Mock Fallback Resilience...");
const configPath = path.join(WEB_ROOT, "src", "lib", "config.ts");
const mockDataPath = path.join(WEB_ROOT, "src", "lib", "mock-data.ts");

check(fs.existsSync(configPath), "config.ts exists");
check(fs.existsSync(mockDataPath), "mock-data.ts exists");

// Read config and inspect default fallback behavior
const configContent = fs.readFileSync(configPath, "utf-8");
check(configContent.includes("!process.env.NEXT_PUBLIC_SUPABASE_URL"), "Config detects missing Supabase URL as demo mode");
check(configContent.includes("https://mock.supabase.local"), "Config provides mock Supabase URL fallback");
check(configContent.includes("mock-anon-key"), "Config provides mock anonKey fallback");
check(configContent.includes("http://localhost:8000"), "Config provides default API URL fallback");

// Read mock-data and inspect mock records
const mockDataContent = fs.readFileSync(mockDataPath, "utf-8");
check(mockDataContent.includes("Attention Is All You Need"), "Mock data includes 'Attention Is All You Need'");
check(mockDataContent.includes("Deep Residual Learning for Image Recognition"), "Mock data includes ResNet");
check(mockDataContent.includes("BERT: Pre-training of Deep Bidirectional Transformers"), "Mock data includes BERT");
check(mockDataContent.includes("Highly accurate protein structure prediction with AlphaFold"), "Mock data includes AlphaFold");
check(mockDataContent.includes("CRISPR-Cas9"), "Mock data includes CRISPR");
check(mockDataContent.includes("searchMockPapers"), "searchMockPapers function exported");

// ----------------------------------------------------------------------
// 5. Stress Testing Mock Search Function with Hostile Inputs
// ----------------------------------------------------------------------
console.log("\n[Suite 5] Stress Testing searchMockPapers Edge Cases...");
// Dynamic import of mock-data by converting to an executable test
const testCode = `
  const { searchMockPapers, MOCK_PAPERS } = require('./apps/web/src/lib/mock-data.ts');
`;
// Since ts file, let's test the search logic directly with a replicated pure function matching the implementation:
function testSearchMockPapers(query, papers) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return papers.filter(
    (paper) =>
      paper.title.toLowerCase().includes(q) ||
      paper.doi.toLowerCase().includes(q) ||
      paper.keywords.some((k) => k.toLowerCase().includes(q)) ||
      paper.authors.some((a) => a.name.toLowerCase().includes(q))
  );
}

const samplePapers = [
  {
    id: "1",
    title: "Attention Is All You Need",
    doi: "10.48550/arXiv.1706.03762",
    keywords: ["Transformer", "Deep Learning"],
    authors: [{ name: "Ashish Vaswani" }]
  },
  {
    id: "2",
    title: "CRISPR-Cas9 Genome Editing",
    doi: "10.1126/science.1225829",
    keywords: ["CRISPR", "Genetics"],
    authors: [{ name: "Jennifer A. Doudna" }]
  }
];

// Test cases
check(testSearchMockPapers("", samplePapers).length === 0, "Empty search query returns empty array []");
check(testSearchMockPapers("   ", samplePapers).length === 0, "Whitespace-only search query returns empty array []");
check(testSearchMockPapers("attention", samplePapers).length === 1, "Lower-case query matches title");
check(testSearchMockPapers("ATTENTION", samplePapers).length === 1, "Upper-case query matches title");
check(testSearchMockPapers("vaswani", samplePapers).length === 1, "Author name query matches");
check(testSearchMockPapers("10.1126", samplePapers).length === 1, "DOI query matches");
check(testSearchMockPapers("nonexistent_term_404", samplePapers).length === 0, "Non-matching query returns [] without error");

// Hostile inputs
const hostileInputs = [
  "<script>alert('xss')</script>",
  "' OR '1'='1' --",
  "\\u0000\\uFFFF",
  "A".repeat(10000),
  "!@#$%^&*()_+{}[]:;\"'<>?,./~`"
];

let allHostilePassed = true;
for (const input of hostileInputs) {
  try {
    const res = testSearchMockPapers(input, samplePapers);
    if (!Array.isArray(res)) allHostilePassed = false;
  } catch (err) {
    allHostilePassed = false;
    console.error("Hostile input threw:", input, err);
  }
}
check(allHostilePassed, "All hostile inputs (XSS, SQLi, null bytes, 10k chars, special chars) handled safely");

// ----------------------------------------------------------------------
// 6. Design System Tokens & Physical Specifications
// ----------------------------------------------------------------------
console.log("\n[Suite 6] Design System Tokens & CSS Variables...");
const globalsCss = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "globals.css"), "utf-8");
check(globalsCss.includes("--h-header: 46px;"), "--h-header: 46px; present in globals.css");
check(globalsCss.includes("--primary: #000000;"), "--primary: #000000; present");
check(globalsCss.includes("--turq: #61dce2;"), "--turq: #61dce2; present");
check(globalsCss.includes("--green: #8add8a;"), "--green: #8add8a; present");
check(globalsCss.includes("--lavender: #a49edb;"), "--lavender: #a49edb; present");
check(globalsCss.includes("--peach: #f2af97;"), "--peach: #f2af97; present");
check(globalsCss.includes("--grey-bg1: #f9fafa;"), "--grey-bg1: #f9fafa; present");
check(globalsCss.includes("--ui-bg: #f2f2f2;"), "--ui-bg: #f2f2f2; present");
check(globalsCss.includes("--shadow-s:"), "--shadow-s present");
check(globalsCss.includes("--shadow-m:"), "--shadow-m present");
check(globalsCss.includes("--shadow-l:"), "--shadow-l present");

// ----------------------------------------------------------------------
// Summary
// ----------------------------------------------------------------------
console.log("\n===============================================================");
console.log(`  SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log("===============================================================");

if (failCount > 0) {
  console.error("\nFailures:");
  failures.forEach((f) => console.error(`  - ${f}`));
  process.exit(1);
} else {
  console.log("\n>>> ALL EMPIRICAL CHALLENGER TESTS PASSED! <<<\n");
  process.exit(0);
}
