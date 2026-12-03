export type JobStatus = "queued" | "running" | "done" | "error";

export interface Job {
  id: string;
  kind: "parse" | "report" | "synthesize_review";
  status: JobStatus;
  progress: number;
  stage: string;
  error?: string;
  result?: any;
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
    inlineReferences?: any[];
  };
  recommendations?: any[];
  downloadedPaper?: any;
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
