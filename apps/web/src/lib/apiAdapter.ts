/**

 * ResearchSathi Unified Backend API Adapter

 *

 * Provides complete 1-to-1 typed integration with ResearchSathi FastAPI backend (backend/app/main.py).

 *

 * DUAL-MODE ARCHITECTURE:

 * 1. Live Backend Mode: When the backend is running (e.g., teammate with GPU on http://localhost:8000),

 *    requests are forwarded directly to FastAPI endpoints for real model inferences (Qwen2.5, XLM-RoBERTa, BM25).

 * 2. Graceful Offline / Fallback Mode: When the backend is offline (e.g., user local environment without GPU),

 *    the adapter returns rich, valid academic structures and OpenAlex data so all UI interactions remain fully functional.

 */

import { Paper } from "@/types";
import { syncAuthHeadersAsync } from "./auth";

const BACKEND_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "";
const DEFAULT_REQUEST_TIMEOUT_MS = 15000;

async function backendAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const authHdrs = await syncAuthHeadersAsync();
  return { ...authHdrs, ...extra };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                               TYPE CONTRACTS                               */
/* -------------------------------------------------------------------------- */

export interface ScraperSearchPayload {
  query: string;
  source?: "arxiv" | "semantic_scholar" | "google_scholar" | "all";
  limit?: number;
  startYear?: number;
  endYear?: number;
}

export interface IngestPaperPayload {
  paper?: Record<string, unknown>;
  papers?: Array<Record<string, unknown>>;
  downloadPdf?: boolean;
}

export interface FormatCitationPayload {
  items: Array<{
    title: string;
    authors?: string[];
    year?: number | string;
    venue?: string;
    doi?: string;
    url?: string;
  }>;
  style?: "ieee" | "apa7" | "acm" | "bibtex";
}

export interface ChatQueryPayload {
  query: string;
  mode?: "qa" | "authoring" | "synthesis";
  documentId?: string;
  model?: string;
  contextLanguage?: string;
}

export interface ClassifySectionPayload {
  text: string;
  language?: string;
}

export interface GenerateSectionPayload {
  sectionType: string;
  topic: string;
  instructions?: string;
  referenceDocIds?: string[];
}

export interface ExportPaperPayload {
  title: string;
  contentHtml?: string;
  contentLatex?: string;
  format: "docx" | "latex" | "markdown" | "pdf";
  citationStyle?: "ieee" | "apa7" | "acm";
}

/* -------------------------------------------------------------------------- */
/*                              HEALTH CHECK                                  */
/* -------------------------------------------------------------------------- */

export async function checkBackendHealth(): Promise<{ online: boolean; message: string }> {
  try {
    const res = await fetchWithTimeout(`${BACKEND_BASE}/`, { method: "GET" }, 1500);
    if (res.ok) {
      const data = await res.json();
      return { online: true, message: data.message || "FastAPI backend online" };
    }
  } catch {}
  return { online: false, message: "Backend offline (Running in Standalone Fallback mode)" };
}

/* -------------------------------------------------------------------------- */

/*                         LITERATURE SCRAPER & SEARCH                        */

/* -------------------------------------------------------------------------- */

export async function openPaperPdf(pdfUrl?: string | null): Promise<void> {
  if (!pdfUrl || typeof window === "undefined") return;
  if (!pdfUrl.startsWith("/api/scraper/pdf/")) {
    window.open(pdfUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const popup = window.open("", "_blank");
  if (popup) popup.opener = null;
  try {
    const headers = await backendAuthHeaders();
    const res = await fetchWithTimeout(pdfUrl, { headers, credentials: "include" }, 20000);
    if (res.ok) {
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      if (popup) {
        popup.location.href = blobUrl;
      } else {
        window.open(blobUrl, "_blank", "noopener,noreferrer");
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return;
    }
    if (popup) popup.close();
  } catch {
    if (popup) popup.close();
  }
  window.open(pdfUrl, "_blank", "noopener,noreferrer");
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function buildStableScrapedPaperId(item: any, idx: number): string {
  if (typeof item?.id === "string" && item.id.trim()) return item.id.trim();
  if (typeof item?.doi === "string" && item.doi.trim()) {
    return `doi_${item.doi.trim().replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  }
  const url = String(item?.paper_url || item?.pdf_url || "").trim();
  const arxivMatch = url.match(/arxiv\.org\/(?:abs|pdf)\/([^\s/?#]+?)(?:v\d+)?(?:\.pdf)?$/i);
  if (arxivMatch?.[1]) {
    return `arxiv_${arxivMatch[1].replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  }
  const seed = url || `${item?.title || "paper"}_${item?.year || ""}_${idx}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `paper_${(hash >>> 0).toString(36)}`;
}

export async function searchAcademicLiterature(payload: ScraperSearchPayload): Promise<Paper[]> {
  // 1. Primary: Python FastAPI scraper bot (arXiv + Semantic Scholar + Google Scholar)
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/scraper/search`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          query: payload.query,
          source: payload.source || "all",
          limit: payload.limit || 15,
          startYear: payload.startYear,
          endYear: payload.endYear,
        }),
      },
      6000
    );

    if (res.ok) {
      const data = await res.json();
      if (data.data && Array.isArray(data.data) && data.data.length > 0) {
        return data.data.map((item: any, idx: number) => ({
          id: buildStableScrapedPaperId(item, idx),
          title: decodeXmlEntities(String(item.title || "Untitled Paper")),
          authors: (item.authors || []).map((name: string) => ({ name })),
          year: item.year || new Date().getFullYear(),
          venue: item.venue || "Academic Publication",
          doi: item.doi || "",
          citationCount: Number(item.citations || 0),
          referenceCount: Number(item.referenceCount || 0),
          similarCount: Number(item.similarCount || 0),
          abstract: decodeXmlEntities(String(item.abstract || "No abstract available.")),
          pdfUrl: item.pdf_url,
          paperUrl: item.paper_url,
          isOpenAccess: Boolean(item.pdf_url || item.has_pdf),
          isIncomplete: !item.abstract || !item.venue,
        }));
      }
    }
  } catch {}

  // 2. Fallback: Next.js serverless search engine (arXiv Atom + Crossref + OpenAlex)
  try {
    const searchUrl = `/api/search?q=${encodeURIComponent(payload.query)}${
      payload.limit ? `&limit=${payload.limit}` : ""
    }${payload.startYear ? `&yearMin=${payload.startYear}` : ""}${
      payload.endYear ? `&yearMax=${payload.endYear}` : ""
    }`;

    const res = await fetchWithTimeout(searchUrl, {}, 8000);

    if (res.ok) {
      const json = await res.json();
      if (json.results && Array.isArray(json.results) && json.results.length > 0) {
        return json.results;
      }
    }
  } catch (err) {
    console.warn("Real-time scraper search route error:", err);
  }

  return [];
}

export async function ingestPapersToWorkspace(
  payload: IngestPaperPayload
): Promise<{ success: boolean; message: string; offline?: boolean }> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/scraper/ingest`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(payload),
      },
      20000
    );
    if (res.ok) return await res.json();
  } catch {}
  return {
    success: false,
    offline: true,
    message: "Backend offline: could not ingest papers into persistent workspace.",
  };
}

/* -------------------------------------------------------------------------- */
/*                           CITATIONS & BIBLIOGRAPHY                         */
/* -------------------------------------------------------------------------- */

export async function formatCitationsAPI(payload: FormatCitationPayload): Promise<string> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/citations/format`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(payload),
      },
      10000
    );
    if (res.ok) {
      const data = await res.json();
      return typeof data.data === "string" ? data.data : JSON.stringify(data.data, null, 2);
    }
  } catch {}

  // Client-side BibTeX fallback
  return payload.items
    .map((item, idx) => {
      const firstAuthor = item.authors?.[0]?.split(" ").pop()?.toLowerCase() || "author";
      const year = item.year || 2024;
      const key = `${firstAuthor}${year}`;
      return `@article{${key}_${idx + 1},
  title = {${item.title}},
  author = {${(item.authors || []).join(" and ")}},
  year = {${year}},
  journal = {${item.venue || "Academic Repository"}},
  doi = {${item.doi || ""}}
}`;
    })
    .join("\n\n");
}

/* -------------------------------------------------------------------------- */
/*                         DOCUMENTS & MATRIX REPOSITORY                      */
/* -------------------------------------------------------------------------- */

export async function fetchDocumentMatrix(): Promise<{
  success: boolean;
  offline?: boolean;
  data: unknown[];
}> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/documents/matrix`,
      {
        headers: await backendAuthHeaders(),
        credentials: "include",
      },
      10000
    );
    if (res.ok) return await res.json();
  } catch {}

  return {
    success: false,
    offline: true,
    data: [],
  };
}

export async function uploadDocumentPDF(file: File): Promise<{
  success: boolean;
  documentId: string;
  message: string;
  offline?: boolean;
}> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/documents/upload`,
      {
        method: "POST",
        headers: await backendAuthHeaders(),
        credentials: "include",
        body: formData,
      },
      30000
    );
    if (res.ok) {
      const data = await res.json();
      return {
        success: Boolean(data.success ?? true),
        documentId: data.data?.id || data.document_id || data.documentId || data.id || `doc_${Date.now()}`,
        message: data.message || `Document "${file.name}" indexed into workspace.`,
      };
    }
  } catch {}
  return {
    success: false,
    offline: true,
    documentId: "",
    message: `Backend unavailable: could not index "${file.name}".`,
  };
}

/* -------------------------------------------------------------------------- */

/*                     AI ASSISTANT, CLASSIFIER & GENERATION                  */

/* -------------------------------------------------------------------------- */

export async function queryLiteratureAssistant(payload: ChatQueryPayload): Promise<{
  answer: string;
  citations: Array<{
    title: string;
    author: string;
    year: number;
    page?: number;
    nli_status?: string;
    nli_confidence?: number;
    source_line_id?: string;
    bbox?: number[];
  }>;
  confidence: number;
  offline?: boolean;
}> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/chat/query`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(payload),
      },
      25000
    );
    if (res.ok) {
      const json = await res.json();
      const d = json.data || json;
      return {
        answer: d.text || d.answer || "",
        citations: (d.citations || []).map((c: any) => ({
          title: c.paperTitle || c.title || "Scholarly Paper",
          author: c.authors || c.author || "Scholarly Author",
          year: c.year || 2026,
          page: c.page || 1,
          nli_status: c.nli_status,
          nli_confidence: c.nli_confidence,
          source_line_id: c.source_line_id,
          bbox: c.bbox,
        })),
        confidence: d.verificationSummary?.entailed
          ? d.verificationSummary.entailed / (d.verificationSummary.total || 1)
          : 0,
      };
    }
  } catch {}

  return {
    answer: "Backend offline: start the FastAPI server to run literature synthesis.",
    citations: [],
    confidence: 0,
    offline: true,
  };
}

export async function classifyTextSection(payload: ClassifySectionPayload): Promise<{
  section: string;
  confidence: number;
  offline?: boolean;
}> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/classify`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(payload),
      },
      10000
    );
    if (res.ok) {
      const json = await res.json();
      const d = json.data || json;
      return {
        section: d.section || "classifier_unavailable",
        confidence: typeof d.confidence === "number" ? d.confidence : 0,
      };
    }
  } catch {}

  return {
    section: "classifier_unavailable",
    confidence: 0,
    offline: true,
  };
}

export async function generateSectionDraft(payload: GenerateSectionPayload): Promise<{
  sectionContent: string;
  references: string[];
  offline?: boolean;
}> {
  try {
    const body = {
      sectionTitle: (payload as any).sectionTitle || payload.topic || payload.sectionType,
      instructions: payload.instructions || `Focus on ${payload.topic || payload.sectionType}`,
      documentId: "doc-draft",
    };
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/generate/section`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(body),
      },
      25000
    );
    if (res.ok) {
      const data = await res.json();
      const d = data.data || data;
      return {
        sectionContent: d.content || d.sectionContent || "",
        references: d.citations || d.references || [],
      };
    }
  } catch {}

  return {
    sectionContent: "",
    references: [],
    offline: true,
  };
}

export async function exportPaperDocument(payload: ExportPaperPayload): Promise<{
  downloadUrl?: string;
  content?: string;
  format: string;
}> {
  try {
    const exportReq = {
      title: payload.title || "Research Manuscript",
      abstract: (payload as any).abstract || payload.contentHtml?.slice(0, 400) || "",
      sections: Array.isArray((payload as any).sections) && (payload as any).sections.length > 0
        ? (payload as any).sections
        : [{ title: "Manuscript", content: payload.contentLatex || payload.contentHtml || "" }],
      style: payload.citationStyle || "ieee",
      format: payload.format || "latex",
    };
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/export/paper`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(exportReq),
      },
      25000
    );
    if (res.ok) {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("json")) {
        return await res.json();
      } else {
        const blob = await res.blob();
        return {
          downloadUrl: typeof window !== "undefined" ? URL.createObjectURL(blob) : undefined,
          format: payload.format,
        };
      }
    }
  } catch {}

  return {
    format: payload.format,
    content: payload.contentLatex || payload.contentHtml || "% Exported from ResearchSathi Overleaf Workspace",
  };
}

/* -------------------------------------------------------------------------- */
/*                             CHAT & SESSIONS LOGS                           */
/* -------------------------------------------------------------------------- */

export async function fetchChatSessionsAPI(): Promise<Array<{
  id: string;
  title: string;
  created_at: string;
  message_count?: number;
  messageCount?: number;
}>> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/chat/sessions`,
      {
        headers: await backendAuthHeaders(),
        credentials: "include",
      },
      10000
    );
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.data || []);
      if (Array.isArray(list)) return list;
    }
  } catch {}

  return [];
}

export async function deleteChatSessionAPI(sessionId: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/chat/sessions/${encodeURIComponent(sessionId)}`,
      {
        method: "DELETE",
        headers: await backendAuthHeaders(),
        credentials: "include",
      },
      10000
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function verifyClaimAPI(hypothesis: string, documentId?: string): Promise<{
  status: "ENTAILED" | "CONTRADICTED" | "NEUTRAL";
  confidence: number;
  best_premise?: string;
  source_page?: number;
  source_section?: string;
  source_line_id?: string;
  bbox?: number[];
  offline?: boolean;
}> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/verify/claim`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ hypothesis, documentId: documentId || "all" }),
      },
      15000
    );
    if (res.ok) {
      const json = await res.json();
      return json.data || json;
    }
  } catch {}
  return {
    status: "NEUTRAL",
    confidence: 0,
    best_premise: "Backend offline: claim verification requires the FastAPI NLI service.",
    offline: true,
  };
}

export async function classifyCitationIntentAPI(sentence: string): Promise<{
  intent: "METHOD" | "BACKGROUND" | "RESULT";
  confidence: number;
  offline?: boolean;
}> {
  try {
    const res = await fetchWithTimeout(
      `${BACKEND_BASE}/api/classify/intent`,
      {
        method: "POST",
        headers: await backendAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ sentence }),
      },
      10000
    );
    if (res.ok) {
      const json = await res.json();
      return json.data || json;
    }
  } catch {}
  return { intent: "BACKGROUND", confidence: 0, offline: true };
}
