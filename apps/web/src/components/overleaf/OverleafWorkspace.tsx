"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { PandaMascot } from "@/components/common/PandaMascot";
import "./overleaf.css";

import { OverleafFileTree } from "./OverleafFileTree";
import { OverleafEditor } from "./OverleafEditor";
import { OverleafPreview } from "./OverleafPreview";
import { OverleafCopilot } from "./OverleafCopilot";
import { IconRail } from "@/components/layout/IconRail";
import { SettingsModal } from "@/components/panels/SettingsModal";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { projectApi } from "@/services/projectApi";
import {
  getStoredUser,
  getGuestUsageStatus,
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
} from "lucide-react";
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
    loadManuscript,
    compileManuscript,
    autoCompile,
    setAutoCompile,
    setPendingPatch,
    setActiveJob
  } = useManuscriptStore();

  interface ToastMessage {
    id: string;
    type: "info" | "success" | "error" | "warning";
    text: string;
  }
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: "info" | "success" | "error" | "warning", text: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [minCitations, setMinCitations] = useState<number>(0);
  const [openAccessOnly, setOpenAccessOnly] = useState<boolean>(false);

  // Enforce authenticated/guest 1h daily quota on Overleaf workspace
  useEffect(() => {
    const u = getStoredUser();
    if (u) {
      setUser(u);
    } else {
      const status = getGuestUsageStatus();
      router.push(
        status.allowed
          ? "/signup?redirect=/split-academic-workspace"
          : "/signup?reason=guest_expired"
      );
      return;
    }

    const timer = setInterval(() => {
      const active = getStoredUser();
      if (!active) {
        router.push("/signup?reason=guest_expired");
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);

  const [readingListCount, setReadingListCount] = useState<number>(0);
  const [workspaceDisplayTitle, setWorkspaceDisplayTitle] = useState<string>("");

  // Extract project ID from URL if available & load
  useEffect(() => {
    const storedUser = getStoredUser();
    if (!storedUser) return;
    const uid = getCurrentFirebaseUid() || storedUser.id;
    const match = window.location.pathname.match(/\/workspace\/([^/]+)/);
    const localList = loadLocalWorkspaces(uid);
    let pid = match && match[1] ? match[1] : sessionStorage.getItem("rs_active_project_id") || "";
    if (!pid && localList.length > 0) {
      pid = localList[0].id;
    }
    const resolvedPid = pid || "manuscript";
    const matchedWs = localList.find((w) => w.id === resolvedPid);
    setWorkspaceDisplayTitle(matchedWs?.title || resolvedPid);
    setProjectId(resolvedPid);
    loadManuscript(resolvedPid);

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
  }, [setProjectId, loadManuscript]);

  // Auto-reset to 50/50 equal halves whenever a reference is selected or parsed
  useEffect(() => {
    if (selectedReferenceId) {
      setSplitRatio(50);
      setViewMode("split");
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
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"split" | "editor-only" | "preview-only">("split");
  const [splitRatio, setSplitRatio] = useState<number>(50); // 50% left, 50% right

  const handleRecompile = useCallback(async () => {
    selectReference(null);
    setViewMode((prev) => (prev === "editor-only" ? "split" : prev));
    await compileManuscript();
    const state = useManuscriptStore.getState();
    if (state.compileStatus === "error") {
      const msg = state.diagnostics?.[0]?.message || "Compile finished with LaTeX errors";
      addToast("warning", msg);
    } else if (state.compileStatus === "ready") {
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
    } catch (err: any) {
      addToast("error", err?.message || "Compiled PDF download unavailable");
    }
  }, [pdfUrl, projectId, addToast]);

  // Global Keyboard Shortcuts (Ctrl+S / Cmd+S, Ctrl+Enter / Cmd+Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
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
  }, [saveManuscript, handleRecompile, addToast]);

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportStage, setReportStage] = useState<string>("");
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

  // Synthesize Literature Review from uploaded reference PDFs using Qwen2.5 + SemanticRetriever
  const handleSynthesizeReview = async () => {
    setIsGeneratingReport(true);
    setReportStage("Gathering reference PDFs...");
    try {
      const job = await projectApi.synthesizeReview(projectId);
      const jobId = job.id || (job as any).jobId;
      setActiveJob({ ...job, id: jobId });
      const finished = await projectApi.pollJob(jobId, (j) => {
        setReportStage(j.stage || "Synthesizing literature review...");
        setActiveJob(j);
      });

      if (finished.result && finished.result.source) {
        setPendingPatch({
          ops: [{ op: "upsert_section", section: "Literature Review", text: finished.result.source }],
          explanation: `Synthesized Literature Review across ${finished.result.referenceCount ?? 0} uploaded reference paper(s) (${finished.result.mode === "generative" ? "Qwen2.5 + Hybrid RAG" : "Extractive"}). Click Apply Update in the editor to insert it into your manuscript.`,
          citations: finished.result.citations || [],
          warnings: finished.result.warnings || [],
          sourceHash: ""
        });
        addToast("success", "Literature Review synthesized! Review & click Apply Update in the editor.");
      } else {
        addToast("warning", "Synthesis completed but returned no literature review text. Upload reference PDFs first.");
      }
    } catch (err: any) {
      addToast("error", `Literature review synthesis failed: ${err?.message || "Unknown error"}`);
    } finally {
      setIsGeneratingReport(false);
      setReportStage("");
    }
  };

  return (
    <div className="w-screen h-screen flex overflow-hidden bg-[#fafaf9]">
      {/* 0. Sleek Vertical Quick Access Rail (56px) */}
      <IconRail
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
          >
            <FolderOpen size={15} />
          </button>

          <div className="ol-project-title-wrapper">
          <PandaMascot size={30} withHole={false} className="mr-1" />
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

        {/* Right: Layout Modes & Copilot Toggle */}
        <div className="ol-toolbar-right">
          <button
            onClick={() => setViewMode(viewMode === "editor-only" ? "split" : "editor-only")}
            className={`ol-icon-btn ${viewMode === "editor-only" ? "active" : ""}`}
            title="Editor Only"
          >
            <FileText size={15} />
          </button>

          <button
            onClick={() => setViewMode("split")}
            className={`ol-icon-btn ${viewMode === "split" ? "active" : ""}`}
            title="Split Editor & Preview"
          >
            <Columns size={15} />
          </button>

          <button
            onClick={() => setViewMode(viewMode === "preview-only" ? "split" : "preview-only")}
            className={`ol-icon-btn ${viewMode === "preview-only" ? "active" : ""}`}
            title="Preview Only"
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
            onClick={() => setIsCopilotOpen((v) => !v)}
            className={`ol-icon-btn ${isCopilotOpen ? "active" : ""}`}
            title="Toggle Scholar Assistant"
          >
            <BotMessageSquare size={15} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="ol-icon-btn"
            title="Account & Filter Settings"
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
                    onClick={() => saveManuscript()}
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
            onMouseDown={handleMouseDown}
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

        {/* 5. Docked Scholar Assistant */}
        <OverleafCopilot
          isOpen={isCopilotOpen}
          onToggle={() => setIsCopilotOpen((v) => !v)}
          currentSelection={currentSelection}
        />
      </div>

      {/* Floating Status Toast Notifications */}
      {toasts.length > 0 && (
        <div className="ol-toast-container">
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
    </div>
  );
};

