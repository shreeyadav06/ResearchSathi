const fs = require("fs");
const path = require("path");

const WEB_ROOT = path.resolve(__dirname, "..");
let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passCount++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failCount++;
  }
}

console.log("=================================================");
console.log("  ResearchSathi — Module 1 & Theme Verification  ");
console.log("=================================================");

// 1. Verify CSS variables & 3 themes in globals.css
console.log("\n[1/5] Checking CSS variables & themes in globals.css...");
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
  "--rs-bg",
  "--rs-surface",
  "--rs-accent",
  "--rs-highlight",
];

for (const v of requiredVars) {
  assert(globalsCss.includes(v), `CSS variable '${v}' defined`);
}
assert(
  globalsCss.includes("#FFFFFF") && globalsCss.includes("#EEE4D1") && globalsCss.includes("#C4452D") && globalsCss.includes("#141413") && !globalsCss.includes("#D9C9A5"),
  "Unified Neo-Brutalist palette (#FFFFFF+DotGrid, #EEE4D1, #C4452D, #141413) defined in globals.css"
);
assert(
  !globalsCss.includes('data-theme="minimalist"') && !globalsCss.includes('data-theme="dark-glass"'),
  "Non-Neo-Brutalist minimalist and dark-glass themes removed from globals.css"
);

// 2. Verify Tailwind Configuration
console.log("\n[2/5] Checking Tailwind configuration...");
const tailwindConfigPath = path.join(WEB_ROOT, "tailwind.config.ts");
assert(fs.existsSync(tailwindConfigPath), "tailwind.config.ts exists");
const tailwindConfig = fs.readFileSync(tailwindConfigPath, "utf-8");
assert(
  tailwindConfig.includes('header: "46px"') || tailwindConfig.includes("header: '46px'"),
  'Tailwind config defines header: "46px"'
);
assert(
  tailwindConfig.includes("Plus Jakarta Sans") || tailwindConfig.includes("var(--font-plus-jakarta)"),
  "Tailwind config defines Plus Jakarta Sans"
);

// 3. Verify Root Layout Typography, Companion Panda Mascot & Assets
console.log("\n[3/5] Checking Root Layout, Mascot Component & SVG/PNG Assets...");
const layoutPath = path.join(WEB_ROOT, "src", "app", "layout.tsx");
assert(fs.existsSync(layoutPath), "layout.tsx exists");
const layoutContent = fs.readFileSync(layoutPath, "utf-8");
assert(
  layoutContent.includes("Plus_Jakarta_Sans") || layoutContent.includes("next/font/google"),
  "Plus Jakarta Sans font loaded via next/font/google"
);
assert(layoutContent.includes("globals.css"), "globals.css imported in RootLayout");
assert(layoutContent.includes('data-theme="neo-brutalism"'), 'RootLayout locks data-theme="neo-brutalism"');
assert(layoutContent.includes("FloatingMascotWidget"), "RootLayout mounts FloatingMascotWidget");
assert(
  fs.existsSync(path.join(WEB_ROOT, "src", "components", "mascot", "Mascot.tsx")) &&
  fs.existsSync(path.join(WEB_ROOT, "src", "components", "mascot", "FloatingMascotWidget.tsx")),
  "Mascot and FloatingMascotWidget components exist"
);
const requiredSvgs = [
  "panda-logo.svg",
  "panda-full.svg",
  "panda-waving.svg",
  "panda-thinking.svg",
  "panda-reading.svg",
  "panda-celebrating.svg",
  "panda-loading.svg",
  "panda-error.svg",
];
for (const svgFile of requiredSvgs) {
  const p = path.join(WEB_ROOT, "public", "assets", "mascot", svgFile);
  assert(fs.existsSync(p) && fs.statSync(p).size < 8192, `SVG asset ${svgFile} exists and is < 8 KB`);
}
for (const pngFile of ["favicon-32.png", "apple-touch-icon-180.png", "icon-512.png"]) {
  const p = path.join(WEB_ROOT, "public", "icons", pngFile);
  assert(fs.existsSync(p) && fs.statSync(p).size > 0, `PNG icon ${pngFile} exists`);
}
const mascotSrc = fs.readFileSync(path.join(WEB_ROOT, "src", "components", "mascot", "Mascot.tsx"), "utf-8");
assert(
  mascotSrc.includes("<svg") && mascotSrc.includes("rs-m-wave-arm"),
  "Mascot renders single-source-of-truth Concept B inline SVG with CSS state animation layers"
);

// 4. Verify Route Generation & Unslopified Landing Content
console.log("\n[4/5] Checking Compiled Routes & Landing Page Integrity...");
const distDir = process.env.NEXT_DIST_DIR || ".next";
const serverAppPath = path.join(WEB_ROOT, distDir, "server", "app");
const routesToCheck = [
  { file: "page.js", route: "/" },
  { file: path.join("pricing", "page.js"), route: "/pricing" },
  { file: path.join("login", "page.js"), route: "/login" },
  { file: path.join("signup", "page.js"), route: "/signup" },
  { file: path.join("projects", "page.js"), route: "/projects" },
  { file: path.join("app", "page.js"), route: "/app" },
  { file: path.join("split-academic-workspace", "page.js"), route: "/split-academic-workspace" },
];

for (const { file, route } of routesToCheck) {
  const filePath = path.join(serverAppPath, file);
  assert(fs.existsSync(filePath), `Compiled route bundle generated for ${route}`);
}

const homePageSrc = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "page.tsx"), "utf-8");
assert(homePageSrc.includes("ResearchSathi"), "Landing page renders ResearchSathi title");
assert(homePageSrc.includes("Mascot") || homePageSrc.includes("PandaMascot"), "Landing page renders Companion Panda mascot");
assert(!homePageSrc.includes("500,000+ researchers"), "Landing page strips fake 500,000+ researchers claim");
assert(!homePageSrc.includes("320 million academic papers"), "Landing page strips fake 320M papers claim");
assert(!homePageSrc.includes("Dr. Elena Rostova") && !homePageSrc.includes("Marcus Chen"), "Landing page strips dummy testimonials");

// 5. Verify Navigation Link Consistency
console.log("\n[5/5] Checking Navigation Link Consistency...");
const requiredNavHrefs = ['href="/pricing"', 'href="/login"', 'href="/signup"'];
for (const href of requiredNavHrefs) {
  assert(homePageSrc.includes(href), `Landing page contains navigation link ${href}`);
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
