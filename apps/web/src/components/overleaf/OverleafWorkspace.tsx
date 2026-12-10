"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { PandaMascot } from "@/components/common/PandaMascot";
import "./overleaf.css";

import { OverleafFileTree } from "./OverleafFileTree";
import { OverleafEditor } from "./OverleafEditor";
import { OverleafPreview } from "./OverleafPreview";
import { OverleafCopilot } from "./OverleafCopilot";
import { NlpPipelinePanel } from "./NlpPipelinePanel";
import { IconRail } from "@/components/layout/IconRail";
import { ResizeHandle } from "@/components/layout/ResizeHandle";
import { SettingsModal } from "@/components/panels/SettingsModal";
import { CommandPalette } from "@/components/common/CommandPalette";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { useSettingsStore } from "@/store/settingsStore";
import { projectApi } from "@/services/projectApi";
import type { ReferenceDetail } from "@/types/project";
import {
  getStoredUser,
  getGuestUsageStatus,
  loginAsGuest,
  logoutUser,
  syncAuthHeadersAsync,
  User,
} from "@/lib/auth";
import {
  Play,
  Layers,
  BotMessageSquare,
  Download,
  FolderOpen,
  Columns,
  Maximize2,
  FileText,
  Loader2,
  Check,
  AlertTriangle,
  Settings,
  X,
  Copy,
  FileCode2,
  Minimize2,
  HelpCircle,
} from "lucide-react";
import { FormattedMarkdown } from "@/components/common/FormattedMarkdown";
import {
  getWorkspaceStorageKeys,
  loadLocalWorkspaces,
} from "@/lib/firestoreWorkspaces";
import { getCurrentFirebaseUid } from "@/lib/firebase";

export const OverleafWorkspace: React.FC = () => {
  const {
    projectId,
    setProjectId,
    saveStatus,
    saveError,
    compileStatus,
    isDirty,
    pdfUrl,
    selectedReferenceId,
    selectReference,
    saveManuscript,
    mergeBib,
    loadManuscript,
    loadReferences,
    compileManuscript,
    autoCompile,
    setAutoCompile,
    setPendingPatch,
    applyPendingPatch,
    setActiveJob
  } = useManuscriptStore();

  interface ToastMessage {
    id: string;
    type: "info" | "success" | "error" | "warning";
    text: string;
  }
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const addToast = useCallback((type: "info" | "success" | "error" | "warning", text: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(timer);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
    toastTimersRef.current.add(timer);
  }, []);

  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [minCitations, setMinCitations] = useState<number>(0);
  const [openAccessOnly, setOpenAccessOnly] = useState<boolean>(false);

  // Auto-bootstrap authenticated or 1h daily guest session on Overleaf workspace
  useEffect(() => {
    let active = true;
    const bootstrapAuth = async () => {
      const existing = getStoredUser();
      if (existing) {
        if (active) setUser(existing);
        await syncAuthHeadersAsync(!existing.apiToken);
        if (active) {
          const refreshed = getStoredUser();
          if (refreshed) setUser(refreshed);
        }
        return;
      }

      const status = getGuestUsageStatus();
      if (!status.allowed) {
        router.push("/signup?reason=guest_expired");
        return;
      }

      try {
        const guest = await loginAsGuest();
        if (active) setUser(guest);
        await syncAuthHeadersAsync(!guest.apiToken);
        if (active) {
          const synced = getStoredUser();
          if (synced) setUser(synced);
        }
      } catch {
        router.push("/signup?reason=guest_expired");
      }
    };

    bootstrapAuth();

    const timer = setInterval(() => {
      const stored = getStoredUser();
      if (!stored && !getGuestUsageStatus().allowed) {
        router.push("/signup?reason=guest_expired");
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [router]);

  const [readingListCount, setReadingListCount] = useState<number>(0);
  const [workspaceDisplayTitle, setWorkspaceDisplayTitle] = useState<string>("");
  const bootstrappedKeyRef = useRef<string>("");

  // Extract project ID from URL if available & load once auth session is ready
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const uid = getCurrentFirebaseUid() || user.id;
    const match = window.location.pathname.match(/\/workspace\/([^/]+)/);
    const localList = loadLocalWorkspaces(uid);
    let pid = match && match[1] ? match[1] : "";
    if (!pid) {
      const storedPid = sessionStorage.getItem("rs_active_project_id") || "";
      if (storedPid && (localList.length === 0 || localList.some((w) => w.id === storedPid))) {
        pid = storedPid;
      } else if (storedPid) {
        try {
          sessionStorage.removeItem("rs_active_project_id");
        } catch {}
      }
    }
    if (!pid && localList.length > 0) {
      pid = localList[0].id;
    }
    const resolvedPid = pid || "manuscript";
    const bootKey = `${uid}:${resolvedPid}`;
    if (bootstrappedKeyRef.current === bootKey && useManuscriptStore.getState().source) {
      return;
    }
    bootstrappedKeyRef.current = bootKey;

    const matchedWs = localList.find((w) => w.id === resolvedPid);
    setWorkspaceDisplayTitle(matchedWs?.title || resolvedPid);

    try {
      const keys = getWorkspaceStorageKeys(resolvedPid, uid);
      const stored = localStorage.getItem(keys.readingListKey);
      if (stored) {
        const ids = JSON.parse(stored);
        if (Array.isArray(ids)) setReadingListCount(ids.length);
      } else {
        setReadingListCount(0);
      }
    } catch {}

    const loadWorkspace = async () => {
      if (!user.apiToken) {
        await syncAuthHeadersAsync(false);
      }
      if (cancelled) return;
      const alreadySame = useManuscriptStore.getState().projectId === resolvedPid;
      setProjectId(resolvedPid);
      if (alreadySame) {
        await Promise.all([loadManuscript(resolvedPid), loadReferences()]);
      }
    };
    loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.apiToken, setProjectId, loadManuscript, loadReferences]);

  // Auto-reset to 50/50 equal halves whenever a reference is selected or parsed
  useEffect(() => {
    if (selectedReferenceId) {
      setSplitRatio(50);
      setViewMode("split");
      dispatchMascotState("reading", "Reviewing your selected reference PDF.", 4500);
    }
  }, [selectedReferenceId]);

  useEffect(() => {
    const onEditorToast = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: "info" | "success" | "error" | "warning"; text?: string }>).detail;
      if (detail?.text) {
        addToast(detail.type || "success", detail.text);
      }
    };
    window.addEventListener("rs:editor-toast", onEditorToast);
    return () => window.removeEventListener("rs:editor-toast", onEditorToast);
  }, [addToast]);

  const [activeFile, setActiveFile] = useState<"main.tex" | "refs.bib">("main.tex");
  const [isFileTreeCollapsed, setIsFileTreeCollapsed] = useState<boolean>(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(true);
  const [copilotWidth, setCopilotWidth] = useState<number>(340);
  const [copilotWidthHydrated, setCopilotWidthHydrated] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const focusPrevRef = useRef<{ tree: boolean; copilot: boolean } | null>(null);
  const { settings: userSettings, hydrateFromBackend: hydrateSettings } = useSettingsStore();
  const [showNlpModal, setShowNlpModal] = useState<boolean>(false);
  const [nlpModalDetail, setNlpModalDetail] = useState<ReferenceDetail | null>(null);
  const [nlpModalLoading, setNlpModalLoading] = useState<boolean>(false);
  const nlpLoadSeqRef = useRef<number>(0);
  const modalTriggerRef = useRef<HTMLElement | null>(null);
  const [viewMode, setViewMode] = useState<"split" | "editor-only" | "preview-only">("split");
  const [splitRatio, setSplitRatio] = useState<number>(50); // 50% left, 50% right

  useEffect(() => {
    try {
      const saved = localStorage.getItem("rs_ol_copilot_width");
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed)) {
          setCopilotWidth(Math.max(280, Math.min(640, parsed)));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setCopilotWidthHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!copilotWidthHydrated) return;
    try {
      localStorage.setItem("rs_ol_copilot_width", String(copilotWidth));
    } catch {
      // ignore storage errors
    }
  }, [copilotWidth, copilotWidthHydrated]);

  const handleRecompile = useCallback(async () => {
    selectReference(null);
    setViewMode((prev) => (prev === "editor-only" ? "split" : prev));
    dispatchMascotState("loading", "Compiling manuscript PDF...", 8000);
    await compileManuscript();
    const state = useManuscriptStore.getState();
    if (state.compileStatus === "error") {
      const msg = state.diagnostics?.[0]?.message || "Compile finished with LaTeX errors";
      dispatchMascotState("error", "Check the LaTeX log for compiler diagnostics.", 5000);
      addToast("warning", msg);
    } else if (state.compileStatus === "ready") {
      dispatchMascotState("celebrating", "Manuscript compiled cleanly!", 3200);
      addToast("success", "Manuscript compiled");
    }
  }, [selectReference, compileManuscript, addToast]);

  const handleDownloadManuscript = useCallback(async () => {
    if (!pdfUrl) {
      addToast("info", "Compile manuscript first to download PDF");
      return;
    }
    const filename = `manuscript_${projectId || "draft"}.pdf`;
    try {
      if (pdfUrl.startsWith("blob:") || pdfUrl.startsWith("data:")) {
        const link = document.createElement("a");
        link.href = pdfUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        dispatchMascotState("celebrating", "PDF manuscript exported!", 3200);
        return;
      }
      const sep = pdfUrl.includes("?") ? "&" : "?";
      const downloadUrl = `${pdfUrl}${sep}download=1`;
      const headers = pdfUrl.startsWith("/api/") ? await syncAuthHeadersAsync() : {};
      const res = await fetch(downloadUrl, { headers, credentials: "include" });
      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
      dispatchMascotState("celebrating", "PDF manuscript exported!", 3200);
    } catch (err: any) {
      dispatchMascotState("error", "Could not download the compiled PDF.", 4500);
      addToast("error", err?.message || "Compiled PDF download unavailable");
    }
  }, [pdfUrl, projectId, addToast]);

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportStage, setReportStage] = useState<string>("");
  const [synthesisModal, setSynthesisModal] = useState<{
    review: string;
    latexSection: string;
    bib: string;
    citations: string[];
    warnings: string[];
    referenceCount: number;
    mode: string;
  } | null>(null);

  const restoreModalFocus = useCallback(() => {
    const trigger = modalTriggerRef.current;
    modalTriggerRef.current = null;
    if (trigger && typeof trigger.focus === "function") {
      requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  const closeSynthesisModal = useCallback(() => {
    setSynthesisModal(null);
    restoreModalFocus();
  }, [restoreModalFocus]);

  useEffect(() => {
    void hydrateSettings();
  }, [hydrateSettings]);

  useEffect(() => {
    setAutoCompile(userSettings.autoCompile);
    setMinCitations(userSettings.minCitations);
    setOpenAccessOnly(userSettings.openAccessOnly);
  }, [userSettings.autoCompile, userSettings.minCitations, userSettings.openAccessOnly, setAutoCompile]);

  const toggleFocusMode = useCallback(() => {
    setIsFocusMode((prev) => {
      if (!prev) {
        focusPrevRef.current = {
          tree: isFileTreeCollapsed,
          copilot: isCopilotOpen,
        };
        setIsFileTreeCollapsed(true);
        setIsCopilotOpen(false);
        return true;
      }
      const saved = focusPrevRef.current;
      if (saved) {
        setIsFileTreeCollapsed(saved.tree);
        setIsCopilotOpen(saved.copilot);
      } else {
        setIsFileTreeCollapsed(false);
        setIsCopilotOpen(true);
      }
      focusPrevRef.current = null;
      return false;
    });
  }, [isFileTreeCollapsed, isCopilotOpen]);

  useEffect(() => {
    const onFocusToggle = () => toggleFocusMode();
    const onOpenShortcuts = () => setShowShortcutsModal(true);
    window.addEventListener("rs:toggle-focus-mode", onFocusToggle);
    window.addEventListener("rs:open-shortcuts", onOpenShortcuts);
    return () => {
      window.removeEventListener("rs:toggle-focus-mode", onFocusToggle);
      window.removeEventListener("rs:open-shortcuts", onOpenShortcuts);
    };
  }, [toggleFocusMode]);

  const closeNlpModal = useCallback(() => {
    nlpLoadSeqRef.current += 1;
    setShowNlpModal(false);
    setNlpModalLoading(false);
    restoreModalFocus();
  }, [restoreModalFocus]);

  // Global Keyboard Shortcuts (Ctrl+S / Cmd+S, Ctrl+Enter / Cmd+Enter, Ctrl+Shift+F, Escape for modals)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (synthesisModal) {
          e.preventDefault();
          closeSynthesisModal();
          return;
        }
        if (showNlpModal) {
          e.preventDefault();
          closeNlpModal();
          return;
        }
        if (showShortcutsModal) {
          e.preventDefault();
          setShowShortcutsModal(false);
          return;
        }
      }
      const target = e.target as HTMLElement | null;
      const inEditor = Boolean(target?.closest?.(".cm-editor"));
      const isFormInput =
        !inEditor &&
        Boolean(
          target &&
            (target.tagName === "INPUT" ||
              target.tagName === "TEXTAREA" ||
              target.tagName === "SELECT" ||
              target.isContentEditable)
        );
      if (isFormInput || synthesisModal || showNlpModal || showSettingsModal || showShortcutsModal) {
        return;
      }
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      if (isCmdOrCtrl && e.shiftKey && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        toggleFocusMode();
        return;
      }
      if (!isCmdOrCtrl && !e.altKey && e.key === "?" && !inEditor) {
        e.preventDefault();
        setShowShortcutsModal(true);
        return;
      }
      if (isCmdOrCtrl && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        saveManuscript().then(() => handleRecompile());
        addToast("info", "Saving & compiling manuscript...");
      } else if (isCmdOrCtrl && e.key === "Enter") {
        e.preventDefault();
        void handleRecompile();
        addToast("info", "Compiling manuscript preview...");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [saveManuscript, handleRecompile, addToast, synthesisModal, showNlpModal, showSettingsModal, showShortcutsModal, closeSynthesisModal, closeNlpModal, toggleFocusMode]);
  const [currentSelection, setCurrentSelection] = useState<{ from: number; to: number; text: string }>({
    from: 0,
    to: 0,
    text: ""
  });

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const totalWidth = rect.width;
      if (totalWidth <= 0) return;

      const newRatio = (relativeX / totalWidth) * 100;
      const clamped = Math.max(Math.min(newRatio, 80), 20);
      setSplitRatio(clamped);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [isDragging]);

  // Synthesize Literature Review from uploaded reference PDFs using Gemini + SemanticRetriever
  const handleSynthesizeReview = async () => {
    setIsGeneratingReport(true);
    setReportStage("Gathering reference PDFs...");
    dispatchMascotState("thinking", "Synthesizing literature review from your references...", 12000);
    try {
      const currentRefs = useManuscriptStore.getState().references || [];
      const job = await projectApi.synthesizeReview(
        projectId,
        undefined,
        undefined,
        undefined,
        currentRefs.length > 0 ? currentRefs : undefined
      );
      const jobId = job.id || (job as any).jobId;
      setActiveJob({ ...job, id: jobId });
      const finished = await projectApi.pollJob(jobId, (j) => {
        setReportStage(j.stage || "Synthesizing literature review...");
        setActiveJob(j);
      });

      if (finished.result && (finished.result.review || finished.result.source)) {
        setSynthesisModal({
          review: finished.result.review || finished.result.source || "",
          latexSection: finished.result.source || "",
          bib: finished.result.bib || "",
          citations: finished.result.citations || [],
          warnings: finished.result.warnings || [],
          referenceCount: finished.result.referenceCount ?? currentRefs.length,
          mode: finished.result.mode || "generative",
        });
        dispatchMascotState("celebrating", "Literature review synthesized!", 3800);
        addToast("success", "Literature Review synthesized. Review the summary or insert the section into main.tex.");
      } else {
        dispatchMascotState("error", "Upload reference PDFs before synthesizing a review.", 4500);
        addToast("warning", "Synthesis completed but returned no literature review text. Upload reference PDFs first.");
      }
    } catch (err: any) {
      dispatchMascotState("error", "Literature synthesis hit an issue.", 4500);
      addToast("error", `Literature review synthesis failed: ${err?.message || "Unknown error"}`);
    } finally {
      setIsGeneratingReport(false);
      setReportStage("");
    }
  };

  return (
    <div className="w-screen h-screen flex overflow-hidden bg-transparent" data-theme="neo-brutalism">
      {/* 0. Sleek Vertical Quick Access Rail (56px) */}
      <IconRail
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenWorkspaces={() => router.push("/projects")}
        readingListCount={readingListCount}
        onSelectReadingList={() => router.push("/app?view=reading-list")}
      />

      {/* Main Overleaf Root Container */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
      {/* Top Overleaf Master Toolbar */}
      <header className="ol-toolbar">
        {/* Left: Navigation & Project Meta */}
        <div className="ol-toolbar-left">
          <button
            type="button"
            onClick={() => setIsFileTreeCollapsed((v) => !v)}
            className={`ol-icon-btn ${!isFileTreeCollapsed ? "active" : ""}`}
            title="Toggle File Explorer"
            aria-label="Toggle File Explorer"
          >
            <FolderOpen size={15} />
          </button>

          <div className="ol-project-title-wrapper">
          <PandaMascot size={30} withHole={false} className="mr-1" alt="" />
            <span className="ol-project-title">{workspaceDisplayTitle || projectId}</span>
            <span className={`ol-save-badge ${saveStatus}`}>
              {saveStatus === "saving" && <Loader2 size={11} className="spin" />}
              {saveStatus === "saved" && !isDirty && <Check size={11} />}
              {saveStatus === "conflict" && <AlertTriangle size={11} />}
              {saveStatus === "saved" && !isDirty
                ? "Saved"
                : saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "conflict"
                ? saveError || "Conflict"
                : "Unsaved"}
            </span>
          </div>
        </div>

        {/* Center: Recompile & Grounded Report Synthesis */}
        <div className="ol-toolbar-center">
          <button
            type="button"
            onClick={() => void handleRecompile()}
            disabled={compileStatus === "compiling"}
            className="ol-recompile-btn"
            title="Recompile LaTeX with Tectonic (Ctrl+S)"
          >
            {compileStatus === "compiling" ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Play size={13} fill="currentColor" />
            )}
            <span>Recompile</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !autoCompile;
              setAutoCompile(next);
              addToast("info", next ? "Real-time auto-compile enabled (1.5s)" : "Auto-compile paused");
            }}
            className={`ol-autocompile-pill ${autoCompile ? "active" : ""}`}
            title="Toggle live background compilation on keystroke"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 8px",
              borderRadius: "6px",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
              border: autoCompile ? "1px solid #10b981" : "1px solid #4b5563",
              background: autoCompile ? "rgba(16, 185, 129, 0.12)" : "rgba(31, 41, 55, 0.6)",
              color: autoCompile ? "#10b981" : "#9ca3af",
              transition: "all 0.15s ease",
            }}
          >
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: autoCompile ? "#10b981" : "#6b7280" }} />
            <span>Auto: {autoCompile ? "ON" : "OFF"}</span>
          </button>

          <button
            onClick={handleSynthesizeReview}
            disabled={isGeneratingReport}
            className="ol-report-btn"
            title="Synthesize a grounded Literature Review section from your uploaded reference PDFs"
          >
            {isGeneratingReport ? (
              <>
                <Loader2 size={14} className="spin" />
                <span>{reportStage || "Synthesizing..."}</span>
              </>
            ) : (
              <>
                <Layers size={14} strokeWidth={1.8} />
                <span>Synthesize Literature Review</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Theme Switcher, Layout Modes & Copilot Toggle */}
        <div className="ol-toolbar-right">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "editor-only" ? "split" : "editor-only")}
            className={`ol-icon-btn ${viewMode === "editor-only" ? "active" : ""}`}
            title="Editor Only"
            aria-label="Editor Only View"
          >
            <FileText size={15} />
          </button>

          <button
            type="button"
            onClick={() => setViewMode("split")}
            className={`ol-icon-btn ${viewMode === "split" ? "active" : ""}`}
            title="Split Editor & Preview"
            aria-label="Split Editor and Preview View"
          >
            <Columns size={15} />
          </button>

          <button
            type="button"
            onClick={() => setViewMode(viewMode === "preview-only" ? "split" : "preview-only")}
            className={`ol-icon-btn ${viewMode === "preview-only" ? "active" : ""}`}
            title="Preview Only"
            aria-label="Preview Only View"
          >
            <Maximize2 size={15} />
          </button>

          <div style={{ width: "1px", height: "18px", background: "var(--ol-border)", margin: "0 2px" }} />

          {pdfUrl && (
            <button
              type="button"
              onClick={() => void handleDownloadManuscript()}
              className="ol-icon-btn"
              title="Download Compiled PDF"
              aria-label="Download Compiled PDF"
            >
              <Download size={15} />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              modalTriggerRef.current = e.currentTarget;
              const reqSeq = ++nlpLoadSeqRef.current;
              setShowNlpModal(true);
              if (selectedReferenceId) {
                setNlpModalLoading(true);
                projectApi
                  .getReferenceDetail(projectId, selectedReferenceId)
                  .then((d) => {
                    if (nlpLoadSeqRef.current === reqSeq) setNlpModalDetail(d);
                  })
                  .catch(() => {
                    if (nlpLoadSeqRef.current === reqSeq) setNlpModalDetail(null);
                  })
                  .finally(() => {
                    if (nlpLoadSeqRef.current === reqSeq) setNlpModalLoading(false);
                  });
              } else {
                setNlpModalLoading(false);
                setNlpModalDetail(null);
              }
            }}
            className="ol-icon-btn"
            style={{ width: "auto", padding: "0 8px", gap: "4px", fontSize: "11px", fontWeight: 800 }}
            title="Inspect Multilingual NLP Pipeline"
            aria-label="Open NLP Pipeline Modal"
          >
            <Layers size={14} strokeWidth={1.8} />
            <span>NLP Pipeline</span>
          </button>

          <button
            type="button"
            onClick={toggleFocusMode}
            className={`ol-icon-btn ${isFocusMode ? "active" : ""}`}
            title="Toggle Zen Focus Mode (Ctrl+Shift+F)"
            aria-label="Toggle Focus Mode"
            aria-pressed={isFocusMode}
          >
            <Minimize2 size={15} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setIsCopilotOpen((v) => !v)}
            className={`ol-icon-btn ${isCopilotOpen ? "active" : ""}`}
            title="Toggle Scholar Assistant"
            aria-label="Toggle Scholar Assistant"
          >
            <BotMessageSquare size={15} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="ol-icon-btn"
            title="Keyboard Shortcuts (?)"
            aria-label="Keyboard Shortcuts"
          >
            <HelpCircle size={15} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="ol-icon-btn"
            title="Account & Editor Settings"
            aria-label="Account Settings"
          >
            <Settings size={15} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {/* Main Overleaf Workspace Body */}
      <div className="ol-body" data-lenis-prevent>
        {/* 1. Left Project File Explorer */}
        <OverleafFileTree
          isCollapsed={isFileTreeCollapsed}
          onToggleCollapse={() => setIsFileTreeCollapsed((v) => !v)}
          activeFile={activeFile}
          onSelectFile={setActiveFile}
          onJumpToSection={(sectionTitle) => {
            setActiveFile("main.tex");
            setViewMode((prev) => (prev === "preview-only" ? "split" : prev));
            window.dispatchEvent(new CustomEvent("rs:jump-to-section", { detail: { sectionTitle } }));
          }}
        />

        {/* Dedicated Center Split Workspace */}
        <div className="ol-split-workspace" ref={splitContainerRef} data-lenis-prevent>
        {/* 2. Center Code Editor */}
        {viewMode !== "preview-only" && (
          <div
            className="ol-editor-container"
            style={{
              flex: viewMode === "editor-only" ? "1 1 100%" : `${splitRatio} 1 0%`,
              width: viewMode === "editor-only" ? "100%" : undefined,
              minWidth: 0,
              height: "100%",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              position: "relative"
            }}
          >
            {/* Version Conflict Banner (409) */}
            {saveStatus === "conflict" && (
              <div className="ol-conflict-banner">
                <AlertTriangle size={15} color="#f87171" />
                <span>
                  <strong>Version Conflict (409):</strong> Manuscript modified by another session.
                </span>
                <div style={{ marginLeft: "auto", display: "flex", gap: "6px" }}>
                  <button
                    onClick={() => loadManuscript(projectId)}
                    className="ol-conflict-btn reload"
                  >
                    Reload Latest
                  </button>
                  <button
                    type="button"
                    onClick={() => saveManuscript(true)}
                    className="ol-conflict-btn overwrite"
                  >
                    Overwrite
                  </button>
                </div>
              </div>
            )}

            <OverleafEditor
              activeFile={activeFile}
              onSelectionChange={setCurrentSelection}
              onSelectFile={setActiveFile}
            />
          </div>
        )}

        {/* 3. Drag Resizer Gutter */}
        {viewMode === "split" && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor and preview panes"
            tabIndex={0}
            onMouseDown={handleMouseDown}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSplitRatio((r) => Math.max(20, r - 4));
              if (e.key === "ArrowRight") setSplitRatio((r) => Math.min(80, r + 4));
            }}
            className={`ol-resizer ${isDragging ? "dragging" : ""}`}
            title="Drag to resize editor and preview"
          />
        )}

        {/* 4. Right Live PDF Preview / Reference Reader */}
        {viewMode !== "editor-only" && (
          <div
            style={{
              flex: viewMode === "preview-only" ? "1 1 100%" : `${100 - splitRatio} 1 0%`,
              width: viewMode === "preview-only" ? "100%" : undefined,
              minWidth: 0,
              height: "100%",
              overflow: "hidden"
            }}
          >
            <OverleafPreview />
          </div>
        )}
        </div>

        {/* 5. Resizable Docked Scholar Assistant */}
        {isCopilotOpen && (
          <ResizeHandle
            handleId="chat"
            label="Resize ResearchSathi Copilot panel"
            onResize={(deltaX) =>
              setCopilotWidth((w) => Math.max(280, Math.min(640, w - deltaX)))
            }
            onReset={() => setCopilotWidth(340)}
          />
        )}
        <OverleafCopilot
          isOpen={isCopilotOpen}
          onToggle={() => setIsCopilotOpen((v) => !v)}
          currentSelection={currentSelection}
          widthPx={copilotWidth}
        />
      </div>

      {/* Floating Status Toast Notifications */}
      {toasts.length > 0 && (
        <div className="ol-toast-container" role="status" aria-live="polite" aria-atomic="false">
          {toasts.map((t) => (
            <div key={t.id} className={`ol-toast ${t.type}`}>
              {t.type === "success" && <Check size={14} color="#34d399" />}
              {t.type === "error" && <AlertTriangle size={14} color="#f87171" />}
              {t.type === "info" && <Check size={14} color="#38bdf8" />}
              {t.type === "warning" && <AlertTriangle size={14} color="#fbbf24" />}
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Literature Review Synthesis Preview Modal */}
      {synthesisModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="synthesis-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSynthesisModal();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "780px",
              maxHeight: "84vh",
              display: "flex",
              flexDirection: "column",
              border: "1px solid #e2e8f0",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22)",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
              <div>
                <h2 id="synthesis-modal-title" style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                  Synthesized Literature Review ({synthesisModal.referenceCount} Reference{synthesisModal.referenceCount === 1 ? "" : "s"})
                </h2>
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#475569" }}>
                  Mode: {synthesisModal.mode === "generative" ? "Gemini + Hybrid RAG" : "Extractive Fallback"} | Citations: {synthesisModal.citations.join(", ") || "None"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Literature Review Modal"
                onClick={closeSynthesisModal}
                style={{ background: "transparent", border: "none", color: "#475569", cursor: "pointer", padding: "4px" }}
              >
                <X size={18} />
              </button>
            </div>

            {synthesisModal.warnings.length > 0 && (
              <div style={{ padding: "8px 18px", background: "#fffbeb", borderBottom: "1px solid #fde68a", fontSize: "11px", color: "#92400e" }}>
                {synthesisModal.warnings.join(" | ")}
              </div>
            )}

            <div style={{ flex: 1, overflowY: "auto", padding: "18px", fontSize: "13px", lineHeight: 1.65 }}>
              <FormattedMarkdown text={synthesisModal.review} variant="overleaf" />
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "flex-end", padding: "12px 18px", borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(synthesisModal.review);
                    addToast("success", "Copied Literature Review Markdown");
                  } catch {
                    addToast("error", "Clipboard write denied by browser");
                  }
                }}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
              >
                <Copy size={13} />
                <span>Copy Markdown</span>
              </button>
              {synthesisModal.latexSection && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(synthesisModal.latexSection);
                      addToast("success", "Copied Literature Review LaTeX section");
                    } catch {
                      addToast("error", "Clipboard write denied by browser");
                    }
                  }}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                >
                  <FileCode2 size={13} />
                  <span>Copy LaTeX Section</span>
                </button>
              )}
              {synthesisModal.latexSection && (
                <button
                  type="button"
                  onClick={() => {
                    if (synthesisModal.bib) mergeBib(synthesisModal.bib);
                    setPendingPatch({
                      ops: [{ op: "upsert_section", section: "Literature Review", text: synthesisModal.latexSection }],
                      explanation: `Insert Synthesized Literature Review across ${synthesisModal.referenceCount} reference(s) (Gemini + Hybrid RAG).`,
                      citations: synthesisModal.citations,
                      warnings: synthesisModal.warnings,
                      sourceHash: "",
                    });
                    applyPendingPatch();
                    setActiveFile("main.tex");
                    closeSynthesisModal();
                    addToast("success", "Inserted Literature Review section into main.tex");
                  }}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 14px", borderRadius: "8px", border: "none", background: "#0f766e", color: "#ffffff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                >
                  <Check size={13} />
                  <span>Insert Section into main.tex</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NLP Pipeline Modal */}
      {showNlpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Multilingual NLP Pipeline"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeNlpModal();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 65,
            background: "rgba(20, 20, 19, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "820px",
              height: "82vh",
              border: "3px solid #141413",
              borderRadius: "8px",
              boxShadow: "8px 8px 0 #141413",
              overflow: "hidden",
            }}
          >
            <NlpPipelinePanel
              detail={nlpModalDetail}
              mode="pipeline"
              loadingDetail={nlpModalLoading}
              onClose={closeNlpModal}
            />
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Cheat Sheet Modal */}
      {showShortcutsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts Cheat Sheet"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowShortcutsModal(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(20, 20, 19, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
        >
          <div
            style={{
              background: "#EEE4D1",
              color: "#141413",
              borderRadius: "8px",
              width: "100%",
              maxWidth: "480px",
              border: "3px solid #141413",
              boxShadow: "6px 6px 0 #141413",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: "2.5px solid #141413", background: "#FFFFFF" }}>
              <h2 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>Workspace Keyboard Shortcuts</h2>
              <button
                type="button"
                aria-label="Close Keyboard Shortcuts"
                onClick={() => setShowShortcutsModal(false)}
                className="nb-icon-btn p-1"
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
              {[
                ["Save & Recompile Manuscript", "Ctrl/Cmd + S"],
                ["Compile PDF Preview", "Ctrl/Cmd + Enter"],
                ["Open Command Palette", "Ctrl/Cmd + K"],
                ["Toggle Zen Focus Mode", "Ctrl/Cmd + Shift + F"],
                ["Open Shortcuts Cheat Sheet", "?"],
                ["Close Active Modal", "Esc"],
              ].map(([label, keys]) => (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#FFFFFF", border: "2px solid #141413", borderRadius: "5px", padding: "7px 10px" }}>
                  <span style={{ fontWeight: 700 }}>{label}</span>
                  <kbd style={{ background: "#EEE4D1", border: "1.5px solid #141413", borderRadius: "4px", padding: "2px 7px", fontSize: "11px", fontWeight: 700 }}>{keys}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* System Settings & Filters Modal */}
      {showSettingsModal && (
        <SettingsModal
          user={user}
          minCitations={minCitations}
          openAccessOnly={openAccessOnly}
          onUpdateFilters={(minCite, oaOnly) => {
            setMinCitations(minCite);
            setOpenAccessOnly(oaOnly);
          }}
          onClose={() => setShowSettingsModal(false)}
          onLogout={() => {
            logoutUser();
            router.push("/login");
          }}
        />
      )}

      <CommandPalette
        extraActions={[
          {
            id: "ol-toggle-focus",
            label: "Toggle Zen Focus Mode",
            category: "Overleaf",
            shortcut: "Ctrl+Shift+F",
            keywords: "distraction freezen collapse panels",
            onRun: () => toggleFocusMode(),
          },
          {
            id: "ol-compile-pdf",
            label: "Recompile LaTeX Manuscript",
            category: "Overleaf",
            shortcut: "Ctrl+Enter",
            keywords: "tectonic build preview pdf",
            onRun: () => void handleRecompile(),
          },
          {
            id: "ol-shortcuts",
            label: "View Keyboard Shortcuts",
            category: "Overleaf",
            shortcut: "?",
            keywords: "keys hotkeys help",
            onRun: () => setShowShortcutsModal(true),
          },
          {
            id: "ol-settings",
            label: "Open Editor & Workspace Settings",
            category: "Settings",
            keywords: "font size wrap tab auto compile",
            onRun: () => setShowSettingsModal(true),
          },
        ]}
      />
    </div>
  );
};

