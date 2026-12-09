import { create } from "zustand";
import { projectApi, DEFAULT_MANUSCRIPT_SOURCE } from "../services/projectApi";
import { latexToSections } from "../utils/latexSync";
import { reorderItems } from "../utils/referenceOrder";
import {
  CompileDiagnostic,
  EditOp,
  AiEditResponse,
  ReferenceSummary,
  ReferenceDetail,
  Job
} from "../types/project";

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "status" in err) {
    const raw = (err as { status?: unknown }).status;
    if (typeof raw === "number") return raw;
  }
  return undefined;
}

export type SaveStatus = "saved" | "saving" | "unsaved" | "conflict" | "error";
export type CompileStatus = "idle" | "compiling" | "ready" | "error" | "stale";

interface ManuscriptState {
  projectId: string;
  source: string;
  bib: string;
  version: number;
  isDirty: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;

  compileStatus: CompileStatus;
  pdfUrl: string | null;
  compiledSourceHash: string | null;
  diagnostics: CompileDiagnostic[];
  compileLog: string;
  compileEngine?: string | null;
  autoCompile: boolean;
  setAutoCompile: (enabled: boolean) => void;

  pendingPatch: AiEditResponse | null;
  appliedPatches: AiEditResponse[];
  sourcePast: string[];
  sourceFuture: string[];
  bibPast: string[];
  bibFuture: string[];

  references: ReferenceSummary[];
  activeReferenceDetail: ReferenceDetail | null;
  selectedReferenceId: string | null;
  activeTab: "manuscript" | "references";
  activeJob: Job | null;

  // Actions
  setProjectId: (pid: string) => void;
  loadManuscript: (pid: string) => Promise<void>;
  updateSource: (newSource: string, immediateHistory?: boolean) => void;
  updateSourceFromDraft: (newSource: string) => void;
  updateBib: (newBib: string, immediateHistory?: boolean) => void;
  undoFile: (file: "main.tex" | "refs.bib") => boolean;
  redoFile: (file: "main.tex" | "refs.bib") => boolean;
  saveManuscript: (forceOverwrite?: boolean) => Promise<void>;
  mergeBib: (newBib: string) => void;
  compileManuscript: () => Promise<void>;

  setPendingPatch: (patch: AiEditResponse | null) => void;
  applyPendingPatch: () => void;
  rejectPendingPatch: () => void;

  loadReferences: () => Promise<void>;
  mergeReferences: (incomingRefs: ReferenceSummary[]) => void;
  reorderReferences: (fromIndex: number, toIndex: number) => Promise<void>;
  selectReference: (refId: string | null) => Promise<void>;
  deleteReference: (refId: string) => Promise<void>;
  ensureCitationInBib: (ref: ReferenceSummary) => string;
  setActiveTab: (tab: "manuscript" | "references") => void;
  setActiveJob: (job: Job | null) => void;
}

// SHA1 short hash helper
function sha1Short(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).slice(0, 12);
}

// Apply EditOps to source string
export function applyEditOps(source: string, ops: EditOp[]): string {
  let result = source;

  for (const op of ops) {
    if (op.op === "replace_document") {
      result = op.text;
    } else if (op.op === "replace_range" && typeof op.from === "number" && typeof op.to === "number") {
      result = result.slice(0, op.from) + op.text + result.slice(op.to);
    } else if (op.op === "insert_at" && typeof op.at === "number") {
      result = result.slice(0, op.at) + op.text + result.slice(op.at);
    } else if ((op.op === "replace_section" || op.op === "upsert_section") && op.section) {
      const escapedSec = op.section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const secRegex = new RegExp(
        `(\\\\(?:chapter|section|subsection)\\*?\\{${escapedSec}\\}[\\s\\S]*?)(?=\\\\(?:chapter|section)\\*?\\{|\\\\end\\{document\\}|$)`,
        "i"
      );
      if (secRegex.test(result)) {
        result = result.replace(secRegex, op.text + "\n");
      } else if (/\\bibliographystyle\{|\\bibliography\{/.test(result)) {
        result = result.replace(/(\\(?:bibliographystyle|bibliography)\{)/, `${op.text}\n\n$1`);
      } else if (/\\end\{document\}/.test(result)) {
        result = result.replace(/\\end\{document\}/, `${op.text}\n\n\\end{document}`);
      } else {
        result = result + (result.endsWith("\n") ? "" : "\n") + op.text + "\n";
      }
    } else if (op.op === "insert_after_section" && op.section) {
      const escapedSec = op.section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const secRegex = new RegExp(
        `(\\\\(?:chapter|section|subsection)\\*?\\{${escapedSec}\\}[\\s\\S]*?)(?=\\\\(?:chapter|section)\\*?\\{|\\\\end\\{document\\}|$)`,
        "i"
      );
      const match = secRegex.exec(result);
      if (match) {
        const insertIdx = match.index + match[0].length;
        result = result.slice(0, insertIdx) + "\n" + op.text + "\n" + result.slice(insertIdx);
      } else {
        result = result.replace(/\\end\{document\}/, `${op.text}\n\\end{document}`);
      }
    }
  }

  return result;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let undoCompileTimer: ReturnType<typeof setTimeout> | null = null;
let compileSeq = 0;
let lastSourceEditTs = 0;
let lastBibEditTs = 0;
const MAX_HISTORY_STEPS = 100;

function nextHistoryOnEdit(
  prevVal: string,
  nextVal: string,
  past: string[],
  lastTs: number,
  immediate: boolean
): { past: string[]; ts: number } {
  const now = Date.now();
  const largeDelta = Math.abs(nextVal.length - prevVal.length) > 12;
  const shouldSnapshot = immediate || past.length === 0 || largeDelta || now - lastTs > 700;
  if (!shouldSnapshot) {
    return { past, ts: now };
  }
  const nextPast = past[past.length - 1] === prevVal ? past : [...past.slice(-(MAX_HISTORY_STEPS - 1)), prevVal];
  return { past: nextPast, ts: now };
}

export const useManuscriptStore = create<ManuscriptState>((set, get) => ({
  projectId: "default",
  source: DEFAULT_MANUSCRIPT_SOURCE,
  bib: "",
  version: 1,
  isDirty: false,
  saveStatus: "saved",
  saveError: null,

  compileStatus: "idle",
  pdfUrl: null,
  compiledSourceHash: null,
  diagnostics: [],
  compileLog: "",
  compileEngine: null,
  autoCompile: true,
  setAutoCompile: (enabled: boolean) => set({ autoCompile: enabled }),

  pendingPatch: null,
  appliedPatches: [],
  sourcePast: [],
  sourceFuture: [],
  bibPast: [],
  bibFuture: [],

  references: [],
  activeReferenceDetail: null,
  selectedReferenceId: null,
  activeTab: "manuscript",
  activeJob: null,

  setProjectId: (pid: string) => {
    if (get().projectId !== pid) {
      lastSourceEditTs = 0;
      lastBibEditTs = 0;
      set({
        projectId: pid,
        source: "",
        bib: "",
        version: 1,
        isDirty: false,
        saveStatus: "saved",
        pdfUrl: null,
        compiledSourceHash: null,
        diagnostics: [],
        references: [],
        selectedReferenceId: null,
        activeReferenceDetail: null,
        sourcePast: [],
        sourceFuture: [],
        bibPast: [],
        bibFuture: []
      });
      get().loadManuscript(pid);
      get().loadReferences();
    }
  },

  loadManuscript: async (pid: string) => {
    try {
      set({ saveStatus: "saving" });
      const manuscript = await projectApi.getManuscript(pid);
      lastSourceEditTs = 0;
      lastBibEditTs = 0;
      set({
        source: manuscript.source,
        bib: manuscript.bib,
        version: manuscript.version,
        isDirty: false,
        saveStatus: "saved",
        sourcePast: [],
        sourceFuture: [],
        bibPast: [],
        bibFuture: []
      });
      // Initial background compile
      get().compileManuscript();
    } catch (err: unknown) {
      if (getErrorStatus(err) === 403 && pid !== "manuscript") {
        try {
          if (typeof window !== "undefined") {
            sessionStorage.removeItem("rs_active_project_id");
          }
        } catch {}
        set({
          projectId: "manuscript",
          saveError: null,
        });
        await get().loadManuscript("manuscript");
        await get().loadReferences();
        return;
      }
      set({ saveStatus: "error", saveError: getErrorMessage(err, "Failed to load manuscript") });
    }
  },

  updateSource: (newSource: string, immediateHistory: boolean = false) => {
    const { source, compiledSourceHash, sourcePast } = get();
    if (newSource === source) return;

    const currentHash = sha1Short(newSource);
    const isStale = compiledSourceHash !== null && currentHash !== compiledSourceHash;
    const hist = nextHistoryOnEdit(source, newSource, sourcePast, lastSourceEditTs, immediateHistory);
    lastSourceEditTs = hist.ts;

    set({
      source: newSource,
      sourcePast: hist.past,
      sourceFuture: [],
      isDirty: true,
      saveStatus: "unsaved",
      compileStatus: isStale ? "stale" : get().compileStatus
    });

    // Two-way sync to Tab 1 (Editable Draft) via window custom event
    try {
      if (typeof window !== "undefined") {
        const parsed = latexToSections(newSource);
        window.dispatchEvent(
          new CustomEvent("academic-draft-synced", {
            detail: { ...parsed, fullText: newSource, fromLatex: true }
          })
        );
      }
    } catch (e) {
      console.warn("[ManuscriptStore] Sync to draft event failed:", e);
    }

    // Debounced autosave (1.5s)
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 1500);
  },

  updateSourceFromDraft: (newSource: string) => {
    const { source, compiledSourceHash } = get();
    if (newSource === source) return;

    const currentHash = sha1Short(newSource);
    const isStale = compiledSourceHash !== null && currentHash !== compiledSourceHash;

    set({
      source: newSource,
      isDirty: true,
      saveStatus: "unsaved",
      compileStatus: isStale ? "stale" : get().compileStatus
    });

    // Debounced autosave (1.5s)
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 1500);
  },

  updateBib: (newBib: string, immediateHistory: boolean = false) => {
    const { bib, bibPast } = get();
    if (newBib === bib) return;

    const hist = nextHistoryOnEdit(bib, newBib, bibPast, lastBibEditTs, immediateHistory);
    lastBibEditTs = hist.ts;

    set({
      bib: newBib,
      bibPast: hist.past,
      bibFuture: [],
      isDirty: true,
      saveStatus: "unsaved",
      compileStatus: "stale"
    });

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 1500);
  },

  undoFile: (file: "main.tex" | "refs.bib") => {
    const state = get();
    if (file === "main.tex") {
      if (state.sourcePast.length === 0) return false;
      const previous = state.sourcePast[state.sourcePast.length - 1];
      lastSourceEditTs = 0;
      const currentHash = sha1Short(previous);
      const isStale = state.compiledSourceHash !== null && currentHash !== state.compiledSourceHash;
      set({
        source: previous,
        sourcePast: state.sourcePast.slice(0, -1),
        sourceFuture: [state.source, ...state.sourceFuture.slice(0, MAX_HISTORY_STEPS - 1)],
        isDirty: true,
        saveStatus: "unsaved",
        compileStatus: isStale ? "stale" : state.compileStatus
      });
    } else {
      if (state.bibPast.length === 0) return false;
      const previous = state.bibPast[state.bibPast.length - 1];
      lastBibEditTs = 0;
      set({
        bib: previous,
        bibPast: state.bibPast.slice(0, -1),
        bibFuture: [state.bib, ...state.bibFuture.slice(0, MAX_HISTORY_STEPS - 1)],
        isDirty: true,
        saveStatus: "unsaved",
        compileStatus: "stale"
      });
    }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 800);
    if (state.autoCompile) {
      if (undoCompileTimer) clearTimeout(undoCompileTimer);
      undoCompileTimer = setTimeout(() => {
        get().compileManuscript();
      }, 300);
    }
    return true;
  },

  redoFile: (file: "main.tex" | "refs.bib") => {
    const state = get();
    if (file === "main.tex") {
      if (state.sourceFuture.length === 0) return false;
      const next = state.sourceFuture[0];
      lastSourceEditTs = 0;
      const currentHash = sha1Short(next);
      const isStale = state.compiledSourceHash !== null && currentHash !== state.compiledSourceHash;
      set({
        source: next,
        sourcePast: [...state.sourcePast.slice(-(MAX_HISTORY_STEPS - 1)), state.source],
        sourceFuture: state.sourceFuture.slice(1),
        isDirty: true,
        saveStatus: "unsaved",
        compileStatus: isStale ? "stale" : state.compileStatus
      });
    } else {
      if (state.bibFuture.length === 0) return false;
      const next = state.bibFuture[0];
      lastBibEditTs = 0;
      set({
        bib: next,
        bibPast: [...state.bibPast.slice(-(MAX_HISTORY_STEPS - 1)), state.bib],
        bibFuture: state.bibFuture.slice(1),
        isDirty: true,
        saveStatus: "unsaved",
        compileStatus: "stale"
      });
    }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 800);
    if (state.autoCompile) {
      if (undoCompileTimer) clearTimeout(undoCompileTimer);
      undoCompileTimer = setTimeout(() => {
        get().compileManuscript();
      }, 300);
    }
    return true;
  },

  saveManuscript: async (forceOverwrite: boolean = false) => {
    const { projectId, source, bib, version, isDirty } = get();
    if (!forceOverwrite && !isDirty && get().saveStatus === "saved") return;

    set({ saveStatus: "saving" });
    try {
      const updated = await projectApi.saveManuscript(
        projectId,
        source,
        bib,
        forceOverwrite ? undefined : version
      );
      set({
        version: updated.version,
        isDirty: false,
        saveStatus: "saved",
        saveError: null
      });
    } catch (err: unknown) {
      if (getErrorStatus(err) === 409) {
        set({
          saveStatus: "conflict",
          saveError: "Version conflict: manuscript was modified elsewhere."
        });
      } else {
        set({ saveStatus: "error", saveError: getErrorMessage(err, "Save failed.") });
      }
    }
  },

  mergeBib: (newBib: string) => {
    const incoming = (newBib || "").trim();
    if (!incoming) return;
    const current = (get().bib || "").trim();
    if (!current) {
      get().updateBib(incoming, true);
      return;
    }
    const existingKeys = new Set<string>();
    const re = /@\w+\s*\{\s*([^,\s]+)\s*,/g;
    let m;
    while ((m = re.exec(current)) !== null) existingKeys.add(m[1].trim());
    const additions: string[] = [];
    const blocks = incoming.split(/(?=@\w+\s*\{)/).map((b) => b.trim()).filter(Boolean);
    for (const blk of blocks) {
      const km = blk.match(/^@\w+\s*\{\s*([^,\s]+)\s*,/);
      if (!km || !existingKeys.has(km[1].trim())) {
        additions.push(blk);
      }
    }
    if (additions.length > 0) {
      get().updateBib(`${current}\n\n${additions.join("\n\n")}`, true);
    }
  },

  compileManuscript: async () => {
    const { projectId, source, bib } = get();
    const submittedSourceHash = sha1Short(source);
    const seq = ++compileSeq;
    set({ compileStatus: "compiling" });

    try {
      const result = await projectApi.compileLatex(projectId, source, bib);
      if (seq !== compileSeq) {
        if (typeof result.pdfUrl === "string" && result.pdfUrl.startsWith("blob:") && typeof URL !== "undefined") {
          try {
            URL.revokeObjectURL(result.pdfUrl);
          } catch {}
        }
        return;
      }
      const prevPdfUrl = get().pdfUrl;
      const nextPdfUrl = result.pdfUrl || prevPdfUrl;
      if (
        prevPdfUrl &&
        nextPdfUrl &&
        prevPdfUrl !== nextPdfUrl &&
        prevPdfUrl.startsWith("blob:") &&
        typeof URL !== "undefined"
      ) {
        try {
          URL.revokeObjectURL(prevPdfUrl);
        } catch {}
      }
      const latestSourceHash = sha1Short(get().source);
      const isStale = latestSourceHash !== submittedSourceHash;

      set({
        compileStatus: !result.ok ? "error" : isStale ? "stale" : "ready",
        pdfUrl: nextPdfUrl,
        compiledSourceHash: submittedSourceHash,
        diagnostics: result.diagnostics || [],
        compileLog: result.log || "",
        compileEngine: result.engine || "tectonic"
      });
    } catch (err: unknown) {
      if (seq !== compileSeq) return;
      set({
        compileStatus: "error",
        compileLog: getErrorMessage(err, "Compilation failed.")
      });
    }
  },

  setPendingPatch: (patch: AiEditResponse | null) => {
    if (patch && get().appliedPatches.includes(patch)) return;
    set({ pendingPatch: patch });
  },

  applyPendingPatch: () => {
    const { source, pendingPatch, appliedPatches } = get();
    if (!pendingPatch || !pendingPatch.ops) return;
    if (appliedPatches.includes(pendingPatch)) {
      set({ pendingPatch: null });
      return;
    }

    const newSource = applyEditOps(source, pendingPatch.ops);
    set({
      pendingPatch: null,
      appliedPatches: [...appliedPatches, pendingPatch],
    });
    get().updateSource(newSource, true);
    // Immediate compile after applying AI patch
    setTimeout(() => {
      get().compileManuscript();
    }, 300);
  },

  rejectPendingPatch: () => {
    set({ pendingPatch: null });
  },

  loadReferences: async () => {
    const { projectId } = get();
    try {
      const refs = await projectApi.getReferences(projectId);
      set({ references: refs });
    } catch (err) {
      console.warn("[ManuscriptStore] loadReferences error:", err);
    }
  },

  mergeReferences: (incomingRefs: ReferenceSummary[]) => {
    if (!Array.isArray(incomingRefs) || incomingRefs.length === 0) return;
    set((state) => {
      const merged = [...state.references];
      for (const item of incomingRefs) {
        const idx = merged.findIndex((r) => r.id === item.id);
        if (idx >= 0) {
          merged[idx] = item;
        } else {
          merged.push(item);
        }
      }
      return { references: merged };
    });
  },

  reorderReferences: async (fromIndex: number, toIndex: number) => {
    const { projectId, references } = get();
    const reordered = reorderItems(references, fromIndex, toIndex);
    if (reordered === references) return;
    set({ references: reordered });
    try {
      const res = await projectApi.reorderReferences(
        projectId,
        reordered.map((r) => r.id)
      );
      if (res.bib) {
        get().updateBib(res.bib, true);
      }
    } catch (err) {
      console.warn("[ManuscriptStore] reorderReferences error:", err);
    }
  },

  selectReference: async (refId: string | null) => {
    const { projectId } = get();
    if (!refId) {
      set({ selectedReferenceId: null, activeReferenceDetail: null });
      return;
    }
    set({ selectedReferenceId: refId });
    try {
      const detail = await projectApi.getReferenceDetail(projectId, refId);
      set({ activeReferenceDetail: detail });
    } catch (err) {
      console.warn("[ManuscriptStore] selectReference error:", err);
    }
  },

  deleteReference: async (refId: string) => {
    const { projectId, references, bib, selectedReferenceId } = get();
    const target = references.find((r) => r.id === refId);
    if (typeof target?.fileUrl === "string" && target.fileUrl.startsWith("blob:") && typeof URL !== "undefined") {
      try {
        URL.revokeObjectURL(target.fileUrl);
      } catch {}
    }
    const nextRefs = references.filter((r) => r.id !== refId);
    set({
      references: nextRefs,
      ...(selectedReferenceId === refId ? { selectedReferenceId: null, activeReferenceDetail: null } : {}),
    });
    if (target?.citeKey && bib) {
      const escKey = target.citeKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const entryRe = new RegExp(`(?:^|\\n)@\\w+\\s*\\{\\s*${escKey}\\s*,[\\s\\S]*?(?=\\n@\\w+\\s*\\{|$)`, "g");
      const prunedBib = bib.replace(entryRe, "").trim();
      get().updateBib(prunedBib ? `${prunedBib}\n` : "", true);
    }
    try {
      await projectApi.deleteReference(projectId, refId);
    } catch (err) {
      console.warn("[ManuscriptStore] deleteReference error:", err);
    }
  },

  ensureCitationInBib: (ref: ReferenceSummary) => {
    const key = (ref.citeKey || ref.id || "ref").replace(/[^a-zA-Z0-9_-]/g, "") || "ref";
    const { bib, updateBib } = get();
    const keyRe = new RegExp(`@\\w+\\s*\\{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*,`, "i");
    if (!keyRe.test(bib || "")) {
      const authors = ref.authors && ref.authors.length > 0 ? ref.authors.join(" and ") : "Research Scholar";
      const safeTitle = (ref.title || ref.filename || "Reference Paper").replace(/[{}]/g, "");
      const year = ref.year || new Date().getFullYear();
      const doiLine = ref.doi ? `,\n  doi={${ref.doi}}` : "";
      const entry = `@article{${key},\n  title={${safeTitle}},\n  author={${authors}},\n  year={${year}}${doiLine}\n}`;
      const nextBib = bib && bib.trim() ? `${bib.trim()}\n\n${entry}` : entry;
      updateBib(nextBib);
    }
    return key;
  },

  setActiveTab: (tab: "manuscript" | "references") => {
    set({ activeTab: tab });
  },

  setActiveJob: (job: Job | null) => {
    set({ activeJob: job });
  }
}));
