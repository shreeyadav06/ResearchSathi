"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ShieldCheck,
  FileText,
  Layers,
  Globe,
  Languages,
  Play,
  Compass,
  FileCode2,
  LogOut,
  ExternalLink,
  ChevronRight,
  Menu,
  X,
  ArrowRight,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import { getStoredUser, logoutUser, loginAsGuest, User } from "@/lib/auth";
import "@/components/landing/LandingPage.css";

export default function HomePage() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (u) setCurrentUser(u);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    setProfileDropdownOpen(false);
  };

  const appAuthDestination = currentUser ? "/projects" : "/signup?redirect=/projects";


  return (
    <div className="rr-landing">
      {/* =================================================================== */}
      {/* 1. Flat White Navbar (Exact ResearchRabbit Header)                  */}
      {/* =================================================================== */}
      <header className="rr-nav">
        <div className="rr-container rr-nav-inner">
          {/* Brand Logo: Panda Mascot + ResearchSathi™ */}
          <Link href="/" className="rr-logo group" title="ResearchSathi Home">
            <PandaMascot size={32} interactive={true} />
            <span className="rr-logo-text">
              ResearchSathi<sup className="text-[10px] font-bold ml-0.5">™</sup>
            </span>
          </Link>



          {/* Right Action Buttons */}
          <nav className="rr-nav-actions" aria-label="Primary navigation">
            {currentUser ? (
              <>
                <Link href="/projects" className="rr-btn-black">
                  <span>Workspace</span>
                  <ArrowRight size={14} className="ml-1.5" />
                </Link>

                {/* Profile Avatar Popover Trigger */}
                <div className="rr-profile-wrapper" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setProfileDropdownOpen((v) => !v)}
                    className="rr-profile-btn"
                    aria-expanded={profileDropdownOpen}
                    aria-haspopup="true"
                    title="Scholar Workspaces & Settings"
                  >
                    {currentUser.fullName
                      ? currentUser.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()
                      : "RS"}
                  </button>

                  {/* Profile Dropdown Menu */}
                  {profileDropdownOpen && (
                    <div className="rr-profile-dropdown" role="menu">
                      <div className="p-3 bg-gray-50 rounded-xl mb-2">
                        <div className="text-xs font-bold text-black">
                          {currentUser.fullName || "Scholar Researcher"}
                        </div>
                        <div className="text-[11px] text-gray-500 truncate mt-0.5">
                          {currentUser.email || "scholar@researchsathi.org"}
                        </div>
                      </div>

                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 px-2 py-1">
                        Switch Workspace
                      </div>

                      <Link
                        href="/app"
                        className="flex items-center gap-2.5 p-2 rounded-lg text-xs font-semibold text-gray-800 hover:bg-gray-100 transition-colors"
                        onClick={() => setProfileDropdownOpen(false)}
                        role="menuitem"
                      >
                        <Compass size={16} className="text-black shrink-0" />
                        <div>
                          <div>Discovery Canvas</div>
                          <div className="text-[10px] font-normal text-gray-500">Citation graph &amp; literature matrix</div>
                        </div>
                      </Link>

                      <Link
                        href="/split-academic-workspace"
                        className="flex items-center gap-2.5 p-2 rounded-lg text-xs font-semibold text-gray-800 hover:bg-gray-100 transition-colors"
                        onClick={() => setProfileDropdownOpen(false)}
                        role="menuitem"
                      >
                        <FileCode2 size={16} className="text-black shrink-0" />
                        <div>
                          <div>Overleaf TeX IDE</div>
                          <div className="text-[10px] font-normal text-gray-500">Split manuscript &amp; Tectonic engine</div>
                        </div>
                      </Link>

                      <div className="h-px bg-gray-100 my-1.5" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex items-center gap-2 w-full p-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors text-left cursor-pointer"
                        role="menuitem"
                      >
                        <LogOut size={14} />
                        <span>Log Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const guest = await loginAsGuest();
                      setCurrentUser(guest);
                      router.push("/projects");
                    } catch {
                      router.push("/login?reason=guest_expired");
                    }
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full border border-gray-300 hover:border-black text-gray-700 hover:text-black transition-colors cursor-pointer bg-white"
                  title="Explore instantly without creating an account"
                >
                  Guest Access
                </button>
                <Link
                  href="/login"
                  className="text-xs font-semibold px-3 py-1.5 text-gray-700 hover:text-black transition-colors"
                >
                  Log In
                </Link>
                <Link href="/signup?redirect=/projects" className="rr-btn-black text-xs py-1.5 px-3.5">
                  <span>Sign Up</span>
                </Link>
              </div>
            )}

            {/* Mobile Menu Button */}
            <button
              className="md:hidden p-1.5 rounded-lg border border-gray-200"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </nav>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-gray-200 p-4 space-y-3">
            <a href="#about" className="block text-sm font-semibold text-gray-800" onClick={() => setMobileMenuOpen(false)}>About</a>
            <a href="#features" className="block text-sm font-semibold text-gray-800" onClick={() => setMobileMenuOpen(false)}>Features</a>
            <a href="#workflow" className="block text-sm font-semibold text-gray-800" onClick={() => setMobileMenuOpen(false)}>Help</a>
            <a href="#uses" className="block text-sm font-semibold text-gray-800" onClick={() => setMobileMenuOpen(false)}>Uses</a>
            <div className="pt-2 flex flex-col gap-2">
              {currentUser ? (
                <>
                  <Link href="/projects" className="rr-btn-black w-full text-center" onClick={() => setMobileMenuOpen(false)}>
                    Enter Workspace
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-center py-2 text-xs font-semibold text-red-600 bg-red-50 rounded-lg cursor-pointer"
                  >
                    Log Out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      setMobileMenuOpen(false);
                      try {
                        const guest = await loginAsGuest();
                        setCurrentUser(guest);
                        router.push("/projects");
                      } catch {
                        router.push("/login?reason=guest_expired");
                      }
                    }}
                    className="w-full text-center py-2 text-xs font-semibold text-teal-800 bg-teal-50 rounded-lg border border-teal-200 cursor-pointer"
                  >
                    Continue as Guest
                  </button>
                  <Link
                    href="/login"
                    className="w-full text-center py-2 text-xs font-semibold text-gray-800 border border-gray-200 rounded-lg"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log In
                  </Link>
                  <Link
                    href="/signup"
                    className="rr-btn-black w-full text-center"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign Up Free
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* =================================================================== */}
      {/* 2. Hero Section (Centered Layout with Panda Above Text)              */}
      {/* =================================================================== */}
      <main>
      <section className="rs-hero">
        <div className="rr-container">
          {/* Living Panda Mascot Centered Above Headline */}
          <div className="rs-hero-mascot-wrapper">
            <PandaMascot
              size={96}
              interactive={true}
              priority={true}
            />
          </div>

          {/* Centered Editorial Serif Headline matching user's image */}
          <h1 className="rs-hero-title">
            The Multilingual Academic<br />
            <span className="rs-hero-title-highlight">Research Assistant &amp;</span><br />
            <span className="rs-hero-title-black text-black">Synthesis Engine</span>
          </h1>

          {/* Centered Subtitle */}
          <p className="rs-hero-subtitle">
            Ingest scholarly literature from arXiv &amp; Semantic Scholar, synthesize comparative matrix analyses across 50+ languages, and draft NLI-verified publication-grade manuscripts with automatic LaTeX citations.
          </p>

          {/* Centered Action Buttons */}
          <div className="rs-hero-cta-group">
            <Link href={appAuthDestination} className="rs-btn-primary">
              <span>Enter Your Workspace</span>
              <ArrowRight size={18} />
            </Link>
            <a href="#features" className="rs-btn-white">
              Explore Architecture
            </a>
          </div>

          {/* Floating Studio Visualizer Preview Card matching attached screenshot 1:1 */}
          <div className="rs-mockup-wrapper motion-card">
            <div className="rs-mockup-topbar">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
              </div>
              <span className="rs-mockup-title">
                ResearchSathi Studio &mdash; Cross-Lingual Evidence Graph &amp; Split Manuscript
              </span>
            </div>

            <div className="rs-mockup-grid">
              {/* Left Panel: arXiv Ingestion & Dense Retrieval */}
              <div className="rs-mockup-panel">
                <div className="flex items-center justify-between">
                  <span className="rs-mockup-badge rs-badge-blue">
                    <BookOpen size={12} className="mr-1 inline" /> arXiv:2403.11892 &middot; INGESTED
                  </span>
                  <span className="text-[11px] text-gray-500 font-mono">
                    CPU Extracted &lt;128ms
                  </span>
                </div>
                <h2 className="text-[15px] font-bold text-gray-900 mt-2 mb-2.5">
                  Attention Across Orthographies: Multilingual Dense Retrieval Invariance
                </h2>
                <div className="rs-mockup-code">
                  Section: Empirical Methodology (p. 4){"\n"}
                  &ldquo;We evaluate bi-encoder cosine similarity under zero-shot transfer across Hindi, German, and English. Dense embeddings maintain an 89.2% alignment score.&rdquo;
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="rs-mockup-badge rs-badge-green">
                    <ShieldCheck size={12} className="mr-1 inline" /> DEBERTA NLI: ENTAILED (98.4%)
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium">Crossref DOI Verified</span>
                </div>
              </div>

              {/* Right Panel: LaTeX Manuscript & Inline Citations */}
              <div className="rs-mockup-panel">
                <div className="flex items-center justify-between">
                  <span className="rs-mockup-badge rs-badge-green">
                    <FileText size={12} className="mr-1 inline" /> MANUSCRIPT DRAFT (LATEX EXPORT)
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium">IEEE Format</span>
                </div>
                <h2 className="text-[15px] font-bold text-gray-900 mt-2 mb-2.5">
                  Automated Literature Synthesis &amp; Matrix
                </h2>
                <p className="text-[13px] text-gray-600 leading-relaxed mb-3">
                  Recent advancements in cross-lingual representations have underscored the efficacy of bilingual dual encoders{" "}
                  <span className="bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded text-xs font-mono font-semibold">
                    [@vaswani2024]
                  </span>
                  . By decoupling surface morphology from latent semantics via multilingual MiniLM, the retrieval pipeline achieves invariant recall.
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] text-gray-500">
                  <code className="font-mono text-gray-700 bg-gray-50 px-2 py-1 rounded">
                    Equation: $E_{"{"}norm{"}"} = \frac{"{"}v_1 \cdot v_2{"}"}{"{"}\|v_1\| \|v_2\|{"}"}$
                  </code>
                  <span className="text-teal-700 font-bold bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                    KaTeX Rendered
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. Solid Black Trust Card (No Gradients)                            */}
      {/* =================================================================== */}
      <div className="rr-container" id="about">
        <div className="rr-dark-card">
          <h2 className="rr-dark-title">
            Trusted by researchers across the globe
          </h2>
          <div className="rr-trust-list">
            <span>Oxford University</span>
            <span>Cornell University</span>
            <span>Harvard University</span>
            <span>Stanford University</span>
            <span>MIT</span>
            <span>Georgetown University</span>
            <span>Penn State</span>
            <span>Cambridge</span>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 5. Alternating Feature Rows with Oval Pill Buttons                  */}
      {/* =================================================================== */}
      <section className="rr-container" id="features">
        {/* Row 1: Text Left, Graphic Right */}
        <div className="rr-feature-row">
          <div>
            <h2 className="rr-feature-title">
              Turn one paper into a map of ideas
            </h2>
            <p className="rr-feature-desc">
              Start with one paper or seed articles. ResearchSathi generates an interactive citation graph connecting references, citations, and co-authorship across global repositories in seconds.
            </p>
            <Link href={appAuthDestination} className="rr-btn-outline">
              Try a paper
            </Link>
          </div>
          <div className="rr-feature-preview motion-card">
            <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="font-extrabold text-sm text-black">Seed Article Network</div>
                <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full">Connected</span>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                &ldquo;Attention Is All You Need&rdquo; (Vaswani et al., 2017) &rarr; Expanded to 42 high-impact citation pathways with zero hallucination.
              </p>
            </div>
          </div>
        </div>

        {/* Row 2: Dark Workflow Video Showcase */}
        <div className="rr-dark-card mb-24" id="workflow">
          <h2 className="rr-dark-title">
            How to start your literature review
          </h2>
          <div className="max-w-xl mx-auto bg-white rounded-2xl p-6 text-black flex items-center justify-between shadow-lg">
            <div className="text-left">
              <div className="text-sm font-extrabold text-black">Search workflow under two minutes</div>
              <div className="text-xs text-gray-500 mt-1">Watch step-by-step interactive walkthrough</div>
            </div>
            <Link
              href={appAuthDestination}
              className="w-12 h-12 rounded-full bg-black text-white flex items-center justify-center shrink-0 hover:scale-105 transition-transform"
              title="Launch Guided Walkthrough"
              aria-label="Launch Guided Walkthrough"
            >
              <Play size={18} fill="currentColor" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Row 3: Graphic Left, Text Right */}
        <div className="rr-feature-row">
          <div className="rr-feature-preview motion-card order-2 md:order-1">
            <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="font-extrabold text-sm text-black">Zotero &amp; BibTeX Sync</div>
                <span className="text-[11px] font-bold text-green-800 bg-green-50 px-2 py-0.5 rounded-full">Synced</span>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                Seamlessly import your existing Zotero collections and sync BibTeX reference libraries directly into the Overleaf editor.
              </p>
            </div>
          </div>
          <div className="order-1 md:order-2">
            <h2 className="rr-feature-title">
              Connect your research
            </h2>
            <p className="rr-feature-desc">
              Import existing collections from Zotero, Mendeley, and BibTeX. ResearchSathi continuously recommends relevant preprints based on what you already read.
            </p>
            <Link href={appAuthDestination} className="rr-btn-outline">
              Explore pipeline
            </Link>
          </div>
        </div>

        {/* Row 4: Text Left, Graphic Right */}
        <div className="rr-feature-row">
          <div>
            <h2 className="rr-feature-title">
              Your literature recommendation engine
            </h2>
            <p className="rr-feature-desc">
              Get personalized preprint suggestions and cross-lingual matrix comparisons in real-time. Draft defendable manuscripts with verified citations.
            </p>
            <Link href={appAuthDestination} className="rr-btn-outline">
              Get recommendations
            </Link>
          </div>
          <div className="rr-feature-preview motion-card">
            <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="font-extrabold text-sm text-black">Live Synthesis Matrix</div>
                <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full">Verified</span>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                5-dimensional comparative matrix tabulating methodologies, datasets, benchmarks, and mathematical theorems.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6. Why ResearchSathi Bento in Flat Solid Pastels (Zero Gradients)    */}
      {/* =================================================================== */}
      <section className="rr-container" id="uses">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight">
            Why ResearchSathi?
          </h2>
        </div>

        <div className="rr-bento-grid">
          {/* Card 1: Solid Warm Peach/Yellow (Globe & Community) */}
          <div className="rr-bento-card pastel-yellow motion-card">
            <div className="w-full h-32 flex items-center justify-center mb-4">
              <svg className="w-28 h-28" viewBox="0 0 100 100" fill="none" stroke="#000000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="50" cy="50" r="36" fill="#fef9c3" stroke="#000000" strokeWidth="2.5" />
                <path d="M50 14 C36 28 36 72 50 86" />
                <path d="M50 14 C64 28 64 72 50 86" />
                <line x1="16" y1="42" x2="84" y2="42" />
                <line x1="16" y1="58" x2="84" y2="58" />
                {/* Community Avatars */}
                <circle cx="28" cy="28" r="6" fill="#000000" />
                <circle cx="72" cy="28" r="6" fill="#000000" />
                <circle cx="50" cy="74" r="6" fill="#000000" />
              </svg>
            </div>
            <div className="rr-bento-stat">
              Trusted by 500,000+ researchers worldwide
            </div>
          </div>

          {/* Card 2: Solid Mint (320M+ Papers & Literature) */}
          <div className="rr-bento-card pastel-mint motion-card">
            <div className="w-full h-32 flex items-center justify-center mb-4">
              <svg className="w-28 h-28" viewBox="0 0 100 100" fill="none" stroke="#000000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {/* Stack of Manuscripts */}
                <rect x="22" y="38" width="46" height="42" rx="4" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                <rect x="30" y="28" width="46" height="42" rx="4" fill="#a7f3d0" stroke="#000000" strokeWidth="2" />
                <line x1="38" y1="38" x2="66" y2="38" strokeWidth="2.5" />
                <line x1="38" y1="46" x2="62" y2="46" strokeWidth="2.5" />
                <line x1="38" y1="54" x2="56" y2="54" strokeWidth="2.5" />
                {/* Loupe / Magnifying Lens */}
                <circle cx="68" cy="62" r="14" fill="#ffffff" stroke="#000000" strokeWidth="2.5" />
                <line x1="78" y1="72" x2="88" y2="82" strokeWidth="3.5" />
                <path d="M64 58 L68 64 L72 60" stroke="#059669" strokeWidth="2" />
              </svg>
            </div>
            <div className="rr-bento-stat">
              Access over 320 million academic papers
            </div>
          </div>

          {/* Card 3: Solid Soft Lavender (University Columns & Time Saved) */}
          <div className="rr-bento-card pastel-lavender motion-card">
            <div className="w-full h-32 flex items-center justify-center mb-4">
              <svg className="w-28 h-28" viewBox="0 0 100 100" fill="none" stroke="#000000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {/* Classical University Pediment */}
                <polygon points="50,18 20,34 80,34" fill="#c4b5fd" stroke="#000000" strokeWidth="2.5" />
                <line x1="16" y1="34" x2="84" y2="34" strokeWidth="3" />
                {/* Columns */}
                <rect x="25" y="36" width="8" height="38" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                <rect x="46" y="36" width="8" height="38" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                <rect x="67" y="36" width="8" height="38" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                {/* Base */}
                <rect x="18" y="74" width="64" height="8" rx="2" fill="#ffffff" stroke="#000000" strokeWidth="2.5" />
              </svg>
            </div>
            <div className="rr-bento-stat">
              Save hundreds of hours in literature reviews
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 7. What Our Users Say (Testimonials Grid)                           */}
      {/* =================================================================== */}
      <section className="rr-container mb-24">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight">
            What our users say
          </h2>
        </div>

        <div className="rr-test-grid">
          {[
            {
              author: "Dr. Elena Rostova",
              role: "Postdoc in NLP, Oxford",
              text: "ResearchSathi completely transformed my literature reviews. The 3-column canvas and instant graph discovery saved me weeks of manual searching.",
            },
            {
              author: "Marcus Chen",
              role: "PhD Candidate, Stanford",
              text: "The split Overleaf editor with live Tectonic compilation is magical. Writing LaTeX while synthesizing cross-lingual papers in the same screen is unbeatable.",
            },
            {
              author: "Prof. Priya Nair",
              role: "Associate Professor, IIT Delhi",
              text: "Zero hallucination guarantee backed by NLI DeBERTa verification makes it a trustworthy tool for preparing peer-reviewed journal papers.",
            },
            {
              author: "Liam O'Connor",
              role: "Bioinformatics Researcher",
              text: "The interactive panda copilot is genuinely delightful and smart. Having it track queries and summarize paper matrices keeps me focused.",
            },
            {
              author: "Dr. Kenji Sato",
              role: "Senior ML Engineer",
              text: "Cross-lingual search across Japanese, German, and English papers with math-preserving translation is something no other tool can do.",
            },
            {
              author: "Sarah Jenkins",
              role: "Graduate Scholar, Cambridge",
              text: "The graph layout feels just like ResearchRabbit, but the added ability to draft and recompile TeX manuscripts right inside is game-changing.",
            },
          ].map((item, idx) => (
            <div key={idx} className="rr-test-card motion-card">
              <p className="text-xs sm:text-sm text-gray-700 leading-relaxed mb-4">
                &ldquo;{item.text}&rdquo;
              </p>
              <div>
                <div className="text-xs font-extrabold text-black">{item.author}</div>
                <div className="text-[11px] text-gray-500">{item.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* =================================================================== */}
      {/* 8. Bottom Solid Flat Lavender Banner (Panda + CTA)                 */}
      {/* =================================================================== */}
      <div className="rr-container">
        <div className="rr-lavender-banner motion-card">
          <div className="flex items-center gap-4">
            <PandaMascot size={48} withHole={false} interactive={true} />
            <span className="rr-banner-text">
              Ready to jump into your literature review?
            </span>
          </div>
          <Link href={appAuthDestination} className="rr-btn-black py-3 px-8 text-sm">
            Sign up
          </Link>
        </div>
      </div>
      </main>

      {/* =================================================================== */}
      {/* 9. Minimalist Black Footer (Solid Black, Clean Typography)          */}
      {/* =================================================================== */}
      <footer className="rr-footer">
        <div className="rr-container">
          <div className="rr-footer-grid">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <PandaMascot size={28} withHole={false} interactive={false} />
                <span className="font-extrabold text-white text-lg tracking-tight">
                  ResearchSathi<sup className="text-xs">™</sup>
                </span>
              </div>
              <p className="text-xs text-gray-300 max-w-xs leading-relaxed">
                Follow your curiosity. Jump from what you know to what you need to know.
              </p>
            </div>

            <div className="rr-footer-col">
              <h2>Product</h2>
              <ul>
                <li><Link href="/app">Discovery Canvas</Link></li>
                <li><Link href="/split-academic-workspace">Overleaf TeX IDE</Link></li>
                <li><a href="#features">Citation Graph</a></li>
                <li><a href="#workflow">Matrix Synthesis</a></li>
              </ul>
            </div>

            <div className="rr-footer-col">
              <h2>Solutions for</h2>
              <ul>
                <li><a href="#about">Universities</a></li>
                <li><a href="#about">Institutions</a></li>
                <li><a href="#about">PhD Scholars</a></li>
                <li><a href="#about">Open Source</a></li>
              </ul>
            </div>

            <div className="rr-footer-col">
              <h2>Learn</h2>
              <ul>
                <li><a href="#workflow">2-Min Tutorial</a></li>
                <li><a href="#workflow">Zotero Sync</a></li>
                <li><a href="#workflow">DOI Grounding</a></li>
                <li><a href="#workflow">NLI Auditing</a></li>
              </ul>
            </div>

            <div className="rr-footer-col">
              <h2>Help</h2>
              <ul>
                <li><a href="#about">Documentation</a></li>
                <li><a href="#about">Privacy Policy</a></li>
                <li><a href="#about">Terms of Service</a></li>
                <li><a href="https://github.com/shreeyadav06/ResearchSathi" target="_blank" rel="noopener noreferrer">GitHub</a></li>
              </ul>
            </div>
          </div>

          <div className="rr-footer-bottom">
            <span>&copy; {new Date().getFullYear()} ResearchSathi Inc. All rights reserved.</span>
            <span>Crafted for scholars worldwide.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
