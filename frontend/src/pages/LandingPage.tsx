import React, { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  LogOut,
  FolderKanban,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./LandingPage.css";

export const LandingPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const destinationRoute = user ? "/projects" : "/signup";

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="rs-landing">
      {/* --- Sticky Glass Navbar --- */}
      <nav className="rs-nav">
        <div className="rs-landing-container rs-nav-inner">
          <Link to="/" className="rs-logo-group">
            <div className="rs-logo-badge">RS</div>
            <span className="rs-logo-text">ResearchSathi</span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="rs-nav-links">
            <a href="#features" className="rs-nav-link">Capabilities</a>
            <a href="#workflow" className="rs-nav-link">Workflow</a>
            <a href="#architecture" className="rs-nav-link">Neural Core</a>
            <a href="#stats" className="rs-nav-link">Benchmarks</a>
          </div>

          {/* Desktop & Mobile Actions */}
          <div className="rs-nav-actions">
            {user ? (
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <button
                  onClick={() => navigate("/projects")}
                  className="rs-btn rs-btn-primary"
                  style={{ minHeight: "40px", padding: "8px 18px" }}
                >
                  Workspace <ArrowRight size={15} />
                </button>

                {/* Profile Pill & Dropdown */}
                <div className="rs-profile-dropdown-wrapper" ref={dropdownRef}>
                  <button
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    className="rs-profile-btn"
                    aria-label="User Account Menu"
                    aria-expanded={profileDropdownOpen}
                  >
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="Avatar" className="rs-nav-avatar" />
                    ) : (
                      <div className="rs-nav-avatar-placeholder">
                        {user.displayName ? user.displayName.charAt(0).toUpperCase() : "S"}
                      </div>
                    )}
                    <span className="rs-nav-user-name">{user.displayName || "Scholar"}</span>
                    <ChevronDown size={14} className={`rs-chevron ${profileDropdownOpen ? "open" : ""}`} />
                  </button>

                  {profileDropdownOpen && (
                    <div className="rs-profile-dropdown-menu">
                      <div className="rs-profile-dropdown-header">
                        <div className="rs-profile-dropdown-name">{user.displayName || "Scholar"}</div>
                        <div className="rs-profile-dropdown-email">{user.email || ""}</div>
                      </div>

                      <div className="rs-profile-dropdown-divider" />

                      <button
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          navigate("/projects");
                        }}
                        className="rs-profile-dropdown-item"
                      >
                        <FolderKanban size={15} />
                        <span>My Workspaces</span>
                      </button>

                      <button
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          logout();
                        }}
                        className="rs-profile-dropdown-item rs-item-danger"
                      >
                        <LogOut size={15} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <Link to="/login" className="rs-btn rs-btn-ghost">
                  Sign In
                </Link>
                <Link to="/signup" className="rs-btn rs-btn-primary">
                  Get Started <ArrowRight size={16} />
                </Link>
              </>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              className="rs-hamburger"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Slide Drawer */}
        {mobileMenuOpen && (
          <div className="rs-mobile-drawer">
            {user && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 0 14px",
                  borderBottom: "1px solid rgba(0, 0, 0, 0.08)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="Avatar" className="rs-nav-avatar" style={{ width: 34, height: 34 }} />
                  ) : (
                    <div className="rs-nav-avatar-placeholder" style={{ width: 34, height: 34 }}>
                      {user.displayName ? user.displayName.charAt(0).toUpperCase() : "S"}
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{user.displayName || "Scholar"}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{user.email}</div>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="rs-btn rs-btn-ghost"
                  style={{ color: "#EF4444", padding: "6px 10px", minHeight: 32, fontSize: 12 }}
                >
                  <LogOut size={14} style={{ marginRight: 4 }} /> Sign Out
                </button>
              </div>
            )}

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
            <a
              href="#stats"
              className="rs-mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              Benchmarks
            </a>
            <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
              {user ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate("/projects");
                  }}
                  className="rs-btn rs-btn-primary"
                  style={{ width: "100%" }}
                >
                  Enter Workspace <ArrowRight size={15} />
                </button>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="rs-btn rs-btn-secondary"
                    style={{ flex: 1 }}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    className="rs-btn rs-btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* --- Hero Section --- */}
      <section className="rs-hero">
        <div className="rs-landing-container">

          <h1 className="rs-hero-title">
            The Multilingual Academic Research Assistant &{" "}
            <span className="rs-hero-title-highlight">Synthesis Engine</span>
          </h1>

          <p className="rs-hero-subtitle">
            Ingest scholarly literature from arXiv & Semantic Scholar, synthesize
            comparative matrix analyses across 50+ languages, and draft NLI-verified
            publication-grade manuscripts with automatic LaTeX citations.
          </p>

          <div className="rs-hero-cta-group">
            <Link to={destinationRoute} className="rs-btn rs-btn-primary" style={{ padding: "14px 28px", fontSize: "16px" }}>
              {user ? "Enter Your Workspace" : "Launch Free Workspace"} <ArrowRight size={18} />
            </Link>
            <a href="#features" className="rs-btn rs-btn-secondary" style={{ padding: "14px 24px", fontSize: "15px" }}>
              Explore Architecture
            </a>
          </div>

          {/* Interactive Hero Visualizer / Mockup */}
          <div className="rs-hero-mockup-wrapper">
            <div className="rs-mockup-topbar">
              <span className="rs-dot rs-dot-red"></span>
              <span className="rs-dot rs-dot-yellow"></span>
              <span className="rs-dot rs-dot-green"></span>
              <span className="rs-mockup-title">
                ResearchSathi Studio &mdash; Cross-Lingual Evidence Graph & Split Manuscript
              </span>
            </div>

            <div className="rs-mockup-grid">
              {/* Left Panel: Paper Layout & Grounding */}
              <div className="rs-mockup-panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-blue">
                    <BookOpen size={12} style={{ marginRight: 4 }} /> arXiv:2403.11892 &middot; Ingested
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    CPU Extracted &lt;120ms
                  </span>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "6px 0 10px" }}>
                  Attention Across Orthographies: Multilingual Dense Retrieval Invariance
                </h3>
                <div className="rs-mockup-code">
                  {`Section: Empirical Methodology (p. 4)
"We evaluate bi-encoder cosine similarity under zero-shot transfer across Hindi, German, and English. Dense embeddings maintain an 89.2% alignment score."`}
                </div>
                <div style={{ marginTop: "12px", display: "flex", gap: "8px", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-green" style={{ margin: 0 }}>
                    <ShieldCheck size={12} style={{ marginRight: 4 }} /> DeBERTa NLI: ENTAILED (98.4%)
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Crossref DOI Verified
                  </span>
                </div>
              </div>

              {/* Right Panel: TipTap Manuscript & Inline Citations */}
              <div className="rs-mockup-panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-green">
                    <FileText size={12} style={{ marginRight: 4 }} /> Manuscript Draft (LaTeX Export)
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>IEEE Format</span>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "6px 0 10px" }}>
                  Automated Literature Synthesis & Matrix
                </h3>
                <p style={{ fontSize: "13px", lineHeight: "1.6", color: "var(--text-secondary)", margin: 0 }}>
                  Recent advancements in cross-lingual representations have underscored the efficacy of bilingual dual encoders{" "}
                  <span
                    style={{
                      background: "rgba(232, 67, 42, 0.12)",
                      color: "var(--brand-primary)",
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
                  }}
                >
                  <span>{"Equation: $E_{norm} = \\frac{v_1 \\cdot v_2}{\\|v_1\\| \\|v_2\\|}$"}</span>
                  <span style={{ color: "var(--brand-primary)", fontWeight: 600 }}>KaTeX Rendered</span>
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
            {/* Card 1 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <BookOpen size={24} />
              </div>
              <h3 className="rs-feature-title">Multi-Paper Tabbed Reader</h3>
              <p className="rs-feature-text">
                Read, annotate, and compare multiple PDF preprints side-by-side with CPU-safe layout extraction in &lt;150ms.
              </p>
            </div>

            {/* Card 2 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <ShieldCheck size={24} />
              </div>
              <h3 className="rs-feature-title">NLI Citation Verification</h3>
              <p className="rs-feature-text">
                Every synthesized statement is evaluated by `cross-encoder/nli-deberta-v3-base` against extracted premises with live Crossref DOI audits.
              </p>
            </div>

            {/* Card 3 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <Globe size={24} />
              </div>
              <h3 className="rs-feature-title">Cross-Lingual Literature Matrix</h3>
              <p className="rs-feature-text">
                50+ language semantic alignment via `MiniLM-L12-v2`. Formulate queries in any language and synthesize papers published across global repositories.
              </p>
            </div>

            {/* Card 4 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <Layers size={24} />
              </div>
              <h3 className="rs-feature-title">Hybrid Dense + BM25 RAG</h3>
              <p className="rs-feature-text">
                Fuses 384-dimensional dense semantic cosine similarity with BM25Okapi lexical retrieval (&alpha; = 0.65) to capture both concept nuance and exact equation labels.
              </p>
            </div>

            {/* Card 5 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <Languages size={24} />
              </div>
              <h3 className="rs-feature-title">Math-Preserving Translation</h3>
              <p className="rs-feature-text">
                Translates non-English academic literature without corrupting inline LaTeX notation, tensor indices, or scientific nomenclature.
              </p>
            </div>

            {/* Card 6 */}
            <div className="rs-feature-card">
              <div className="rs-feature-icon">
                <FileText size={24} />
              </div>
              <h3 className="rs-feature-title">Publication-Grade LaTeX Export</h3>
              <p className="rs-feature-text">
                Compile-ready IEEE, ACM, and APA 7 exports bundled with `.bib` BibTeX references, KaTeX math blocks, and extracted figure artifacts.
              </p>
            </div>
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
            <div className="rs-step-card">
              <span className="rs-step-num">STAGE 01</span>
              <h3 className="rs-step-title">Ingest & Auto-Scrape</h3>
              <p className="rs-step-desc">
                Input research queries or drag-and-drop PDFs. Our academic bot automatically fetches open-access papers from arXiv and Semantic Scholar.
              </p>
            </div>

            <div className="rs-step-card">
              <span className="rs-step-num">STAGE 02</span>
              <h3 className="rs-step-title">Extract Synthesis Matrix</h3>
              <p className="rs-step-desc">
                ResearchSathi tabulates methodology, datasets, empirical baselines, and findings across all papers into an interactive 5-dimensional matrix.
              </p>
            </div>

            <div className="rs-step-card">
              <span className="rs-step-num">STAGE 03</span>
              <h3 className="rs-step-title">Author & Verify</h3>
              <p className="rs-step-desc">
                Write within the TipTap block editor with automatic `@` citations, NLI claim verification badges, and one-click LaTeX / DOCX export.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* --- Performance Benchmarks --- */}
      <section id="stats" className="rs-section">
        <div className="rs-landing-container">
          <div className="rs-section-header">
            <span className="rs-section-tag">Empirical Rigor</span>
            <h2 className="rs-section-title">Verified on Real Scholarly Corpora</h2>
          </div>

          <div className="rs-stats-strip">
            <div>
              <div className="rs-stat-number">50+</div>
              <div className="rs-stat-label">Languages Supported</div>
            </div>
            <div>
              <div className="rs-stat-number">&lt;150ms</div>
              <div className="rs-stat-label">CPU PDF Layout Parsing</div>
            </div>
            <div>
              <div className="rs-stat-number">98.4%</div>
              <div className="rs-stat-label">NLI Entailment Precision</div>
            </div>
            <div>
              <div className="rs-stat-number">100%</div>
              <div className="rs-stat-label">Math Notation Preserved</div>
            </div>
          </div>
        </div>
      </section>

      {/* --- Final CTA Box --- */}
      <div className="rs-landing-container">
        <div className="rs-cta-box">
          <h2 className="rs-cta-title">Ready to Elevate Your Literature Review?</h2>
          <p className="rs-cta-subtitle">
            Join researchers, PhD candidates, and academics conducting rigorous, cross-lingual literature syntheses without hallucinations.
          </p>
          <Link
            to={destinationRoute}
            className="rs-btn rs-btn-primary"
            style={{ padding: "16px 36px", fontSize: "16px", borderRadius: "14px" }}
          >
            {user ? "Open Your Workspace" : "Get Started — It's Free"} <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* --- Footer --- */}
      <footer className="rs-footer">
        <div className="rs-landing-container">
          <div className="rs-footer-grid">
            <div className="rs-footer-col">
              <div className="rs-logo-group" style={{ marginBottom: "12px" }}>
                <div className="rs-logo-badge" style={{ width: 28, height: 28, fontSize: 14 }}>RS</div>
                <span className="rs-logo-text" style={{ fontSize: 18 }}>ResearchSathi</span>
              </div>
              <p style={{ lineHeight: 1.6, maxWidth: 280 }}>
                Multilingual academic research assistant, PDF reader, and split-screen manuscript synthesis engine.
              </p>
            </div>

            <div className="rs-footer-col">
              <h4>Platform</h4>
              <ul className="rs-footer-links">
                <li><a href="#features">Hybrid RAG</a></li>
                <li><a href="#features">NLI Verification</a></li>
                <li><a href="#features">Matrix Synthesis</a></li>
                <li><a href="#workflow">LaTeX Bundler</a></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4>Integrations</h4>
              <ul className="rs-footer-links">
                <li><a href="https://arxiv.org" target="_blank" rel="noreferrer">arXiv API</a></li>
                <li><a href="https://www.semanticscholar.org" target="_blank" rel="noreferrer">Semantic Scholar</a></li>
                <li><a href="https://www.crossref.org" target="_blank" rel="noreferrer">CrossRef REST</a></li>
                <li><a href="https://firebase.google.com" target="_blank" rel="noreferrer">Firebase Auth & Firestore</a></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4>Academic Ethics</h4>
              <ul className="rs-footer-links">
                <li><a href="#stats">Zero Hallucination Policy</a></li>
                <li><a href="#stats">DOI Grounding Standard</a></li>
                <li><a href="#stats">Open Source MIT</a></li>
              </ul>
            </div>
          </div>

          <div className="rs-footer-bottom">
            <span>&copy; {new Date().getFullYear()} ResearchSathi. Open source under MIT License.</span>
            <span>Crafted for scholars worldwide.</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
