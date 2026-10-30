import React, { useState } from "react";
import { motion } from "framer-motion";
import { 
  Clock, 
  Search, 
  Plus, 
  Trash2, 
  ArrowRight, 
  FileText, 
  MessageSquare
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const SessionHistoryView: React.FC = () => {
  const { 
    sessions, 
    activeSession, 
    switchSession, 
    closeSession, 
    createSession,
    setActivePage 
  } = useResearch();

  const [searchQuery, setSearchQuery] = useState("");

  const filteredSessions = sessions.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.fullTitle.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleResume = (sessionId: string) => {
    switchSession(sessionId);
    setActivePage("assistant");
  };

  const handleCreateNew = () => {
    createSession("New Scholarly Discussion");
    setActivePage("assistant");
  };

  return (
    <div 
      className="session-history-page"
      style={{
        padding: "32px 40px",
        maxWidth: 1040,
        margin: "0 auto",
        width: "100%",
        height: "100%",
        overflowY: "auto",
        background: "transparent"
      }}
    >
      {/* Page Header */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, borderBottom: "1px solid var(--border-light)", paddingBottom: 20 }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(232, 67, 42, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--brand-primary)" }}>
              <Clock size={20} strokeWidth={2} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-primary)", letterSpacing: "-0.4px" }}>
              Research Sessions & Conversation History
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
            Persistent Academic Workspaces, Grounded Turn Memories & Multi-Lingual Discussion Archive
          </p>
        </div>

        {/* Create Session Button */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleCreateNew}
          style={{
            background: "var(--brand-primary)",
            color: "#FFFFFF",
            border: "none",
            padding: "9px 18px",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            boxShadow: "0 2px 8px rgba(232, 67, 42, 0.2)",
            transition: "all 0.15s ease"
          }}
        >
          <Plus size={16} />
          <span>New Discussion Session</span>
        </motion.button>
      </motion.div>

      {/* Search & Overview Banner */}
      <motion.div 
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.05 }}
        style={{ display: "flex", gap: 14, marginBottom: 24 }}
      >
        <div 
          style={{ 
            flex: 1, 
            display: "flex", 
            alignItems: "center", 
            gap: 10, 
            padding: "10px 16px", 
            borderRadius: 8, 
            border: "1px solid var(--border-light)",
            background: "var(--bg-surface)" 
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search past research sessions or manuscripts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              fontSize: 13.5,
              background: "transparent",
              color: "var(--text-primary)"
            }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 16px", background: "var(--bg-card-subtle)", borderRadius: 8, border: "1px solid var(--border-light)", fontSize: 13, color: "var(--text-secondary)", fontWeight: 600 }}>
          <span>Total Sessions:</span>
          <span style={{ color: "var(--brand-primary)" }}>{sessions.length}</span>
        </div>
      </motion.div>

      {/* Sessions Grid */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {filteredSessions.length === 0 ? (
          <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)", background: "var(--bg-card-subtle)", borderRadius: 10, border: "1px dashed var(--border-light)" }}>
            No sessions match your search query.
          </div>
        ) : (
          filteredSessions.map((session, idx) => {
            const isActive = session.id === activeSession.id;

            return (
              <motion.div
                key={session.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(0.25, idx * 0.04) }}
                whileHover={{ y: -2, transition: { duration: 0.15 } }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "18px 22px",
                  borderRadius: 10,
                  background: "var(--bg-surface)",
                  border: "1px solid",
                  borderColor: isActive ? "var(--brand-primary)" : "var(--border-light)",
                  boxShadow: isActive ? "0 4px 16px rgba(232, 67, 42, 0.15)" : "var(--glass-card-shadow)",
                  transition: "all 0.15s ease"
                }}
              >
                <div style={{ flex: 1, marginRight: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <span 
                      style={{ 
                        width: 9, 
                        height: 9, 
                        borderRadius: "50%", 
                        background: isActive ? "var(--brand-primary)" : "var(--text-muted)",
                        display: "inline-block"
                      }} 
                    />
                    <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>
                      {session.title}
                    </h3>

                    {isActive && (
                      <span 
                        style={{ 
                          fontSize: 10.5, 
                          fontWeight: 700, 
                          color: "var(--brand-primary)", 
                          background: "var(--brand-primary-subtle)", 
                          padding: "2px 8px", 
                          borderRadius: 4,
                          letterSpacing: "0.04em"
                        }}
                      >
                        ACTIVE NOW
                      </span>
                    )}
                  </div>

                  <p style={{ margin: "0 0 10px 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                    {session.fullTitle}
                  </p>

                  <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 11.5, color: "#94A3B8" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <FileText size={12} />
                      Document: <strong style={{ color: "#475569" }}>{session.documentId}</strong>
                    </span>
                    <span>|</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <MessageSquare size={12} />
                      Persistent Discussion Memory Active
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleResume(session.id)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 6,
                      border: "1px solid",
                      borderColor: isActive ? "var(--brand-primary)" : "var(--border-light)",
                      background: isActive ? "var(--brand-primary)" : "var(--bg-card-subtle)",
                      color: isActive ? "#FFFFFF" : "var(--text-primary)",
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      transition: "all 0.15s ease"
                    }}
                  >
                    <span>{isActive ? "Go to Workspace" : "Resume Session"}</span>
                    <ArrowRight size={14} />
                  </motion.button>

                  {sessions.length > 1 && (
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => closeSession(session.id)}
                      title="Delete Session"
                      style={{
                        padding: "8px 10px",
                        borderRadius: 6,
                        border: "1px solid var(--border-light)",
                        background: "var(--bg-card-subtle)",
                        color: "var(--text-muted)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <Trash2 size={15} />
                    </motion.button>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};
