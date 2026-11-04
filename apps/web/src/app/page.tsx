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
  ArrowRight,
  Menu,
  X,
  Sparkles,
  Compass,
  FileCode2,
  LogOut,
  User as UserIcon,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import { getStoredUser, logoutUser, User } from "@/lib/auth";
import "@/components/landing/LandingPage.css";

export default function HomePage() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load user session on mount
  useEffect(() => {
    const u = getStoredUser();
    if (u) setCurrentUser(u);
  }, []);

  // Dismiss dropdown on outside click or Escape key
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
    setProfileDropdownOpen(false);
    router.push("/login");
  };

  return (
    <div className="rs-landing">
      {/* --- Faint Giant Background Watermark (Vaidya-style) --- */}
      <div className="rs-watermark-text" aria-hidden="true">
        ResearchSathi
      </div>

      {/* --- Borderless Airy Top Canopy --- */}
      <header className="rs-canopy">
        <div className="rs-landing-container rs-canopy-inner">
          {/* Brand Lockup: Refined Editorial Serif + Interactive Mascot */}
          <Link href="/" className="rs-brand-lockup group" title="ResearchSathi Home">
            <PandaMascot size={36} interactive={true} />
            <div className="flex items-baseline gap-2">
              <span className="rs-brand-title">ResearchSathi</span>
              <span className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200/60 px-2 py-0.5 rounded-full tracking-wider uppercase">
                Scholar
              </span>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="rs-canopy-links">
            <a href="#features" className="rs-canopy-link">Capabilities</a>
            <a href="#workflow" className="rs-canopy-link">Workflow</a>
            <a href="#architecture" className="rs-canopy-link">Neural Core</a>
          </nav>

          {/* Top Right Actions: Workspace Button + Interactive Profile Avatar Popover */}
          <div className="rs-canopy-actions">
            <Link
              href="/app"
              className="rs-btn rs-btn-primary motion-btn"
              style={{
                minHeight: "38px",
                padding: "8px 18px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "13.5px",
                fontWeight: 600,
                borderRadius: "9999px",
              }}
            >
              <span>Workspace</span>
              <ArrowRight size={14} />
            </Link>

            {/* Profile Avatar Popover Trigger */}
            <div className="rs-profile-wrapper" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setProfileDropdownOpen((v) => !v)}
                className="rs-profile-avatar-btn"
                aria-expanded={profileDropdownOpen}
                aria-haspopup="true"
                title="Scholar Profile & Workspaces"
              >
                RS
              </button>

              {/* Interactive Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div className="rs-profile-dropdown" role="menu">
                  {/* User Header */}
                  <div className="rs-profile-header">
                    <div className="rs-profile-name">
                      {currentUser?.fullName || "Scholar Researcher"}
                    </div>
                    <div className="rs-profile-email truncate">
                      {currentUser?.email || "scholar@researchsathi.org"}
                    </div>
                  </div>

                  {/* Workspace Selection Section */}
                  <div className="rs-profile-section-label">Switch Workspace</div>

                  <Link
                    href="/app"
                    className="rs-profile-item"
                    onClick={() => setProfileDropdownOpen(false)}
                    role="menuitem"
                  >
                    <Compass size={16} className="text-teal-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-800">Discovery Canvas</div>
                      <div className="text-[11px] text-slate-500">Graph & 3-column literature synthesis</div>
                    </div>
                  </Link>

                  <Link
                    href="/split-academic-workspace"
                    className="rs-profile-item"
                    onClick={() => setProfileDropdownOpen(false)}
                    role="menuitem"
                  >
                    <FileCode2 size={16} className="text-teal-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-800">Overleaf TeX IDE</div>
                      <div className="text-[11px] text-slate-500">Split manuscript & Tectonic compilation</div>
                    </div>
                  </Link>

                  <div className="rs-profile-divider" />

                  {/* Logout Button */}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rs-profile-item logout"
                    role="menuitem"
                  >
                    <LogOut size={15} />
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              className="rs-hamburger lg:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Slide Drawer */}
        {mobileMenuOpen && (
          <div className="rs-mobile-drawer animate-in fade-in slide-in-from-top-2 duration-200">
            <a
              href="#features"
              className="rs-mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="rs-mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              Workflow
            </a>
            <a
              href="#architecture"
              className="rs-mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              Neural Core
            </a>
            <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
              <Link
                href="/app"
                className="rs-btn rs-btn-primary"
                style={{ width: "100%", textAlign: "center", justifyContent: "center" }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Enter Workspace &rarr;
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* --- Hero Section with Serif Typography & Living Mascot Panda --- */}
      <section className="rs-hero">
        <div className="rs-landing-container" style={{ textAlign: "center" }}>
          {/* Authentic Cute Panda Mascot peeking out of hole with 3D cursor tracking */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
            <PandaMascot
              size={120}
              speechBubble="Research Assistant Online"
              interactive={true}
              showSpeechOnHover={true}
            />
          </div>

          <h1 className="rs-hero-title">
            The Multilingual Academic{" "}
            <span className="rs-hero-title-highlight">Research Assistant</span> &{" "}
            <span className="rs-hero-title-highlight">Synthesis Engine</span>
          </h1>

          <p className="rs-hero-subtitle">
            Ingest scholarly literature from arXiv & Semantic Scholar, synthesize comparative matrix analyses across 50+ languages, and draft NLI-verified publication-grade manuscripts with automatic LaTeX citations.
          </p>

          <div className="rs-hero-cta-group">
            <Link
              href="/app"
              className="rs-btn rs-btn-primary motion-btn"
              style={{ padding: "14px 28px", fontSize: "15px", borderRadius: "12px", display: "inline-flex", alignItems: "center", gap: "8px" }}
            >
              <span>Enter Your Workspace</span>
              <ArrowRight size={16} />
            </Link>

            <a
              href="#features"
              className="rs-btn rs-btn-secondary motion-btn"
              style={{ padding: "14px 28px", fontSize: "15px", borderRadius: "12px" }}
            >
              Explore Architecture
            </a>
          </div>

          {/* Cross-Lingual Evidence Graph & Split Manuscript Mockup */}
          <div className="rs-mockup-wrapper motion-card" style={{ maxWidth: 860, margin: "48px auto 0" }}>
            <div className="rs-mockup-header">
              <div className="rs-mockup-dots">
                <span className="rs-dot rs-dot-red" />
                <span className="rs-dot rs-dot-yellow" />
                <span className="rs-dot rs-dot-green" />
              </div>
              <span className="rs-mockup-title">
                ResearchSathi Studio — Cross-Lingual Evidence Graph &amp; Split Manuscript
              </span>
            </div>

            <div className="rs-mockup-body" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", padding: "16px" }}>
              {/* Left Panel: Ingested Paper & Citation Claim */}
              <div className="rs-mockup-panel" style={{ textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-blue">
                    <BookOpen size={12} style={{ marginRight: 4 }} /> ARXIV:2403.11882 &middot; INGESTED
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>CPU Extracted &lt;120ms</span>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "8px 0 6px", color: "var(--text-primary)" }}>
                  Attention Across Orthographies: Multilingual Dense Retrieval Invariance
                </h3>
                <p style={{ fontSize: "12px", lineHeight: "1.5", color: "var(--text-secondary)", background: "rgba(0,0,0,0.02)", padding: "8px 10px", borderRadius: "6px", border: "1px solid rgba(0,0,0,0.04)" }}>
                  <strong style={{ color: "var(--brand-teal)" }}>Section: Empirical Methodology (p. 4)</strong><br />
                  &ldquo;We evaluate bi-encoder cosine similarity under zero-shot transfer across Hindi, German, and English. Dense embeddings maintain an 89.2% alignment score.&rdquo;
                </p>
                <div style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span className="rs-mockup-badge rs-badge-green" style={{ fontSize: "11px" }}>
                    <ShieldCheck size={12} style={{ marginRight: 4 }} /> DEBERTA NLI: ENTAILED (98.4%)
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Crossref DOI Verified
                  </span>
                </div>
              </div>

              {/* Right Panel: TipTap Manuscript & Inline Citations */}
              <div className="rs-mockup-panel" style={{ textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-green">
                    <FileText size={12} style={{ marginRight: 4 }} /> MANUSCRIPT DRAFT (LATEX EXPORT)
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>IEEE Format</span>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "8px 0 10px", color: "var(--text-primary)" }}>
                  Automated Literature Synthesis & Matrix
                </h3>
                <p style={{ fontSize: "13px", lineHeight: "1.6", color: "var(--text-secondary)", margin: 0 }}>
                  Recent advancements in cross-lingual representations have underscored the efficacy of bilingual dual encoders{" "}
                  <span
                    style={{
                      background: "rgba(13, 148, 136, 0.12)",
                      color: "var(--brand-teal)",
                      padding: "2px 6px",
                      borderRadius: "4px",
                      fontWeight: 600,
                      fontSize: "12px",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    [@vaswani2024]
                  </span>
                  . By decoupling surface morphology from latent semantics via multilingual MiniLM, the retrieval pipeline achieves invariant recall.
                </p>
                <div
                  style={{
                    marginTop: "14px",
                    padding: "8px 12px",
                    background: "rgba(0,0,0,0.02)",
                    borderRadius: "6px",
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "12px",
                    border: "1px solid rgba(0,0,0,0.04)"
                  }}
                >
                  <span style={{ fontFamily: "var(--font-serif)" }}>{"Equation: $E_{norm} = \\frac{v_1 \\cdot v_2}{\\|v_1\\| \\|v_2\\|}$"}</span>
                  <span style={{ color: "var(--brand-teal)", fontWeight: 600 }}>KaTeX Rendered</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --- Capabilities Showcase --- */}
      <section id="features" className="rs-section">
        <div className="rs-landing-container">
          <div className="rs-section-header">
            <span className="rs-section-tag">Core Architecture</span>
            <h2 className="rs-section-title">Engineered Specifically for Scholarly Discovery</h2>
            <p className="rs-section-desc">
              Standard LLMs hallucinate citations and lose mathematical fidelity.
              ResearchSathi combines dual-vector memory, hybrid lexical-dense RAG, and NLI verification.
            </p>
          </div>

          <div className="rs-features-grid">
            {[
              {
                icon: <BookOpen size={24} />,
                title: "Multi-Paper Tabbed Reader",
                text: "Read, annotate, and compare multiple PDF preprints side-by-side with CPU-safe layout extraction in <150ms.",
              },
              {
                icon: <ShieldCheck size={24} />,
                title: "NLI Citation Verification",
                text: "Every synthesized statement is evaluated by cross-encoder/nli-deberta-v3-base against extracted premises with live Crossref DOI audits.",
              },
              {
                icon: <Globe size={24} />,
                title: "Cross-Lingual Literature Matrix",
                text: "50+ language semantic alignment via MiniLM-L12-v2. Formulate queries in any language and synthesize papers published across global repositories.",
              },
              {
                icon: <Layers size={24} />,
                title: "Hybrid Dense + BM25 RAG",
                text: "Fuses 384-dimensional dense semantic cosine similarity with BM25Okapi lexical retrieval (alpha = 0.65) to capture both concept nuance and exact equation labels.",
              },
              {
                icon: <Languages size={24} />,
                title: "Math-Preserving Translation",
                text: "Translates non-English academic literature without corrupting inline LaTeX notation, tensor indices, or scientific nomenclature.",
              },
              {
                icon: <FileText size={24} />,
                title: "Publication-Grade LaTeX Export",
                text: "Compile-ready IEEE, ACM, and APA 7 exports bundled with .bib BibTeX references, KaTeX math blocks, and extracted figure artifacts.",
              },
            ].map((feature, idx) => (
              <div key={idx} className="rs-feature-card motion-card">
                <div className="rs-feature-icon">{feature.icon}</div>
                <h3 className="rs-feature-title">{feature.title}</h3>
                <p className="rs-feature-text">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --- Workflow Timeline --- */}
      <section id="workflow" className="rs-section" style={{ background: "rgba(255, 255, 255, 0.4)" }}>
        <div className="rs-landing-container">
          <div className="rs-section-header">
            <span className="rs-section-tag">Step-by-Step Flow</span>
            <h2 className="rs-section-title">From Raw Preprints to Defendable Manuscripts</h2>
            <p className="rs-section-desc">
              Three seamless phases turning hours of manual literature review into verified, structured scientific writing.
            </p>
          </div>

          <div className="rs-timeline">
            {[
              {
                num: "STAGE 01",
                title: "Ingest & Auto-Scrape",
                desc: "Input research queries or drag-and-drop PDFs. Our academic bot automatically fetches open-access papers from arXiv and Semantic Scholar.",
              },
              {
                num: "STAGE 02",
                title: "Extract Synthesis Matrix",
                desc: "ResearchSathi tabulates methodology, datasets, empirical baselines, and findings across all papers into an interactive 5-dimensional matrix.",
              },
              {
                num: "STAGE 03",
                title: "Author & Verify",
                desc: "Write within the LaTeX & block editor with automatic @ citations, NLI claim verification badges, and one-click TeX Live compilation.",
              },
            ].map((step, idx) => (
              <div key={idx} className="rs-step-card motion-card">
                <span className="rs-step-num">{step.num}</span>
                <h3 className="rs-step-title">{step.title}</h3>
                <p className="rs-step-desc">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --- Stats Strip --- */}
      <div className="rs-landing-container">
        <div className="rs-stats-strip motion-card">
          <div>
            <div className="rs-stat-number">320M+</div>
            <div className="rs-stat-label">Papers Indexed</div>
          </div>
          <div>
            <div className="rs-stat-number">50+</div>
            <div className="rs-stat-label">Languages Aligned</div>
          </div>
          <div>
            <div className="rs-stat-number">&lt;120ms</div>
            <div className="rs-stat-label">CPU Extraction</div>
          </div>
          <div>
            <div className="rs-stat-number">0</div>
            <div className="rs-stat-label">Hallucinations Policy</div>
          </div>
        </div>
      </div>

      {/* --- Final CTA Box --- */}
      <div className="rs-landing-container">
        <div className="rs-cta-box motion-card">
          <h2 className="rs-cta-title">Ready to Elevate Your Literature Review?</h2>
          <p className="rs-cta-subtitle">
            Join researchers, PhD candidates, and academics conducting rigorous, cross-lingual literature syntheses without hallucinations.
          </p>
          <div>
            <Link
              href="/app"
              className="rs-btn rs-btn-primary motion-btn"
              style={{ padding: "16px 36px", fontSize: "16px", borderRadius: "14px", display: "inline-flex", alignItems: "center", gap: "8px" }}
            >
              <span>Open Your Workspace</span>
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </div>

      {/* --- Footer with Massive Edge-to-Edge Wordmark (Adhventha-style) --- */}
      <footer className="rs-footer">
        <div className="rs-landing-container">
          <div className="rs-footer-grid">
            <div className="rs-footer-col">
              <div className="rs-brand-lockup" style={{ marginBottom: "12px" }}>
                <span className="rs-brand-title" style={{ color: "#ffffff", fontSize: "20px" }}>ResearchSathi</span>
              </div>
              <p style={{ lineHeight: 1.6, maxWidth: 280, color: "#94a3b8", fontSize: "13px" }}>
                Multilingual academic research assistant, PDF reader, and split-screen manuscript synthesis engine.
              </p>
            </div>

            <div className="rs-footer-col">
              <h4 style={{ color: "#f8fafc" }}>Platform</h4>
              <ul className="rs-footer-links">
                <li><a href="#features">Hybrid RAG</a></li>
                <li><a href="#features">NLI Verification</a></li>
                <li><a href="#features">Matrix Synthesis</a></li>
                <li><Link href="/split-academic-workspace">LaTeX &amp; Tectonic Parity</Link></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4 style={{ color: "#f8fafc" }}>Integrations</h4>
              <ul className="rs-footer-links">
                <li><a href="https://arxiv.org" target="_blank" rel="noreferrer">arXiv API</a></li>
                <li><a href="https://www.semanticscholar.org" target="_blank" rel="noreferrer">Semantic Scholar</a></li>
                <li><a href="https://www.crossref.org" target="_blank" rel="noreferrer">CrossRef REST</a></li>
                <li><a href="https://github.com/shreeyadav06/ResearchSathi" target="_blank" rel="noreferrer">GitHub Repository</a></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4 style={{ color: "#f8fafc" }}>Academic Ethics</h4>
              <ul className="rs-footer-links">
                <li><a href="#features">Zero Hallucination Policy</a></li>
                <li><a href="#features">DOI Grounding Standard</a></li>
                <li><a href="#features">Open Source MIT</a></li>
              </ul>
            </div>
          </div>

          {/* Massive Architectural Edge-to-Edge Wordmark (Adhventha Reference) */}
          <div className="rs-footer-giant-wordmark">
            RESEARCHSATHI
          </div>

          <div className="rs-footer-bottom" style={{ borderTop: "1px solid rgba(255, 255, 255, 0.08)" }}>
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              &copy; {new Date().getFullYear()} ResearchSathi. Open source under MIT License.
            </span>
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              Crafted for scholars worldwide.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
