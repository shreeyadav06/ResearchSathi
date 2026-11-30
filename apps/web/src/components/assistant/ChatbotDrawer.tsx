"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Send,
  BookOpen,
  Loader2,
  FileText,
  Copy,
  Check,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
  Search,
  Scale,
  FileCode2,
} from "lucide-react";
import { sectionsToLatex } from "@/utils/latexSync";
import { PandaMascot } from "@/components/common/PandaMascot";
import { FormattedMarkdown } from "@/components/common/FormattedMarkdown";
import { syncAuthHeadersAsync, logoutUser, getStoredUser } from "@/lib/auth";
import { MockPaper } from "@/lib/mock-data";
import { useWorkspace } from "@/context/WorkspaceContext";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
  citations?: Array<{
    title: string;
    year?: number;
    doi?: string;
    page?: number;
    nli_status?: "ENTAILED" | "NEUTRAL" | "CONTRADICTED";
    nli_confidence?: number;
    source_line_id?: string;
    bbox?: number[];
  }>;
  verificationSummary?: {
    total: number;
    entailed: number;
    neutral: number;
    contradicted: number;
  };
  draftManuscript?: {
    title: string;
    abstract: string;
    sections: Array<{ title: string; content: string }>;
  };
}

interface ChatbotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePaper?: any;
  sessionId?: string;
  widthPx?: number;
}

export const ChatbotDrawer: React.FC<ChatbotDrawerProps> = ({
  isOpen,
  onClose,
  activePaper,
  sessionId = "default-session",
  widthPx,
}) => {
  const router = useRouter();
  const { addToReadingList, openReadingList } = useWorkspace();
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

  useEffect(() => {
    const activeUser = getStoredUser();
    const effectiveSid =
      sessionId === "default-session" && activeUser?.id
        ? `default-${activeUser.id.replace(/[^a-zA-Z0-9_-]/g, "")}`
        : sessionId;
    if (!effectiveSid) return;
    let active = true;
    syncAuthHeadersAsync()
      .then((headers) =>
        fetch(`/api/chat/sessions/${encodeURIComponent(effectiveSid)}`, {
          headers,
          credentials: "include",
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data?.messages || !Array.isArray(json.data.messages) || json.data.messages.length === 0) {
          return;
        }
        setMessages(
          json.data.messages.map((m: any) => ({
            id: String(m.id),
            sender: m.sender === "user" ? "user" : "ai",
            text: String(m.text || ""),
            timestamp: String(m.timestamp || ""),
            citations: m.citations || [],
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sessionId]);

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
      const authHeaders = await syncAuthHeadersAsync();
      const activeUser = getStoredUser();
      const effectiveSessionId =
        sessionId === "default-session" && activeUser?.id
          ? `default-${activeUser.id.replace(/[^a-zA-Z0-9_-]/g, "")}`
          : sessionId;
      const res = await fetch("/api/chat/query", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        credentials: "include",
        body: JSON.stringify({
          query: q,
          documentId: activePaper?.id || "all",
          sessionId: effectiveSessionId,
          mode: "qa",
          documentContext: activePaper
            ? {
                id: activePaper.id,
                title: activePaper.title,
                author: Array.isArray(activePaper.authors)
                  ? activePaper.authors.map((a: any) => a?.name || a).filter(Boolean).join(", ")
                  : activePaper.author || "",
                year: activePaper.year,
                doi: activePaper.doi,
                abstract: activePaper.abstract,
                pdfUrl: activePaper.pdfUrl,
                paperUrl: activePaper.paperUrl,
                affiliation: activePaper.venue,
                sections: activePaper.sections || undefined,
              }
            : undefined,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        const errPayload = await res.json().catch(() => ({} as Record<string, any>));
        const errDetail = String(errPayload?.detail || "").toLowerCase();
        const isQuotaOrAuthExpiry =
          res.status === 401 ||
          errDetail.includes("limit reached") ||
          errDetail.includes("expired") ||
          errDetail.includes("authentication");

        if (isQuotaOrAuthExpiry) {
          logoutUser();
          setMessages((prev) => [
            ...prev,
            {
              id: `auth-${Date.now()}`,
              sender: "ai",
              text: errPayload?.detail || "Your session has expired or guest daily limit (1 hr/day) was reached. Please sign in on /login to continue.",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `perm-${Date.now()}`,
              sender: "ai",
              text: errPayload?.detail || "You do not have permission to access that chat session.",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
        }
        return;
      }

      if (res.ok) {
        const resJson = await res.json();
        const data = resJson.data || resJson;

        // Handle batch download (multiple papers)
        if (data.action === "add_to_reading_list_batch" && Array.isArray(data.downloadedPapers) && data.downloadedPapers.length > 0) {
          data.downloadedPapers.forEach((dp: any) => {
            if (!dp?.id) return;
            addToReadingList({
              id: String(dp.id),
              title: String(dp.title || "Downloaded Paper"),
              authors: Array.isArray(dp.authors) ? dp.authors : [{ name: String(dp.authors || "Scholarly Author") }],
              year: Number(dp.year || 2026),
              venue: String(dp.venue || "arXiv"),
              doi: dp.doi ? String(dp.doi) : undefined,
              citationCount: Number(dp.citationCount || 0),
              referenceCount: Number(dp.referenceCount || 0),
              similarCount: Number(dp.similarCount || 0),
              abstract: String(dp.abstract || ""),
              pdfUrl: dp.pdfUrl ? String(dp.pdfUrl) : undefined,
              paperUrl: dp.paperUrl ? String(dp.paperUrl) : undefined,
              isOpenAccess: dp.isOpenAccess ?? true,
            });
          });
          openReadingList();
        }
        // Handle single download
        else if (data.action === "add_to_reading_list" && data.downloadedPaper?.id) {
          const dp = data.downloadedPaper;
          addToReadingList({
            id: String(dp.id),
            title: String(dp.title || "Downloaded Paper"),
            authors: Array.isArray(dp.authors) ? dp.authors : [{ name: String(dp.authors || "Scholarly Author") }],
            year: Number(dp.year || 2026),
            venue: String(dp.venue || "arXiv"),
            doi: dp.doi ? String(dp.doi) : undefined,
            citationCount: Number(dp.citationCount || 0),
            referenceCount: Number(dp.referenceCount || 0),
            similarCount: Number(dp.similarCount || 0),
            abstract: String(dp.abstract || ""),
            pdfUrl: dp.pdfUrl ? String(dp.pdfUrl) : undefined,
            paperUrl: dp.paperUrl ? String(dp.paperUrl) : undefined,
            isOpenAccess: dp.isOpenAccess ?? true,
          });
          openReadingList();
        }
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: data.text || data.reply || data.answer || "Analyzed your request against retrieved scholarly context.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          citations: (data.citations || []).map((c: any) => ({
            title: c.paperTitle || c.title || (activePaper ? activePaper.title : "Scholarly Evidence"),
            year: c.year || activePaper?.year || 2026,
            doi: c.doi || activePaper?.doi,
            page: c.page || 1,
            nli_status: c.nli_status,
            nli_confidence: c.nli_confidence,
            source_line_id: c.source_line_id,
            bbox: c.bbox,
          })),
          verificationSummary: data.verificationSummary,
          draftManuscript: data.draftManuscript,
        };
        setMessages((prev) => [...prev, aiMsg]);
      } else {
        throw new Error("Local fallback synthesis");
      }
    } catch {
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: "No Gemini API key detected or the AI backend is offline. Set `GEMINI_API_KEY` in `.env` (or `backend/.env`) and ensure the backend server is running to activate the Gemini AI Assistant.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      style={widthPx ? { width: `${widthPx}px` } : undefined}
      className={`${
        widthPx ? "shrink-0" : "w-[310px] 2xl:w-[365px] min-w-[290px] max-w-[384px] shrink-0"
      } h-full bg-white border-l border-gray-200 flex flex-col z-30 shadow-2xl`}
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
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg hover:bg-gray-200 text-gray-500 hover:text-gray-700 flex items-center justify-center transition-colors"
          title="Close Copilot"
          aria-label="Close Copilot"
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
              <FormattedMarkdown text={m.text} />

              {/* Inline Citations & NLI Entailment Badges */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-gray-200/70 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-gray-500 uppercase tracking-wider">
                    <ShieldCheck size={11} className="text-teal-600" />
                    <span>Attributed Citations ({m.citations.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {m.citations.map((c, i) => (
                      <div
                        key={i}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white border border-gray-200 shadow-xs text-[10px] max-w-full"
                      >
                        <BookOpen size={10} className="text-gray-500 shrink-0" />
                        <span className="font-medium text-gray-700 truncate max-w-[140px]">{c.title}</span>
                        {c.page && <span className="text-gray-400">p.{c.page}</span>}
                        {c.source_line_id && (
                          <span className="font-mono text-[9px] px-1 py-0.2 bg-gray-100 text-gray-600 rounded">
                            {c.source_line_id}
                          </span>
                        )}
                        {c.nli_status && (
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded font-semibold text-[9px] ${
                              c.nli_status === "ENTAILED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : c.nli_status === "CONTRADICTED"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {c.nli_status === "ENTAILED" && <Check size={9} />}
                            {c.nli_status === "CONTRADICTED" && <AlertCircle size={9} />}
                            {c.nli_status === "NEUTRAL" && <HelpCircle size={9} />}
                            <span>{c.nli_status}</span>
                            {c.nli_confidence && (
                              <span>{Math.round(c.nli_confidence * 100)}%</span>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Open Synthesized Research Paper in Overleaf IDE */}
              {m.draftManuscript && (
                <button
                  type="button"
                  onClick={() => {
                    const pid = sessionStorage.getItem("rs_active_project_id") || "manuscript";
                    const latex = sectionsToLatex(
                      m.draftManuscript!.title,
                      m.draftManuscript!.abstract,
                      (m.draftManuscript!.sections || []).map((s) => ({
                        title: s.title,
                        content: s.content,
                      }))
                    );
                    try {
                      localStorage.setItem(
                        `rs_manuscript_${pid}`,
                        JSON.stringify({
                          projectId: pid,
                          source: latex,
                          bib: "",
                          version: 1,
                          updatedAt: new Date().toISOString(),
                        })
                      );
                    } catch {}
                    router.push("/split-academic-workspace");
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold transition-colors"
                >
                  <FileCode2 size={12} />
                  <span>Load Paper in Overleaf IDE</span>
                </button>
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
          type="button"
          onClick={() => handleSendMessage("Summarize key findings and empirical methodology of this paper")}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-700 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          <FileText size={11} />
          <span>Summarize</span>
        </button>
        <button
          type="button"
          onClick={() => handleSendMessage(`Scrape 5 papers from arxiv since 2023 on ${activePaper?.title?.slice(0, 60) || "multilingual retrieval"}`)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-700 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          <Search size={11} />
          <span>Scrape Papers</span>
        </button>
        <button
          type="button"
          onClick={() => handleSendMessage(`Write a research paper on ${activePaper?.title?.slice(0, 60) || "our indexed reference literature"}`)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] text-gray-700 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shadow-2xs transition-colors shrink-0"
        >
          <FileCode2 size={11} />
          <span>Write Paper</span>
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
            aria-label="Ask ResearchSathi Copilot"
            placeholder={activePaper ? `Ask about "${activePaper.title.slice(0, 24)}..."` : "Ask Copilot anything..."}
            className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-1.5 focus:ring-teal-500 focus:bg-white transition-all"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors shrink-0 shadow-xs"
            title="Send query"
            aria-label="Send query"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </aside>
  );
};
