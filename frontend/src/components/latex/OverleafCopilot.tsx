import React, { useState, useRef, useEffect } from "react";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { projectApi } from "../../services/projectApi";
import {
  BotMessageSquare,
  Send,
  ChevronRight,
  FileCode2,
  BookOpen,
  Loader2
} from "lucide-react";
import { CitationReference } from "../../types/project";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  citations?: CitationReference[];
  suggestedEdit?: any;
  synthesis?: any;
}

interface OverleafCopilotProps {
  isOpen: boolean;
  onToggle: () => void;
  currentSelection?: { from: number; to: number; text: string };
}

export const OverleafCopilot: React.FC<OverleafCopilotProps> = ({
  isOpen,
  onToggle,
  currentSelection
}) => {
  const {
    projectId,
    source,
    setPendingPatch,
    selectReference
  } = useManuscriptStore();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "init",
      sender: "ai",
      text: "ResearchSathi **Scholar Assistant**. Formulate evidence-backed syntheses, audit citations, or execute `/rewrite` and `/cite` to update the manuscript directly."
    }
  ]);
  const [input, setInput] = useState<string>("");
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const renderFormattedContent = (rawText: string) => {
    const segments: React.ReactNode[] = [];
    const codeBlockRegex = /```([a-zA-Z0-9_\-]*)\n([\s\S]*?)```/g;
    let lastIdx = 0;
    let match;

    const renderInline = (line: string, keyPrefix: string): React.ReactNode => {
      const parts: React.ReactNode[] = [];
      const regex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
      let lastIndex = 0;
      let m;

      while ((m = regex.exec(line)) !== null) {
        if (m.index > lastIndex) {
          parts.push(line.substring(lastIndex, m.index));
        }
        const token = m[0];
        if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
          const mLink = token.match(/^\[(.*?)\]\((.*?)\)$/);
          if (mLink) {
            parts.push(
              <a
                key={`${keyPrefix}-a-${m.index}`}
                href={mLink[2]}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#38bdf8", textDecoration: "underline", wordBreak: "break-all" }}
                onClick={(e) => e.stopPropagation()}
              >
                {mLink[1]}
              </a>
            );
          } else {
            parts.push(token);
          }
        } else if (token.startsWith("**") && token.endsWith("**")) {
          parts.push(
            <strong key={`${keyPrefix}-b-${m.index}`} style={{ fontWeight: 600, color: "var(--ol-text-primary)" }}>
              {token.slice(2, -2)}
            </strong>
          );
        } else if (token.startsWith("`") && token.endsWith("`")) {
          parts.push(
            <code key={`${keyPrefix}-c-${m.index}`} className="ol-inline-code">
              {token.slice(1, -1)}
            </code>
          );
        } else if (token.startsWith("*") && token.endsWith("*")) {
          parts.push(
            <em key={`${keyPrefix}-i-${m.index}`} style={{ fontStyle: "italic", opacity: 0.9 }}>
              {token.slice(1, -1)}
            </em>
          );
        }
        lastIndex = regex.lastIndex;
      }
      if (lastIndex < line.length) {
        parts.push(line.substring(lastIndex));
      }
      return parts.length > 0 ? parts : "\u00A0";
    };

    const renderTextChunk = (chunk: string, chunkKey: string) => {
      const lines = chunk.split("\n");
      return lines.map((line, lIdx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("### ")) {
          return (
            <div key={`${chunkKey}-h3-${lIdx}`} style={{ fontWeight: 600, fontSize: "12px", color: "var(--ol-text-primary)", marginTop: "6px", marginBottom: "4px" }}>
              {renderInline(trimmed.slice(4), `${chunkKey}-h3-${lIdx}`)}
            </div>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <div key={`${chunkKey}-h2-${lIdx}`} style={{ fontWeight: 700, fontSize: "13px", color: "var(--ol-text-primary)", marginTop: "8px", marginBottom: "4px" }}>
              {renderInline(trimmed.slice(3), `${chunkKey}-h2-${lIdx}`)}
            </div>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={`${chunkKey}-li-${lIdx}`} style={{ display: "flex", gap: "6px", marginLeft: "4px", margin: "2px 0" }}>
              <span style={{ color: "var(--ol-accent, #e04f33)" }}>•</span>
              <div>{renderInline(trimmed.slice(2), `${chunkKey}-li-${lIdx}`)}</div>
            </div>
          );
        }
        return (
          <div key={`${chunkKey}-l-${lIdx}`} style={{ minHeight: trimmed ? undefined : "6px", margin: "1px 0" }}>
            {renderInline(line, `${chunkKey}-l-${lIdx}`)}
          </div>
        );
      });
    };

    let blockCounter = 0;
    while ((match = codeBlockRegex.exec(rawText)) !== null) {
      if (match.index > lastIdx) {
        segments.push(renderTextChunk(rawText.substring(lastIdx, match.index), `txt-${blockCounter}`));
      }
      const lang = match[1] || "latex";
      const code = match[2];
      segments.push(
        <div
          key={`code-${blockCounter}`}
          style={{
            margin: "8px 0",
            borderRadius: "6px",
            background: "rgba(0, 0, 0, 0.4)",
            border: "1px solid var(--ol-border-subtle, rgba(255,255,255,0.08))",
            overflow: "hidden"
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "4px 8px",
              background: "rgba(255, 255, 255, 0.04)",
              borderBottom: "1px solid var(--ol-border-subtle, rgba(255,255,255,0.06))",
              fontSize: "10px",
              color: "var(--ol-text-muted, #94a3b8)",
              textTransform: "uppercase",
              letterSpacing: "0.5px"
            }}
          >
            <span>{lang}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(code);
              }}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--ol-text-secondary, #cbd5e1)",
                cursor: "pointer",
                fontSize: "10px",
                padding: "2px 4px"
              }}
              title="Copy code"
            >
              Copy
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              padding: "8px 10px",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: "11px",
              lineHeight: "1.45",
              color: "var(--ol-text-primary, #e2e8f0)",
              overflowX: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word"
            }}
          >
            {code}
          </pre>
        </div>
      );
      blockCounter++;
      lastIdx = codeBlockRegex.lastIndex;
    }

    if (lastIdx < rawText.length) {
      segments.push(renderTextChunk(rawText.substring(lastIdx), `txt-${blockCounter}`));
    }

    return segments;
  };

  const handleSend = async (customPrompt?: string) => {
    const textToSend = customPrompt || input;
    if (!textToSend.trim() || isTyping) return;

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text: textToSend
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInput("");
    setIsTyping(true);

    try {
      const resp = await projectApi.aiChat(
        projectId,
        textToSend,
        source,
        currentSelection
      );

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: resp.reply,
        citations: resp.citations,
        suggestedEdit: resp.suggestedEdit,
        synthesis: resp.synthesis
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (resp.suggestedEdit) {
        setPendingPatch(resp.suggestedEdit);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          text: `⚠️ Copilot communication error: ${err.message}`
        }
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <aside className={`ol-copilot ${!isOpen ? "collapsed" : ""}`}>
      {/* Header */}
      <div className="ol-copilot-header">
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <BotMessageSquare size={14} strokeWidth={1.8} />
          <span>Scholar Assistant</span>
        </span>
        <button
          onClick={onToggle}
          className="ol-icon-btn"
          style={{ width: "24px", height: "24px" }}
          title="Close Copilot"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Messages */}
      <div className="ol-copilot-messages">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`ol-chat-bubble ${m.sender}`}
          >
            <div className="ol-chat-text">{renderFormattedContent(m.text)}</div>

            {/* Citations */}
            {m.citations && m.citations.length > 0 && (
              <div style={{ marginTop: "8px", paddingTop: "6px", borderTop: "1px solid var(--ol-border-subtle)" }}>
                <div style={{ fontSize: "10px", color: "var(--ol-text-muted)", marginBottom: "4px" }}>
                  Cited Literature:
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                  {m.citations.map((c, idx) => (
                    <button
                      key={idx}
                      onClick={() => selectReference(c.refId)}
                      className="ol-citation-pill"
                      title={c.snippet}
                    >
                      <BookOpen size={10} />
                      <span>{`\\cite{${c.citeKey}} (p. ${c.page})`}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Insert synthesis into manuscript button */}
            {m.synthesis && (
              <button
                onClick={() => handleSend("/apply-synthesis")}
                className="ol-apply-edit-btn"
                style={{
                  background: "rgba(16, 185, 129, 0.12)",
                  borderColor: "rgba(16, 185, 129, 0.35)",
                  color: "#34d399",
                  marginTop: "6px"
                }}
              >
                <FileCode2 size={13} />
                <span>Insert into Manuscript (/apply-synthesis)</span>
              </button>
            )}

            {/* Apply Code to Editor button */}
            {m.suggestedEdit && (
              <button
                onClick={() => setPendingPatch(m.suggestedEdit)}
                className="ol-apply-edit-btn"
              >
                <FileCode2 size={13} />
                <span>Review & Apply Edit to .tex</span>
              </button>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="ol-chat-bubble ai" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Loader2 size={13} className="spin" color="var(--ol-text-muted)" />
            <span style={{ fontSize: "11px", color: "var(--ol-text-secondary)" }}>
              Querying references and structuring LaTeX...
            </span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Slash Commands */}
      <div className="ol-command-bar">
        <button
          onClick={() => handleSend("/rewrite the selected section with citations")}
          className="ol-cmd-chip"
        >
          /rewrite
        </button>
        <button
          onClick={() => handleSend("/expand the empirical methodology and results")}
          className="ol-cmd-chip"
        >
          /expand
        </button>
        <button
          onClick={() => handleSend("/cite relevant papers for this paragraph")}
          className="ol-cmd-chip"
        >
          /cite
        </button>
        <button
          onClick={() => handleSend("/synthesize literature review")}
          className="ol-cmd-chip"
        >
          /synthesize
        </button>
        <button
          onClick={() => handleSend("/apply-synthesis")}
          className="ol-cmd-chip"
        >
          /apply-synthesis
        </button>
        <button
          onClick={() => handleSend("/generate-report synthesize complete grounded IMRaD manuscript")}
          className="ol-cmd-chip"
        >
          /generate-report
        </button>
      </div>

      {/* Input */}
      <div className="ol-copilot-input-area">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="ol-copilot-form"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Copilot or type /rewrite..."
            className="ol-copilot-input"
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            className="ol-copilot-send"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </aside>
  );
};
