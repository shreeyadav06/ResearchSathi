import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  ArrowRight, 
  Search, 
  Share2, 
  Network
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useResearch } from "../context/ResearchContext";
import "./LandingPage.css";

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const { brandTheme, toggleBrandTheme } = useResearch();
  const navigate = useNavigate();
  const [searchVal, setSearchVal] = useState("");

  const isRR = brandTheme === "researchrabbit";
  const brandName = isRR ? "ResearchRabbit" : "ResearchSathi";

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchVal.trim()) {
      navigate(`/login?query=${encodeURIComponent(searchVal.trim())}`);
    } else {
      navigate(user ? "/projects" : "/login");
    }
  };

  return (
    <div className="rr-landing-root">
      {/* Top Announcement Promo Banner */}
      <div className="rr-promo-banner">
        <span><strong>New talk:</strong> Strategies for managing literature reviews with verified citation networks.</span>
        <span 
          className="rr-promo-link" 
          onClick={() => navigate(user ? "/projects" : "/signup")}
        >
          Register for free →
        </span>
      </div>

      {/* Clean Minimalist Header Nav */}
      <header className="rr-landing-nav">
        <Link to="/" className="rr-landing-logo">
          {isRR ? (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13 3c0 2.5-1 4.5-2 6" />
              <path d="M17 3c0 3-1.5 5.5-3 7" />
              <circle cx="12" cy="14" r="5" />
              <circle cx="10" cy="13" r="0.8" fill="currentColor" />
              <circle cx="14" cy="13" r="0.8" fill="currentColor" />
              <path d="M11 16c.6.4 1.4.4 2 0" />
            </svg>
          ) : (
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none" stroke="currentColor">
              <path d="M16 3C16 3 10 11 10 17C10 20.3137 12.6863 23 16 23C19.3137 23 22 20.3137 22 17C22 11 16 3 16 3Z" fill="#E8432A" />
              <path d="M16 11C16 11 13 15 13 18C13 19.6569 14.3431 21 16 21C17.6569 21 19 19.6569 19 18C19 15 16 11 16 11Z" fill="#FFFFFF" />
            </svg>
          )}
          <span>{brandName}</span>
        </Link>

        {/* Menu Links */}
        <nav className="rr-landing-menu">
          <a href="#features" className="rr-landing-link">Features</a>
          <a href="#capabilities" className="rr-landing-link">Network Maps</a>
          <button 
            onClick={toggleBrandTheme}
            style={{
              padding: "4px 10px",
              borderRadius: "9999px",
              border: "1px solid #E5E7EB",
              background: "transparent",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: "pointer",
              color: "inherit"
            }}
            title="Toggle between ResearchRabbit clone and ResearchSathi coral edition"
          >
            {isRR ? "🐇 RR Clone" : "🏮 RS Coral"}
          </button>
        </nav>

        {/* Action Buttons */}
        <div className="rr-nav-actions-group">
          {user ? (
            <Link to="/projects" className="rr-btn-signup">
              Open Workspace
            </Link>
          ) : (
            <>
              <Link to="/login" className="rr-btn-login">
                Login
              </Link>
              <Link to="/signup" className="rr-btn-signup">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="rr-hero-section">
        {/* Global Hero Search Bar */}
        <form onSubmit={handleHeroSearch} className="rr-hero-search-box">
          <Search size={18} style={{ color: "#9CA3AF", marginRight: "10px", flexShrink: 0 }} />
          <input
            type="search"
            className="rr-hero-search-input"
            placeholder="Search papers, authors, topics, or DOI..."
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
          />
          <button type="submit" className="rr-hero-search-btn">
            Search
          </button>
        </form>

        {/* Headline */}
        <h1 className="rr-hero-heading">
          Follow your <span className="rr-hero-heading-highlight">curiosity</span>
        </h1>

        <p className="rr-hero-subtext">
          {brandName} analyzes papers you love and finds the research you've been missing. Dive down the rabbit hole of discovery.
        </p>

        <Link to={user ? "/projects" : "/signup"} className="rr-hero-cta">
          <span>Sign up - it's free</span>
          <ArrowRight size={16} />
        </Link>

        {/* Hero Interactive Visualization Preview */}
        <div className="rr-hero-preview-wrapper" id="capabilities">
          {/* Mock Interactive Graph Canvas Preview */}
          <div style={{ position: "absolute", top: "16px", left: "20px", display: "flex", gap: "10px", alignItems: "center", zIndex: 5 }}>
            <span style={{ fontSize: "12px", background: "rgba(255,255,255,0.9)", color: "#1A1A1A", padding: "4px 10px", borderRadius: "9999px", fontWeight: 600 }}>
              Live Citation Map
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", zIndex: 2, padding: "40px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "24px", flexWrap: "wrap", justifyContent: "center" }}>
              {/* Seed Node */}
              <div style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: isRR ? "#4A90D9" : "#E8432A",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: isRR ? "0 0 24px rgba(74, 144, 217, 0.6)" : "0 0 24px rgba(232, 67, 42, 0.6)",
                fontWeight: 700,
                fontSize: "12px"
              }}>
                Seed
              </div>

              {/* Connecting Edges and Orbiting Nodes */}
              {["Tuan, 2026", "Jin, 2025", "Al-alshaqi", "Dodmane"].map((label, idx) => (
                <div key={idx} style={{
                  padding: "8px 14px",
                  borderRadius: "9999px",
                  background: "rgba(255, 255, 255, 0.9)",
                  color: "#1A1A1A",
                  fontSize: "12px",
                  fontWeight: 600,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.2)"
                }}>
                  {label}
                </div>
              ))}
            </div>

            <span style={{ color: "#E2E8F0", fontSize: "13px", fontWeight: 500, marginTop: "8px" }}>
              Explore connected literature in interactive 2D node graphs.
            </span>
          </div>
        </div>
      </section>

      {/* University Trust Section */}
      <section className="rr-trust-section">
        <div className="rr-trust-title">
          Trusted by researchers across the globe
        </div>
        <div className="rr-trust-grid">
          <span className="rr-trust-item">Stanford University</span>
          <span className="rr-trust-item">Harvard University</span>
          <span className="rr-trust-item">Cornell University</span>
          <span className="rr-trust-item">Berkeley University</span>
          <span className="rr-trust-item">Seoul National University</span>
          <span className="rr-trust-item">Technical University of Munich</span>
          <span className="rr-trust-item">Georgetown University</span>
        </div>
      </section>

      {/* Feature Deep Dive Section */}
      <section className="rr-features-container" id="features">
        {/* Feature 1 */}
        <div className="rr-feature-row">
          <div>
            <h2 className="rr-feature-heading">
              Turn one paper into a <span className="rr-hero-heading-highlight">map of ideas</span>
            </h2>
            <p className="rr-feature-body">
              Your research will take many different paths and that's a good thing. But when you find a paper that feels like the path you've been looking for, you'll want to dive straight into the rabbit hole.
              <br /><br />
              Use this as a seed to see how papers connect, identify what matters, and start developing your best ideas yet.
            </p>
            <Link to={user ? "/projects" : "/signup"} className="rr-btn-signup" style={{ display: "inline-block" }}>
              Find papers →
            </Link>
          </div>

          <div className="rr-feature-mockup">
            <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <Network size={54} style={{ color: isRR ? "#4A90D9" : "#E8432A" }} />
              <div style={{ fontWeight: 700, fontSize: "16px" }}>Dynamic Citation Mapping</div>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", maxWidth: "280px" }}>
                Interactive visual graphs that reveal foundational citations and recent breakthroughs.
              </p>
            </div>
          </div>
        </div>

        {/* Feature 2 */}
        <div className="rr-feature-row" style={{ direction: "rtl" }}>
          <div style={{ direction: "ltr" }}>
            <h2 className="rr-feature-heading">
              Jump into the <span className="rr-hero-heading-highlight">research trail</span>
            </h2>
            <p className="rr-feature-body">
              Research is non-linear. With our horizontal Miller Columns, every exploration step appends an intuitive card to your trail.
              <br /><br />
              Scroll back and forth without losing your train of thought, and dive deeper with one-click Similar Works, References, and Citation traces.
            </p>
            <Link to={user ? "/projects" : "/signup"} className="rr-btn-signup" style={{ display: "inline-block" }}>
              Start exploring →
            </Link>
          </div>

          <div className="rr-feature-mockup" style={{ direction: "ltr" }}>
            <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <Share2 size={54} style={{ color: isRR ? "#4A90D9" : "#E8432A" }} />
              <div style={{ fontWeight: 700, fontSize: "16px" }}>Iterative Discovery Engine</div>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", maxWidth: "280px" }}>
                AI recommendations that adapt continuously as you save papers to your collections.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="rr-landing-footer">
        <div className="rr-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "16px" }}>
            <span>{brandName}</span>
          </div>

          <div style={{ display: "flex", gap: "24px", fontSize: "13px", color: "#666666" }}>
            <a href="#features" style={{ color: "inherit", textDecoration: "none" }}>Features</a>
            <Link to="/login" style={{ color: "inherit", textDecoration: "none" }}>Login</Link>
            <Link to="/signup" style={{ color: "inherit", textDecoration: "none" }}>Sign Up</Link>
          </div>

          <div style={{ fontSize: "12px", color: "#999999" }}>
            © {new Date().getFullYear()} {brandName}. Built for scholarly discovery.
          </div>
        </div>
      </footer>
    </div>
  );
};
