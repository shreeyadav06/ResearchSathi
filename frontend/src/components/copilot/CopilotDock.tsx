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
}

interface CopilotDockProps {
  currentSelection?: { from: number; to: number; text: string };
}

export const CopilotDock: React.FC<CopilotDockProps> = ({ currentSelection }) => {
  const {
    projectId,
    source,
    setPendingPatch,
    selectReference,
    setActiveTab
  } = useManuscriptStore();

  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "init",
      sender: "ai",
      text: "Hello! I am your **ResearchSathi Grounded LaTeX Copilot**. Ask me to synthesize literature, explain methodologies, or use `/rewrite`, `/cite`, or `/generate-report` to edit your manuscript directly."
    }
  ]);
  const [input, setInput] = useState<string>("");
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
        suggestedEdit: resp.suggestedEdit
      };
      setMessages((prev) => [...prev, aiMsg]);

      // If suggested edit is present, auto-open pending patch for easy review
      if (resp.suggestedEdit) {
        setPendingPatch(resp.suggestedEdit);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          text: `⚠️ Error communicating with copilot: ${err.message}`
        }
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCitationClick = (citation: CitationReference) => {
    setActiveTab("references");
    selectReference(citation.refId);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 px-3.5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700/80 shadow-lg flex items-center gap-2 text-xs font-medium transition-all hover:scale-102"
      >
        <BotMessageSquare className="w-4 h-4" strokeWidth={1.8} />
        Scholar Assistant
      </button>
    );
  }

  return (
    <div className="w-80 md:w-96 h-full bg-[#18181b] border-l border-white/10 flex flex-col z-30 select-none shadow-2xl">
      {/* Copilot Header */}
      <div className="h-11 bg-[#202024] border-b border-white/10 px-3.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 font-semibold text-white">
          <span className="p-1 rounded bg-sky-500/10 text-sky-400">
            <BotMessageSquare className="w-3.5 h-3.5" strokeWidth={1.8} />
          </span>
          <span>Scholar Assistant</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 font-mono">
            Direct-Authoring
          </span>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
          title="Minimize Copilot"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-auto p-3 space-y-3 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${
              m.sender === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`p-3 rounded-xl max-w-[92%] leading-relaxed select-text ${
                m.sender === "user"
                  ? "bg-purple-600 text-white rounded-br-none"
                  : "bg-[#252528] text-gray-200 border border-white/5 rounded-bl-none"
              }`}
            >
              <div className="whitespace-pre-wrap">{m.text}</div>

              {/* Citations Pills */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-white/10 flex flex-col gap-1.5">
                  <span className="text-[10px] text-gray-400 font-medium">Grounded References:</span>
                  <div className="flex flex-wrap gap-1">
                    {m.citations.map((c, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleCitationClick(c)}
                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-cyan-300 text-[10px] font-mono flex items-center gap-1 transition-colors text-left"
                      >
                        <BookOpen className="w-2.5 h-2.5" />
                        <span>{`\\cite{${c.citeKey}} (p. ${c.page})`}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Code Authoring Review Button */}
              {m.suggestedEdit && (
                <div className="mt-3 pt-2.5 border-t border-purple-500/30">
                  <button
                    onClick={() => setPendingPatch(m.suggestedEdit)}
                    className="w-full py-1.5 px-3 rounded bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/50 text-purple-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-purple-300" />
                    Review & Apply Code Edit to .tex
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-gray-400 text-xs bg-[#252528] p-2.5 rounded-xl border border-white/5 w-fit">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-400" />
            <span>Formulating grounded response...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Slash Commands Quick Toolbar */}
      <div className="px-3 py-1.5 bg-[#202024] border-t border-white/5 flex items-center gap-1.5 overflow-x-auto text-[10px]">
        <span className="text-gray-500 font-mono">Commands:</span>
        <button
          onClick={() => handleSend("/rewrite the selected section with citations")}
          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white whitespace-nowrap transition-colors"
        >
          /rewrite
        </button>
        <button
          onClick={() => handleSend("/expand the empirical findings")}
          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white whitespace-nowrap transition-colors"
        >
          /expand
        </button>
        <button
          onClick={() => handleSend("/cite relevant papers for this methodology")}
          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white whitespace-nowrap transition-colors"
        >
          /cite
        </button>
      </div>

      {/* Input Box */}
      <div className="p-3 bg-[#1c1c1f] border-t border-white/10">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2 bg-[#252528] border border-white/10 rounded-lg px-3 py-2 focus-within:border-purple-500 transition-colors"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI or write command..."
            className="flex-1 bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            className="text-purple-400 hover:text-purple-300 disabled:opacity-30 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
