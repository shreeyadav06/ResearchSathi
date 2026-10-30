import React, { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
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
import { UserAvatar } from "../components/common/UserAvatar";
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
            <motion.div
              className="rs-logo-badge"
              whileHover={{ rotate: 8, scale: 1.05 }}
              transition={{ type: "spring", stiffness: 400, damping: 15 }}
            >
              RS
            </motion.div>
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
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  onClick={() => navigate("/projects")}
                  className="rs-btn rs-btn-primary"
                  style={{ minHeight: "40px", padding: "8px 18px" }}
                >
                  Workspace <ArrowRight size={15} />
                </motion.button>

                {/* Profile Pill & Dropdown */}
                <div className="rs-profile-dropdown-wrapper" ref={dropdownRef}>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    className="rs-profile-btn"
                    aria-label="User Account Menu"
                    aria-expanded={profileDropdownOpen}
                  >
                    <UserAvatar photoURL={user.photoURL} displayName={user.displayName} size={28} />
                    <span className="rs-nav-user-name">{user.displayName || "Scholar"}</span>
                    <ChevronDown size={14} className={`rs-chevron ${profileDropdownOpen ? "open" : ""}`} />
                  </motion.button>

                  <AnimatePresence>
                    {profileDropdownOpen && (
                      <motion.div
                        className="rs-profile-dropdown-menu"
                        initial={{ opacity: 0, scale: 0.94, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94, y: -6 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      >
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
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            ) : (
              <>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Link to="/login" className="rs-btn rs-btn-ghost">
                    Sign In
                  </Link>
                </motion.div>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Link to="/signup" className="rs-btn rs-btn-primary">
                    Get Started <ArrowRight size={16} />
                  </Link>
                </motion.div>
              </>
            )}

            {/* Mobile Hamburger Toggle */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              className="rs-hamburger"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </motion.button>
          </div>
        </div>

        {/* Mobile Slide Drawer with Spring Animation */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              className="rs-mobile-drawer"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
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
                    <UserAvatar photoURL={user.photoURL} displayName={user.displayName} size={34} />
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
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* --- Hero Section with Framer Motion Stagger --- */}
      <section className="rs-hero">
        <div className="rs-landing-container">
          <motion.h1
            className="rs-hero-title"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            The Multilingual Academic{" "}
            <span className="rs-hero-title-highlight">Research Assistant</span> &{" "}
            <span className="rs-hero-title-highlight">Synthesis Engine</span>
          </motion.h1>

          <motion.p
            className="rs-hero-subtitle"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          >
            Ingest scholarly literature from arXiv & Semantic Scholar, synthesize
            comparative matrix analyses across 50+ languages, and draft NLI-verified
            publication-grade manuscripts with automatic LaTeX citations.
          </motion.p>

          <motion.div
            className="rs-hero-cta-group"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <motion.div
              whileHover={{ scale: 1.025, translateY: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
            >
              <Link to={destinationRoute} className="rs-btn rs-btn-primary" style={{ padding: "14px 28px", fontSize: "16px" }}>
                {user ? "Enter Your Workspace" : "Launch Free Workspace"} <ArrowRight size={18} />
              </Link>
            </motion.div>
            <motion.div
              whileHover={{ scale: 1.02, translateY: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
            >
              <a href="#features" className="rs-btn rs-btn-secondary" style={{ padding: "14px 24px", fontSize: "15px" }}>
                Explore Architecture
              </a>
            </motion.div>
          </motion.div>

          {/* Interactive Hero Visualizer / Mockup with Floating Specular Entrance */}
          <motion.div
            className="rs-hero-mockup-wrapper"
            initial={{ opacity: 0, y: 32, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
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
          </motion.div>
        </div>
      </section>

      {/* --- Capabilities Showcase (Scroll-Triggered Reveals) --- */}
      <section id="features" className="rs-section">
        <div className="rs-landing-container">
          <motion.div
            className="rs-section-header"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="rs-section-tag">Core Architecture</span>
            <h2 className="rs-section-title">Engineered Specifically for Scholarly Discovery</h2>
            <p className="rs-section-desc">
              Standard LLMs hallucinate citations and lose mathematical fidelity.
              ResearchSathi combines dual-vector memory, hybrid lexical-dense RAG, and NLI verification.
            </p>
          </motion.div>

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
                text: "Fuses 384-dimensional dense semantic cosine similarity with BM25Okapi lexical retrieval (\u03b1 = 0.65) to capture both concept nuance and exact equation labels.",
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
              <motion.div
                key={idx}
                className="rs-feature-card"
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -5, transition: { duration: 0.2 } }}
              >
                <div className="rs-feature-icon">{feature.icon}</div>
                <h3 className="rs-feature-title">{feature.title}</h3>
                <p className="rs-feature-text">{feature.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* --- Workflow Timeline --- */}
      <section id="workflow" className="rs-section" style={{ background: "rgba(255, 255, 255, 0.4)" }}>
        <div className="rs-landing-container">
          <motion.div
            className="rs-section-header"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="rs-section-tag">Step-by-Step Flow</span>
            <h2 className="rs-section-title">From Raw Preprints to Defendable Manuscripts</h2>
            <p className="rs-section-desc">
              Three seamless phases turning hours of manual literature review into verified, structured scientific writing.
            </p>
          </motion.div>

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
                desc: "Write within the TipTap block editor with automatic @ citations, NLI claim verification badges, and one-click LaTeX / DOCX export.",
              },
            ].map((step, idx) => (
              <motion.div
                key={idx}
                className="rs-step-card"
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.5, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
              >
                <span className="rs-step-num">{step.num}</span>
                <h3 className="rs-step-title">{step.title}</h3>
                <p className="rs-step-desc">{step.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* --- Performance Benchmarks --- */}
      <section id="stats" className="rs-section">
        <div className="rs-landing-container">
          <motion.div
            className="rs-section-header"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="rs-section-tag">Empirical Rigor</span>
            <h2 className="rs-section-title">Verified on Real Scholarly Corpora</h2>
          </motion.div>

          <div className="rs-stats-strip">
            {[
              { num: "50+", label: "Languages Supported" },
              { num: "<150ms", label: "CPU PDF Layout Parsing" },
              { num: "98.4%", label: "NLI Entailment Precision" },
              { num: "100%", label: "Math Notation Preserved" },
            ].map((stat, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, scale: 0.94 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="rs-stat-number">{stat.num}</div>
                <div className="rs-stat-label">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* --- Final CTA Box --- */}
      <div className="rs-landing-container">
        <motion.div
          className="rs-cta-box"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <h2 className="rs-cta-title">Ready to Elevate Your Literature Review?</h2>
          <p className="rs-cta-subtitle">
            Join researchers, PhD candidates, and academics conducting rigorous, cross-lingual literature syntheses without hallucinations.
          </p>
          <motion.div
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
          >
            <Link
              to={destinationRoute}
              className="rs-btn rs-btn-primary"
              style={{ padding: "16px 36px", fontSize: "16px", borderRadius: "14px" }}
            >
              {user ? "Open Your Workspace" : "Get Started — It's Free"} <ArrowRight size={18} />
            </Link>
          </motion.div>
        </motion.div>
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
