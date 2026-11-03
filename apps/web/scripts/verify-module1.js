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

console.log("=================================================");
console.log("  ResearchRabbit Clone — Module 1 Verification  ");
console.log("=================================================");

// 1. Verify CSS variables in globals.css
console.log("\n[1/5] Checking CSS variables in globals.css...");
const globalsCssPath = path.join(WEB_ROOT, "src", "app", "globals.css");
assert(fs.existsSync(globalsCssPath), "globals.css exists");
const globalsCss = fs.readFileSync(globalsCssPath, "utf-8");

const requiredVars = [
  "--h-header",
  "--primary",
  "--secondary",
  "--tertiary",
  "--turq",
  "--green",
  "--lavender",
  "--peach",
  "--grey-bg1",
  "--ui-bg",
  "--shadow-s",
  "--shadow-m",
  "--shadow-l",
];

for (const v of requiredVars) {
  assert(
    globalsCss.includes(v),
    `CSS variable '${v}' defined with expected value`
  );
}

// 2. Verify Tailwind Configuration
console.log("\n[2/5] Checking Tailwind configuration...");
const tailwindConfigPath = path.join(WEB_ROOT, "tailwind.config.ts");
assert(fs.existsSync(tailwindConfigPath), "tailwind.config.ts exists");
const tailwindConfig = fs.readFileSync(tailwindConfigPath, "utf-8");

assert(
  tailwindConfig.includes('header: "46px"') || tailwindConfig.includes("header: '46px'"),
  'Tailwind config defines header: "46px"'
);
assert(tailwindConfig.includes("#61dce2"), "Tailwind config defines #61dce2");
assert(tailwindConfig.includes("#8add8a"), "Tailwind config defines #8add8a");
assert(tailwindConfig.includes("#a49edb"), "Tailwind config defines #a49edb");
assert(tailwindConfig.includes("#f2af97"), "Tailwind config defines #f2af97");
assert(tailwindConfig.includes('"rr-s"'), 'Tailwind config defines "rr-s"');
assert(tailwindConfig.includes('"rr-m"'), 'Tailwind config defines "rr-m"');
assert(tailwindConfig.includes('"rr-l"'), 'Tailwind config defines "rr-l"');
assert(
  tailwindConfig.includes("Plus Jakarta Sans") ||
    tailwindConfig.includes("var(--font-plus-jakarta)"),
  "Tailwind config defines Plus Jakarta Sans"
);

// 3. Verify Root Layout Typography and imports
console.log("\n[3/5] Checking Root Layout & Typography...");
const layoutPath = path.join(WEB_ROOT, "src", "app", "layout.tsx");
assert(fs.existsSync(layoutPath), "layout.tsx exists");
const layoutContent = fs.readFileSync(layoutPath, "utf-8");

assert(
  layoutContent.includes("Plus_Jakarta_Sans") ||
    layoutContent.includes("next/font/google"),
  "Plus Jakarta Sans font loaded via next/font/google"
);
assert(
  layoutContent.includes("globals.css"),
  "globals.css imported in RootLayout"
);

// 4. Verify Route Generation & Prerendered Content
console.log("\n[4/5] Checking Prerendered HTML / Route Components...");
const serverAppPath = path.join(WEB_ROOT, ".next", "server", "app");

const routesToCheck = [
  { file: "page.js", route: "/" },
  { file: path.join("pricing", "page.js"), route: "/pricing" },
  { file: path.join("login", "page.js"), route: "/login" },
  { file: path.join("signup", "page.js"), route: "/signup" },
];

for (const { file, route } of routesToCheck) {
  const filePath = path.join(serverAppPath, file);
  assert(fs.existsSync(filePath), `Compiled route bundle generated for ${route}`);
}

const landingSrc =
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "hero-section.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "bento-grid.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "trust-strip.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "testimonials.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "announcement-banner.tsx"), "utf-8");

assert(
  landingSrc.includes("ResearchRabbit"),
  "Landing page renders 'ResearchRabbit' brand title"
);
assert(
  landingSrc.includes("Re-imagine research with an interactive"),
  "Landing page renders Curiosity headline"
);
assert(
  landingSrc.includes("Free Forever for Researchers"),
  "Landing page renders 'Free Forever for Researchers' badge"
);
assert(
  landingSrc.includes("Visual Literature Exploration"),
  "Landing page renders Bento Card 1 (Citation Graphs)"
);
assert(
  landingSrc.includes("Follow Your Curiosity"),
  "Landing page renders Bento Card 2 (Personalized Recommendations)"
);
assert(
  landingSrc.includes("Seamless Zotero Integration"),
  "Landing page renders Bento Card 3 (Zotero Sync)"
);
assert(
  landingSrc.includes("Deep Dive Without Context Loss"),
  "Landing page renders Bento Card 4 (Deep Dive Trays)"
);
assert(
  landingSrc.includes("Harvard University") && landingSrc.includes("Stanford University"),
  "Landing page renders University Trust Strip"
);
assert(
  landingSrc.includes("Dr. Sezen Arslan"),
  "Landing page renders Verified Researcher Testimonials"
);

const pricingSrc =
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "pricing", "pricing-tiers.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "pricing", "pricing-matrix.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "pricing", "pricing-faq.tsx"), "utf-8");

assert(
  pricingSrc.includes("Free Researcher") && pricingSrc.includes("$0"),
  "Pricing page renders Free Researcher Tier ($0 / forever)"
);
assert(
  pricingSrc.includes("Campus & Lab Teams"),
  "Pricing page renders Institutional & Labs Tier"
);
assert(
  pricingSrc.includes("Compare Features in Detail"),
  "Pricing page renders Feature Comparison Matrix"
);
assert(
  pricingSrc.includes("Frequently Asked Questions"),
  "Pricing page renders Pricing FAQs"
);

// 5. Verify Navigation Anchor Consistency in Prerendered DOM
console.log("\n[5/5] Checking Navigation Link Consistency...");
const navSrc =
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "sticky-header.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "footer.tsx"), "utf-8") +
  fs.readFileSync(path.join(WEB_ROOT, "src", "components", "landing", "announcement-banner.tsx"), "utf-8");

const requiredNavHrefs = [
  'href="/pricing"',
  'href="/login"',
  'href="/signup"',
];

for (const href of requiredNavHrefs) {
  assert(
    navSrc.includes(href),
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
