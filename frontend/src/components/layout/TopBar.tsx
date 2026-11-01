import React, { useState, useRef, useEffect } from "react";
import { Plus, X, MoreVertical, Sun, Moon, Trash2, FolderKanban, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useResearch } from "../../context/ResearchContext";
import { useAuth } from "../../context/AuthContext";
import { NewTabModal } from "../common/NewTabModal";
import { UserProfileMenu } from "../common/UserProfileMenu";

export const TopBar: React.FC = () => {
  const { 
    sessions, 
    activeSession, 
    switchSession, 
    closeSession, 
    clearAllSessions,
    allPapers,
    theme, 
    toggleTheme 
  } = useResearch();

  const { user } = useAuth();
  const navigate = useNavigate();
  const [isNewTabModalOpen, setIsNewTabModalOpen] = useState(false);

  const topBarLeftRef = useRef<HTMLDivElement>(null);
  const tabBarRef = useRef<HTMLElement>(null);

  // Enable mouse wheel (vertical deltaY) and 2-finger touchpad gestures to scroll horizontally without scrollbar
  useEffect(() => {
    const container = topBarLeftRef.current;
    const tabNav = tabBarRef.current;
    if (!tabNav) return;

    const handleWheel = (e: WheelEvent) => {
      if (tabNav.scrollWidth > tabNav.clientWidth) {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (delta !== 0) {
          e.preventDefault();
          tabNav.scrollLeft += delta;
        }
      }
    };

    tabNav.addEventListener("wheel", handleWheel, { passive: false });
    if (container && container !== tabNav) {
      container.addEventListener("wheel", handleWheel, { passive: false });
    }
    return () => {
      tabNav.removeEventListener("wheel", handleWheel);
      if (container && container !== tabNav) {
        container.removeEventListener("wheel", handleWheel);
      }
    };
  }, [sessions]);

  // Keep active session tab in view
  useEffect(() => {
    if (!tabBarRef.current) return;
    const activeEl = tabBarRef.current.querySelector<HTMLElement>(".tab-item.active");
    if (activeEl) {
      activeEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest"
      });
    }
  }, [activeSession?.id]);

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-left" ref={topBarLeftRef}>
          {/* Back to Workspaces Button */}
          <button
            onClick={() => {
              try { sessionStorage.removeItem("rs_active_project_id"); } catch {}
              navigate("/projects");
            }}
            className="rs-back-btn"
            style={{ padding: "6px 12px", minHeight: "32px", fontSize: "12px", marginRight: "8px", flexShrink: 0 }}
            title="Back to All Workspaces"
          >
            <ArrowLeft size={14} />
            <span>Workspaces</span>
          </button>

          {/* Brand Logo - click takes to /projects */}
          <button
            onClick={() => {
              try { sessionStorage.removeItem("rs_active_project_id"); } catch {}
              navigate("/projects");
            }}
            className="brand-logo"
            aria-label="ResearchSathi Projects"
            style={{ background: "transparent", border: "none", cursor: "pointer", padding: 0, flexShrink: 0 }}
          >
            <svg className="brand-icon-svg" viewBox="0 0 32 32" fill="none" stroke="currentColor">
              <path d="M16 3C16 3 10 11 10 17C10 20.3137 12.6863 23 16 23C19.3137 23 22 20.3137 22 17C22 11 16 3 16 3Z" fill="#E8432A" />
              <path d="M16 11C16 11 13 15 13 18C13 19.6569 14.3431 21 16 21C17.6569 21 19 19.6569 19 18C19 15 16 11 16 11Z" fill="#FFFFFF" />
            </svg>
            <span>ResearchSathi</span>
          </button>

          {/* Dynamic Session Tabs */}
          <nav className="tab-bar" ref={tabBarRef} aria-label="Research Sessions">
            {sessions.map(session => {
              const isActive = session.id === activeSession.id;
              const paper = allPapers.find(p => p.id === session.documentId);
              const docLang = paper?.languages && paper.languages.length > 0 && session.documentId !== "doc-draft"
                ? paper.languages[0]
                : null;

              return (
                <button
                  key={session.id}
                  className={`tab-item ${isActive ? "active" : ""}`}
                  onClick={() => switchSession(session.id)}
                  role="tab"
                  aria-selected={isActive}
                >
                  <span className={`tab-status-dot ${isActive ? "active" : "inactive"}`} />
                  <span className="tab-title" title={session.fullTitle}>
                    {session.title}
                  </span>
                  {docLang && (
                    <span
                      className="tab-lang-badge"
                      style={{
                        fontSize: "9.5px",
                        fontWeight: 700,
                        padding: "1px 5px",
                        borderRadius: "4px",
                        background: isActive ? "rgba(232, 67, 42, 0.12)" : "rgba(0, 0, 0, 0.05)",
                        color: isActive ? "var(--brand-primary)" : "var(--text-secondary)",
                        letterSpacing: "0.5px",
                        flexShrink: 0,
                        textTransform: "uppercase"
                      }}
                      title={`Primary Language: ${docLang}`}
                    >
                      {docLang}
                    </span>
                  )}
                  <span
                    className="tab-close-btn" 
                    onClick={(e) => {
                      e.stopPropagation();
                      closeSession(session.id);
                    }}
                    title="Close Tab"
                    aria-label="Close Tab"
                  >
                    <X size={12} strokeWidth={2.2} />
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Add Session Trigger (Opens Choice Modal) */}
          <button
            className="tab-add-btn"
            onClick={() => setIsNewTabModalOpen(true)}
            title="Create New Paper or Upload"
            aria-label="Create New Session"
          >
            <Plus size={14} strokeWidth={2} />
          </button>

          {/* Clear All Sessions / Remove Every Paper */}
          {sessions.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm("Remove all papers and sessions from workspace?")) {
                  clearAllSessions();
                }
              }}
              title="Remove all papers from workspace"
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "11px",
                padding: "4px 8px",
                borderRadius: "4px",
                marginLeft: "4px",
                flexShrink: 0
              }}
            >
              <Trash2 size={12} strokeWidth={2} />
              <span>Clear All</span>
            </button>
          )}
        </div>

      <div className="top-bar-right">
        {/* Workspaces list shortcut */}
        <button
          className="theme-toggle-btn"
          onClick={() => navigate("/projects")}
          title="All Research Workspaces"
          aria-label="Workspaces"
          style={{ marginRight: "4px" }}
        >
          <FolderKanban size={14} strokeWidth={2} />
          <span className="theme-toggle-label">Workspaces</span>
        </button>

        {/* Light / Dark Mode Toggle */}
        <button
          className="theme-toggle-btn"
          onClick={toggleTheme}
          title={theme === "light" ? "Switch to Dark Mode (Dark)" : "Switch to Light Mode (Light)"}
          aria-label="Toggle Theme"
        >
          {theme === "light" ? (
            <>
              <Moon size={14} strokeWidth={2} />
              <span className="theme-toggle-label">Dark Mode</span>
            </>
          ) : (
            <>
              <Sun size={14} strokeWidth={2} />
              <span className="theme-toggle-label">Light Mode</span>
            </>
          )}
        </button>

        {/* User Profile Pill Menu & Sign Out Confirmation Popup */}
        {user && <UserProfileMenu compact />}

        <button className="icon-btn-subtle" title="Session Options" aria-label="Session Options">
          <MoreVertical size={16} strokeWidth={2} />
        </button>
      </div>
    </header>
      <NewTabModal 
        isOpen={isNewTabModalOpen} 
        onClose={() => setIsNewTabModalOpen(false)} 
      />
    </>
  );
};
