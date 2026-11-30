"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  FileText,
  Layers,
  Compass,
  FileCode2,
  LogOut,
  Menu,
  X,
  ArrowRight,
  GitBranch,
  Terminal,
} from "lucide-react";
import { Mascot } from "@/components/mascot/Mascot";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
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
      {/* Header */}
      <header className="rr-nav">
        <div className="rr-container rr-nav-inner">
          <Link href="/" className="rr-logo group" title="ResearchSathi Home">
            <Mascot variant="logo" size={34} interactive={true} decorative />
            <span className="rr-logo-text">ResearchSathi</span>
          </Link>

          <nav className="rr-nav-actions" aria-label="Primary navigation">
            {currentUser ? (
              <>
                <Link href="/projects" className="rr-btn-black">
                  <span>Workspace</span>
                  <ArrowRight size={14} />
                </Link>

                <div className="rr-profile-wrapper" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setProfileDropdownOpen((v) => !v)}
                    className="rr-profile-btn"
                    aria-expanded={profileDropdownOpen}
                    aria-haspopup="true"
                    title="Scholar Workspaces and Settings"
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

                  {profileDropdownOpen && (
                    <div className="rr-profile-dropdown" role="menu">
                      <div className="p-2.5 rounded-[4px] mb-1.5 border-[2px] border-[#141413] bg-[#FFFFFF]">
                        <div className="text-xs font-extrabold text-[#141413]">
                          {currentUser.fullName || "Scholar Researcher"}
                        </div>
                        <div className="text-[11px] font-semibold text-[#4A443A] truncate mt-0.5">
                          {currentUser.email || "scholar@researchsathi.org"}
                        </div>
                      </div>

                      <Link
                        href="/app"
                        className="flex items-center gap-2.5 p-2 rounded-[4px] text-xs font-bold text-[#141413] hover:bg-[#FFFFFF] transition-colors"
                        onClick={() => setProfileDropdownOpen(false)}
                        role="menuitem"
                      >
                        <Compass size={16} className="shrink-0" />
                        <div>
                          <div>Discovery Canvas</div>
                          <div className="text-[10px] font-semibold text-[#4A443A]">
                            Citation graph &amp; literature collection
                          </div>
                        </div>
                      </Link>

                      <Link
                        href="/split-academic-workspace"
                        className="flex items-center gap-2.5 p-2 rounded-[4px] text-xs font-bold text-[#141413] hover:bg-[#FFFFFF] transition-colors"
                        onClick={() => setProfileDropdownOpen(false)}
                        role="menuitem"
                      >
                        <FileCode2 size={16} className="shrink-0" />
                        <div>
                          <div>IEEEtran TeX IDE</div>
                          <div className="text-[10px] font-semibold text-[#4A443A]">
                            Split manuscript &amp; Tectonic compiler
                          </div>
                        </div>
                      </Link>

                      <div className="h-[2px] bg-[#141413] my-1.5" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex items-center gap-2 w-full p-2 rounded-[4px] text-xs font-extrabold text-[#C4452D] hover:bg-[#FFFFFF] transition-colors text-left cursor-pointer"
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
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      dispatchMascotState("loading", "Starting 1-hour guest session...", 2500);
                      const guest = await loginAsGuest();
                      setCurrentUser(guest);
                      dispatchMascotState("celebrating", "Guest workspace ready!");
                      router.push("/projects");
                    } catch {
                      dispatchMascotState("error", "Guest quota reached. Please sign in.");
                      router.push("/login?reason=guest_expired");
                    }
                  }}
                  className="rr-btn-outline text-xs py-1.5 px-3"
                  title="Explore using a 1-hour daily guest session"
                >
                  Guest Access
                </button>
                <Link href="/login" className="rr-btn-outline text-xs py-1.5 px-3">
                  Log In
                </Link>
                <Link href="/signup?redirect=/projects" className="rr-btn-black text-xs py-1.5 px-3.5">
                  <span>Sign Up</span>
                </Link>
              </div>
            )}

            <button
              type="button"
              className="sm:hidden nb-icon-btn p-1.5"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </nav>
        </div>

        {mobileMenuOpen && (
          <div className="sm:hidden border-t-[2.5px] border-[#141413] bg-[#EEE4D1] p-4 space-y-3">
            <a href="#workspace-modules" className="block text-sm font-extrabold text-[#141413]" onClick={() => setMobileMenuOpen(false)}>
              Modules
            </a>
            <a href="#workflow" className="block text-sm font-extrabold text-[#141413]" onClick={() => setMobileMenuOpen(false)}>
              Architecture
            </a>
            <Link href="/pricing" className="block text-sm font-extrabold text-[#141413]" onClick={() => setMobileMenuOpen(false)}>
              Plans
            </Link>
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
                    className="rr-btn-outline w-full text-center"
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
                    className="rr-btn-outline w-full text-center"
                  >
                    Continue as Guest
                  </button>
                  <Link href="/login" className="rr-btn-outline w-full text-center" onClick={() => setMobileMenuOpen(false)}>
                    Log In
                  </Link>
                  <Link href="/signup" className="rr-btn-black w-full text-center" onClick={() => setMobileMenuOpen(false)}>
                    Sign Up Free
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero */}
        <section className="rs-hero">
          <div className="rr-container">
            <div className="rs-hero-mascot-wrapper">
              <div className="rs-hero-mascot-badge">
                <Mascot
                  variant="full"
                  state="waving"
                  size={104}
                  interactive={true}
                  alt="ResearchSathi Companion Panda waving hello"
                />
              </div>
            </div>

            <h1 className="rs-hero-title">
              Grounded Literature Discovery &amp;{" "}
              <span className="rs-hero-title-highlight">IEEEtran LaTeX Studio</span>
            </h1>

            <p className="rs-hero-subtitle">
              Query academic repositories, ingest reference PDFs into structured blocks, answer manuscript questions with validated BibTeX citations, and compile two-column IEEE conference drafts directly with Tectonic.
            </p>

            <div className="rs-hero-cta-group">
              <Link href={appAuthDestination} className="rs-btn-primary">
                <span>Enter Workspace</span>
                <ArrowRight size={18} />
              </Link>
              <Link href="/split-academic-workspace" className="rs-btn-white">
                Open LaTeX Studio
              </Link>
            </div>

            {/* Live Pipeline Overview Card */}
            <div className="rs-mockup-wrapper motion-card">
              <div className="rs-mockup-topbar">
                <span className="rs-mockup-title">
                  ResearchSathi Studio &mdash; Reference Ingestion &amp; IEEEtran Authoring
                </span>
                <span className="rs-mockup-badge">Tectonic + BibTeX Ready</span>
              </div>

              <div className="rs-mockup-grid">
                <div className="rs-mockup-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="rs-mockup-badge">
                      <BookOpen size={12} /> PDF Layout &amp; Section Extraction
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#4A443A]">
                      /api/projects/{"{pid}"}/references/query
                    </span>
                  </div>
                  <h2 className="text-[15px] font-extrabold mb-2">
                    Grounded Reference Q&amp;A
                  </h2>
                  <div className="rs-mockup-code">
                    Extracted blocks: prose paragraphs, Markdown tables, figure captions, and equations.{"\n"}
                    Inline claims bind strictly to indexed project keys in refs.bib.
                  </div>
                </div>

                <div className="rs-mockup-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="rs-mockup-badge">
                      <FileText size={12} /> IEEEtran Conference Template
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#4A443A]">
                      main.tex + refs.bib
                    </span>
                  </div>
                  <h2 className="text-[15px] font-extrabold mb-2">
                    Dynamic Header &amp; Citation Authoring
                  </h2>
                  <div className="rs-mockup-code">
                    {`\\documentclass[conference]{IEEEtran}\n\\title{Untitled Research Paper}\n\\bibliographystyle{IEEEtran}\n\\bibliography{refs}`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Modules */}
        <section className="rr-container" id="workspace-modules">
          <div className="rr-capability-grid">
            <article className="rr-capability-card motion-card">
              <div>
                <div className="flex items-center gap-2 text-sm font-extrabold mb-2">
                  <GitBranch size={16} />
                  <span>Citation Graph Discovery</span>
                </div>
                <p className="text-xs leading-relaxed text-[#2c2822] font-medium">
                  Explore reference networks from seed queries across arXiv and Semantic Scholar with interactive graph clustering and workspace collections.
                </p>
              </div>
              <Link href="/app" className="rr-btn-outline text-xs py-1.5 px-3 w-fit">
                Open Canvas
              </Link>
            </article>

            <article className="rr-capability-card motion-card">
              <div>
                <div className="flex items-center gap-2 text-sm font-extrabold mb-2">
                  <Layers size={16} />
                  <span>Batched Literature Synthesis</span>
                </div>
                <p className="text-xs leading-relaxed text-[#2c2822] font-medium">
                  Synthesize comparative literature review sections across uploaded project PDFs with SHA-256 response caching and verified BibTeX keys.
                </p>
              </div>
              <Link href="/split-academic-workspace" className="rr-btn-outline text-xs py-1.5 px-3 w-fit">
                Synthesize Review
              </Link>
            </article>

            <article className="rr-capability-card motion-card">
              <div>
                <div className="flex items-center gap-2 text-sm font-extrabold mb-2">
                  <Terminal size={16} />
                  <span>Copilot Header &amp; Section Edits</span>
                </div>
                <p className="text-xs leading-relaxed text-[#2c2822] font-medium">
                  Use /rewrite, /cite, and /generate-report to update document titles, author affiliations, abstracts, and IMRaD sections cleanly.
                </p>
              </div>
              <Link href="/projects" className="rr-btn-outline text-xs py-1.5 px-3 w-fit">
                Manage Projects
              </Link>
            </article>
          </div>
        </section>

        {/* Workflow Details */}
        <section className="rr-container" id="workflow">
          <div className="rr-feature-row">
            <div>
              <h2 className="rr-feature-title">Connect your research</h2>
              <p className="rr-feature-desc">
                Upload PDFs directly into a workspace or save candidate papers from the citation graph. Parsed sections, tables, and BibTeX metadata stay synchronized across your draft.
              </p>
              <Link href={appAuthDestination} className="rr-btn-outline">
                Start a project
              </Link>
            </div>
            <div className="rr-feature-preview motion-card">
              <div className="flex items-center justify-between pb-3 mb-3 border-b-[2px] border-[#141413]">
                <span className="font-extrabold text-sm">BibTeX &amp; Reference Sync</span>
                <span className="rs-mockup-badge">Synced</span>
              </div>
              <p className="text-xs leading-relaxed text-[#2c2822] font-medium">
                Each uploaded PDF generates a canonical citation key in refs.bib and exposes structured excerpts to Copilot Q&amp;A without leaving the split editor.
              </p>
            </div>
          </div>

          <div className="rr-feature-row">
            <div className="rr-feature-preview motion-card order-2 md:order-1">
              <div className="flex items-center justify-between pb-3 mb-3 border-b-[2px] border-[#141413]">
                <span className="font-extrabold text-sm">Tectonic Build Pipeline</span>
                <span className="rs-mockup-badge">IEEEtran</span>
              </div>
              <p className="text-xs leading-relaxed text-[#2c2822] font-medium">
                Sandboxed LaTeX compilation blocks unsafe TeX primitives and compiles multi-pass IEEEtran + BibTeX manuscripts directly to PDF preview.
              </p>
            </div>
            <div className="order-1 md:order-2">
              <h2 className="rr-feature-title">Reproducible LaTeX Compilation</h2>
              <p className="rr-feature-desc">
                Edit main.tex and refs.bib side by side with inline compiler diagnostics, diff-reviewed AI patches, and instant PDF rendering.
              </p>
              <Link href="/split-academic-workspace" className="rr-btn-outline">
                Launch TeX IDE
              </Link>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <div className="rr-container">
          <div className="rr-cta-banner motion-card">
            <div className="flex items-center gap-4">
              <Mascot variant="full" state="reading" size={68} interactive={true} decorative />
              <span className="rr-banner-text">
                Open a workspace and compile your next IEEE manuscript.
              </span>
            </div>
            <Link href={appAuthDestination} className="rr-btn-black py-3 px-7 text-sm shrink-0">
              Open Workspace
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="rr-footer">
        <div className="rr-container">
          <div className="rr-footer-grid">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <Mascot variant="logo" size={30} decorative />
                <span className="font-extrabold text-[#141413] text-lg tracking-tight">
                  ResearchSathi
                </span>
              </div>
              <p className="text-xs text-[#2c2822] font-medium max-w-xs leading-relaxed">
                Scholarly discovery, reference ingestion, and IEEEtran LaTeX authoring workspace.
              </p>
            </div>

            <div className="rr-footer-col">
              <h2>Workspace</h2>
              <ul>
                <li><Link href="/projects">Projects Hub</Link></li>
                <li><Link href="/app">Discovery Canvas</Link></li>
                <li><Link href="/split-academic-workspace">Overleaf TeX IDE</Link></li>
                <li><Link href="/corpus-search">Corpus Search</Link></li>
              </ul>
            </div>

            <div className="rr-footer-col">
              <h2>Account</h2>
              <ul>
                <li><Link href="/login">Log In</Link></li>
                <li><Link href="/signup">Sign Up</Link></li>
                <li><Link href="/pricing">Plans</Link></li>
                <li><Link href="/session-history">Session History</Link></li>
              </ul>
            </div>

            <div className="rr-footer-col">
              <h2>Project</h2>
              <ul>
                <li><a href="#workspace-modules">Capabilities</a></li>
                <li><a href="#workflow">Tectonic Pipeline</a></li>
                <li><a href="https://github.com/shreeyadav06/ResearchSathi" target="_blank" rel="noopener noreferrer">GitHub</a></li>
              </ul>
            </div>
          </div>

          <div className="rr-footer-bottom">
            <span>&copy; {new Date().getFullYear()} ResearchSathi.</span>
            <span>IEEEtran &amp; Tectonic Scholarly Environment</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
