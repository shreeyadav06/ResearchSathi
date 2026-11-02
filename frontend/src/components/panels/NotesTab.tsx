import React, { useState } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export interface PaperNote {
  id: string;
  paperId: string;
  text: string;
  createdAt: string;
}

interface NotesTabProps {
  paperId: string;
}

export const NotesTab: React.FC<NotesTabProps> = ({ paperId }) => {
  const { sendMessage, isProcessingQuery } = useResearch();
  const [noteInput, setNoteInput] = useState<string>("");
  const [localNotes, setLocalNotes] = useState<PaperNote[]>(() => {
    try {
      const saved = localStorage.getItem(`rr_notes_${paperId}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleSaveNote = () => {
    if (!noteInput.trim()) return;
    const newNote: PaperNote = {
      id: `note-${Date.now()}`,
      paperId,
      text: noteInput.trim(),
      createdAt: new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    };
    const updated = [newNote, ...localNotes];
    setLocalNotes(updated);
    try {
      localStorage.setItem(`rr_notes_${paperId}`, JSON.stringify(updated));
    } catch {}
    setNoteInput("");
  };

  const handleDeleteNote = (id: string) => {
    const updated = localNotes.filter(n => n.id !== id);
    setLocalNotes(updated);
    try {
      localStorage.setItem(`rr_notes_${paperId}`, JSON.stringify(updated));
    } catch {}
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "16px" }}>
      {/* Note input box */}
      <div style={{ marginBottom: "16px" }}>
        <textarea
          rows={3}
          placeholder="Add research notes, takeaways, or key quotes..."
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          style={{
            width: "100%",
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px solid var(--border-light)",
            background: "var(--bg-surface-subtle)",
            fontSize: "13px",
            color: "var(--text-primary)",
            lineHeight: 1.5,
            resize: "vertical",
            outline: "none"
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
          <button
            onClick={handleSaveNote}
            disabled={!noteInput.trim()}
            style={{
              padding: "6px 14px",
              borderRadius: "9999px",
              background: noteInput.trim() ? "var(--pill-dark-bg)" : "var(--border-light)",
              color: noteInput.trim() ? "var(--pill-dark-text)" : "var(--text-muted)",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: noteInput.trim() ? "pointer" : "default",
              transition: "all 0.15s ease"
            }}
          >
            Save Note
          </button>
        </div>
      </div>

      {/* Notes List */}
      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
        {localNotes.length === 0 ? (
          <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "12.5px" }}>
            No personal notes recorded for this article yet.
          </div>
        ) : (
          localNotes.map(note => (
            <div
              key={note.id}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                background: "var(--bg-surface-subtle)",
                border: "1px solid var(--border-light)",
                fontSize: "12.5px",
                lineHeight: 1.5,
                position: "relative"
              }}
            >
              <div style={{ color: "var(--text-primary)", whiteSpace: "pre-wrap", marginBottom: "6px" }}>
                {note.text}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "var(--text-muted)", fontSize: "11px" }}>
                <span>{note.createdAt}</span>
                <button
                  onClick={() => handleDeleteNote(note.id)}
                  style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                  title="Delete Note"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* AI Assistant Quick Query Input */}
      <div style={{ borderTop: "1px solid var(--border-light)", paddingTop: "12px", marginTop: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px", fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" }}>
          <Sparkles size={13} style={{ color: "#D4A843" }} />
          <span>Ask AI Assistant about this paper:</span>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            type="text"
            placeholder="e.g. Summarize methodology or check claims..."
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.currentTarget.value.trim()) {
                sendMessage(e.currentTarget.value.trim());
                e.currentTarget.value = "";
              }
            }}
            disabled={isProcessingQuery}
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: "9999px",
              border: "1px solid var(--border-light)",
              background: "var(--bg-surface-subtle)",
              fontSize: "12.5px",
              outline: "none"
            }}
          />
        </div>
      </div>
    </div>
  );
};
