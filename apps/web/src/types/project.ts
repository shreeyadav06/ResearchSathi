export type JobStatus = "queued" | "running" | "done" | "error";

export interface JobResult {
  review?: string;
  source?: string;
  bib?: string;
  citations?: string[];
  warnings?: string[];
  referenceCount?: number;
  citationsCount?: number;
  tablesCount?: number;
  mode?: string;
  references?: ReferenceSummary[];
  [key: string]: unknown;
}

export interface Job {
  id: string;
  kind: "parse" | "report" | "synthesize_review";
  status: JobStatus;
  progress: number;
  stage: string;
  error?: string;
  result?: JobResult;
}

export interface ReferenceBlock {
  id?: string;
  type: "heading" | "text" | "table" | "equation" | "figure" | "caption" | "list";
  page: number;
  text?: string;
  latex?: string;
  html?: string;
  rows?: string[][];
  assetUrl?: string;
  caption?: string;
  level?: number;
  orientation?: string;
  section?: string;
  section_source?: "heading" | "xlmr" | "unclassified";
  section_confidence?: number;
  source_line_id?: string;
  char_start?: number;
  char_end?: number;
  bbox?: number[]; // [x0, y0, x1, y1]
  source_language?: string;
  translated_text?: string;
  math_entities_preserved?: number;
}

export interface NlpPaperSummary {
  detected_language: string;
  total_chunks: number;
  section_counts: Record<string, number>;
  source_counts: {
    heading: number;
    xlmr: number;
    unclassified: number;
  };
  translated_chunks: number;
  math_entities_preserved_count: number;
  classifier_model?: string | null;
}

export interface PipelineStatusResponse {
  xlm_roberta: {
    loaded: boolean;
    status: "active" | "unavailable";
    device?: string | null;
    quant?: string | null;
    model?: string | null;
    checkpoint?: string | null;
  };
  deberta_nli: {
    loaded: boolean;
    status: "active" | "heuristic_fallback" | "unavailable";
    device?: string | null;
    quant?: string | null;
    model?: string | null;
  };
  gemini: {
    configured: boolean;
    status: "active" | "fallback";
    model?: string | null;
  };
  retriever: {
    loaded: boolean;
    status: "active" | "unavailable";
    device?: string | null;
    quant?: string | null;
    indexed_chunks: number;
  };
  vram: {
    allocated_mb: number;
    ceiling_mb: number;
  };
  classifier_eval?: {
    n_test?: number;
    n_train?: number;
    gpu_name?: string;
    finetuned?: {
      accuracy?: number;
      macro_f1?: number;
    };
  } | null;
}

export interface ReferenceCounts {
  tables: number;
  figures: number;
  equations: number;
}

export interface ReferenceSummary {
  id: string;
  projectId: string;
  filename: string;
  title: string;
  authors: string[];
  year?: number;
  doi?: string;
  abstract: string;
  totalPages: number;
  languages: string[];
  citeKey: string;
  status: "parsing" | "ready" | "error";
  error?: string;
  engines: string[];
  counts: ReferenceCounts;
  fileUrl: string;
  createdAt: string;
}

export interface ReferenceDetail extends ReferenceSummary {
  blocks: ReferenceBlock[];
  nlpSummary?: NlpPaperSummary | null;
  sections?: Array<{
    id: string;
    label: string;
    section_class?: string;
    section_source?: string;
    section_confidence?: number;
    page: number;
    content: string;
    source_line_id?: string;
    char_start?: number;
    char_end?: number;
    bbox?: number[];
    source_language?: string;
    translated_content?: string;
  }>;
}

export interface Manuscript {
  projectId: string;
  source: string;
  bib: string;
  version: number;
  updatedAt: string;
}

export interface CompileDiagnostic {
  line: number | null;
  severity: "error" | "warning";
  message: string;
}

export interface CompileResult {
  ok: boolean;
  pdfUrl?: string;
  sourceHash: string;
  log: string;
  diagnostics: CompileDiagnostic[];
  engine: string;
  durationMs: number;
}

export type EditOp =
  | { op: "replace_range"; from: number; to: number; text: string }
  | { op: "insert_at"; at: number; text: string }
  | { op: "replace_section"; section: string; text: string }
  | { op: "insert_after_section"; section: string; text: string }
  | { op: "upsert_section"; section: string; text: string }
  | { op: "replace_document"; text: string };

export interface AiEditResponse {
  ops: EditOp[];
  explanation: string;
  citations: string[];
  warnings: string[];
  sourceHash: string;
}

export interface CitationReference {
  citeKey: string;
  refId: string;
  page: number;
  snippet: string;
  source_line_id?: string;
  char_start?: number;
  char_end?: number;
  bbox?: number[];
  nli_status?: "ENTAILED" | "NEUTRAL" | "CONTRADICTED";
  nli_confidence?: number;
}

export interface VerificationSummary {
  total_claims: number;
  entailed_count: number;
  neutral_count: number;
  contradicted_count: number;
  support_rate: number;
  model_used: string;
}

export interface ScrapedPaper {
  id?: string;
  title: string;
  authors?: Array<string | { name?: string }>;
  author?: string;
  year?: number | string;
  venue?: string;
  source?: string;
  doi?: string;
  abstract?: string;
  citations?: number;
  citationCount?: number;
  paper_url?: string;
  paperUrl?: string;
  pdf_url?: string;
  pdfUrl?: string;
  [key: string]: unknown;
}

export interface InlineReferencePayload {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  citeKey: string;
  abstract?: string;
  sections?: Array<{
    label: string;
    page: number;
    content: string;
    translated_content?: string;
  }>;
  blocks?: Array<{
    id?: string;
    type: string;
    page: number;
    text: string;
  }>;
}

export interface CopilotMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  citations?: CitationReference[];
  suggestedEdit?: AiEditResponse;
  scrapedPapers?: ScrapedPaper[];
}

export interface ClassifyResponse {
  section: string;
  confidence: number;
  language?: string;
  probabilities?: Record<string, number>;
  model?: string;
  status?: string;
}

export interface AiChatResponse {
  reply: string;
  citations: CitationReference[];
  bib?: string;
  suggestedEdit?: AiEditResponse;
  verificationSummary?: VerificationSummary;
  intent?: string;
  grounded?: boolean;
  referenceCount?: number;
  action?: {
    type: string;
    topic?: string;
    instructions?: string;
    referenceIds?: string[];
    inlineReferences?: InlineReferencePayload[];
  };
  recommendations?: ScrapedPaper[];
  downloadedPaper?: ScrapedPaper | null;
  downloadedPapers?: ScrapedPaper[];
  savedReferences?: ReferenceSummary[];
}

export interface ReferenceQueryResponse {
  answer: string;
  citations: CitationReference[];
  bib?: string;
  grounded: boolean;
  referenceCount: number;
}

export interface ParserHealth {
  opendataloader: { ok: boolean; detail: string };
  mineru: { ok: boolean; detail: string };
  latex: { ok: boolean; engine: string; detail: string };
  llm: { ok: boolean; backend: string; detail: string };
}

export interface UserSettings {
  minCitations: number;
  openAccessOnly: boolean;
  defaultGraphLayout: "network" | "timeline";
  compactListDensity: boolean;
  reducedMotion: boolean;
  editorFontSize: number;
  editorWordWrap: boolean;
  editorLineNumbers: boolean;
  editorTabSize: 2 | 4;
  autoCompile: boolean;
  defaultCitationStyle: "ieee" | "apa7" | "acm" | "bibtex";
  defaultTargetLanguage: "EN" | "FR" | "DE" | "ES" | "ZH" | "HI" | "JA";
  sectionAwareRetrieval: boolean;
  showNliBadges: boolean;
  citationFormatOnCopy: "cite" | "bibtex" | "apa";
  zoteroUserId: string;
}

export interface CacheStatsInfo {
  hits?: number;
  misses?: number;
  hit_rate?: number;
  memory_entries?: number;
  max_memory_entries?: number;
  entries?: number;
  ttl_seconds?: number;
}

export interface RuntimeMetricsResponse {
  uptime_seconds: number;
  total_requests: number;
  error_requests: number;
  error_rate: number;
  latency_ms: {
    avg: number;
    p50: number;
    p95: number;
    sample_size: number;
  };
  caches: {
    ast?: CacheStatsInfo;
    embeddings?: CacheStatsInfo;
    scraper?: CacheStatsInfo;
  };
  corpus: {
    total_chunks?: number;
    unique_documents?: number;
    indexed_papers_count?: number;
    sections?: Record<string, number>;
    languages?: Record<string, number>;
    has_dense_embeddings?: boolean;
    has_bm25_index?: boolean;
  };
}

export interface StorageUsageResponse {
  success: boolean;
  uid: string;
  is_guest: boolean;
  sqlite: {
    sessions: number;
    messages: number;
    vectors: number;
    papers: number;
  };
  disk: {
    project_count: number;
    uploads_bytes: number;
    total_bytes: number;
    quota_bytes: number;
    percent_used: number;
    projects: Array<{ id: string; bytes: number }>;
  };
}
