"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { projectApi } from "@/services/projectApi";
import {
  BotMessageSquare,
  Send,
  ChevronRight,
  FileCode2,
  BookOpen,
  Loader2,
  FileText,
  Search,
  Upload,
  BookmarkPlus,
  Check,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  X,
  Slash,
} from "lucide-react";
import { searchAcademicLiterature } from "@/lib/apiAdapter";
import { CitationReference } from "@/types/project";
import { PandaMascot } from "@/components/common/PandaMascot";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
import { FormattedMarkdown } from "@/components/common/FormattedMarkdown";
import { SlashCommandMenu, useSlashCommandInput } from "@/components/common/SlashCommandMenu";
import { OVERLEAF_SLASH_COMMANDS, resolveSlashSubmission } from "@/utils/slashCommands";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  citations?: CitationReference[];
  suggestedEdit?: any;
  scrapedPapers?: any[];
}

interface OverleafCopilotProps {
  isOpen: boolean;
  onToggle: () => void;
  currentSelection?: { from: number; to: number; text: string };
  widthPx?: number;
}

const DEFAULT_WELCOME_MESSAGE: Message = {
  id: "init",
  sender: "ai",
  text: "ResearchSathi **Scholar Assistant**. Type `/` for commands (`/Summarize`, `/Scrape Papers`, `/Write Paper`, `/Upload Reference PDF`, `/rewrite`, `/expand`, `/cite`, `/generate-report`) and type your prompt right after."
};

export const OverleafCopilot: React.FC<OverleafCopilotProps> = ({
  isOpen,
  onToggle,
  currentSelection,
  widthPx,
}) => {
  const {
    projectId,
    source,
    references,
    loadReferences,
    mergeReferences,
    reorderReferences,
    deleteReference,
    pendingPatch,
    appliedPatches,
    setPendingPatch,
    mergeBib,
    selectReference
  } = useManuscriptStore();

  const [chatState, setChatState] = useState<{ pid: string; list: Message[] }>({
    pid: projectId,
    list: [DEFAULT_WELCOME_MESSAGE],
  });
  const messages: Message[] = useMemo(
    () => (chatState.pid === projectId ? chatState.list : [DEFAULT_WELCOME_MESSAGE]),
    [chatState.pid, chatState.list, projectId]
  );

  const setMessages = (updater: Message[] | ((prev: Message[]) => Message[])) => {
    setChatState((prev) => {
      const currentList =
        prev.pid === projectId
          ? prev.list
          : (() => {
              const cached = projectApi.getClientCopilotMessages(projectId);
              return cached.length > 0 ? cached : [DEFAULT_WELCOME_MESSAGE];
            })();
      const next = typeof updater === "function" ? updater(currentList) : updater;
      projectApi.saveClientCopilotMessages(projectId, next);
      return { pid: projectId, list: next };
    });
  };
  const [input, setInput] = useState<string>("");
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [showScrapePanel, setShowScrapePanel] = useState<boolean>(false);
  const [scrapeQuery, setScrapeQuery] = useState<string>("");
  const [scrapeSource, setScrapeSource] = useState<string>("all");
  const [isScraping, setIsScraping] = useState<boolean>(false);
  const [showRefPicker, setShowRefPicker] = useState<boolean>(false);
  const [selectedRefIds, setSelectedRefIds] = useState<string[]>([]);
  const [isUploadingPdf, setIsUploadingPdf] = useState<boolean>(false);
  const [savedCardKeys, setSavedCardKeys] = useState<Record<string, boolean>>({});
  const [savingCardKeys, setSavingCardKeys] = useState<Record<string, boolean>>({});
  const chatEndRef = useRef<HTMLDivElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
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
    commands: OVERLEAF_SLASH_COMMANDS,
    inputRef,
    onTriggerUploadPdf: () => pdfInputRef.current?.click(),
  });

  useEffect(() => {
    setSelectedRefIds((prev) => {
      if (references.length === 0) return [];
      const valid = prev.filter((id) => references.some((r) => r.id === id));
      return valid.length > 0 ? valid : references.map((r) => r.id);
    });
  }, [references]);

  useEffect(() => {
    let active = true;
    const localCached = projectApi.getClientCopilotMessages(projectId);
    setChatState({
      pid: projectId,
      list: localCached.length > 0 ? localCached : [DEFAULT_WELCOME_MESSAGE],
    });

    projectApi.getCopilotHistory(projectId).then((serverMsgs) => {
      if (!active || !Array.isArray(serverMsgs) || serverMsgs.length === 0) return;
      const normalizedServer: Message[] = serverMsgs.map((m: any, idx: number) => ({
        id: String(m.id || `srv-${idx}`),
        sender: m.sender === "user" ? "user" : "ai",
        text: String(m.text || ""),
        citations: Array.isArray(m.citations) ? m.citations : undefined,
        suggestedEdit: m.suggestedEdit,
        scrapedPapers: Array.isArray(m.scrapedPapers) ? m.scrapedPapers : undefined,
      }));
      const nonInitLocal = localCached.filter((m) => m.id !== "init");
      if (nonInitLocal.length === 0 || normalizedServer.length > nonInitLocal.length) {
        // Reconcile server turns while preserving rich client metadata if present
        const mergedList: Message[] = [
          DEFAULT_WELCOME_MESSAGE,
          ...normalizedServer.map((srv) => {
            const match = nonInitLocal.find(
              (loc) => loc.sender === srv.sender && loc.text.slice(0, 80) === srv.text.slice(0, 80)
            );
            return match
              ? {
                  ...srv,
                  suggestedEdit: srv.suggestedEdit || match.suggestedEdit,
                  scrapedPapers: srv.scrapedPapers || match.scrapedPapers,
                  citations: (srv.citations && srv.citations.length > 0) ? srv.citations : match.citations,
                }
              : srv;
          }),
        ];
        projectApi.saveClientCopilotMessages(projectId, mergedList);
        setChatState({ pid: projectId, list: mergedList });
      }
    });

    return () => {
      active = false;
    };
  }, [projectId]);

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

  const getOrderedSelectedIds = () =>
    references.filter((r) => selectedRefIds.includes(r.id)).map((r) => r.id);

  const getSelectedInlineRefs = () =>
    projectApi.getInlineReferenceDetails(
      projectId,
      references.filter((r) => selectedRefIds.length === 0 || selectedRefIds.includes(r.id))
    );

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
    try {
      const res = await projectApi.importScrapedReferences(projectId, papers, true);
      if (res.bib) mergeBib(res.bib);
      if (Array.isArray(res.references) && res.references.length > 0) {
        mergeReferences(res.references);
        setSelectedRefIds((prev) => Array.from(new Set([...prev, ...res.references.map((r) => r.id)])));
      }
      setSavedCardKeys((prev) => {
        const next = { ...prev };
        targetKeys.forEach((k) => {
          next[k] = true;
        });
        return next;
      });
      const keys = res.references.map((r) => `\\cite{${r.citeKey}}`).join(", ");
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-saved-${Date.now()}`,
          sender: "ai",
          text: `Saved ${res.count} paper(s) to Project References & \`refs.bib\`${keys ? ` (${keys})` : ""}.`,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-save-err-${Date.now()}`,
          sender: "ai",
          text: `Could not save reference: ${err?.message || "Unknown error"}`,
        },
      ]);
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

  const handleRunWebScrape = async (customQuery?: string) => {
    const q = (customQuery ?? scrapeQuery).trim();
    if (!q || isScraping) return;
    setIsScraping(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-scr-${Date.now()}`, sender: "user", text: `Scrape web papers (${scrapeSource}): ${q}` },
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
              ? `Found ${hits.length} paper(s) matching **${q}**. Save papers to index them into Project References & \`refs.bib\`.`
              : `No live papers matched **${q}**. Try broader academic terms or choose All Sources.`,
          scrapedPapers: hits,
        },
      ]);
      if (hits.length > 0) setShowScrapePanel(false);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `ai-scr-err-${Date.now()}`, sender: "ai", text: "Live paper search failed. Verify network and retry." },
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
      const res = await projectApi.uploadReferences(projectId, files, "auto");
      for (const job of res.jobs || []) {
        const jId = job.id || (job as any).jobId;
        if (jId) await projectApi.pollJob(jId).catch(() => {});
      }
      await loadReferences();
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-up-${Date.now()}`,
          sender: "ai",
          text: `Uploaded ${files.map((f) => f.name).join(", ")} to Project References. Ready for Summarize, \`/cite\`, \`/generate-report\`, and Write Paper.`,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `ai-up-err-${Date.now()}`, sender: "ai", text: `PDF upload failed: ${err?.message || "Invalid PDF"}` },
      ]);
    } finally {
      setIsUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  };

  const handleSend = async (customPrompt?: string) => {
    const rawText = (customPrompt ?? input).trim();
    if (!rawText || isTyping) return;

    const resolved = resolveSlashSubmission(rawText, OVERLEAF_SLASH_COMMANDS);
    if (resolved.kind === "upload_pdf") {
      if (!customPrompt) handleInputChange("");
      pdfInputRef.current?.click();
      return;
    }
    if (resolved.kind === "open_scrape") {
      if (!customPrompt) handleInputChange("");
      setShowScrapePanel(true);
      return;
    }
    if (resolved.kind === "scrape") {
      if (!customPrompt) handleInputChange("");
      await handleRunWebScrape(resolved.query);
      return;
    }

    const textToSend = resolved.promptText;
    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text: rawText
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) handleInputChange("");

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
    dispatchMascotState("thinking", "Copilot is analyzing your manuscript...", 10000);

    try {
      const orderedIds = getOrderedSelectedIds();
      const inlineRefs = getSelectedInlineRefs();
      let effectivePid = projectId;
      let resp = await projectApi.aiChat(
        effectivePid,
        textToSend,
        source,
        currentSelection,
        orderedIds.length > 0 ? orderedIds : undefined,
        inlineRefs.length > 0 ? inlineRefs : undefined
      );
      if (
        resp?.reply?.toLowerCase().includes("do not have access to this project workspace") &&
        effectivePid !== "manuscript"
      ) {
        try {
          sessionStorage.removeItem("rs_active_project_id");
        } catch {}
        effectivePid = "manuscript";
        useManuscriptStore.getState().setProjectId("manuscript");
        resp = await projectApi.aiChat(
          effectivePid,
          textToSend,
          source,
          currentSelection,
          orderedIds.length > 0 ? orderedIds : undefined,
          inlineRefs.length > 0 ? inlineRefs : undefined
        );
      }

      if (resp.bib) {
        mergeBib(resp.bib);
      }
      if (Array.isArray(resp.savedReferences) && resp.savedReferences.length > 0) {
        mergeReferences(resp.savedReferences);
      }

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: resp.reply,
        citations: resp.citations,
        suggestedEdit: resp.suggestedEdit,
        scrapedPapers: Array.isArray(resp.recommendations) && resp.recommendations.length > 0 ? resp.recommendations : undefined,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (resp.suggestedEdit) {
        setPendingPatch(resp.suggestedEdit);
      }

      if (resp.action?.type === "synthesize") {
        const job = await projectApi.synthesizeReview(
          effectivePid,
          resp.action.topic || undefined,
          resp.action.instructions || undefined,
          resp.action.referenceIds || (orderedIds.length > 0 ? orderedIds : undefined),
          resp.action.inlineReferences || (inlineRefs.length > 0 ? inlineRefs : undefined)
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
              text: finished.result?.review || "Literature review synthesized.",
              suggestedEdit: patch,
            },
          ]);
          dispatchMascotState("celebrating", "Literature review synthesized!", 3500);
        }
      } else if (resp.action?.type === "generate_report") {
        const job = await projectApi.generateReport(
          effectivePid,
          resp.action.topic || undefined,
          resp.action.instructions || undefined,
          resp.action.referenceIds || (orderedIds.length > 0 ? orderedIds : undefined),
          resp.action.inlineReferences || (inlineRefs.length > 0 ? inlineRefs : undefined)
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
          dispatchMascotState("celebrating", "Grounded manuscript draft ready!", 3800);
        }
      } else {
        dispatchMascotState("idle");
      }
    } catch (err: any) {
      dispatchMascotState("error", "Copilot hit a communication error.", 4500);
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
    <aside
      className={`ol-copilot ${!isOpen ? "collapsed" : ""}`}
      style={isOpen && widthPx ? { width: `${widthPx}px` } : undefined}
    >
      {/* Header */}
      <div className="ol-copilot-header">
        <span style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
          <PandaMascot size={24} interactive={false} state={isTyping ? "thinking" : "idle"} />
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <span style={{ fontWeight: 800, fontSize: "12px", lineHeight: 1.15 }}>ResearchSathi Copilot</span>
            <span style={{ fontSize: "10px", fontWeight: 500, color: "var(--ol-text-muted)", lineHeight: 1.15 }}>
              LaTeX &amp; Literature ({selectedRefIds.length}/{references.length} refs)
            </span>
          </span>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          {messages.length > 1 && (
            <button
              type="button"
              disabled={isTyping}
              onClick={async () => {
                await projectApi.clearCopilotHistory(projectId);
                setChatState({ pid: projectId, list: [DEFAULT_WELCOME_MESSAGE] });
              }}
              className="ol-icon-btn"
              style={{ width: "24px", height: "24px" }}
              title="Clear Copilot conversation"
              aria-label="Clear Copilot conversation"
            >
              <Trash2 size={12} />
            </button>
          )}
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
        </span>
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

            {/* Scraped Paper Cards */}
            {m.scrapedPapers && m.scrapedPapers.length > 0 && (
              <div className="ol-scrape-card-list">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
                  <span style={{ fontSize: "10px", fontWeight: 600, color: "var(--ol-text-muted)" }}>
                    Scraped Literature ({m.scrapedPapers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSaveScrapedPapers(m.scrapedPapers!, m.id)}
                    className="ol-scrape-save-btn"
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
                    <div key={cardKey} className="ol-scrape-card">
                      <div className="ol-scrape-card-title">{p?.title || "Untitled Paper"}</div>
                      <div className="ol-scrape-card-meta">
                        {authorLabel} ({p?.year || 2026}) - {p?.venue || p?.source || "Web"}
                      </div>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveScrapedPapers([p], m.id)}
                        className={`ol-scrape-save-btn ${isSaved ? "saved" : ""}`}
                      >
                        {isSaving ? <Loader2 size={11} className="spin" /> : isSaved ? <Check size={11} /> : <BookmarkPlus size={11} />}
                        <span>{isSaving ? "Saving..." : isSaved ? "Saved as Reference" : "Save as Reference"}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Apply Code to Editor button */}
            {m.suggestedEdit && (() => {
              const isPatchApplied = appliedPatches.includes(m.suggestedEdit);
              const isPatchStaged = !isPatchApplied && pendingPatch === m.suggestedEdit;
              return (
                <button
                  type="button"
                  disabled={isPatchApplied || isPatchStaged}
                  onClick={() => setPendingPatch(m.suggestedEdit)}
                  className={`ol-apply-edit-btn ${isPatchApplied ? "applied" : ""}`}
                >
                  {isPatchApplied ? <Check size={13} /> : <FileCode2 size={13} />}
                  <span>
                    {isPatchApplied
                      ? "Edit Applied to .tex"
                      : isPatchStaged
                      ? "Staged in Editor Banner"
                      : "Review & Apply Edit to .tex"}
                  </span>
                </button>
              );
            })()}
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

      {/* Collapsible Live Web Scrape Bar */}
      {showScrapePanel && (
        <div className="ol-copilot-scrape-panel">
          <div className="ol-copilot-scrape-row">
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
              aria-label="Scrape topic query"
              className="ol-copilot-mini-input"
            />
            <select
              value={scrapeSource}
              onChange={(e) => setScrapeSource(e.target.value)}
              aria-label="Scraper source"
              className="ol-copilot-mini-select"
            >
              <option value="all">All Sources</option>
              <option value="arxiv">arXiv</option>
              <option value="openalex">OpenAlex</option>
              <option value="crossref">Crossref</option>
              <option value="semantic_scholar">Semantic Scholar</option>
            </select>
            <button
              type="button"
              onClick={() => handleRunWebScrape()}
              disabled={!scrapeQuery.trim() || isScraping}
              className="ol-copilot-mini-btn"
            >
              {isScraping ? "Scraping..." : "Scrape"}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Reference Selector */}
      {showRefPicker && (
        <div className="ol-copilot-ref-picker">
          <div style={{ fontSize: "10.5px", fontWeight: 600, color: "var(--ol-text-secondary)" }}>
            Active References ({selectedRefIds.length}/{references.length})
          </div>
          {references.length === 0 ? (
            <div style={{ fontSize: "10.5px", color: "var(--ol-text-muted)" }}>
              No reference PDFs indexed yet. Upload a PDF or scrape papers above.
            </div>
          ) : (
            <div style={{ maxHeight: "140px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "3px" }}>
              {references.map((r, idx) => {
                const checked = selectedRefIds.includes(r.id);
                return (
                  <div key={r.id} className="ol-ref-picker-row">
                    <label
                      style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "10.5px", color: "var(--ol-text-primary)", cursor: "pointer", minWidth: 0, flex: 1 }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRefIds((prev) =>
                            prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                          )
                        }
                      />
                      <span style={{ fontSize: "9.5px", color: "var(--ol-text-muted)", flexShrink: 0 }}>
                        {idx + 1}.
                      </span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {r.title} ({r.citeKey})
                      </span>
                    </label>
                    <div className="ol-ref-row-actions">
                      <button
                        type="button"
                        className="ol-ref-row-btn"
                        disabled={idx === 0}
                        onClick={() => reorderReferences(idx, idx - 1)}
                        title="Move reference up"
                        aria-label={`Move reference up: ${r.title}`}
                      >
                        <ArrowUp size={10} />
                      </button>
                      <button
                        type="button"
                        className="ol-ref-row-btn"
                        disabled={idx === references.length - 1}
                        onClick={() => reorderReferences(idx, idx + 1)}
                        title="Move reference down"
                        aria-label={`Move reference down: ${r.title}`}
                      >
                        <ArrowDown size={10} />
                      </button>
                      <button
                        type="button"
                        className="ol-ref-row-btn danger"
                        onClick={() => {
                          setSelectedRefIds((prev) => prev.filter((id) => id !== r.id));
                          deleteReference(r.id);
                        }}
                        title="Remove reference"
                        aria-label={`Remove reference: ${r.title}`}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Docked Toolbar + Slash Popover + Input */}
      <div className="ol-copilot-dock">
        {isSlashMenuOpen && (
          <SlashCommandMenu
            commands={slashMatches}
            activeIndex={activeIndex}
            variant="overleaf"
            onSelect={handleSelectCommand}
            onHover={setActiveIndex}
          />
        )}

        {/* Quick Action Chips (Summarize, Scrape Papers, Write Paper) */}
        <div className="ol-quick-actions">
          <button
            type="button"
            onClick={() => handleSend("/Summarize")}
            className="ol-quick-chip"
          >
            <FileText size={11} />
            <span>Summarize</span>
          </button>
          <button
            type="button"
            onClick={() => setShowScrapePanel((prev) => !prev)}
            className={`ol-quick-chip ${showScrapePanel ? "active" : ""}`}
          >
            <Search size={11} />
            <span>Scrape Papers</span>
          </button>
          <button
            type="button"
            onClick={() => handleSend("/Write Paper")}
            className="ol-quick-chip"
          >
            <FileCode2 size={11} />
            <span>Write Paper</span>
          </button>
        </div>

        {/* Slash Commands (Scoped to Overleaf LaTeX IDE) */}
        <div className="ol-command-bar">
          {OVERLEAF_SLASH_COMMANDS.filter((c) => c.category === "Manuscript").map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              onClick={() => handleSelectCommand(cmd)}
              className="ol-cmd-chip"
              title={`${cmd.description} — type your prompt ahead`}
            >
              {cmd.command}
            </button>
          ))}
        </div>

        {/* Upload PDF + Reference Context + Slash Menu Trigger */}
        <div className="ol-copilot-tool-strip">
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf"
            multiple
            onChange={(e) => handlePdfUpload(e.target.files)}
            style={{ display: "none" }}
          />
          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            disabled={isUploadingPdf}
            className="ol-copilot-tool-btn"
            title="Upload Reference PDF"
            aria-label="Upload Reference PDF"
          >
            {isUploadingPdf ? <Loader2 size={11} className="spin" /> : <Upload size={11} />}
            <span>{isUploadingPdf ? "Uploading..." : "Upload PDF"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRefPicker((prev) => !prev)}
            className={`ol-copilot-tool-btn ${showRefPicker ? "active" : ""}`}
          >
            <BookOpen size={11} />
            <span>Refs ({references.length})</span>
            <ChevronDown size={10} />
          </button>
          <button
            type="button"
            onClick={handleToggleSlashTrigger}
            className={`ol-copilot-tool-btn ${isSlashMenuOpen ? "active" : ""}`}
            style={{ marginLeft: "auto" }}
            aria-label="Toggle slash commands"
            title="Type / for commands"
          >
            <Slash size={10} />
            <span>Commands</span>
          </button>
        </div>

        {/* Input */}
        <div className="ol-copilot-input-area">
          {activeCommand && (
            <div className="ol-copilot-active-cmd">
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <strong>{activeCommand.command}</strong> · {activeCommand.argHint}
              </span>
              <button
                type="button"
                onClick={() => handleInputChange("")}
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
              handleSend();
            }}
            className="ol-copilot-form"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Ask Copilot or type / for commands..."
              aria-label="Ask ResearchSathi Copilot"
              className="ol-copilot-input"
            />
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="ol-copilot-send"
              aria-label="Send message to Copilot"
            >
              <Send size={13} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
};
