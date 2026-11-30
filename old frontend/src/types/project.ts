export type JobStatus = "queued" | "running" | "done" | "error";

export interface Job {
  id: string;
  kind: "parse" | "report";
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
  sections?: Array<{
    id: string;
    label: string;
    page: number;
    content: string;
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
}

export interface AiChatResponse {
  reply: string;
  citations: CitationReference[];
  suggestedEdit?: AiEditResponse;
  synthesis?: any;
  action?: any;
}

export interface ParserHealth {
  opendataloader: { ok: boolean; detail: string };
  mineru: { ok: boolean; detail: string };
  latex: { ok: boolean; engine: string; detail: string };
  llm: { ok: boolean; backend: string; detail: string };
}

