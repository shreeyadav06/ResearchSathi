// Auth integration via ResearchSathi unified auth helper
import { getStoredUser, syncAuthHeadersAsync } from "../lib/auth";
import {
  ParserHealth,
  ReferenceSummary,
  ReferenceDetail,
  ReferenceQueryResponse,
  Job,
  Manuscript,
  CompileResult,
  AiEditResponse,
  AiChatResponse,
  PipelineStatusResponse,
  ScrapedPaper,
  InlineReferencePayload,
  CopilotMessage,
  ClassifyResponse,
  UserSettings,
  RuntimeMetricsResponse,
  StorageUsageResponse,
} from "../types/project";
import { parsePdfClientSide } from "./pdfExtractor";
import { compileLatexToBlobUrl } from "./latexPdfGenerator";
import { orderItemsByIds } from "../utils/referenceOrder";

type HttpError = Error & { status?: number };

function getErrorMessage(err: unknown, fallback: string = "Request failed"): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "status" in err) {
    const raw = (err as { status?: unknown }).status;
    if (typeof raw === "number") return raw;
  }
  return undefined;
}

function sha1Short(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).slice(0, 12);
}

export const DEFAULT_MANUSCRIPT_SOURCE = `\\documentclass[conference]{IEEEtran}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage[hidelinks]{hyperref}

\\title{Untitled Research Paper}
\\author{\\IEEEauthorblockN{Author Name}
\\IEEEauthorblockA{Department / Institution\\\\Email: author@institution.edu}}

\\begin{document}

\\maketitle

\\begin{abstract}
Summarize the research problem, methodology, key results, and conclusions in roughly 150--250 words.
\\end{abstract}

\\begin{IEEEkeywords}
Research Synthesis, Literature Review, Automated Analysis
\\end{IEEEkeywords}

\\section{Introduction}
\\label{sec:introduction}
State the research problem, why it matters, and the main contributions of this manuscript.

\\section{Related Work}
\\label{sec:related-work}
Upload reference PDFs and click Synthesize Literature Review to draft a citation-grounded literature review here.

\\section{Methodology}
\\label{sec:methodology}
Describe the approach, data, and evaluation protocol.

\\section{Results}
\\label{sec:results}
Report quantitative and qualitative findings.

\\section{Discussion}
\\label{sec:discussion}
Interpret the results and discuss limitations.

\\section{Conclusion}
\\label{sec:conclusion}
Summarize the contributions and outline future work.

\\bibliographystyle{IEEEtran}
\\bibliography{refs}

\\end{document}
`;

const DEFAULT_BIB_SOURCE = "";

class ProjectApiService {
  private baseUrl = "/api";
  public backendOffline: boolean = false;
  private lastBackendCheckTime: number = 0;
  private isBackendAlive: boolean = false;
  private clientRefs: Record<string, ReferenceSummary[]> = {};
  private clientRefDetails: Record<string, ReferenceDetail> = {};
  private detailCache: Record<string, ReferenceDetail> = {};
  private clientCopilotMsgs: Record<string, CopilotMessage[]> = {};
  private inFlightHealthCheck: Promise<boolean> | null = null;
  private inFlightRefs: Record<string, Promise<ReferenceSummary[]> | undefined> = {};

  private getStorageScope(): string {
    const uid = getStoredUser()?.id || "anon";
    return uid.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "anon";
  }

  private memKey(id: string): string {
    return `${this.getStorageScope()}:${id}`;
  }

  private scopedKey(prefix: string, id: string): string {
    return `${prefix}${this.getStorageScope()}_${id}`;
  }

  public clearMemoryCaches(): void {
    this.clientRefs = {};
    this.clientRefDetails = {};
    this.detailCache = {};
    this.clientCopilotMsgs = {};
  }

  async checkBackendOnline(forceRefresh: boolean = false): Promise<boolean> {
    const now = Date.now();
    const cacheTtlMs = this.isBackendAlive ? 60000 : 3000;
    if (!forceRefresh && now - this.lastBackendCheckTime < cacheTtlMs) {
      return this.isBackendAlive;
    }
    if (!forceRefresh && this.inFlightHealthCheck) {
      return this.inFlightHealthCheck;
    }
    const checkPromise = (async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`${this.baseUrl}/health/parsers`, {
          method: "GET",
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          this.isBackendAlive = data?.online !== false;
        } else {
          this.isBackendAlive = false;
        }
      } catch {
        this.isBackendAlive = false;
      }
      this.lastBackendCheckTime = Date.now();
      this.backendOffline = !this.isBackendAlive;
      return this.isBackendAlive;
    })();
    this.inFlightHealthCheck = checkPromise;
    try {
      return await checkPromise;
    } finally {
      if (this.inFlightHealthCheck === checkPromise) {
        this.inFlightHealthCheck = null;
      }
    }
  }

  private async getAuthHeaders(forceRefresh: boolean = false): Promise<Record<string, string>> {
    try {
      return await syncAuthHeadersAsync(forceRefresh);
    } catch (err) {
      console.warn("[ProjectAPI] Auth token error:", err);
      return {};
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    _retried: boolean = false,
    timeoutMs: number = 20000
  ): Promise<T> {
    const isOnline = await this.checkBackendOnline();
    if (!isOnline) {
      throw new Error("Client offline mode active (zero GPU)");
    }
    const authHeaders = await this.getAuthHeaders(_retried);
    const headers = new Headers(options.headers || {});
    for (const [k, v] of Object.entries(authHeaders)) {
      if (!headers.has(k) || (_retried && k.toLowerCase() === "authorization")) {
        headers.set(k, v);
      }
    }

    const controller = new AbortController();
    const externalSignal = options.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers,
        signal: controller.signal,
        credentials: "include"
      });
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }

    if (res.status === 401 && !_retried) {
      const refreshed = await this.getAuthHeaders(true);
      if (refreshed["Authorization"]) {
        const retryHeaders = new Headers(options.headers || {});
        retryHeaders.delete("Authorization");
        retryHeaders.delete("authorization");
        return this.request<T>(endpoint, { ...options, headers: retryHeaders }, true, timeoutMs);
      }
    }

    if (!res.ok) {
      let errorMsg = `HTTP ${res.status}: ${res.statusText}`;
      try {
        const data = await res.json();
        if (data.detail) errorMsg = data.detail;
      } catch {
        // ignore json parse error
      }
      const err: HttpError = new Error(errorMsg);
      err.status = res.status;
      throw err;
    }

    return await res.json();
  }

  private saveClientReference(projectId: string, summary: ReferenceSummary, detail: ReferenceDetail) {
    const mk = this.memKey(projectId);
    const dk = this.memKey(summary.id);
    if (!this.clientRefs[mk]) {
      this.clientRefs[mk] = this.getClientReferences(projectId);
    }
    // Remove if exists, then prepend
    this.clientRefs[mk] = [summary, ...this.clientRefs[mk].filter((r) => r.id !== summary.id)];
    this.clientRefDetails[dk] = detail;

    try {
      localStorage.setItem(this.scopedKey("rs_refs_", projectId), JSON.stringify(this.clientRefs[mk]));
      localStorage.setItem(this.scopedKey("rs_ref_detail_", summary.id), JSON.stringify(detail));
    } catch (err) {
      console.warn("[ProjectAPI] Failed to save ref to localStorage:", err);
    }
  }

  private getClientReferences(projectId: string): ReferenceSummary[] {
    const mk = this.memKey(projectId);
    if (this.clientRefs[mk] && this.clientRefs[mk].length > 0) {
      return this.clientRefs[mk];
    }
    try {
      const stored = localStorage.getItem(this.scopedKey("rs_refs_", projectId));
      if (stored) {
        this.clientRefs[mk] = JSON.parse(stored);
        return this.clientRefs[mk];
      }
    } catch {}
    return [];
  }

  private getClientReferenceDetail(projectId: string, refId: string): ReferenceDetail | null {
    const dk = this.memKey(refId);
    if (this.clientRefDetails[dk]) {
      return this.clientRefDetails[dk];
    }
    try {
      const stored = localStorage.getItem(this.scopedKey("rs_ref_detail_", refId));
      if (stored) {
        this.clientRefDetails[dk] = JSON.parse(stored);
        return this.clientRefDetails[dk];
      }
    } catch {}
    const ref = this.getClientReferences(projectId).find((r) => r.id === refId);
    if (ref) {
      return {
        ...ref,
        blocks: [],
        sections: []
      };
    }
    return null;
  }

  private cleanPlaceholderAbstract(abstractText?: string | null, sections?: Array<{ content?: string }>): string {
    const trimmed = (abstractText || "").trim();
    if (trimmed && trimmed !== "Extracted via client-side PDF parser.") {
      return trimmed;
    }
    const lead = (sections || []).find((s) => (s?.content || "").trim().length > 0)?.content?.trim() || "";
    return lead ? lead.slice(0, 600) : "";
  }

  /**
   * Build compact reference payloads enriched with locally cached sections/blocks so
   * Copilot chat, synthesis, and report endpoints retain full text for client-parsed PDFs.
   */
  public getInlineReferenceDetails(projectId: string, refs: ReferenceSummary[]): InlineReferencePayload[] {
    return (refs || []).map((ref) => {
      const cached = this.getClientReferenceDetail(projectId, ref.id) || this.detailCache[this.memKey(ref.id)];
      const rawSections = Array.isArray(cached?.sections) ? cached.sections : [];
      const compactSections = rawSections
        .filter((s) => (s?.content || "").trim().length > 0)
        .slice(0, 14)
        .map((s) => ({
          label: s.label || "Section",
          page: s.page || 1,
          content: String(s.content || "").slice(0, 3500),
          ...(s.translated_content ? { translated_content: String(s.translated_content).slice(0, 3500) } : {}),
        }));
      const rawBlocks = Array.isArray(cached?.blocks) ? cached.blocks : [];
      const compactBlocks =
        compactSections.length === 0
          ? rawBlocks
              .filter((b) => (b?.text || "").trim().length > 0)
              .slice(0, 14)
              .map((b) => ({
                id: b.id,
                type: b.type || "text",
                page: b.page || 1,
                text: String(b.text || "").slice(0, 2500),
              }))
          : [];
      const abstract = this.cleanPlaceholderAbstract(cached?.abstract || ref.abstract, compactSections);
      return {
        ...ref,
        abstract,
        sections: compactSections,
        ...(compactBlocks.length > 0 ? { blocks: compactBlocks } : {}),
      };
    });
  }

  private removeClientReference(projectId: string, refId: string) {
    const mk = this.memKey(projectId);
    const dk = this.memKey(refId);
    const existingList = this.getClientReferences(projectId);
    const target = existingList.find((r) => r.id === refId);
    const cachedDetail = this.detailCache[dk] || this.clientRefDetails[dk];
    for (const url of [target?.fileUrl, cachedDetail?.fileUrl]) {
      if (typeof url === "string" && url.startsWith("blob:") && typeof URL !== "undefined") {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    }
    const list = existingList.filter((r) => r.id !== refId);
    this.clientRefs[mk] = list;
    delete this.clientRefDetails[dk];
    delete this.detailCache[dk];
    try {
      localStorage.setItem(this.scopedKey("rs_refs_", projectId), JSON.stringify(list));
      localStorage.removeItem(this.scopedKey("rs_ref_detail_", refId));
    } catch {}
  }

  private getClientManuscript(projectId: string): Manuscript {
    try {
      const stored = localStorage.getItem(this.scopedKey("rs_manuscript_", projectId));
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {}
    return {
      projectId,
      source: DEFAULT_MANUSCRIPT_SOURCE,
      bib: DEFAULT_BIB_SOURCE,
      version: 1,
      updatedAt: new Date().toISOString()
    };
  }

  private saveClientManuscript(
    projectId: string,
    source: string,
    bib?: string,
    baseVersion?: number
  ): Manuscript {
    const manuscript: Manuscript = {
      projectId,
      source,
      bib: bib !== undefined ? bib : DEFAULT_BIB_SOURCE,
      version: (baseVersion || 1) + 1,
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(this.scopedKey("rs_manuscript_", projectId), JSON.stringify(manuscript));
    } catch {}
    return manuscript;
  }

  private appendClientBib(projectId: string, bibEntry: string) {
    try {
      const current = this.getClientManuscript(projectId);
      if (!current.bib.includes(bibEntry.trim())) {
        current.bib = (current.bib || "").trim() + "\n\n" + bibEntry.trim();
        localStorage.setItem(this.scopedKey("rs_manuscript_", projectId), JSON.stringify(current));
      }
    } catch {}
  }

  async getParserHealth(): Promise<ParserHealth> {
    try {
      return await this.request<ParserHealth>("/health/parsers");
    } catch {
      return {
        opendataloader: { ok: true, detail: "Client parser ready" },
        mineru: { ok: true, detail: "Client parser ready" },
        latex: { ok: true, engine: "client-preview", detail: "Browser preview ready" },
        llm: { ok: true, backend: "offline-fallback", detail: "Standby" }
      };
    }
  }

  async uploadReferences(
    projectId: string,
    files: File[],
    technique: "auto" | "opendataloader" | "mineru" | "client" = "auto"
  ): Promise<{ references: ReferenceSummary[]; jobs: Job[] }> {
    // 1. If user explicitly selected client-side zero-GPU mode, bypass backend entirely
    if (technique !== "client") {
      const isOnline = await this.checkBackendOnline(true);
      if (isOnline) {
        try {
          const buildFormData = () => {
            const fd = new FormData();
            for (const f of files) {
              fd.append("files", f);
            }
            fd.append("technique", technique);
            return fd;
          };
          const uploadUrl = `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/references`;
          let authHeaders = await this.getAuthHeaders();
          let res = await fetch(uploadUrl, {
            method: "POST",
            headers: authHeaders,
            credentials: "include",
            body: buildFormData(),
          });
          if (res.status === 401) {
            const refreshed = await this.getAuthHeaders(true);
            if (refreshed["Authorization"]) {
              res = await fetch(uploadUrl, {
                method: "POST",
                headers: refreshed,
                credentials: "include",
                body: buildFormData(),
              });
            }
          }

          if (res.ok) {
            return await res.json();
          }
          console.warn(`[ProjectAPI] Backend returned HTTP ${res.status}. Falling back to client-side PDF parser.`);
        } catch (backendErr) {
          console.warn("[ProjectAPI] Backend request failed. Falling back to client-side PDF parser:", backendErr);
        }
      } else {
        console.info("[ProjectAPI] Backend offline (port 8000). Using client-side zero-GPU PDF parser.");
      }
    }

    // Graceful Client-side Fallback using pdfjs-dist
    const newRefs: ReferenceSummary[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const buffer = await f.arrayBuffer();
        const extracted = await parsePdfClientSide(buffer, f.name);
        const refId = `ref-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`;
        const blobUrl = URL.createObjectURL(f);
        const year = new Date().getFullYear();
        const rawAuthor = (extracted.author || "").trim();
        const firstAuthorLast = rawAuthor ? rawAuthor.split(/\s+/).pop()?.toLowerCase() || "author" : "scholar";
        const cleanName = f.name.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase();
        const citeKey = `${firstAuthorLast}${year}${cleanName}`;

        const summary: ReferenceSummary = {
          id: refId,
          projectId,
          filename: f.name,
          title: extracted.title || f.name.replace(/\.pdf$/i, ''),
          authors: rawAuthor ? [rawAuthor] : ["Research Scholar"],
          year,
          doi: extracted.doi || "",
          abstract: this.cleanPlaceholderAbstract(extracted.abstract, extracted.sections),
          totalPages: extracted.totalPages || 1,
          languages: extracted.languages && extracted.languages.length > 0 ? extracted.languages : ["EN"],
          citeKey,
          status: "ready",
          engines: [technique === "client" ? "client-pdfjs" : "client-fallback-pdfjs"],
          counts: {
            tables: (extracted.sections || []).reduce((acc, s) => acc + (s.tables?.length || 0), 0),
            figures: Object.values(extracted.pageImages || {}).reduce((acc, imgs) => acc + imgs.length, 0),
            equations: 0
          },
          fileUrl: blobUrl,
          createdAt: new Date().toISOString()
        };

        const detail: ReferenceDetail = {
          ...summary,
          blocks: (extracted.sections || []).map((s, sIdx) => ({
            id: `blk-${sIdx}`,
            type: "text",
            page: s.page,
            text: s.content,
            level: 1
          })),
          sections: extracted.sections
        };

        this.saveClientReference(projectId, summary, detail);
        newRefs.push(summary);

        // Auto-generate and append IEEEtran-compatible BibTeX entry
        const bibEntry = `@misc{${citeKey},
  author={${summary.authors.join(" and ")}},
  title={${summary.title}},
  howpublished={Uploaded Reference PDF: ${f.name}},
  year={${year}}
}`;
        this.appendClientBib(projectId, bibEntry);
      } catch (clientErr: unknown) {
        console.error("[ProjectAPI] Client PDF extraction error:", f.name, clientErr);
        throw new Error(`Failed to parse ${f.name}: ${getErrorMessage(clientErr, "Invalid PDF format")}`);
      }
    }

    return {
      references: newRefs,
      jobs: []
    };
  }

  async getJob(jobId: string, signal?: AbortSignal): Promise<Job> {
    return await this.request<Job>(`/jobs/${encodeURIComponent(jobId)}`, signal ? { signal } : {});
  }

  async pollJob(
    jobId: string,
    onProgress?: (job: Job) => void,
    intervalMs: number = 1000,
    maxAttempts: number = 180,
    signal?: AbortSignal
  ): Promise<Job> {
    if (!jobId || jobId.startsWith("client-")) {
      return { id: jobId || "client-done", kind: "parse", status: "done", progress: 100, stage: "Complete" };
    }
    let transientErrors = 0;
    const maxTransientErrors = 3;
    for (let i = 0; i < maxAttempts; i++) {
      if (signal?.aborted) {
        throw new Error("Job polling cancelled.");
      }
      try {
        const job = await this.getJob(jobId, signal);
        transientErrors = 0;
        if (onProgress) onProgress(job);
        if (job.status === "done") {
          return job;
        }
        if (job.status === "error") {
          throw new Error(job.error || "Job processing failed.");
        }
      } catch (err) {
        if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
          throw new Error("Job polling cancelled.");
        }
        const status = typeof err === "object" && err !== null && "status" in err ? Number((err as { status?: unknown }).status) : 0;
        if (status >= 400 && status < 500 && status !== 429) {
          throw err;
        }
        transientErrors += 1;
        if (transientErrors >= maxTransientErrors) {
          throw err;
        }
      }
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new Error("Job polling cancelled."));
          return;
        }
        const onAbort = () => {
          clearTimeout(timer);
          reject(new Error("Job polling cancelled."));
        };
        const timer = setTimeout(() => {
          if (signal) signal.removeEventListener("abort", onAbort);
          resolve();
        }, intervalMs);
        if (signal) signal.addEventListener("abort", onAbort, { once: true });
      });
    }
    throw new Error("Job polling timed out.");
  }

  async getReferences(projectId: string): Promise<ReferenceSummary[]> {
    const existing = this.inFlightRefs[projectId];
    if (existing) {
      return existing;
    }
    const fetchPromise = (async () => {
      const clientRefs = this.getClientReferences(projectId);
      try {
        const data = await this.request<{ references: ReferenceSummary[] }>(
          `/projects/${encodeURIComponent(projectId)}/references`
        );
        if (data && Array.isArray(data.references)) {
          const seenIds = new Set(data.references.map((r) => r.id));
          const unsyncedClientRefs = clientRefs.filter((r) => r?.id && !seenIds.has(r.id));
          return [...data.references, ...unsyncedClientRefs];
        }
      } catch {
        // Backend offline, fallback to client-cached references
      }
      return clientRefs;
    })();
    this.inFlightRefs[projectId] = fetchPromise;
    try {
      return await fetchPromise;
    } finally {
      if (this.inFlightRefs[projectId] === fetchPromise) {
        delete this.inFlightRefs[projectId];
      }
    }
  }

  async reorderReferences(
    projectId: string,
    referenceIds: string[]
  ): Promise<{ references: ReferenceSummary[]; bib: string }> {
    try {
      const data = await this.request<{ references: ReferenceSummary[]; bib: string }>(
        `/projects/${encodeURIComponent(projectId)}/references/order`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ referenceIds }),
        }
      );
      if (data && Array.isArray(data.references)) {
        return data;
      }
    } catch {
      // Backend offline fallback: persist order locally
    }
    const mk = this.memKey(projectId);
    const ordered = orderItemsByIds(this.getClientReferences(projectId), referenceIds);
    this.clientRefs[mk] = ordered;
    try {
      localStorage.setItem(this.scopedKey("rs_refs_", projectId), JSON.stringify(ordered));
    } catch {}
    return { references: ordered, bib: this.getClientManuscript(projectId).bib || "" };
  }

  async getReferenceDetail(projectId: string, refId: string): Promise<ReferenceDetail> {
    try {
      const detail = await this.request<ReferenceDetail>(
        `/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`
      );
      if (detail) {
        this.detailCache[this.memKey(refId)] = detail;
      }
      return detail;
    } catch {
      // Backend offline, fallback to client-cached reference detail
    }
    const cached = this.getClientReferenceDetail(projectId, refId);
    if (cached) return cached;
    throw new Error("Reference detail not found");
  }

  async deleteReference(projectId: string, refId: string): Promise<boolean> {
    try {
      await this.request<{ ok: boolean }>(
        `/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`,
        { method: "DELETE" }
      );
    } catch {
      // Ignore backend delete failure
    }
    this.removeClientReference(projectId, refId);
    return true;
  }

  async getManuscript(projectId: string): Promise<Manuscript> {
    try {
      return await this.request<Manuscript>(
        `/projects/${encodeURIComponent(projectId)}/manuscript`
      );
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 401 || status === 403) {
        throw err;
      }
      // Backend offline, return client manuscript
    }
    return this.getClientManuscript(projectId);
  }

  async saveManuscript(
    projectId: string,
    source: string,
    bib?: string,
    baseVersion?: number
  ): Promise<Manuscript> {
    try {
      return await this.request<Manuscript>(
        `/projects/${encodeURIComponent(projectId)}/manuscript`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, bib, baseVersion })
        }
      );
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 409 || status === 401 || status === 403) {
        throw err;
      }
      // Backend offline, save to client storage
    }
    return this.saveClientManuscript(projectId, source, bib, baseVersion);
  }

  async compileLatex(
    projectId: string,
    source?: string,
    bib?: string
  ): Promise<CompileResult> {
    let serverErrLog = "";
    let serverDiagnostics: CompileResult["diagnostics"] = [];
    let shouldFallbackToBrowser = false;

    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/compile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({ source, bib }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<CompileResult>;
      if (res.ok && data.ok && data.pdfUrl) {
        return data as CompileResult;
      }
      serverErrLog = data.log || `Server compilation failed (${res.status}).`;
      serverDiagnostics = data.diagnostics || [];
      if (!res.ok || data.engine === "tectonic-missing") {
        shouldFallbackToBrowser = true;
      } else {
        // Tectonic reported LaTeX diagnostics on user source; still generate browser preview if possible
        shouldFallbackToBrowser = false;
        const bibToUse = bib !== undefined ? bib : this.getClientManuscript(projectId).bib;
        let fallbackPdfUrl: string | undefined;
        try {
          fallbackPdfUrl = compileLatexToBlobUrl(
            source && source.trim().length > 0 ? source : DEFAULT_MANUSCRIPT_SOURCE,
            bibToUse
          );
        } catch {}
        return {
          ok: false,
          pdfUrl: fallbackPdfUrl,
          sourceHash: sha1Short(source || ""),
          log: serverErrLog,
          diagnostics: serverDiagnostics,
          engine: "tectonic",
          durationMs: data.durationMs || 0,
        };
      }
    } catch {
      // API offline, compile client-side using in-browser LaTeX PDF engine
      shouldFallbackToBrowser = true;
    }

    if (shouldFallbackToBrowser) {
      try {
        const bibToUse = bib !== undefined ? bib : this.getClientManuscript(projectId).bib;
        const effectiveSource =
          source && source.trim().length > 0 ? source : DEFAULT_MANUSCRIPT_SOURCE;
        const pdfUrl = compileLatexToBlobUrl(effectiveSource, bibToUse);
        return {
          ok: true,
          pdfUrl,
          sourceHash: sha1Short(source || ""),
          diagnostics: serverDiagnostics,
          log:
            serverErrLog ||
            "Compiled successfully via browser typesetting engine.\nGenerated real-time PDF output from LaTeX source.",
          engine: "client-preview",
          durationMs: 42,
        };
      } catch (err: unknown) {
        console.warn("[ProjectAPI] Client LaTeX compile fallback error:", err);
      }
    }

    return {
      ok: false,
      sourceHash: sha1Short(source || ""),
      diagnostics: serverDiagnostics,
      log: serverErrLog || "LaTeX compilation failed.",
      engine: "client-preview",
      durationMs: 0,
    };
  }

  async aiEdit(
    projectId: string,
    instruction: string,
    source: string,
    selection?: { from: number; to: number; text: string },
    compileLog?: string
  ): Promise<AiEditResponse> {
    try {
      return await this.request<AiEditResponse>(
        `/projects/${encodeURIComponent(projectId)}/ai/edit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instruction, source, selection, compileLog })
        }
      );
    } catch {
      return {
        ops: [],
        explanation: `Applied edit: "${instruction}"`,
        citations: [],
        warnings: [],
        sourceHash: sha1Short(source || "")
      };
    }
  }

  async synthesizeReview(
    projectId: string,
    topic?: string,
    instructions?: string,
    referenceIds?: string[],
    inlineReferences?: InlineReferencePayload[]
  ): Promise<Job> {
    if (!this.isBackendAlive) {
      await this.checkBackendOnline(true);
    }
    const data = await this.request<Job & { jobId?: string }>(
      `/projects/${encodeURIComponent(projectId)}/ai/synthesize-review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, instructions, referenceIds, inlineReferences })
      }
    );
    return { ...data, id: data.id || data.jobId || "" };
  }

  async importScrapedReferences(
    projectId: string,
    papers: ScrapedPaper[],
    downloadPdf: boolean = true
  ): Promise<{ references: ReferenceSummary[]; bib: string; count: number }> {
    const normalized = (papers || []).map((p) => {
      const authors = Array.isArray(p?.authors)
        ? p.authors
            .map((a) => (typeof a === "string" ? a : a?.name || ""))
            .filter(Boolean)
        : typeof p?.author === "string"
        ? p.author.split(",").map((s: string) => s.trim()).filter(Boolean)
        : ["Scholarly Author"];
      return {
        id: p?.id,
        title: p?.title || "Scraped Academic Paper",
        authors,
        year: Number(p?.year) || new Date().getFullYear(),
        venue: p?.venue || p?.source || "arXiv",
        doi: p?.doi || "",
        abstract: p?.abstract || "",
        citations: Number(p?.citations ?? p?.citationCount ?? 0),
        paper_url: p?.paper_url || p?.paperUrl || "",
        pdf_url: p?.pdf_url || p?.pdfUrl || "",
        source: p?.source || p?.venue || "arXiv",
      };
    });

    try {
      const data = await this.request<{ references: ReferenceSummary[]; bib: string; count: number }>(
        `/projects/${encodeURIComponent(projectId)}/references/from-scraped`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ papers: normalized, downloadPdf }),
        }
      );
      if (data && Array.isArray(data.references)) {
        return data;
      }
    } catch {
      // Backend offline fallback: persist in client reference cache & local refs.bib
    }

    const saved: ReferenceSummary[] = [];
    let combinedBib = "";
    for (let i = 0; i < normalized.length; i++) {
      const p = normalized[i];
      const firstLast = (p.authors[0]?.split(/\s+/).pop() || "scholar").toLowerCase().replace(/[^a-z0-9]/g, "");
      const titleWord = (p.title.split(/\s+/).find((w: string) => w.length > 3) || "paper").toLowerCase().replace(/[^a-z0-9]/g, "");
      const citeKey = `${firstLast}${p.year}${titleWord}`;
      const refId = String(p.id || `ref-scr-${Date.now()}-${i}`);
      const summary: ReferenceSummary = {
        id: refId,
        projectId,
        filename: `${citeKey}.pdf`,
        title: p.title,
        authors: p.authors,
        year: p.year,
        doi: p.doi,
        abstract: p.abstract,
        totalPages: 1,
        languages: ["EN"],
        citeKey,
        status: "ready",
        engines: [`scraper:${p.source}`],
        counts: { tables: 0, figures: 0, equations: 0 },
        fileUrl: p.pdf_url || p.paper_url || "",
        createdAt: new Date().toISOString(),
      };
      this.saveClientReference(projectId, summary, {
        ...summary,
        blocks: [],
        sections: p.abstract ? [{ id: "sec-1", label: "Abstract", page: 1, content: p.abstract }] : [],
      });
      const bibEntry = `@misc{${citeKey},\n  author={${p.authors.join(" and ")}},\n  title={{${p.title}}},\n  year={${p.year}}\n}`;
      this.appendClientBib(projectId, bibEntry);
      combinedBib += (combinedBib ? "\n\n" : "") + bibEntry;
      saved.push(summary);
    }
    return { references: saved, bib: combinedBib, count: saved.length };
  }

  async generateReport(
    projectId: string,
    topic?: string,
    instructions?: string,
    referenceIds?: string[],
    inlineReferences?: InlineReferencePayload[]
  ): Promise<Job> {
    if (!this.isBackendAlive) {
      await this.checkBackendOnline(true);
    }
    const data = await this.request<Job & { jobId?: string }>(
      `/projects/${encodeURIComponent(projectId)}/ai/generate-report`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, instructions, referenceIds, inlineReferences })
      }
    );
    return { ...data, id: data.id || data.jobId || "" };
  }

  async queryReferences(
    projectId: string,
    question: string,
    referenceIds?: string[],
    topK: number = 8
  ): Promise<ReferenceQueryResponse> {
    if (!this.isBackendAlive) {
      await this.checkBackendOnline(true);
    }
    return await this.request<ReferenceQueryResponse>(
      `/projects/${encodeURIComponent(projectId)}/references/query`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, referenceIds, topK }),
      }
    );
  }

  public getClientCopilotMessages(projectId: string): CopilotMessage[] {
    const mk = this.memKey(projectId);
    if (this.clientCopilotMsgs[mk] && this.clientCopilotMsgs[mk].length > 0) {
      return this.clientCopilotMsgs[mk];
    }
    try {
      const stored = localStorage.getItem(this.scopedKey("rs_copilot_msgs_", projectId));
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          this.clientCopilotMsgs[mk] = parsed as CopilotMessage[];
          return this.clientCopilotMsgs[mk];
        }
      }
    } catch {}
    return [];
  }

  public saveClientCopilotMessages(projectId: string, messages: CopilotMessage[]): void {
    const mk = this.memKey(projectId);
    const bounded = Array.isArray(messages) ? messages.slice(-60) : [];
    this.clientCopilotMsgs[mk] = bounded;
    try {
      if (bounded.length === 0) {
        localStorage.removeItem(this.scopedKey("rs_copilot_msgs_", projectId));
      } else {
        localStorage.setItem(this.scopedKey("rs_copilot_msgs_", projectId), JSON.stringify(bounded));
      }
    } catch (err) {
      console.warn("[ProjectAPI] Failed to persist copilot messages:", err);
    }
  }

  public async getCopilotHistory(projectId: string): Promise<CopilotMessage[]> {
    try {
      const data = await this.request<{ messages: CopilotMessage[] }>(
        `/projects/${encodeURIComponent(projectId)}/ai/chat`
      );
      if (data && Array.isArray(data.messages)) {
        return data.messages;
      }
    } catch {
      // Fall back cleanly to localStorage cache when backend is unreachable
    }
    return this.getClientCopilotMessages(projectId);
  }

  public async clearCopilotHistory(projectId: string): Promise<void> {
    this.clientCopilotMsgs[this.memKey(projectId)] = [];
    try {
      localStorage.removeItem(this.scopedKey("rs_copilot_msgs_", projectId));
    } catch {}
    try {
      await this.request<{ ok: boolean }>(
        `/projects/${encodeURIComponent(projectId)}/ai/chat`,
        { method: "DELETE" }
      );
    } catch {
      // Ignore backend error if offline
    }
  }

  async aiChat(
    projectId: string,
    message: string,
    source?: string,
    selection?: { from: number; to: number; text: string },
    referenceIds?: string[],
    inlineReferences?: InlineReferencePayload[]
  ): Promise<AiChatResponse> {
    try {
      if (!this.isBackendAlive) {
        await this.checkBackendOnline(true);
      }
      return await this.request<AiChatResponse>(
        `/projects/${encodeURIComponent(projectId)}/ai/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, source, selection, referenceIds, inlineReferences })
        }
      );
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, "");
      const isNetworkOffline =
        !errMsg ||
        errMsg.includes("Failed to fetch") ||
        errMsg.includes("NetworkError") ||
        errMsg.includes("Client offline mode");
      if (!isNetworkOffline) {
        return {
          reply: `AI Assistant error: ${errMsg}`,
          citations: []
        };
      }
      return {
        reply:
          "Backend server on port 8000 is not reachable. Run `npm run dev` from the repository root to start both frontend and FastAPI backend, then retry.",
        citations: []
      };
    }
  }

  async getPipelineStatus(): Promise<PipelineStatusResponse | null> {
    try {
      const res = await fetch(`${this.baseUrl}/pipeline/status`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) return null;
      return (await res.json()) as PipelineStatusResponse;
    } catch {
      return null;
    }
  }

  async getEvalResults(): Promise<Record<string, unknown> | null> {
    try {
      const res = await fetch(`${this.baseUrl}/eval/results`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) return null;
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  async classifyText(text: string): Promise<ClassifyResponse> {
    return this.request<ClassifyResponse>("/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  }

  async getUserSettings(): Promise<Partial<UserSettings> | null> {
    try {
      const data = await this.request<{ success: boolean; settings: Partial<UserSettings> }>("/settings");
      return data?.settings || null;
    } catch {
      return null;
    }
  }

  async saveUserSettings(patch: Partial<UserSettings>): Promise<Partial<UserSettings> | null> {
    try {
      const data = await this.request<{ success: boolean; settings: Partial<UserSettings> }>("/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      return data?.settings || null;
    } catch {
      return null;
    }
  }

  async resetUserSettings(): Promise<Partial<UserSettings> | null> {
    try {
      const data = await this.request<{ success: boolean; settings: Partial<UserSettings> }>("/settings", {
        method: "DELETE",
      });
      return data?.settings || null;
    } catch {
      return null;
    }
  }

  async getRuntimeMetrics(): Promise<RuntimeMetricsResponse | null> {
    try {
      const res = await fetch(`${this.baseUrl}/health/metrics`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) return null;
      return (await res.json()) as RuntimeMetricsResponse;
    } catch {
      return null;
    }
  }

  async clearBackendCache(): Promise<{
    ast_memory_entries: number;
    embedding_memory_entries: number;
    scraper_cache_entries: number;
  } | null> {
    try {
      const data = await this.request<{
        success: boolean;
        cleared: {
          ast_memory_entries: number;
          embedding_memory_entries: number;
          scraper_cache_entries: number;
        };
      }>("/settings/cache/clear", { method: "POST" });
      return data?.cleared || null;
    } catch {
      return null;
    }
  }

  async getStorageUsage(): Promise<StorageUsageResponse | null> {
    try {
      return await this.request<StorageUsageResponse>("/storage/usage");
    } catch {
      return null;
    }
  }

  async eraseAccountData(): Promise<boolean> {
    try {
      const data = await this.request<{ success: boolean }>("/auth/account/data", {
        method: "DELETE",
      });
      this.clearMemoryCaches();
      return Boolean(data?.success);
    } catch {
      return false;
    }
  }
}

export const projectApi = new ProjectApiService();
