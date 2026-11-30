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
  Upload,
  BookmarkPlus,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  Slash,
} from "lucide-react";
import { sectionsToLatex } from "@/utils/latexSync";
import { reorderItems } from "@/utils/referenceOrder";
import { PandaMascot } from "@/components/common/PandaMascot";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
import { FormattedMarkdown } from "@/components/common/FormattedMarkdown";
import { SlashCommandMenu, useSlashCommandInput } from "@/components/common/SlashCommandMenu";
import { DRAWER_SLASH_COMMANDS, resolveSlashSubmission } from "@/utils/slashCommands";
import { syncAuthHeadersAsync, logoutUser, getStoredUser } from "@/lib/auth";
import { searchAcademicLiterature, uploadDocumentPDF } from "@/lib/apiAdapter";
import { projectApi } from "@/services/projectApi";
import { ReferenceSummary } from "@/types/project";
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
    latexSource?: string;
    bib?: string;
  };
  scrapedPapers?: any[];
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
  const { addToReadingList, openReadingList, readingListPapers, currentWorkspaceId, toggleReadingList, reorderReadingList } = useWorkspace();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "ai",
      text: "Hello! I am your **ResearchSathi Copilot**. Type `/` to pick `/Summarize`, `/Scrape Papers`, `/Write Paper`, or `/Upload Reference PDF`, then add your prompt after it.",
      timestamp: "Just now",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScrapePanel, setShowScrapePanel] = useState(false);
  const [scrapeQuery, setScrapeQuery] = useState("");
  const [scrapeSource, setScrapeSource] = useState("all");
  const [isScraping, setIsScraping] = useState(false);
  const [projectRefs, setProjectRefs] = useState<ReferenceSummary[]>([]);
  const [selectedRefIds, setSelectedRefIds] = useState<string[]>([]);
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [savedCardKeys, setSavedCardKeys] = useState<Record<string, boolean>>({});
  const [savingCardKeys, setSavingCardKeys] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pdfUploadInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    isSlashMenuOpen,
    slashMatches,
    activeCommand,
    activeIndex,
    setActiveIndex,
    handleInputChange,
    handleInputKeyDown,
    handleSelectCommand,
    handleToggleSlashTrigger,
  } = useSlashCommandInput({
    input,
    setInput,
    commands: DRAWER_SLASH_COMMANDS,
    inputRef,
    onTriggerUploadPdf: () => pdfUploadInputRef.current?.click(),
  });

  const activeProjectId =
    currentWorkspaceId ||
    (typeof window !== "undefined" ? sessionStorage.getItem("rs_active_project_id") || "" : "") ||
    "manuscript";

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    projectApi
      .getReferences(activeProjectId)
      .then((refs) => {
        if (cancelled || !Array.isArray(refs)) return;
        setProjectRefs(refs);
        setSelectedRefIds((prev) =>
          prev.length === 0 ? refs.map((r) => r.id) : prev.filter((id) => refs.some((r) => r.id === id))
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeProjectId]);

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

  const toReadingListPaper = (raw: any, idx: number = 0): MockPaper => ({
    id: String(raw?.id || `scraped_${Date.now()}_${idx}`),
    title: String(raw?.title || "Scraped Paper"),
    authors: Array.isArray(raw?.authors)
      ? raw.authors.map((a: any) => (typeof a === "string" ? { name: a } : { name: a?.name || "Author" }))
      : [{ name: String(raw?.author || "Scholarly Author") }],
    year: Number(raw?.year || new Date().getFullYear()),
    venue: String(raw?.venue || raw?.source || "arXiv"),
    doi: String(raw?.doi || ""),
    citationCount: Number(raw?.citationCount ?? raw?.citations ?? 0),
    referenceCount: Number(raw?.referenceCount || 0),
    similarCount: Number(raw?.similarCount || 0),
    abstract: String(raw?.abstract || "Scraped reference paper."),
    keywords: [],
    pdfUrl: raw?.pdfUrl || raw?.pdf_url || undefined,
    paperUrl: raw?.paperUrl || raw?.paper_url || undefined,
    isOpenAccess: raw?.isOpenAccess ?? Boolean(raw?.pdfUrl || raw?.pdf_url),
  });

  const handleSaveScrapedPapers = async (papers: any[], cardPrefix: string) => {
    if (!papers || papers.length === 0) return;
    const targetKeys = papers.map((p, idx) => `${cardPrefix}-${p?.title || idx}`);
    setSavingCardKeys((prev) => {
      const next = { ...prev };
      targetKeys.forEach((k) => {
        next[k] = true;
      });
      return next;
    });
    papers.forEach((p, idx) => addToReadingList(toReadingListPaper(p, idx)));
    try {
      const imported = await projectApi.importScrapedReferences(activeProjectId, papers, true);
      if (Array.isArray(imported.references) && imported.references.length > 0) {
        setProjectRefs((prev) => {
          const merged = [...prev];
          for (const item of imported.references) {
            const existingIdx = merged.findIndex((r) => r.id === item.id);
            if (existingIdx >= 0) merged[existingIdx] = item;
            else merged.push(item);
          }
          return merged;
        });
        const newIds = imported.references.map((r) => r.id);
        setSelectedRefIds((prev) => Array.from(new Set([...prev, ...newIds])));
      }
      setSavedCardKeys((prev) => {
        const next = { ...prev };
        targetKeys.forEach((k) => {
          next[k] = true;
        });
        return next;
      });
      openReadingList();
    } finally {
      setSavingCardKeys((prev) => {
        const next = { ...prev };
        targetKeys.forEach((k) => {
          delete next[k];
        });
        return next;
      });
    }
  };

  const handleReorderProjectRef = async (fromIndex: number, toIndex: number) => {
    const next = reorderItems(projectRefs, fromIndex, toIndex);
    if (next === projectRefs) return;
    setProjectRefs(next);
    await projectApi.reorderReferences(
      activeProjectId,
      next.map((r) => r.id)
    ).catch(() => {});
  };

  const handleDeleteProjectRef = async (refId: string) => {
    setProjectRefs((prev) => prev.filter((r) => r.id !== refId));
    setSelectedRefIds((prev) => prev.filter((id) => id !== refId));
    await projectApi.deleteReference(activeProjectId, refId).catch(() => {});
  };

  const handleRunWebScrape = async (customQuery?: string) => {
    const q = (customQuery ?? scrapeQuery).trim();
    if (!q || isScraping) return;
    setIsScraping(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-scr-${Date.now()}`,
        sender: "user",
        text: `Scrape papers (${scrapeSource}) for: ${q}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    try {
      const hits = await searchAcademicLiterature({
        query: q,
        source: scrapeSource as any,
        limit: 6,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-scr-${Date.now()}`,
          sender: "ai",
          text:
            hits.length > 0
              ? `Found ${hits.length} paper(s) matching **${q}**. Save any paper as a workspace reference to ground Q&A and paper drafting.`
              : `No live papers matched **${q}**. Try broader academic keywords or switch source to All Sources.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          scrapedPapers: hits,
        },
      ]);
      if (hits.length > 0) setShowScrapePanel(false);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-scr-err-${Date.now()}`,
          sender: "ai",
          text: "Live paper search encountered a network issue. Verify connectivity and retry.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsScraping(false);
    }
  };

  const handlePdfUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isUploadingPdf) return;
    const files = Array.from(fileList).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (files.length === 0) return;
    setIsUploadingPdf(true);
    try {
      const uploadedNames: string[] = [];
      for (const file of files) {
        const res = await uploadDocumentPDF(file);
        uploadedNames.push(file.name);
        addToReadingList({
          id: res.documentId || `pdf-${Date.now()}`,
          title: file.name.replace(/\.pdf$/i, ""),
          authors: [{ name: "Uploaded Reference PDF" }],
          year: new Date().getFullYear(),
          venue: "Uploaded PDF",
          doi: "",
          citationCount: 0,
          referenceCount: 0,
          similarCount: 0,
          abstract: `User-uploaded reference PDF (${file.name}).`,
          keywords: [],
          isOpenAccess: true,
        });
      }
      const projRes = await projectApi.uploadReferences(activeProjectId, files, "auto");
      const freshRefs = await projectApi.getReferences(activeProjectId).catch(() => projRes.references);
      if (Array.isArray(freshRefs)) {
        setProjectRefs(freshRefs);
        setSelectedRefIds((prev) => Array.from(new Set([...prev, ...projRes.references.map((r) => r.id)])));
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-up-${Date.now()}`,
          sender: "ai",
          text: `Uploaded and indexed **${uploadedNames.join(", ")}** into your reference library. Use Summarize or Write Paper to cite uploaded content directly.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-up-err-${Date.now()}`,
          sender: "ai",
          text: `Reference PDF upload failed: ${err?.message || "Invalid PDF file."}`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsUploadingPdf(false);
      if (pdfUploadInputRef.current) pdfUploadInputRef.current.value = "";
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawQ = (textToSend || input).trim();
    if (!rawQ || isLoading) return;

    const resolved = resolveSlashSubmission(rawQ, DRAWER_SLASH_COMMANDS);
    if (resolved.kind === "upload_pdf") {
      if (!textToSend) handleInputChange("");
      pdfUploadInputRef.current?.click();
      return;
    }
    if (resolved.kind === "open_scrape") {
      if (!textToSend) handleInputChange("");
      if (!scrapeQuery && activePaper?.title) setScrapeQuery(activePaper.title.slice(0, 60));
      setShowScrapePanel(true);
      return;
    }
    if (resolved.kind === "scrape") {
      if (!textToSend) handleInputChange("");
      await handleRunWebScrape(resolved.query);
      return;
    }

    const q = resolved.promptText;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: rawQ,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) handleInputChange("");
    setIsLoading(true);
    dispatchMascotState("thinking", "Formulating your scholarly answer...", 10000);

    try {
      // Attempt backend call to FastAPI /api/chat/query
      const authHeaders = await syncAuthHeadersAsync();
      const activeUser = getStoredUser();
      const effectiveSessionId =
        sessionId === "default-session" && activeUser?.id
          ? `default-${activeUser.id.replace(/[^a-zA-Z0-9_-]/g, "")}`
          : sessionId;
      const orderedSelectedIds = projectRefs
        .filter((r) => selectedRefIds.includes(r.id))
        .map((r) => r.id);
      const inlineReferences = (readingListPapers || []).map((p) => ({
        id: p.id,
        title: p.title,
        authors: Array.isArray(p.authors) ? p.authors.map((a: any) => a?.name || a).filter(Boolean) : [],
        year: p.year,
        doi: p.doi,
        abstract: p.abstract,
        venue: p.venue,
        pdfUrl: p.pdfUrl,
        paperUrl: p.paperUrl,
      }));
      const buildChatPayload = () =>
        JSON.stringify({
          query: q,
          documentId: activePaper?.id || "all",
          sessionId: effectiveSessionId,
          projectId: activeProjectId,
          referenceIds: orderedSelectedIds.length > 0 ? orderedSelectedIds : undefined,
          inlineReferences: inlineReferences.length > 0 ? inlineReferences : undefined,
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
        });

      const chatBody = buildChatPayload();
      let res = await fetch("/api/chat/query", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        credentials: "include",
        body: chatBody,
      });

      if (res.status === 401) {
        const refreshedHeaders = await syncAuthHeadersAsync(true);
        if (Object.keys(refreshedHeaders).length > 0) {
          res = await fetch("/api/chat/query", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...refreshedHeaders },
            credentials: "include",
            body: chatBody,
          });
        }
      }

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
          scrapedPapers:
            Array.isArray(data.recommendations) && data.recommendations.length > 0
              ? data.recommendations
              : undefined,
        };
        setMessages((prev) => [...prev, aiMsg]);
        if (data.draftManuscript || data.action === "add_to_reading_list_batch" || data.action === "add_to_reading_list") {
          dispatchMascotState("celebrating", "Ready to inspect!", 3200);
        } else {
          dispatchMascotState("idle");
        }
      } else {
        const errPayload = await res.json().catch(() => ({} as Record<string, any>));
        const errDetail = String(errPayload?.detail || errPayload?.error || "").trim();
        if (res.status === 503 || !errDetail) {
          throw new Error(errDetail || "FastAPI backend offline");
        }
        dispatchMascotState("error", "AI request returned an error.", 4500);
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-err-${Date.now()}`,
            sender: "ai",
            text: `AI Assistant error (${res.status}): ${errDetail}`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch {
      dispatchMascotState("error", "AI backend offline or key unavailable.", 4500);
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: "Cannot reach the AI backend on port 8000 (or `GEMINI_API_KEY` is missing). Run `npm run dev` to launch both frontend and FastAPI backend together.",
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
      } h-full bg-[#EEE4D1] border-l-[3px] border-[#141413] flex flex-col z-30 shadow-[-4px_0_0_#141413]`}
      aria-label="ResearchSathi Chatbot Drawer"
    >
      {/* 1. Drawer Header */}
      <div className="h-14 px-4 border-b-[3px] border-[#141413] flex items-center justify-between bg-[#EEE4D1] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <PandaMascot size={30} withHole={false} interactive={true} state={isLoading ? "thinking" : "idle"} />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[#141413] leading-tight truncate uppercase tracking-wide">
              ResearchSathi Copilot
            </h3>
            <p className="text-[10.5px] font-medium text-[#47453F] truncate">
              Scholar Assistant · Type / for commands
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="nb-icon-btn w-7 h-7"
          title="Close Copilot"
          aria-label="Close Copilot"
        >
          <X size={15} />
        </button>
      </div>

      {/* 2. Active Paper Context Pill */}
      {activePaper && (
        <div className="px-3 py-2 bg-[#FFFFFF] border-b-2 border-[#141413] flex items-center gap-2 text-[11px] text-[#141413] shrink-0">
          <FileText size={13} className="text-[#C4452D] shrink-0" />
          <span className="truncate font-bold">Focus: {activePaper.title}</span>
        </div>
      )}

      {/* 3. Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-[#D9C9A5]">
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
              className={`max-w-[88%] px-3.5 py-2.5 text-xs leading-relaxed border-2 border-[#141413] ${
                m.sender === "user"
                  ? "bg-[#C4452D] text-[#FFFFFF] shadow-[3px_3px_0_#141413]"
                  : "bg-[#FFFFFF] text-[#141413] shadow-[3px_3px_0_#141413]"
              }`}
            >
              <FormattedMarkdown text={m.text} />

              {/* Inline Citations & NLI Entailment Badges */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-gray-200/70 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-gray-600">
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

              {/* Scraped Web Paper Cards */}
              {m.scrapedPapers && m.scrapedPapers.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-gray-200/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-gray-600">
                      Scraped Literature ({m.scrapedPapers.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSaveScrapedPapers(m.scrapedPapers!, m.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100 text-[10px] font-semibold transition-colors"
                    >
                      <BookmarkPlus size={11} />
                      <span>Save All</span>
                    </button>
                  </div>
                  {m.scrapedPapers.slice(0, 6).map((p: any, idx: number) => {
                    const cardKey = `${m.id}-${p?.title || idx}`;
                    const isSaved = Boolean(savedCardKeys[cardKey]);
                    const isSaving = Boolean(savingCardKeys[cardKey]);
                    const authorLabel = Array.isArray(p?.authors)
                      ? p.authors.slice(0, 2).map((a: any) => (typeof a === "string" ? a : a?.name)).filter(Boolean).join(", ")
                      : p?.author || "Author";
                    return (
                      <div key={cardKey} className="p-2 rounded-lg bg-white border border-gray-200 space-y-1">
                        <div className="text-[11px] font-semibold text-gray-800 leading-snug">
                          {p?.title || "Untitled Paper"}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {authorLabel} ({p?.year || 2026}) - {p?.venue || p?.source || "Web"}
                        </div>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveScrapedPapers([p], m.id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                            isSaved
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-gray-50 text-gray-700 border-gray-200 hover:border-teal-400 hover:text-teal-700"
                          }`}
                        >
                          {isSaving ? <Loader2 size={10} className="animate-spin" /> : isSaved ? <Check size={10} /> : <BookmarkPlus size={10} />}
                          <span>{isSaving ? "Saving..." : isSaved ? "Saved to Refs" : "Save as Reference"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Open Synthesized Research Paper in Overleaf IDE */}
              {m.draftManuscript && (
                <button
                  type="button"
                  onClick={async () => {
                    const pid = activeProjectId || "manuscript";
                    const backendLatex = m.draftManuscript!.latexSource || "";
                    const latex = backendLatex.includes("\\documentclass")
                      ? backendLatex
                      : sectionsToLatex(
                          m.draftManuscript!.title,
                          m.draftManuscript!.abstract,
                          (m.draftManuscript!.sections || []).map((s) => ({
                            title: s.title,
                            content: s.content,
                          }))
                        );
                    const bib = m.draftManuscript!.bib || "";
                    await projectApi.saveManuscript(pid, latex, bib).catch(() => {});
                    try {
                      sessionStorage.setItem("rs_active_project_id", pid);
                      localStorage.setItem(
                        `rs_manuscript_${pid}`,
                        JSON.stringify({
                          projectId: pid,
                          source: latex,
                          bib,
                          version: 1,
                          updatedAt: new Date().toISOString(),
                        })
                      );
                    } catch {}
                    router.push("/split-academic-workspace");
                  }}
                  className="nb-btn nb-btn-primary mt-2.5 px-2.5 py-1.5 text-[11px]"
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

      {/* Collapsible Live Web Scrape Bar */}
      {showScrapePanel && (
        <div className="px-3 py-2 border-t border-gray-200 bg-stone-50 space-y-1.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={scrapeQuery}
              onChange={(e) => setScrapeQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleRunWebScrape();
                }
              }}
              placeholder="Topic to scrape (arXiv, OpenAlex, Crossref)..."
              aria-label="Web scrape topic"
              className="flex-1 min-w-0 px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-[11px] text-gray-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
            <select
              value={scrapeSource}
              onChange={(e) => setScrapeSource(e.target.value)}
              aria-label="Web scraper source"
              className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-[11px] text-gray-700"
            >
              <option value="all">All</option>
              <option value="arxiv">arXiv</option>
              <option value="openalex">OpenAlex</option>
              <option value="crossref">Crossref</option>
              <option value="semantic_scholar">S2</option>
            </select>
            <button
              type="button"
              onClick={() => handleRunWebScrape()}
              disabled={!scrapeQuery.trim() || isScraping}
              className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-[11px] font-semibold shrink-0"
            >
              {isScraping ? "..." : "Scrape"}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Active References Picker */}
      {showRefPicker && (
        <div className="px-3 py-2 border-t border-gray-200 bg-stone-50 max-h-36 overflow-y-auto space-y-1 shrink-0">
          <div className="text-[11px] font-medium text-gray-600">
            Project & Uploaded References ({selectedRefIds.length}/{projectRefs.length + readingListPapers.length})
          </div>
          {projectRefs.length === 0 && readingListPapers.length === 0 ? (
            <div className="text-[11px] text-gray-500">Upload PDFs or save scraped papers to ground drafting.</div>
          ) : (
            <div className="space-y-1">
              {projectRefs.map((ref, idx) => {
                const checked = selectedRefIds.includes(ref.id);
                return (
                  <div key={ref.id} className="flex items-center justify-between gap-1.5 py-0.5 px-1 rounded hover:bg-gray-100/80 transition-colors">
                    <label className="flex items-center gap-1.5 text-[11px] text-gray-700 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRefIds((prev) =>
                            prev.includes(ref.id) ? prev.filter((id) => id !== ref.id) : [...prev, ref.id]
                          )
                        }
                      />
                      <span className="text-[10px] text-gray-400 shrink-0 tabular-nums">{idx + 1}.</span>
                      <span className="truncate">{ref.title} ({ref.citeKey})</span>
                    </label>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorderProjectRef(idx, idx - 1)}
                        className="p-0.5 rounded text-gray-400 hover:text-gray-700 disabled:opacity-30 transition-colors"
                        title="Move reference up"
                        aria-label={`Move reference up: ${ref.title}`}
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === projectRefs.length - 1}
                        onClick={() => handleReorderProjectRef(idx, idx + 1)}
                        className="p-0.5 rounded text-gray-400 hover:text-gray-700 disabled:opacity-30 transition-colors"
                        title="Move reference down"
                        aria-label={`Move reference down: ${ref.title}`}
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProjectRef(ref.id)}
                        className="p-0.5 rounded text-gray-400 hover:text-red-600 transition-colors"
                        title="Remove reference"
                        aria-label={`Remove reference: ${ref.title}`}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {readingListPapers.map((p, idx) => (
                <div key={`rl-${p.id}`} className="flex items-center justify-between gap-1.5 py-0.5 px-1 rounded hover:bg-gray-100/80 transition-colors text-[11px] text-teal-800">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <BookOpen size={11} className="shrink-0" />
                    <span className="text-[10px] text-teal-600 shrink-0 tabular-nums">{idx + 1}.</span>
                    <span className="truncate">{p.title} ({p.year})</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => reorderReadingList(idx, idx - 1)}
                      className="p-0.5 rounded text-teal-600/70 hover:text-teal-900 disabled:opacity-30 transition-colors"
                      title="Move reference up"
                      aria-label={`Move reference up: ${p.title}`}
                    >
                      <ArrowUp size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === readingListPapers.length - 1}
                      onClick={() => reorderReadingList(idx, idx + 1)}
                      className="p-0.5 rounded text-teal-600/70 hover:text-teal-900 disabled:opacity-30 transition-colors"
                      title="Move reference down"
                      aria-label={`Move reference down: ${p.title}`}
                    >
                      <ArrowDown size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReadingList(p.id)}
                      className="p-0.5 rounded text-teal-600/70 hover:text-red-600 transition-colors"
                      title="Remove reference"
                      aria-label={`Remove reference: ${p.title}`}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Unified Composer Dock + Slash Popover */}
      <div className="relative border-t border-gray-200/80 bg-stone-50/60 shrink-0">
        {isSlashMenuOpen && (
          <SlashCommandMenu
            commands={slashMatches}
            activeIndex={activeIndex}
            variant="drawer"
            onSelect={handleSelectCommand}
            onHover={setActiveIndex}
          />
        )}

        {/* Quick Action Strip */}
        <div className="px-3 pt-2 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => handleSendMessage("/Summarize")}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-medium text-gray-700 hover:border-teal-500 hover:text-teal-700 hover:bg-teal-50/50 whitespace-nowrap shadow-2xs transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          >
            <FileText size={11} />
            <span>Summarize</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!scrapeQuery && activePaper?.title) setScrapeQuery(activePaper.title.slice(0, 60));
              setShowScrapePanel((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap shadow-2xs transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
              showScrapePanel
                ? "bg-teal-50 border-teal-500 text-teal-800"
                : "bg-white border-gray-200 text-gray-700 hover:border-teal-500 hover:text-teal-700 hover:bg-teal-50/50"
            }`}
          >
            <Search size={11} />
            <span>Scrape Papers</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleSendMessage(
                activePaper?.title ? `/Write Paper ${activePaper.title.slice(0, 60)}` : "/Write Paper"
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-medium text-gray-700 hover:border-teal-500 hover:text-teal-700 hover:bg-teal-50/50 whitespace-nowrap shadow-2xs transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          >
            <FileCode2 size={11} />
            <span>Write Paper</span>
          </button>
        </div>

        {/* Reference Upload, Picker & Commands Trigger */}
        <div className="px-3 py-1 flex items-center gap-1.5 flex-wrap">
          <input
            ref={pdfUploadInputRef}
            type="file"
            accept=".pdf"
            multiple
            onChange={(e) => handlePdfUpload(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => pdfUploadInputRef.current?.click()}
            disabled={isUploadingPdf}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-[10.5px] font-medium text-gray-700 hover:border-teal-500 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0"
            title="Upload Reference PDF"
            aria-label="Upload Reference PDF"
          >
            {isUploadingPdf ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
            <span>{isUploadingPdf ? "Uploading..." : "Upload PDF"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRefPicker((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              showRefPicker
                ? "bg-teal-50 border-teal-400 text-teal-800"
                : "bg-white border-gray-200 text-gray-700 hover:border-teal-500 hover:text-teal-700"
            }`}
          >
            <BookOpen size={11} />
            <span>Refs ({projectRefs.length + readingListPapers.length})</span>
            <ChevronDown size={10} />
          </button>
          <button
            type="button"
            onClick={handleToggleSlashTrigger}
            className={`ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              isSlashMenuOpen
                ? "bg-teal-50 border-teal-400 text-teal-800"
                : "bg-white border-gray-200 text-gray-600 hover:border-teal-500 hover:text-teal-700"
            }`}
            aria-label="Toggle slash commands"
            title="Type / for commands"
          >
            <Slash size={10} />
            <span>Commands</span>
          </button>
        </div>

        {/* 5. Input Dock */}
        <div className="px-3 pb-3 pt-1">
          {activeCommand && (
            <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-teal-50/90 border border-teal-200/80 flex items-center justify-between gap-2 text-[10.5px] text-teal-900">
              <span className="truncate">
                <span className="font-mono font-semibold">{activeCommand.command}</span> · {activeCommand.argHint}
              </span>
              <button
                type="button"
                onClick={() => handleInputChange("")}
                className="text-teal-700 hover:text-teal-950 p-0.5 rounded"
                aria-label="Clear active command"
                title="Clear command"
              >
                <X size={11} />
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5 shadow-2xs focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/15 transition-colors"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              aria-label="Ask ResearchSathi Copilot"
              placeholder={
                activePaper
                  ? `Ask about "${activePaper.title.slice(0, 20)}..." or type /`
                  : "Ask Copilot or type / for commands..."
              }
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-xs text-gray-800 placeholder-gray-500 py-0.5"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="w-7 h-7 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50"
              title="Send query"
              aria-label="Send query"
            >
              <Send size={13} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
};
