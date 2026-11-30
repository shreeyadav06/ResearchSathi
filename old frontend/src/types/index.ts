/**
 * ResearchSathi — Master TypeScript Type Definitions
 * Strict types for multi-lingual academic literature, research reports,
 * conversation memory, and application routing.
 * No emojis used throughout.
 */

export type LanguageCode = "EN" | "DE" | "FR" | "ES" | "JA" | "HI" | "ZH";

export type ActivePage = "assistant" | "search" | "benchmark" | "workspace" | "tasks" | "history";

export const PAGE_ROUTES: Record<ActivePage, string> = {
  assistant: "/active-document-assistant",
  workspace: "/split-academic-workspace",
  benchmark: "/cross-lingual-model-evaluation",
  tasks: "/extracted-prisma-tasks",
  history: "/session-history",
  search: "/corpus-search",
};

export const ROUTE_PAGES: Record<string, ActivePage> = {
  "/active-document-assistant": "assistant",
  "/split-academic-workspace": "workspace",
  "/cross-lingual-model-evaluation": "benchmark",
  "/extracted-prisma-tasks": "tasks",
  "/session-history": "history",
  "/corpus-search": "search",
};

export const getPageFromPath = (path: string): ActivePage => {
  const clean = path.replace(/\/$/, "");
  if (clean.startsWith("/workspace")) {
    return "workspace";
  }
  return ROUTE_PAGES[clean] || "workspace";
};

export type ContentViewMode = "pdf" | "summary" | "report" | "draft";

export interface UploadProgressState {
  isUploading: boolean;
  fileName: string;
  progress: number;
  stage: string;
  stepIndex: number;
}

export interface Citation {
  id: number;
  text: string;
  page?: number;
  section?: string;
  orientation?: "portrait" | "landscape";
  paperId?: string;
  documentId?: string;
  paperTitle?: string;
  authors?: string;
  year?: number;
  doi?: string;
  language?: string;
  snippetText?: string;
}

export interface FormattedTable {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
}

export interface PaperSection {
  id: string;
  label: string;
  content: string;
  page?: number;
  images?: string[];
  tables?: FormattedTable[];
}

export interface AcademicPaper {
  id: string;
  title: string;
  author: string;
  affiliation: string;
  languages: LanguageCode[];
  totalPages: number;
  currentPage: number;
  doi: string;
  abstract: string;
  sections: PaperSection[];
  references?: string[];
  pageImages?: Record<number, string[]>;
  orientation?: "portrait" | "landscape";
  aspectRatio?: number;
}

export interface ReportSubSection {
  id: string;
  title: string;
  isExpanded?: boolean;
  content?: string;
  bullets?: string[];
}

export interface ReportSection {
  id: string;
  title: string;
  isExpanded?: boolean;
  content?: string;
  subSections?: ReportSubSection[];
}

export interface ResearchReport {
  id: string;
  documentId: string;
  title: string;
  date: string;
  lead: string;
  abstract: string;
  sections: ReportSection[];
}

export interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  timestamp: string;
  text: string;
  citations?: Citation[];
  model?: string;
  detectedLanguage?: string;
}

export interface ResearchSession {
  id: string;
  title: string;
  fullTitle: string;
  status: "active" | "inactive";
  documentId: string;
}

export interface ModelBenchmarkResult {
  modelName: string;
  zeroShotF1: number;
  crossLingualTransferRate: number;
  latencyMs: number;
  supportedLanguages: number;
}

export interface PersistentSession {
  id: string;
  title: string;
  activeDocumentId: string;
  mode: "qa" | "authoring";
  createdAt: string;
  updatedAt: string;
  projectId?: string;
  userId?: string;
  messageCount?: number;
  lastMessagePreview?: string;
  messages?: ChatMessage[];
}

export interface WebVerifyResult {
  claim: string;
  verified: boolean;
  source: string;
  details?: any;
  confidence: number;
  scholarlyHits?: Array<{
    doi: string;
    title: string;
    authors: string[];
    venue: string;
    year: number;
    verified: boolean;
    source: string;
  }>;
}

export interface PaperExportPayload {
  title: string;
  abstract: string;
  sections?: Array<{
    id: string;
    title: string;
    content: string;
    images?: Array<{ src: string; caption?: string } | string>;
  }>;
  keywords?: string[];
  authors?: string;
  citations?: any[];
  style: "ieee" | "acm" | "springer";
  format: "docx" | "latex" | "markdown";
}
