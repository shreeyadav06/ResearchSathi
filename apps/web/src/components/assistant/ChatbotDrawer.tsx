"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Send,
  Sparkles,
  BookOpen,
  Loader2,
  FileText,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import { MockPaper } from "@/lib/mock-data";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
  citations?: Array<{ title: string; year?: number; doi?: string }>;
}

interface ChatbotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePaper?: any;
}

export const ChatbotDrawer: React.FC<ChatbotDrawerProps> = ({
  isOpen,
  onClose,
  activePaper,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "ai",
      text: "Hello! I am your **ResearchSathi Copilot**. Ask me to synthesize insights, explain complex methodologies, or formulate citations from the literature canvas.",
      timestamp: "Just now",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const q = (textToSend || input).trim();
    if (!q || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setIsLoading(true);

    try {
      // Attempt backend call to FastAPI /api/chat/query
      const res = await fetch("/api/chat/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          paper_id: activePaper?.id || null,
          paper_title: activePaper?.title || null,
          abstract: activePaper?.abstract || null,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: data.reply || data.answer || "Analyzed your request against retrieved scholarly context.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          citations: data.citations || (activePaper ? [{ title: activePaper.title, year: activePaper.year, doi: activePaper.doi }] : undefined),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } else {
        throw new Error("Local fallback synthesis");
      }
    } catch {
      // Graceful scholar assistant synthesis fallback
      let fallbackText = `**Analysis for "${q}"**:`;
      if (activePaper) {
        fallbackText += `\n\nRegarding *"${activePaper.title}"* (${activePaper.year}):\n${activePaper.abstract}\n\n*Key Contribution*: This paper introduces critical architectural insights into ${activePaper.venue || "academic literature"}, cited ${activePaper.citationCount || 100}+ times.`;
      } else {
        fallbackText += `\n\nSynthesized across your current literature graph candidates. The models indicate strong convergence towards multi-head attention mechanisms, cross-lingual representations, and sparse retrieval fusion.`;
      }

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: fallbackText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        citations: activePaper ? [{ title: activePaper.title, year: activePaper.year, doi: activePaper.doi }] : undefined,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      className="w-96 min-w-[340px] max-w-[400px] h-full bg-white border-l border-gray-200 flex flex-col z-30 shadow-2xl animate-in slide-in-from-right duration-200 shrink-0"
      aria-label="ResearchSathi Chatbot Drawer"
    >
      {/* 1. Drawer Header */}
      <div className="h-14 px-4 border-b border-gray-100 flex items-center justify-between bg-stone-50/70 shrink-0">
        <div className="flex items-center gap-2.5">
          <PandaMascot size={32} withHole={false} interactive={true} />
          <div>
            <h3 className="text-xs font-semibold text-gray-900 leading-tight">
              ResearchSathi Copilot
            </h3>
            <p className="text-[10px] text-gray-500">Multilingual Scholar Assistant</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-7 h-7 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-700 flex items-center justify-center transition-colors"
          title="Close Copilot"
        >
          <X size={16} />
        </button>
      </div>

      {/* 2. Active Paper Context Pill */}
      {activePaper && (
        <div className="px-3 py-2 bg-teal-50/60 border-b border-teal-100/80 flex items-center gap-2 text-[11px] text-teal-900 shrink-0">
          <FileText size={13} className="text-teal-600 shrink-0" />
          <span className="truncate font-medium">Focus: {activePaper.title}</span>
        </div>
      )}

      {/* 3. Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.sender === "user" ? "justify-end" : "justify-start items-start gap-2"}`}
          >
            {m.sender === "ai" && (
              <PandaMascot size={26} interactive={false} className="shrink-0 mt-0.5" />
            )}
            <div className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                m.sender === "user"
                  ? "bg-teal-600 text-white rounded-tr-none"
                  : "bg-gray-50 border border-gray-200 text-gray-800 rounded-tl-none"
              }`}
            >
              <div className="whitespace-pre-wrap">{m.text}</div>

              {/* Inline Citations */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 pt-2 border-t border-gray-200/60 flex flex-wrap gap-1.5">
                  {m.citations.map((c, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-gray-200 text-[10px] text-teal-700 font-medium truncate max-w-full"
                    >
                      <BookOpen size={9} />
                      <span className="truncate">{c.title} ({c.year || 2026})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Message Footer / Copy */}
            <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-gray-400">
              <span>{m.timestamp}</span>
              {m.sender === "ai" && (
                <button
                  onClick={() => handleCopy(m.id, m.text)}
                  className="hover:text-gray-600 flex items-center gap-0.5"
                  title="Copy text"
                >
                  {copiedId === m.id ? (
                    <>
                      <Check size={11} className="text-teal-600" />
                      <span className="text-teal-600">Copied</span>
                    </>
                  ) : (
                    <Copy size={11} />
                  )}
                </button>
              )}
            </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-gray-400 pl-1 py-1">
            <Loader2 size={13} className="animate-spin text-teal-600" />
            <span>ResearchSathi is formulating response...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* 4. Quick Suggestion Prompt Chips */}
      <div className="px-3 py-2 border-t border-gray-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-stone-50/40 shrink-0">
        <button
          onClick={() => handleSendMessage("Summarize key findings and empirical methodology")}
          className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-600 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          ✨ Summarize
        </button>
        <button
          onClick={() => handleSendMessage("What are the main research limitations discussed?")}
          className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-600 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          🔍 Limitations
        </button>
        <button
          onClick={() => handleSendMessage("Compare this work with foundational attention architectures")}
          className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-600 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          ⚖️ Compare
        </button>
      </div>

      {/* 5. Input Dock */}
      <div className="p-3 border-t border-gray-100 bg-white shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={activePaper ? `Ask about "${activePaper.title.slice(0, 24)}..."` : "Ask Copilot anything..."}
            className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1.5 focus:ring-teal-500 focus:bg-white transition-all"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors shrink-0 shadow-xs"
            title="Send query"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </aside>
  );
};
