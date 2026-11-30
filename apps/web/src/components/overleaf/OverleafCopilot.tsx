"use client";

import React, { useState, useRef, useEffect } from "react";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { projectApi } from "@/services/projectApi";
import {
  BotMessageSquare,
  Send,
  ChevronRight,
  FileCode2,
  BookOpen,
  Loader2
} from "lucide-react";
import { CitationReference } from "@/types/project";
import { PandaMascot } from "@/components/common/PandaMascot";
import { FormattedMarkdown } from "@/components/common/FormattedMarkdown";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  citations?: CitationReference[];
  suggestedEdit?: any;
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
    mergeBib,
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

  useEffect(() => {
    const onAskCopilot = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        text?: string;
        citeKey?: string;
        title?: string;
        pageNumber?: number;
      };
      if (!detail?.text) return;
      if (!isOpen) {
        onToggle();
      }
      const refHint = detail.citeKey ? `\\cite{${detail.citeKey}}` : detail.title || "document";
      setInput(`Explain and synthesize this passage from ${refHint} (p. ${detail.pageNumber || 1}): "${detail.text.slice(0, 280)}"`);
    };

    window.addEventListener("rs:ask-copilot", onAskCopilot as EventListener);
    return () => window.removeEventListener("rs:ask-copilot", onAskCopilot as EventListener);
  }, [isOpen, onToggle]);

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

    const trimmedCmd = textToSend.trim();
    if (/^(?:\/?undo\b|undo\s+(?:the\s+)?(?:last\s+)?(?:action|edit|change))/i.test(trimmedCmd)) {
      const ok = useManuscriptStore.getState().undoFile("main.tex");
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: ok ? "Reverted the last change in main.tex." : "Nothing left to undo in main.tex."
        }
      ]);
      return;
    }
    if (/^(?:\/?redo\b|redo\s+(?:the\s+)?(?:last\s+)?(?:action|edit|change))/i.test(trimmedCmd)) {
      const ok = useManuscriptStore.getState().redoFile("main.tex");
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: ok ? "Re-applied the next change in main.tex." : "Nothing left to redo in main.tex."
        }
      ]);
      return;
    }

    setIsTyping(true);

    try {
      const resp = await projectApi.aiChat(
        projectId,
        textToSend,
        source,
        currentSelection
      );

      if (resp.bib) {
        mergeBib(resp.bib);
      }

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: resp.reply,
        citations: resp.citations,
        suggestedEdit: resp.suggestedEdit
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (resp.suggestedEdit) {
        setPendingPatch(resp.suggestedEdit);
      }

      if (resp.action?.type === "synthesize") {
        const currentRefs = useManuscriptStore.getState().references || [];
        const job = await projectApi.synthesizeReview(
          projectId,
          resp.action.topic || undefined,
          resp.action.instructions || undefined,
          undefined,
          currentRefs.length > 0 ? currentRefs : undefined
        );
        const jobId = job.id || (job as any).jobId;
        const finished = await projectApi.pollJob(jobId);
        if (finished.result?.review || finished.result?.source) {
          if (finished.result.bib) mergeBib(finished.result.bib);
          const patch = finished.result.source
            ? {
                ops: [{ op: "upsert_section" as const, section: "Literature Review", text: finished.result.source }],
                explanation: `Insert Synthesized Literature Review across ${finished.result.referenceCount ?? 0} reference(s) (Gemini + Hybrid RAG).`,
                citations: finished.result.citations || [],
                warnings: finished.result.warnings || [],
                sourceHash: "",
              }
            : undefined;
          setMessages((prev) => [
            ...prev,
            {
              id: `ai-syn-${Date.now()}`,
              sender: "ai",
              text: finished.result.review || "Literature review synthesized.",
              suggestedEdit: patch,
            },
          ]);
        }
      } else if (resp.action?.type === "generate_report") {
        const job = await projectApi.generateReport(
          projectId,
          resp.action.topic || undefined,
          resp.action.instructions || undefined
        );
        const jobId = job.id || (job as any).jobId;
        const finished = await projectApi.pollJob(jobId);
        if (finished.result?.source) {
          if (finished.result.bib) mergeBib(finished.result.bib);
          const patch = {
            ops: [{ op: "replace_document" as const, text: finished.result.source }],
            explanation: `Generated grounded research paper draft (${finished.result.citationsCount ?? 0} citations). Review and click Apply Update to insert into main.tex.`,
            citations: [],
            warnings: [],
            sourceHash: "",
          };
          setPendingPatch(patch);
          setMessages((prev) => [
            ...prev,
            {
              id: `ai-rep-${Date.now()}`,
              sender: "ai",
              text: "Full grounded research paper draft is ready. Click **Apply Update** in the editor banner or **Review & Apply Edit** below.",
              suggestedEdit: patch,
            },
          ]);
        }
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          text: `Copilot communication error: ${err.message}`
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
        <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <PandaMascot size={26} interactive={false} />
          <span style={{ fontWeight: 600 }}>ResearchSathi Copilot</span>
        </span>
        <button
          type="button"
          onClick={onToggle}
          className="ol-icon-btn"
          style={{ width: "24px", height: "24px" }}
          title="Close Copilot"
          aria-label="Close Copilot"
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
            <FormattedMarkdown text={m.text} variant="overleaf" className="ol-chat-text" />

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
            aria-label="Ask ResearchSathi Copilot"
            className="ol-copilot-input"
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            className="ol-copilot-send"
            aria-label="Send message to Copilot"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </aside>
  );
};
