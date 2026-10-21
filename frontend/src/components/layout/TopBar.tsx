import React from "react";
import { Plus, X, MoreVertical, Sun, Moon } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const TopBar: React.FC = () => {
  const { 
    sessions, 
    activeSession, 
    switchSession, 
    closeSession, 
    createSession,
    theme,
    toggleTheme 
  } = useResearch();

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        {/* Brand Logo */}
        <a href="#" className="brand-logo" aria-label="ResearchSathi Home">
          <svg className="brand-icon-svg" viewBox="0 0 32 32" fill="none" stroke="currentColor">
            <path d="M16 3C16 3 10 11 10 17C10 20.3137 12.6863 23 16 23C19.3137 23 22 20.3137 22 17C22 11 16 3 16 3Z" fill="#E8432A" />
            <path d="M16 11C16 11 13 15 13 18C13 19.6569 14.3431 21 16 21C17.6569 21 19 19.6569 19 18C19 15 16 11 16 11Z" fill="#FFFFFF" />
          </svg>
          <span>ResearchSathi</span>
        </a>

        {/* Dynamic Session Tabs */}
        <nav className="tab-bar" aria-label="Research Sessions">
          {sessions.map(session => {
            const isActive = session.id === activeSession.id;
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

        {/* Add Session Trigger */}
        <button
          className="tab-add-btn"
          onClick={() => createSession()}
          title="Create New Research Session"
          aria-label="Create New Session"
        >
          <Plus size={14} strokeWidth={2} />
        </button>
      </div>

      <div className="top-bar-right">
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

        <button className="icon-btn-subtle" title="Session Options" aria-label="Session Options">
          <MoreVertical size={16} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
};
