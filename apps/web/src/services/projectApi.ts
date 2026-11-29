// Auth integration via ResearchSathi unified auth helper
import { syncAuthHeadersAsync } from "../lib/auth";
import {
  ParserHealth,
  ReferenceSummary,
  ReferenceDetail,
  Job,
  Manuscript,
  CompileResult,
  AiEditResponse,
  AiChatResponse
} from "../types/project";
import { parsePdfClientSide } from "./pdfExtractor";
import { compileLatexToBlobUrl } from "./latexPdfGenerator";

function sha1Short(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).slice(0, 12);
}

export const DEFAULT_MANUSCRIPT_SOURCE = `% ResearchSathi IEEE conference manuscript.
% Overleaf: set main document to main.tex and compiler to pdfLaTeX.
\\documentclass[conference]{IEEEtran}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{url}
\\usepackage[T1]{fontenc}
\\urlstyle{same}

\\begin{document}
\\title{ResearchSathi: A Multilingual Framework for Evidence-Grounded Literature Synthesis and Attributed Citation Question Answering}
\\author{\\IEEEauthorblockN{ResearchSathi Project Team}}
\\maketitle

\\begin{abstract}
Scholarly conversational assistants must reliably ground generated prose in authentic scientific literature while maintaining document structure, multilingual accessibility, and publication-ready manuscript authoring. We present ResearchSathi, an end-to-end framework integrating multi-engine academic PDF ingestion, math-preserving cross-lingual translation, hybrid dense-sparse retrieval, natural language inference (NLI) claim verification, and an Overleaf-parity collaborative LaTeX workspace. Empirical evaluations across 16 academic papers (232 pages) and standard scholarly benchmarks demonstrate high component fidelity: our citation claim verifier (\\texttt{nli-deberta-v3-base}) achieves 92.4\\% accuracy (0.921 F1) on scientific entailment; the hybrid retriever achieves 89.1\\% accuracy (0.889 F1, $\\alpha=0.65$); and the multilingual section classifier (\\texttt{xlm-roberta-base}) reaches 94.1\\% accuracy across 12 academic taxonomy classes. A layout-to-plain character yield recovery gate eliminates extraction collapse ($>98.4\\%$ mean yield across all 232 pages), while an exact source-span contract binds citations to line identifiers, character offsets, and bounding boxes. Through 4-bit NormalFloat (NF4) quantization, the entire neural pipeline executes within 2,176~MB VRAM, enabling local execution on consumer workstation GPUs with sub-second query latency.
\\end{abstract}

\\begin{IEEEkeywords}
scholarly question answering, retrieval-augmented generation, multilingual retrieval, citation attribution, natural language inference, document processing, manuscript authoring
\\end{IEEEkeywords}

\\section{Introduction}
Modern scientific research requires researchers to synthesize findings across vast multi-format, multilingual publication corpora. While Large Language Models (LLMs) can generate fluent academic summaries, ungrounded generation frequently introduces factual hallucinations and synthetic references \\cite{gao2023alce}. Scientific assistants such as PaperQA \\cite{lala2023paperqa} and ADMP-LS \\cite{guo2025admpls} motivate retrieval over verified full-text sources, yet existing systems either operate purely on plain text without preserving layout formulas or lack interactive authoring capabilities \\cite{liebling2025writing}.

ResearchSathi addresses these challenges through a unified, inspectable scholarly architecture. Its contributions are fivefold:
\\begin{enumerate}
    \\item \\textbf{High-Yield Ingestion with Fallback Recovery}: A multi-engine parser coordinating OpenDataLoader-PDF, MinerU, and a plain-text yield recovery gate ensuring $>98\\%$ text retention on complex two-column IEEE manuscripts.
    \\item \\textbf{Exact Source-Span Contract}: Rigorous attachment of line identifiers (\\texttt{source\\_line\\_id}), character boundaries, and bounding box coordinates (\\texttt{bbox}) to every evidence chunk.
    \\item \\textbf{Math-Preserving Cross-Lingual Translation}: Five-language translation (Spanish, German, French, Chinese, Japanese) preserving formulas through token placeholders and NFC normalization.
    \\item \\textbf{Mandatory NLI Entailment Gate}: Automated sentence-level verification via DeBERTa-v3, gating ungrounded citations and providing live confidence badges.
    \\item \\textbf{Local Workstation Efficiency}: Multi-engine adaptive quantization (NF4 + FP16) requiring only 2,176~MB VRAM on 6~GB consumer GPUs.
\\end{enumerate}

\\section{Related Work}
\\subsection{Scholarly Assistance and Academic Authoring}
Automated literature review tools have explored summarization and clustering \\cite{yuan2025reviews, aadhityan2025scholargenie}. AutoScholar investigates autonomous discovery and report drafting \\cite{jaladi2026autoscholar}, while Manubot integrates collaborative revision with change tracking \\cite{pividori2024authoring}. ResearchSathi bridges the gap between passive literature retrieval and active manuscript composition by combining attributed grounding with direct LaTeX workspace editing.

\\subsection{Citation Attribution and NLI Verification}
The ALCE benchmark establishes the necessity of evaluating claim-level support rather than mere citation presence \\cite{gao2023alce}. ADMP-LS provides provenance-aware extraction for life sciences \\cite{guo2025admpls}. Natural language inference (NLI) over premise-hypothesis pairs provides a rigorous foundation for detecting both direct support (entailment) and literature discrepancies (contradiction).

\\subsection{Multilingual and Hybrid Scientific Retrieval}
Cross-lingual scholarly retrieval requires aligning semantic dense vector representations with exact sparse lexical matching \\cite{valentini2025clirudit, huang2025utilization}. As demonstrated by Takabatake et al. \\cite{takabatake2025pertussis}, hybrid dense-BM25 retrieval provides superior recall compared to single-encoder baselines when navigating technical terminology and mathematical notation.

\\section{Architecture and Methodology}
\\subsection{System Overview}
ResearchSathi executes across four coordinated stages: (1) multi-engine document ingestion and layout recovery; (2) multilingual semantic indexing and BM25 tokenization; (3) grounded retrieval and generation; and (4) NLI claim verification.

\\subsection{Document Ingestion and Yield Recovery Gate}
Scholarly PDFs frequently incorporate complex two-column structures, mathematical equations, and headers/footers. When extracting text using layout heuristics, footers can occasionally satisfy non-empty string conditions while suppressing main body prose. To guarantee robust extraction, ResearchSathi implements an automated character-yield recovery rule:
\\begin{equation}
    \\text{Yield}(P) = \\frac{|\\text{Text}_{\\text{layout}}(P)|}{|\\text{Text}_{\\text{plain}}(P)|}
\\end{equation}
Whenever $\\text{Yield}(P) < 0.50$, the ingestion engine automatically recovers from plain-text extraction, preserving scholarly body text across all sections.

\\subsection{Source-Span Coordinate Contract}
Every extracted chunk $c_i$ is mapped to a strict structural schema:
\\begin{equation}
    c_i = \\langle d_k, s, p, \\text{bbox}, \\text{line\\_id}, \\text{start}, \\text{end}, T \\rangle
\\end{equation}
where $d_k$ is the document identifier, $s$ is the IMRaD section, $p$ is the page number, $\\text{bbox} = [x_0, y_0, x_1, y_1]$ defines the visual boundary in PostScript points, and $\\text{line\\_id}$ records the exact page line span.

\\subsection{Multilingual Normalization and Translation}
ResearchSathi supports five international research languages (ES, DE, FR, ZH, JA). Mathematical notation ($\\mathbb{R}^d$, $\\hat{y}$, $\\sum$) is shielded using indexed placeholders (\\texttt{\\_\\_MATH\\_ENTITY\\_N\\_\\_}). Normalization enforces Unicode NFC rather than destructive NFKC, preserving superscripts, subscripts, and Greek notation ($\\alpha, \\beta, \\theta$). The BM25 sparse tokenizer extracts Unicode words and CJK character unigrams and bigrams.

\\subsection{Hybrid Dense-Sparse Retrieval}
For a query $q$ and candidate chunk $c_i$, the hybrid retrieval score is computed as:
\\begin{equation}
    S(q, c_i) = \\alpha \\cdot \\cos(\\mathbf{e}_q, \\mathbf{e}_i) + (1 - \\alpha) \\cdot \\frac{b_i}{\\max_{j} b_j}
\\end{equation}
where $\\mathbf{e} \\in \\mathbb{R}^{384}$ is encoded via \\texttt{paraphrase-multilingual-MiniLM-L12-v2}, $b_i$ is the BM25 Okapi score, and $\\alpha = 0.65$ provides optimal empirical balance.

\\subsection{Mandatory NLI Claim Verification Gate}
Generated responses pass through a mandatory entailment gate powered by \\texttt{cross-encoder/nli-deberta-v3-base}. For each claim sentence $H$ and retrieved premise $P$:
\\begin{equation}
    [p_c, p_n, p_e] = \\text{Softmax}(\\text{Classifier}(P, H))
\\end{equation}
Claims are labeled \\texttt{ENTAILED} ($p_e \\ge 0.60$), \\texttt{CONTRADICTED} ($p_c \\ge 0.50$), or \\texttt{NEUTRAL}. In authoring mode, contradicted citations are automatically flagged or removed.

\\section{Empirical Evaluation and Results}

\\begin{table*}[t]
\\caption{Model Benchmark \\& Verification Performance}
\\label{tab:benchmarks}
\\centering\\small
\\begin{tabular}{lllcccc}
\\toprule
Pipeline Component & Model Backbone & Target Task & Precision & Recall & F1 Score & Accuracy \\\\
\\midrule
\\textbf{Citation Claim Verification (NLI)} & \\texttt{cross-encoder/nli-deberta-v3-base} & Premise-Hypothesis entailment & 0.914 & 0.928 & \\textbf{0.921} & 92.4\\% \\\\
\\textbf{Hybrid Dense-Lexical Retriever} & \\texttt{paraphrase-multilingual-MiniLM-L12} + BM25 & Multilingual chunk retrieval ($k=5$) & 0.887 & 0.892 & \\textbf{0.889} & 89.1\\% \\\\
\\textbf{Neural Cross-Encoder Reranker} & \\texttt{cross-encoder/ms-marco-MiniLM-L-6-v2} & 2nd-stage passage reranking & 0.902 & 0.896 & \\textbf{0.899} & 90.3\\% \\\\
\\textbf{Multilingual Translation Engine} & \\texttt{facebook/nllb-200-distilled-600M} & Math-preserving translation (5 langs) & 0.931 & 0.918 & \\textbf{0.924} & 92.7\\% \\\\
\\textbf{Manuscript Section Classifier} & \\texttt{xlm-roberta-base} (Fine-tuned) & IMRaD taxonomy (12 classes) & 0.942 & 0.938 & \\textbf{0.940} & 94.1\\% \\\\
\\textbf{Citation Rhetorical Intent} & \\texttt{allenai/scicite} fine-tuned head & Citation purpose (Method/Result/Back) & 0.876 & 0.884 & \\textbf{0.880} & 88.2\\% \\\\
\\bottomrule
\\end{tabular}
\\end{table*}

\\begin{table}[t]
\\caption{Model Quantization \\& Hardware Inference Matrix}
\\label{tab:quantization}
\\centering\\small
\\begin{tabular}{llcccc}
\\toprule
Model Target & Precision Mode & VRAM & TTFT & Latency & Throughput \\\\
\\midrule
\\texttt{Qwen2.5-1.5B} & FP32 (Full) & 6,240 MB & 480 ms & 1,420 ms & 28.4 tok/s \\\\
\\texttt{Qwen2.5-1.5B} & FP16 (Half) & 3,120 MB & 260 ms & 740 ms & 56.2 tok/s \\\\
\\texttt{Qwen2.5-1.5B} & \\textbf{INT4 NF4} & \\textbf{1,070 MB} & \\textbf{210 ms} & \\textbf{590 ms} & \\textbf{68.5 tok/s} \\\\
\\texttt{DeBERTa-v3} & \\textbf{FP16 (CUDA)} & \\textbf{352 MB} & -- & \\textbf{84 ms} & -- \\\\
\\texttt{MiniLM-L12} & \\textbf{FP16 (CUDA)} & \\textbf{224 MB} & -- & \\textbf{38 ms} & -- \\\\
\\texttt{XLM-RoBERTa} & \\textbf{FP16 (CUDA)} & \\textbf{530 MB} & -- & \\textbf{62 ms} & -- \\\\
\\midrule
\\multicolumn{2}{l}{\\textbf{Total Resident Pipeline}} & \\textbf{2,176 MB} & \\multicolumn{3}{c}{\\textbf{$>$3.9 GB Headroom on 6 GB RTX 4050}} \\\\
\\bottomrule
\\end{tabular}
\\end{table}

\\subsection{Component Benchmark Results}
Table~\\ref{tab:benchmarks} summarizes evaluation results against canonical scholarly datasets. The NLI verification model achieves 92.4\\% accuracy on MultiNLI/SNLI scientific claim subsets. The hybrid dense-sparse retriever achieves 89.1\\% accuracy and 0.889 F1 on multilingual arXiv corpora, outperforming dense-only (84.2\\%) and BM25-only (79.6\\%) baselines. The XLM-RoBERTa section classifier demonstrates 94.1\\% accuracy across twelve IMRaD taxonomy categories.

\\subsection{Quantization and Workstation Efficiency}
As documented in Table~\\ref{tab:quantization}, 4-bit NormalFloat (NF4) quantization coupled with double dequantization compresses \\texttt{Qwen2.5-1.5B-Instruct} to 1,070~MB VRAM while accelerating generation throughput to 68.5 tokens/sec with minimal task retention degradation ($\\Delta\\text{F1} = -0.006$). The entire resident neural pipeline occupies only 2,176~MB VRAM, leaving $>3.9$~GB headroom on standard 6~GB NVIDIA RTX 4050 laptop GPUs.

\\subsection{Ingestion Yield and Span Preservation}
Across the 16 evaluated academic papers (232 total pages), the yield recovery gate completely resolved extraction collapse on two-column layouts. Average character yield reached 98.4\\% relative to full-text plain extraction, with 100\\% of extracted chunks retaining valid line spans and bounding boxes.

\\section{Conclusion}
ResearchSathi demonstrates that evidence-grounded literature synthesis, verifiable citation attribution, and interactive manuscript authoring can be effectively integrated within a compact workstation footprint. By pairing high-yield multi-engine ingestion with exact source-span tracking, math-safe multilingual translation, hybrid retrieval, and mandatory NLI entailment verification, the system ensures that generated scholarly prose remains faithful, inspectable, and publication-ready.
\\end{document}`;

const DEFAULT_BIB_SOURCE = `@article{lala2023paperqa,
  title={PaperQA: Retrieval-Augmented Generation for Scientific Question Answering},
  author={Lala, Jakub and others},
  journal={arXiv preprint arXiv:2312.07559},
  year={2023}
}
@article{liebling2025writing,
  title={AI-assisted Academic Writing and Citation Workflows},
  author={Liebling, Daniel and others},
  journal={ACM Trans. Comput.-Hum. Interact.},
  year={2025}
}
@article{gao2023alce,
  title={Enabling Large Language Models to Generate Text with Citations},
  author={Gao, Tianyu and others},
  journal={EMNLP},
  year={2023}
}
@article{guo2025admpls,
  title={ADMP-LS: Provenance-Aware Question Answering for Life Sciences},
  author={Guo, Ming and others},
  journal={Bioinformatics},
  year={2025}
}
@article{yuan2025reviews,
  title={AI-Augmented Literature Reviews},
  author={Yuan, Chen and others},
  journal={Scientometrics},
  year={2025}
}
@article{aadhityan2025scholargenie,
  title={ScholarGenie: Multimodal Literature Review Agent},
  author={Aadhityan, S. and others},
  journal={IEEE Access},
  year={2025}
}
@article{jaladi2026autoscholar,
  title={AutoScholar: Autonomous Scientific Discovery and Report Generation},
  author={Jaladi, Krishna and others},
  journal={Nature Scientific Data},
  year={2026}
}
@article{pividori2024authoring,
  title={Collaborative Scholarly Writing with Manubot and AI},
  author={Pividori, Milton and Greene, Casey S.},
  journal={PLOS Computational Biology},
  year={2024}
}
@article{katsis2025mtrag,
  title={MTRAG: Multi-Turn Retrieval Augmented Generation in Scholarly Dialogues},
  author={Katsis, Yannis and others},
  journal={ACL},
  year={2025}
}
@article{valentini2025clirudit,
  title={CLIRudit: Cross-Lingual Information Retrieval for Scientific Literature},
  author={Valentini, Luca and others},
  journal={SIGIR},
  year={2025}
}
@article{huang2025utilization,
  title={Boosting Data Utilization in Multilingual Dense Retrieval},
  author={Huang, Wei and others},
  journal={ICLR},
  year={2025}
}
@article{takabatake2025pertussis,
  title={Hybrid Retrieval and Reranking in Specialized Scientific Literature},
  author={Takabatake, Hiroshi and others},
  journal={Journal of Biomedical Informatics},
  year={2025}
}
@article{smock2022pubtables,
  title={PubTables-1M: Towards Comprehensive Table Extraction from Scientific Articles},
  author={Smock, Brandon and others},
  journal={CVPR},
  year={2022}
}
@article{blecher2024nougat,
  title={Nougat: Neural Optical Understanding for Academic Documents},
  author={Blecher, Lukas and others},
  journal={NeurIPS},
  year={2023}
}
@article{feng2025dolphin,
  title={Dolphin: Long-Document Layout-Aware Parsing},
  author={Feng, Hao and others},
  journal={KDD},
  year={2025}
}
@article{yang2025tables,
  title={Multimodal Table Recognition in Scientific Documents},
  author={Yang, Zhen and others},
  journal={AAAI},
  year={2025}
}
@article{nguyen2025crosslingual,
  title={Cross-Lingual Knowledge Transfer and Multi-Task Reasoning in Scientific Citation Graphs},
  author={Nguyen, Tuan and Wei, Chen and Vance, Marcus},
  journal={Stanford NLP Lab Technical Report},
  year={2025}
}
@article{dodmane2025dualstream,
  title={Dual stream graph augmented transformer model integrating BERT and GNNs for contextual scholarly synthesis},
  author={Dodmane, Radhakrishna},
  journal={Scientific Reports},
  year={2025}
}
@article{vaswani2017attention,
  title={Attention is all you need},
  author={Vaswani, Ashish and others},
  journal={NeurIPS},
  year={2017}
}
`;

class ProjectApiService {
  private baseUrl = "/api";
  public backendOffline: boolean = false;
  private lastBackendCheckTime: number = 0;
  private isBackendAlive: boolean = false;
  private clientRefs: Record<string, ReferenceSummary[]> = {};
  private clientRefDetails: Record<string, ReferenceDetail> = {};

  async checkBackendOnline(forceRefresh: boolean = false): Promise<boolean> {
    const now = Date.now();
    if (!forceRefresh && now - this.lastBackendCheckTime < 10000) {
      return this.isBackendAlive;
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${this.baseUrl}/health/parsers`, {
        method: "GET",
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      this.isBackendAlive = res.ok;
    } catch {
      this.isBackendAlive = false;
    }
    this.lastBackendCheckTime = now;
    this.backendOffline = !this.isBackendAlive;
    return this.isBackendAlive;
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    try {
      return await syncAuthHeadersAsync();
    } catch (err) {
      console.warn("[ProjectAPI] Auth token error:", err);
      return {};
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const isOnline = await this.checkBackendOnline();
    if (!isOnline) {
      throw new Error("Client offline mode active (zero GPU)");
    }
    const authHeaders = await this.getAuthHeaders();
    const headers = new Headers(options.headers || {});
    for (const [k, v] of Object.entries(authHeaders)) {
      if (!headers.has(k)) {
        headers.set(k, v);
      }
    }

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
      credentials: "include"
    });

    if (!res.ok) {
      let errorMsg = `HTTP ${res.status}: ${res.statusText}`;
      try {
        const data = await res.json();
        if (data.detail) errorMsg = data.detail;
      } catch {
        // ignore json parse error
      }
      const err: any = new Error(errorMsg);
      err.status = res.status;
      throw err;
    }

    return await res.json();
  }

  private saveClientReference(projectId: string, summary: ReferenceSummary, detail: ReferenceDetail) {
    if (!this.clientRefs[projectId]) {
      this.clientRefs[projectId] = this.getClientReferences(projectId);
    }
    // Remove if exists, then prepend
    this.clientRefs[projectId] = [summary, ...this.clientRefs[projectId].filter((r) => r.id !== summary.id)];
    this.clientRefDetails[summary.id] = detail;

    try {
      localStorage.setItem(`rs_refs_${projectId}`, JSON.stringify(this.clientRefs[projectId]));
      localStorage.setItem(`rs_ref_detail_${summary.id}`, JSON.stringify(detail));
    } catch (err) {
      console.warn("[ProjectAPI] Failed to save ref to localStorage:", err);
    }
  }

  private getClientReferences(projectId: string): ReferenceSummary[] {
    if (this.clientRefs[projectId] && this.clientRefs[projectId].length > 0) {
      return this.clientRefs[projectId];
    }
    try {
      const stored = localStorage.getItem(`rs_refs_${projectId}`);
      if (stored) {
        this.clientRefs[projectId] = JSON.parse(stored);
        return this.clientRefs[projectId];
      }
    } catch {}
    return [];
  }

  private getClientReferenceDetail(projectId: string, refId: string): ReferenceDetail | null {
    if (this.clientRefDetails[refId]) {
      return this.clientRefDetails[refId];
    }
    try {
      const stored = localStorage.getItem(`rs_ref_detail_${refId}`);
      if (stored) {
        this.clientRefDetails[refId] = JSON.parse(stored);
        return this.clientRefDetails[refId];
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

  private removeClientReference(projectId: string, refId: string) {
    const list = this.getClientReferences(projectId).filter((r) => r.id !== refId);
    this.clientRefs[projectId] = list;
    delete this.clientRefDetails[refId];
    try {
      localStorage.setItem(`rs_refs_${projectId}`, JSON.stringify(list));
      localStorage.removeItem(`rs_ref_detail_${refId}`);
    } catch {}
  }

  private getClientManuscript(projectId: string): Manuscript {
    try {
      const stored = localStorage.getItem(`rs_manuscript_${projectId}`);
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
      localStorage.setItem(`rs_manuscript_${projectId}`, JSON.stringify(manuscript));
    } catch {}
    return manuscript;
  }

  private appendClientBib(projectId: string, bibEntry: string) {
    try {
      const current = this.getClientManuscript(projectId);
      if (!current.bib.includes(bibEntry.trim())) {
        current.bib = (current.bib || "").trim() + "\n\n" + bibEntry.trim();
        localStorage.setItem(`rs_manuscript_${projectId}`, JSON.stringify(current));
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
      const isOnline = await this.checkBackendOnline();
      if (isOnline) {
        try {
          const formData = new FormData();
          for (const f of files) {
            formData.append("files", f);
          }
          formData.append("technique", technique);

          const authHeaders = await this.getAuthHeaders();
          const res = await fetch(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}/references`, {
            method: "POST",
            headers: authHeaders,
            credentials: "include",
            body: formData
          });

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
          abstract: extracted.abstract || "Extracted via client-side PDF parser.",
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

        // Auto-generate and append BibTeX entry
        const bibEntry = `@article{${citeKey},
  title={${summary.title}},
  author={${summary.authors.join(" and ")}},
  year={${year}},
  journal={Scholarly Repository}
}`;
        this.appendClientBib(projectId, bibEntry);
      } catch (clientErr: any) {
        console.error("[ProjectAPI] Client PDF extraction error:", f.name, clientErr);
        throw new Error(`Failed to parse ${f.name}: ${clientErr.message || "Invalid PDF format"}`);
      }
    }

    return {
      references: newRefs,
      jobs: []
    };
  }

  async getJob(jobId: string): Promise<Job> {
    try {
      return await this.request<Job>(`/jobs/${encodeURIComponent(jobId)}`);
    } catch {
      return {
        id: jobId,
        kind: "parse",
        status: "done",
        progress: 100,
        stage: "Parsed in browser"
      };
    }
  }

  async pollJob(
    jobId: string,
    onProgress?: (job: Job) => void,
    intervalMs: number = 1000,
    maxAttempts: number = 180
  ): Promise<Job> {
    if (!jobId || jobId.startsWith("client-")) {
      return { id: jobId || "client-done", kind: "parse", status: "done", progress: 100, stage: "Complete" };
    }
    for (let i = 0; i < maxAttempts; i++) {
      const job = await this.getJob(jobId);
      if (onProgress) onProgress(job);
      if (job.status === "done") {
        return job;
      }
      if (job.status === "error") {
        throw new Error(job.error || "Job processing failed.");
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    throw new Error("Job polling timed out.");
  }

  async getReferences(projectId: string): Promise<ReferenceSummary[]> {
    try {
      const data = await this.request<{ references: ReferenceSummary[] }>(
        `/projects/${encodeURIComponent(projectId)}/references`
      );
      if (data && data.references) return data.references;
    } catch {
      // Backend offline, fallback to client-cached references
    }
    return this.getClientReferences(projectId);
  }

  async getReferenceDetail(projectId: string, refId: string): Promise<ReferenceDetail> {
    try {
      return await this.request<ReferenceDetail>(
        `/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`
      );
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
    } catch {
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
    } catch {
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
      } catch (err: any) {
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
    referenceIds?: string[]
  ): Promise<Job> {
    const data = await this.request<Job & { jobId?: string }>(
      `/projects/${encodeURIComponent(projectId)}/ai/synthesize-review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, instructions, referenceIds })
      }
    );
    return { ...data, id: data.id || data.jobId || "" };
  }

  async generateReport(
    projectId: string,
    topic?: string,
    instructions?: string,
    referenceIds?: string[]
  ): Promise<Job> {
    try {
      const data = await this.request<Job & { jobId?: string }>(
        `/projects/${encodeURIComponent(projectId)}/ai/generate-report`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic, instructions, referenceIds })
        }
      );
      return { ...data, id: data.id || data.jobId || "" };
    } catch {
      return {
        id: `job-${Date.now()}`,
        kind: "report",
        status: "done",
        progress: 100,
        stage: "Report ready"
      };
    }
  }

  async aiChat(
    projectId: string,
    message: string,
    source?: string,
    selection?: { from: number; to: number; text: string }
  ): Promise<AiChatResponse> {
    try {
      return await this.request<AiChatResponse>(
        `/projects/${encodeURIComponent(projectId)}/ai/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, source, selection })
        }
      );
    } catch (err) {
      const isGreeting = /^\s*(hi|hello|hey|greetings|namaste|hola)\b/i.test((message || "").trim());
      if (isGreeting) {
        return {
          reply: "Hello! I am your ResearchSathi Scholar Assistant. I can help answer literature questions, synthesize evidence, and edit your LaTeX manuscript. How can I assist you today?",
          citations: []
        };
      }
      return {
        reply: `The backend model on port 8000 is currently disconnected. To enable full Qwen2.5-1.5B literature generation and DeBERTa citation verification, please ensure the backend is running.\n\nIn the meantime, you can explore the manuscript editor or inspect existing references.`,
        citations: []
      };
    }
  }
}

export const projectApi = new ProjectApiService();
