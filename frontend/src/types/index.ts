/**
 * ResearchSathi — Master TypeScript Type Definitions
 * Strict types for multi-lingual academic literature, research reports,
 * conversation memory, and application routing.
 * No emojis used throughout.
 */

export type LanguageCode = "EN" | "DE" | "FR" | "ES" | "JA" | "HI" | "ZH";

export type ActivePage = "assistant" | "search" | "benchmark" | "workspace";

export type ContentViewMode = "pdf" | "summary" | "report";

export interface Citation {
  id: number;
  text: string;
  page?: number;
  section?: string;
}

export interface PaperSection {
  id: string;
  label: string;
  content: string;
  page?: number;
  images?: string[];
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
