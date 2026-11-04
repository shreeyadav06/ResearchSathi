"use client";

import React, { useState } from "react";
import Link from "next/link";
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
  Code2,
  Sparkles,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import "@/components/landing/LandingPage.css";

export default function HomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="rs-landing">
      {/* --- Sticky Specular Glass Navbar --- */}
      <nav className="rs-nav">
        <div className="rs-landing-container rs-nav-inner">
          <Link href="/" className="rs-logo-group">
            <div className="rs-logo-badge">
              RS
            </div>
            <span className="rs-logo-text">ResearchSathi</span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="rs-nav-links">
            <a href="#features" className="rs-nav-link">Capabilities</a>
            <a href="#workflow" className="rs-nav-link">Workflow</a>
            <a href="#architecture" className="rs-nav-link">Neural Core</a>
          </div>

          {/* Desktop & Mobile Actions */}
          <div className="rs-nav-actions">
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Link
                href="/split-academic-workspace"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
                title="Open Overleaf LaTeX Manuscript Editor"
              >
                <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Overleaf IDE</span>
              </Link>

              <Link
                href="/app"
                className="rs-btn rs-btn-primary"
                style={{ minHeight: "40px", padding: "8px 18px", display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <span>Workspace</span>
                <ArrowRight size={15} />
              </Link>

              <div
                className="w-8 h-8 rounded-full bg-teal-100 text-teal-900 font-extrabold text-xs flex items-center justify-center border border-teal-200 shadow-xs cursor-pointer"
                title="Scholar Profile: RS"
              >
                RS
              </div>
            </div>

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
      </nav>

      {/* --- Hero Section with Serif Typography & Authentic Panda Mascot --- */}
      <section className="rs-hero">
        <div className="rs-landing-container" style={{ textAlign: "center" }}>
          {/* Authentic Cute Panda Mascot peeking out of hole */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
            <PandaMascot
              size={110}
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
            Ingest scholarly literature from arXiv & Semantic Scholar, synthesize
            comparative matrix analyses across 50+ languages, and draft NLI-verified
            publication-grade manuscripts with automatic LaTeX citations.
          </p>

          <div className="rs-hero-cta-group">
            <div>
              <Link
                href="/app"
                className="rs-btn rs-btn-primary"
                style={{ padding: "14px 28px", fontSize: "16px", display: "inline-flex", alignItems: "center", gap: "8px" }}
              >
                <span>Enter Your Workspace</span>
                <ArrowRight size={18} />
              </Link>
            </div>
            <div>
              <a
                href="#features"
                className="rs-btn rs-btn-secondary"
                style={{ padding: "14px 24px", fontSize: "15px" }}
              >
                Explore Architecture
              </a>
            </div>
          </div>

          {/* Interactive Hero Visualizer / Mockup (Matching Attached Screenshot 1:1) */}
          <div className="rs-hero-mockup-wrapper animate-in fade-in zoom-in-95 duration-500">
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
              <div className="rs-mockup-panel" style={{ textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rs-mockup-badge rs-badge-blue">
                    <BookOpen size={12} style={{ marginRight: 4 }} /> arXiv:2403.11892 &middot; INGESTED
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    CPU Extracted &lt;128ms
                  </span>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "8px 0 10px", color: "var(--text-primary)" }}>
                  Attention Across Orthographies: Multilingual Dense Retrieval Invariance
                </h3>
                <div className="rs-mockup-code">
                  {`Section: Empirical Methodology (p. 4)
"We evaluate bi-encoder cosine similarity under zero-shot transfer across Hindi, German, and English. Dense embeddings maintain an 89.2% alignment score."`}
                </div>
                <div style={{ marginTop: "12px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <span className="rs-mockup-badge rs-badge-green" style={{ margin: 0 }}>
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
                    border: "1px solid rgba(0,0,0,0.04)"
                  }}
                >
                  <span style={{ fontFamily: "var(--font-serif)" }}>{"Equation: $E_{norm} = \\frac{v_1 \\cdot v_2}{\\|v_1\\| \\|v_2\\|}$"}</span>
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
              <div key={idx} className="rs-feature-card">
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
              <div key={idx} className="rs-step-card">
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
        <div className="rs-stats-strip">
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
        <div className="rs-cta-box">
          <h2 className="rs-cta-title">Ready to Elevate Your Literature Review?</h2>
          <p className="rs-cta-subtitle">
            Join researchers, PhD candidates, and academics conducting rigorous, cross-lingual literature syntheses without hallucinations.
          </p>
          <div>
            <Link
              href="/app"
              className="rs-btn rs-btn-primary"
              style={{ padding: "16px 36px", fontSize: "16px", borderRadius: "14px", display: "inline-flex", alignItems: "center", gap: "8px" }}
            >
              <span>Open Your Workspace</span>
              <ArrowRight size={18} />
            </Link>
          </div>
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
                <li><Link href="/split-academic-workspace">LaTeX & Tectonic Parity</Link></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4>Integrations</h4>
              <ul className="rs-footer-links">
                <li><a href="https://arxiv.org" target="_blank" rel="noreferrer">arXiv API</a></li>
                <li><a href="https://www.semanticscholar.org" target="_blank" rel="noreferrer">Semantic Scholar</a></li>
                <li><a href="https://www.crossref.org" target="_blank" rel="noreferrer">CrossRef REST</a></li>
                <li><a href="https://github.com/shreeyadav06/ResearchSathi" target="_blank" rel="noreferrer">GitHub Repository</a></li>
              </ul>
            </div>

            <div className="rs-footer-col">
              <h4>Academic Ethics</h4>
              <ul className="rs-footer-links">
                <li><a href="#features">Zero Hallucination Policy</a></li>
                <li><a href="#features">DOI Grounding Standard</a></li>
                <li><a href="#features">Open Source MIT</a></li>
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
}
