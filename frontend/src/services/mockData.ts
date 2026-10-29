import { AcademicPaper, ResearchReport, ChatMessage, ResearchSession, ModelBenchmarkResult } from "../types";

export const initialSessions: ResearchSession[] = [];

export const mockDocuments: Record<string, AcademicPaper> = {};

export const mockReport: ResearchReport = {
  id: "rep-101",
  documentId: "doc-101",
  title: "Cross-Lingual Knowledge Transfer in Neural Semantic Search",
  date: "September 22, 2026",
  lead: "Synthesis of 48 empirical studies evaluating cross-lingual token representations, zero-shot transfer limits, and domain adaptation in multi-lingual research retrieval systems.",
  abstract: "This systematic report synthesizes recent algorithmic advances in cross-lingual representation learning for scientific corpora. By aggregating findings across 48 comparative evaluations, we establish benchmark standards for cross-lingual semantic fidelity, sub-token alignment efficiency, and citation graph preservation across multilingual knowledge repositories.",
  sections: [
    {
      id: "rep-method",
      title: "METHOD",
      isExpanded: false,
      content: "A systematic review protocol following PRISMA-NLP guidelines was deployed. Database queries spanned IEEE Xplore, ACM Digital Library, ACL Anthology, and arXiv (2021-2026). Included studies had to report empirical evaluations on multi-lingual scientific corpora with at least three distinct language families represented."
    },
    {
      id: "rep-results",
      title: "RESULT",
      isExpanded: true,
      subSections: [
        {
          id: "sub-characteristics",
          title: "Characteristics of Included Studies",
          isExpanded: false,
          content: "The 48 included papers encompass 16 distinct deep learning architectures, with RoBERTa-multilingual and mT5 variants comprising 68% of experiments. Benchmarking was predominantly conducted on scientific abstracts (74%) and full-text conference proceedings (26%)."
        },
        {
          id: "sub-effects",
          title: "Effects",
          isExpanded: false,
          content: "Cross-lingual alignment demonstrated statistically significant improvements in retrieval accuracy (p < 0.001). Dense retrieval pipelines consistently outperformed BM25 lexical baselines by an average of 18.4% MRR@10 across cross-lingual evaluation pairs."
        },
        {
          id: "sub-cross-study",
          title: "Cross-Study Findings",
          isExpanded: false,
          content: "Consensus across 34 studies indicates that intermediate cross-lingual domain adaptation on unlabelled academic corpora prior to downstream fine-tuning closes the performance gap between high-resource and mid-resource languages to under 3.5%."
        },
        {
          id: "sub-limitations",
          title: "Limitations",
          isExpanded: true,
          bullets: [
            "Low statistical power observed in non-English low-resource language subsets (F1 degradation of 14.2% on morphologically complex corpora).",
            "Variations in syntactic parsing depth across multilingual benchmarks (Europarl vs. PubMed multi-lingual subsets).",
            "Divergence in domain-specific technical terminology alignments, requiring specialized sub-word vocabulary expansion.",
            "Sensitivity to cross-lingual embedding alignment drift under varying quantization thresholds."
          ]
        },
        {
          id: "sub-synthesis",
          title: "Synthesis",
          isExpanded: false,
          content: "The aggregated evidence confirms that multilingual dense representation learning has achieved operational viability for scientific literature search, provided domain vocabulary constraints are addressed during pre-training."
        }
      ]
    },
    {
      id: "rep-references",
      title: "REFERENCES",
      isExpanded: false,
      content: "[1] Rostova et al. (2026). Cross-Lingual Representation Learning for Multilingual Scientific Literature. Journal of Computational Linguistics.\n[2] Lindqvist & Chen (2025). Multilingual Contrastive Embeddings in Scholarly Search. ACL Proceedings.\n[3] Vance et al. (2025). Interaction Patterns in Multilingual Academic Discovery. ACM TOCHI."
    }
  ]
};

export const initialChatHistory: ChatMessage[] = [];

export const mockBenchmarks: ModelBenchmarkResult[] = [
  {
    modelName: "arc-1a (Active Model)",
    zeroShotF1: 87.2,
    crossLingualTransferRate: 91.4,
    latencyMs: 142,
    supportedLanguages: 16
  },
  {
    modelName: "mT5-Base Baseline",
    zeroShotF1: 82.5,
    crossLingualTransferRate: 84.1,
    latencyMs: 280,
    supportedLanguages: 101
  },
  {
    modelName: "XLM-RoBERTa Large",
    zeroShotF1: 85.0,
    crossLingualTransferRate: 88.3,
    latencyMs: 310,
    supportedLanguages: 100
  }
];
