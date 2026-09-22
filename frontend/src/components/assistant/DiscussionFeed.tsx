import React, { useRef, useEffect, useState } from "react";
import { Copy, ExternalLink, Trash2, Clock, FolderPlus } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const DiscussionFeed: React.FC = () => {
  const { messages, deleteMessage, isProcessingQuery, sendMessage } = useResearch();
  const streamRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight;
    }
  }, [messages, isProcessingQuery]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1200);
  };

  return (
    <div className="messages-stream" ref={streamRef}>
      {messages.map(msg => {
        if (msg.sender === "user") {
          return (
            <div key={msg.id} className="user-msg-row">
              <div className="user-msg-bubble">{msg.text}</div>
            </div>
          );
        }

        return (
          <div key={msg.id} className="assistant-msg-row">
            <div className="assistant-msg-card">
              <p>
                {msg.text}{" "}
                {msg.citations?.map(c => (
                  <span key={c.id} className="citation-tag" title={c.text}>
                    [{c.id}]
                  </span>
                ))}
              </p>
            </div>

            <div className="msg-actions-bar">
              <button className="action-tool-btn" title="Open source in external tab" aria-label="Open Source">
                <ExternalLink size={14} strokeWidth={1.5} />
              </button>

              <button 
                className="action-tool-btn" 
                onClick={() => handleCopy(msg.id, msg.text)}
                style={{ color: copiedId === msg.id ? "var(--brand-primary)" : undefined }}
                title={copiedId === msg.id ? "Copied!" : "Copy answer"} 
                aria-label="Copy Answer"
              >
                <Copy size={14} strokeWidth={1.5} />
              </button>

              <button className="action-tool-btn" title="View query context history" aria-label="Query History">
                <Clock size={14} strokeWidth={1.5} />
              </button>

              <button 
                className="action-tool-btn" 
                onClick={() => deleteMessage(msg.id)}
                title="Delete message" 
                aria-label="Delete Message"
              >
                <Trash2 size={14} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        );
      })}

      {/* Suggested Prompt Card */}
      {messages.length <= 2 && (
        <div 
          className="suggested-prompt-card" 
          onClick={() => sendMessage("Explain the cross-lingual empirical limitations in non-English subsets.")}
        >
          <div className="prompt-icon-box">
            <FolderPlus size={18} strokeWidth={1.8} />
          </div>
          <div className="prompt-text-box">
            <h5>Ask Questions</h5>
            <p>Click to examine empirical limitations in non-English subsets</p>
          </div>
        </div>
      )}

      {/* Typing Indicator */}
      {isProcessingQuery && (
        <div className="typing-indicator">
          <div className="typing-dot" />
          <div className="typing-dot" />
          <div className="typing-dot" />
        </div>
      )}
    </div>
  );
};
