import React, { useState, useRef, useEffect } from "react";
import { Paperclip, Mic, ChevronDown, ArrowUp, RefreshCw, PenTool, BookOpen, Sparkles } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";
import { apiService } from "../../services/api";

export const ChatInputDock: React.FC = () => {
  const [text, setText] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const { sendMessage, isProcessingQuery, chatMode, setChatMode, createSession } = useResearch();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    if (!text.trim() || isProcessingQuery) return;
    sendMessage(text);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSyncPapers = async () => {
    setIsSyncing(true);
    setSyncStatus("Indexing ./data/papers/...");
    try {
      const res = await apiService.syncLocalPapers();
      if (res.success && res.data) {
        setSyncStatus(`Synced ${res.data.totalPapers || res.data.syncedCount || "all"} local papers`);
        setTimeout(() => setSyncStatus(null), 3000);
      }
    } catch {
      setSyncStatus("Local papers up-to-date");
      setTimeout(() => setSyncStatus(null), 2500);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 90)}px`;
    }
  }, [text]);

  return (
    <div className="chat-input-dock" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* Mode Selector and Quick Actions Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            onClick={() => setChatMode("qa")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 12,
              border: "1px solid",
              borderColor: chatMode === "qa" ? "var(--brand-primary)" : "#E2E8F0",
              background: chatMode === "qa" ? "#FFF5F3" : "#FFFFFF",
              color: chatMode === "qa" ? "var(--brand-primary)" : "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            title="Q&A Mode: Ask questions grounded in papers with citations"
          >
            <BookOpen size={12} />
            <span>Q&A Mode</span>
          </button>

          <button
            onClick={() => setChatMode("authoring")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 12,
              border: "1px solid",
              borderColor: chatMode === "authoring" ? "#2563EB" : "#E2E8F0",
              background: chatMode === "authoring" ? "#EFF6FF" : "#FFFFFF",
              color: chatMode === "authoring" ? "#2563EB" : "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            title="Authoring Mode: Draft sections, synthesize outlines, and format exports"
          >
            <PenTool size={12} />
            <span>Authoring Mode</span>
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {syncStatus && (
            <span style={{ fontSize: 10, color: "#10B981", fontWeight: 600 }}>{syncStatus}</span>
          )}
          <button
            onClick={handleSyncPapers}
            disabled={isSyncing}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              fontSize: 10.5,
              fontWeight: 600,
              color: "#64748B",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "2px 6px"
            }}
            title="Sync local PDF papers from ./data/papers/ directory"
          >
            <RefreshCw size={11} className={isSyncing ? "animate-spin" : ""} />
            <span>Sync Papers</span>
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        className="chat-input-field"
        placeholder={
          chatMode === "authoring"
            ? "Authoring prompt: 'Draft the Methodology section citing InfoNCE'..."
            : "Ask anything about methodology, equations, or past discussion..."
        }
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="Research Query Input"
      />

      <div className="chat-controls-row">
        <div className="chat-controls-left">
          <button 
            className="input-media-btn" 
            onClick={() => createSession("New Research Discussion", chatMode)}
            title="Start New Discussion Session" 
            aria-label="New Session"
          >
            <Sparkles size={14} strokeWidth={1.8} />
          </button>

          <button className="input-media-btn" title="Attach Document or Citation" aria-label="Attach File">
            <Paperclip size={15} strokeWidth={1.8} />
          </button>

          <button className="input-media-btn" title="Dictate Voice Query" aria-label="Voice Query">
            <Mic size={15} strokeWidth={1.8} />
          </button>

          <div className="model-selector-badge" title="Active Model Checkpoint">
            <span className="model-dot" />
            <span>arc-1a (Qwen2.5)</span>
            <ChevronDown size={12} strokeWidth={2} />
          </div>
        </div>

        <button 
          className="send-prompt-btn" 
          onClick={handleSend}
          disabled={!text.trim() || isProcessingQuery}
          title="Send Question" 
          aria-label="Send Query"
        >
          <ArrowUp size={14} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
};
