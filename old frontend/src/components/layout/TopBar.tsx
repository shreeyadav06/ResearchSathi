import React, { useState } from "react";
import { 
  ChevronLeft, 
  ChevronRight, 
  Sun, 
  Moon, 
  FolderKanban, 
  Plus, 
  Layers,
  Sparkles
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useResearch } from "../../context/ResearchContext";
import { useAuth } from "../../context/AuthContext";
import { NewTabModal } from "../common/NewTabModal";
import { UserProfileMenu } from "../common/UserProfileMenu";

export const TopBar: React.FC = () => {
  const {
    brandTheme,
    toggleBrandTheme,
    activeMode,
    setActiveMode,
    theme,
    toggleTheme,
    activePage,
    setActivePage
  } = useResearch();

  const { user } = useAuth();
  const navigate = useNavigate();
  const [isNewTabModalOpen, setIsNewTabModalOpen] = useState(false);

  const isRR = brandTheme === "researchrabbit";

  return (
    <>
      <header className="rr-topbar" role="banner">
        {/* Left Side: Brand Logo + History + Search/Library Tabs */}
        <div className="rr-topbar-left">
          {/* Brand Logo */}
          <button
            onClick={() => {
              try { sessionStorage.removeItem("rs_active_project_id"); } catch {}
              navigate("/projects");
            }}
            className="rr-logo"
            aria-label="Home"
          >
            {isRR ? (
              // Exact ResearchRabbit Logo: Minimalist Rabbit
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 3c0 2.5-1 4.5-2 6" />
                <path d="M17 3c0 3-1.5 5.5-3 7" />
                <circle cx="12" cy="14" r="5" />
                <circle cx="10" cy="13" r="0.8" fill="currentColor" />
                <circle cx="14" cy="13" r="0.8" fill="currentColor" />
                <path d="M11 16c.6.4 1.4.4 2 0" />
              </svg>
            ) : (
              // ResearchSathi Logo: Scholar Flame
              <svg width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor">
                <path d="M16 3C16 3 10 11 10 17C10 20.3137 12.6863 23 16 23C19.3137 23 22 20.3137 22 17C22 11 16 3 16 3Z" fill="#E8432A" />
                <path d="M16 11C16 11 13 15 13 18C13 19.6569 14.3431 21 16 21C17.6569 21 19 19.6569 19 18C19 15 16 11 16 11Z" fill="#FFFFFF" />
              </svg>
            )}
            <span>{isRR ? "ResearchRabbit" : "ResearchSathi"}</span>
          </button>

          {/* History Controls: < > */}
          <div className="rr-history-controls" aria-label="History navigation">
            <button
              onClick={() => window.history.back()}
              className="rr-history-btn"
              title="Navigate Back"
              aria-label="Back"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              onClick={() => window.history.forward()}
              className="rr-history-btn"
              title="Navigate Forward"
              aria-label="Forward"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Mode Tabs: Search & Library */}
          <div className="rr-nav-pill-group">
            <button
              onClick={() => {
                setActiveMode("search");
                setActivePage("assistant");
              }}
              className={`rr-nav-pill ${activeMode === "search" && activePage === "assistant" ? "active" : ""}`}
            >
              Search
            </button>

            <button
              onClick={() => {
                setActiveMode("library");
                setActivePage("assistant");
              }}
              className={`rr-nav-pill ${activeMode === "library" && activePage === "assistant" ? "active" : ""}`}
            >
              Library
            </button>
          </div>

          {/* Add Paper / Ingest Modal Trigger */}
          <button
            onClick={() => setIsNewTabModalOpen(true)}
            style={{
              width: "28px",
              height: "28px",
              borderRadius: "50%",
              background: "var(--bg-surface-subtle)",
              border: "1px solid var(--border-light)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-secondary)",
              cursor: "pointer",
              marginLeft: "4px"
            }}
            title="Add Seed Paper / Upload PDF"
            aria-label="Add paper"
          >
            <Plus size={14} strokeWidth={2.4} />
          </button>
        </div>

        {/* Right Side: Dual-Brand Switcher + Upgrade Pill + Workspaces + Theme + User */}
        <div className="rr-topbar-right">
          {/* Dual Brand Theme Switcher: RR 1:1 vs RS Coral */}
          <button
            onClick={toggleBrandTheme}
            className="rr-brand-toggle"
            title={`Switch to ${isRR ? "ResearchSathi Coral Edition" : "ResearchRabbit Exact Clone"}`}
            aria-label="Toggle Brand Edition"
          >
            <span>{isRR ? "🐇 RR Clone" : "🏮 RS Coral"}</span>
          </button>

          {/* Golden Upgrade Button */}
          <button
            onClick={() => alert("ResearchRabbit Pro / ResearchSathi Scholarly Plus tier activated!")}
            className="rr-upgrade-btn"
            title="Upgrade Workspace Plan"
          >
            <Sparkles size={13} />
            <span>Upgrade</span>
          </button>

          {/* Deep Read / Workspace Split Toggle */}
          <button
            onClick={() => setActivePage(activePage === "workspace" ? "assistant" : "workspace")}
            style={{
              padding: "5px 10px",
              borderRadius: "6px",
              background: activePage === "workspace" ? "var(--brand-primary-subtle)" : "transparent",
              color: activePage === "workspace" ? "var(--brand-primary)" : "var(--text-secondary)",
              fontSize: "12px",
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              border: "1px solid var(--border-light)",
              cursor: "pointer"
            }}
            title="Toggle Split Workspace (PDF Viewer & Academic TipTap Editor)"
          >
            <Layers size={13} />
            <span>{activePage === "workspace" ? "Discovery Graph" : "PDF / Editor"}</span>
          </button>

          {/* Workspaces Dashboard shortcut */}
          <button
            onClick={() => navigate("/projects")}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "12px",
              padding: "6px"
            }}
            title="All Research Projects"
            aria-label="Projects"
          >
            <FolderKanban size={15} />
          </button>

          {/* Light / Dark Mode Toggle */}
          <button
            onClick={toggleTheme}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: "6px"
            }}
            title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            aria-label="Toggle Theme"
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          {/* User Profile Menu */}
          {user && <UserProfileMenu compact />}
        </div>
      </header>

      {/* Upload & Seed Paper Ingestion Modal */}
      <NewTabModal
        isOpen={isNewTabModalOpen}
        onClose={() => setIsNewTabModalOpen(false)}
      />
    </>
  );
};
