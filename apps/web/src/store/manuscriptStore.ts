import { create } from "zustand";
import { projectApi, DEFAULT_MANUSCRIPT_SOURCE } from "../services/projectApi";
import { latexToSections } from "../utils/latexSync";
import {
  CompileDiagnostic,
  AiEditResponse,
  ReferenceSummary,
  ReferenceDetail,
  Job
} from "../types/project";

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

  references: ReferenceSummary[];
  activeReferenceDetail: ReferenceDetail | null;
  selectedReferenceId: string | null;
  activeTab: "manuscript" | "references";
  activeJob: Job | null;

  // Actions
  setProjectId: (pid: string) => void;
  loadManuscript: (pid: string) => Promise<void>;
  updateSource: (newSource: string) => void;
  updateSourceFromDraft: (newSource: string) => void;
  updateBib: (newBib: string) => void;
  saveManuscript: () => Promise<void>;
  compileManuscript: () => Promise<void>;

  setPendingPatch: (patch: AiEditResponse | null) => void;
  applyPendingPatch: () => void;
  rejectPendingPatch: () => void;

  loadReferences: () => Promise<void>;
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
export function applyEditOps(source: string, ops: any[]): string {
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
      } else {
        result = result.replace(/\\end\{document\}/, `${op.text}\n\\end{document}`);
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

let saveTimer: any = null;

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

  references: [],
  activeReferenceDetail: null,
  selectedReferenceId: null,
  activeTab: "manuscript",
  activeJob: null,

  setProjectId: (pid: string) => {
    if (get().projectId !== pid) {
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
        activeReferenceDetail: null
      });
      get().loadManuscript(pid);
      get().loadReferences();
    }
  },

  loadManuscript: async (pid: string) => {
    try {
      set({ saveStatus: "saving" });
      const manuscript = await projectApi.getManuscript(pid);
      set({
        source: manuscript.source,
        bib: manuscript.bib,
        version: manuscript.version,
        isDirty: false,
        saveStatus: "saved"
      });
      // Initial background compile
      get().compileManuscript();
    } catch (err: any) {
      set({ saveStatus: "error", saveError: err.message || "Failed to load manuscript" });
    }
  },

  updateSource: (newSource: string) => {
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

  updateBib: (newBib: string) => {
    const { bib } = get();
    if (newBib === bib) return;

    set({
      bib: newBib,
      isDirty: true,
      saveStatus: "unsaved",
      compileStatus: "stale"
    });

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().saveManuscript();
    }, 1500);
  },

  saveManuscript: async () => {
    const { projectId, source, bib, version, isDirty } = get();
    if (!isDirty && get().saveStatus === "saved") return;

    set({ saveStatus: "saving" });
    try {
      const updated = await projectApi.saveManuscript(projectId, source, bib, version);
      set({
        version: updated.version,
        isDirty: false,
        saveStatus: "saved",
        saveError: null
      });
    } catch (err: any) {
      if (err.status === 409) {
        set({
          saveStatus: "conflict",
          saveError: "Version conflict: manuscript was modified elsewhere."
        });
      } else {
        set({ saveStatus: "error", saveError: err.message || "Save failed." });
      }
    }
  },

  compileManuscript: async () => {
    const { projectId, source, bib } = get();
    set({ compileStatus: "compiling" });

    try {
      const result = await projectApi.compileLatex(projectId, source, bib);
      const currentHash = sha1Short(source);
      const isStale = currentHash !== result.sourceHash;

      set({
        compileStatus: !result.ok ? "error" : isStale ? "stale" : "ready",
        pdfUrl: result.pdfUrl || get().pdfUrl,
        compiledSourceHash: result.sourceHash,
        diagnostics: result.diagnostics || [],
        compileLog: result.log || "",
        compileEngine: result.engine || "tectonic"
      });
    } catch (err: any) {
      set({
        compileStatus: "error",
        compileLog: err.message || "Compilation failed."
      });
    }
  },

  setPendingPatch: (patch: AiEditResponse | null) => {
    set({ pendingPatch: patch });
  },

  applyPendingPatch: () => {
    const { source, pendingPatch } = get();
    if (!pendingPatch || !pendingPatch.ops) return;

    const newSource = applyEditOps(source, pendingPatch.ops);
    set({ pendingPatch: null });
    get().updateSource(newSource);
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
    const { projectId } = get();
    try {
      await projectApi.deleteReference(projectId, refId);
      await get().loadReferences();
      if (get().selectedReferenceId === refId) {
        set({ selectedReferenceId: null, activeReferenceDetail: null });
      }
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
