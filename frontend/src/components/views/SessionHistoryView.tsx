import React, { useState } from "react";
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
        background: "#FFFFFF"
      }}
    >
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, borderBottom: "1px solid #E2E8F0", paddingBottom: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: "#FFF1EE", display: "flex", alignItems: "center", justifyContent: "center", color: "#E8432A" }}>
              <Clock size={20} strokeWidth={2} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "#0F172A", letterSpacing: "-0.4px" }}>
              Research Sessions & Conversation History
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: "#64748B" }}>
            Persistent Academic Workspaces, Grounded Turn Memories & Multi-Lingual Discussion Archive
          </p>
        </div>

        {/* Create Session Button */}
        <button
          onClick={handleCreateNew}
          style={{
            background: "#E8432A",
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
        </button>
      </div>

      {/* Search & Overview Banner */}
      <div style={{ display: "flex", gap: 14, marginBottom: 24 }}>
        <div 
          style={{ 
            flex: 1, 
            display: "flex", 
            alignItems: "center", 
            gap: 10, 
            padding: "10px 16px", 
            borderRadius: 8, 
            border: "1px solid #CBD5E1",
            background: "#FFFFFF" 
          }}
        >
          <Search size={16} color="#94A3B8" />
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
              color: "#0F172A"
            }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 16px", background: "#F8FAFC", borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 13, color: "#475569", fontWeight: 600 }}>
          <span>Total Sessions:</span>
          <span style={{ color: "#E8432A" }}>{sessions.length}</span>
        </div>
      </div>

      {/* Sessions Grid */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {filteredSessions.length === 0 ? (
          <div style={{ padding: "48px 24px", textAlign: "center", color: "#94A3B8", background: "#F8FAFC", borderRadius: 10, border: "1px dashed #CBD5E1" }}>
            No sessions match your search query.
          </div>
        ) : (
          filteredSessions.map(session => {
            const isActive = session.id === activeSession.id;

            return (
              <div
                key={session.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "18px 22px",
                  borderRadius: 10,
                  background: isActive ? "#FFFDFC" : "#FFFFFF",
                  border: "1px solid",
                  borderColor: isActive ? "#FCD9D4" : "#E2E8F0",
                  boxShadow: isActive ? "0 4px 16px rgba(232, 67, 42, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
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
                        background: isActive ? "#E8432A" : "#94A3B8",
                        display: "inline-block"
                      }} 
                    />
                    <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, color: "#0F172A" }}>
                      {session.title}
                    </h3>

                    {isActive && (
                      <span 
                        style={{ 
                          fontSize: 10.5, 
                          fontWeight: 700, 
                          color: "#E8432A", 
                          background: "#FEE2E2", 
                          padding: "2px 8px", 
                          borderRadius: 4,
                          letterSpacing: "0.04em"
                        }}
                      >
                        ACTIVE NOW
                      </span>
                    )}
                  </div>

                  <p style={{ margin: "0 0 10px 0", fontSize: 13, color: "#64748B", lineHeight: 1.4 }}>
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
                  <button
                    onClick={() => handleResume(session.id)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 6,
                      border: "1px solid",
                      borderColor: isActive ? "#E8432A" : "#CBD5E1",
                      background: isActive ? "#E8432A" : "#FFFFFF",
                      color: isActive ? "#FFFFFF" : "#334155",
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
                  </button>

                  {sessions.length > 1 && (
                    <button
                      onClick={() => closeSession(session.id)}
                      title="Delete Session"
                      style={{
                        padding: "8px 10px",
                        borderRadius: 6,
                        border: "1px solid #E2E8F0",
                        background: "#FFFFFF",
                        color: "#94A3B8",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
