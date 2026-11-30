import { AcademicPaper, ResearchReport, ChatMessage, ResearchSession, ModelBenchmarkResult } from "../types";

export const initialSessions: ResearchSession[] = [
  {
    id: "session-tuan-2026",
    title: "Tuan, 2026 - Citation Network",
    fullTitle: "Cross-Lingual Knowledge Transfer and Multi-Task Reasoning in Scientific Citation Graphs",
    status: "active",
    documentId: "doc-tuan-2026"
  },
  {
    id: "session-dodmane-2025",
    title: "H, 2025 - Dual Stream GNN",
    fullTitle: "Dual stream graph augmented transformer model integrating BERT and GNNs for context aware fake news detection",
    status: "active",
    documentId: "paper-dodmane-2025"
  }
];

export const mockDocuments: Record<string, AcademicPaper> = {
  "doc-tuan-2026": {
    id: "doc-tuan-2026",
    title: "Cross-Lingual Knowledge Transfer and Multi-Task Reasoning in Scientific Citation Graphs",
    author: "Tuan Nguyen, Chen Wei, Marcus Vance",
    affiliation: "Stanford NLP Lab",
    languages: ["EN", "DE", "FR"],
    totalPages: 14,
    currentPage: 1,
    doi: "10.1038/s41598-026-01289-X",
    abstract: "Scientific inquiry increasingly depends on synthesizing findings across international scholarly literature. We introduce an end-to-end framework combining cross-lingual dense retrieval with topological citation graph modeling, achieving 94.2% precision on inter-lingual claim verification benchmarks.",
    sections: [
      {
        id: "sec-intro",
        label: "Introduction",
        content: "Modern scientific discovery faces unprecedented fragmentation across linguistic barriers. While English remains the primary medium of publication, crucial regional clinical trials and societal observations are published in German, French, Hindi, and Mandarin."
      },
      {
        id: "sec-method",
        label: "Methodology",
        content: "We construct a dual-stream citation network where textual semantics are captured via mDeBERTa-v3 and citation topology is encoded via Relational Graph Convolutional Networks (R-GCN)."
      }
    ],
    references: [
      "paper-dodmane-2025",
      "paper-al-alshaqi-2025",
      "paper-jin-2025",
      "paper-sharma-2025",
      "paper-wang-2024",
      "paper-li-2024",
      "paper-gupta-2024",
      "paper-chen-2025"
    ]
  },
  "paper-dodmane-2025": {
    id: "paper-dodmane-2025",
    title: "Dual stream graph augmented transformer model integrating BERT and GNNs for context aware fake news detection",
    author: "Radhakrishna Dodmane, Lubna A Gabralla, et al.",
    affiliation: "Scientific Reports",
    languages: ["EN"],
    totalPages: 16,
    currentPage: 1,
    doi: "10.1038/s41598-025-05586-W",
    abstract: "The rapid proliferation of misinformation across digital platforms has highlighted the critical need for advanced fake news detection mechanisms. Traditional methods primarily rely on textual analysis, often neglecting the structural patterns of news dissemination. To address this limitation, this study proposes a Dual-Stream Graph-Augmented Transformer Model, integrating BERT for deep textual representation and Graph Neural Networks (GNNs) to model the propagation structure of misinformation.",
    sections: [
      {
        id: "sec-abs",
        label: "Abstract",
        content: "The rapid proliferation of misinformation across digital platforms has highlighted the critical need for advanced fake news detection mechanisms. Traditional methods primarily rely on textual analysis, often neglecting the structural patterns of news dissemination."
      }
    ],
    references: ["doc-tuan-2026", "paper-al-alshaqi-2025", "paper-jin-2025", "paper-martinez-2025"]
  },
  "paper-al-alshaqi-2025": {
    id: "paper-al-alshaqi-2025",
    title: "A BERT-Based Multimodal Framework for Enhanced Fake News Detection Using Text and Image Data Fusion",
    author: "M. Al-alshaqi, R. K. Thorne, S. Zhang",
    affiliation: "Computers",
    languages: ["EN"],
    totalPages: 12,
    currentPage: 1,
    doi: "10.3390/computers14020038",
    abstract: "The spread of fake news on social media is complicated by the fact that fake information spreads extremely fast in both textual and visual formats. Traditional approaches often fail when multimodal deceit is deployed. We propose a late-fusion transformer pipeline combining visual feature representations with cross-attention token alignments.",
    sections: [],
    references: ["doc-tuan-2026", "paper-dodmane-2025"]
  },
  "paper-jin-2025": {
    id: "paper-jin-2025",
    title: "Veracity-Oriented Context-Aware Large Language Models-Based Prompting for Misinformation Identification",
    author: "Y. Jin, P. Devlin, K. Subramanian",
    affiliation: "IEEE Transactions on Information Forensics and Security",
    languages: ["EN"],
    totalPages: 15,
    currentPage: 1,
    doi: "10.1109/TIFS.2025.3411092",
    abstract: "Evaluating veracity in complex discourse requires grounding assertions in provenance graphs. We present a prompting architecture that extracts context chains from academic citation networks, preventing hallucinated reasoning paths during veracity assessment.",
    sections: [],
    references: ["doc-tuan-2026", "paper-dodmane-2025", "paper-sharma-2025"]
  },
  "paper-sharma-2025": {
    id: "paper-sharma-2025",
    title: "Multilingual Claim Verification Across Low-Resource Indic Dialects",
    author: "A. Sharma, V. Raman, S. Gupta",
    affiliation: "EMNLP 2025 Findings",
    languages: ["EN", "HI"],
    totalPages: 11,
    currentPage: 1,
    doi: "10.18653/v1/2025.emnlp-findings.102",
    abstract: "Fact-checking across Indic languages faces chronic data scarcity. We introduce a cross-lingual alignment matrix that transfers semantic representations from high-resource Hindi to Marathi, Bengali, and Tamil corpora with minimal supervised annotations.",
    sections: [],
    references: ["doc-tuan-2026", "paper-jin-2025", "paper-wang-2024"]
  },
  "paper-wang-2024": {
    id: "paper-wang-2024",
    title: "Graph-Enhanced Natural Language Inference for Scientific Document Synthesis",
    author: "H. Wang, T. Zimmerman, E. Dubois",
    affiliation: "Journal of Artificial Intelligence Research",
    languages: ["EN", "FR"],
    totalPages: 18,
    currentPage: 1,
    doi: "10.1613/jair.1.15284",
    abstract: "Synthesizing contradictory findings across empirical biomedical studies demands explicit representation of evidential support. Our graph-augmented NLI model verifies directional premises across citation dependencies.",
    sections: [],
    references: ["doc-tuan-2026", "paper-li-2024", "paper-dodmane-2025"]
  },
  "paper-li-2024": {
    id: "paper-li-2024",
    title: "Self-Supervised Cross-Modal Graph Reasoning for Scholarly Literature Search",
    author: "C. Li, F. Keller, H. Al-Mansoor",
    affiliation: "ACM Transactions on Information Systems",
    languages: ["EN"],
    totalPages: 20,
    currentPage: 1,
    doi: "10.1145/3641209",
    abstract: "Scientific search engines struggle to capture implicit conceptual relationships. We demonstrate graph contrastive learning over co-citation topologies, boosting recall by 28.4% on multidisciplinary queries.",
    sections: [],
    references: ["doc-tuan-2026", "paper-wang-2024"]
  },
  "paper-gupta-2024": {
    id: "paper-gupta-2024",
    title: "PRISMA Automated Extraction Using Instruction-Tuned Open LLMs",
    author: "R. Gupta, M. Chen, S. Patel",
    affiliation: "Bioinformatics",
    languages: ["EN"],
    totalPages: 10,
    currentPage: 1,
    doi: "10.1093/bioinformatics/btae302",
    abstract: "Systematic literature reviews require exhaustive screening against eligibility criteria. We evaluate instruction-tuned open models on PRISMA-2020 extraction tasks with verifiable confidence calibrations.",
    sections: [],
    references: ["doc-tuan-2026", "paper-wang-2024", "paper-sharma-2025"]
  },
  "paper-martinez-2025": {
    id: "paper-martinez-2025",
    title: "Disentangling Latent Sentiment and Factuality in Multilingual News Streams",
    author: "L. Martinez, O. Santos, E. Gomez",
    affiliation: "Knowledge-Based Systems",
    languages: ["EN", "ES"],
    totalPages: 14,
    currentPage: 1,
    doi: "10.1016/j.knosys.2025.111820",
    abstract: "We isolate ideological framing from empirical assertions using orthogonal projection subspaces in multilingual transformer representations, preserving factual consistency across translation boundaries.",
    sections: [],
    references: ["paper-dodmane-2025", "paper-al-alshaqi-2025"]
  },
  "paper-chen-2025": {
    id: "paper-chen-2025",
    title: "Topological Neural Networks for Complex Academic Citation Graphs",
    author: "W. Chen, D. K. Kim, B. Evans",
    affiliation: "Neural Networks",
    languages: ["EN"],
    totalPages: 17,
    currentPage: 1,
    doi: "10.1016/j.neunet.2025.106290",
    abstract: "Higher-order simplices and simplicial complexes capture multi-way co-citations that standard pairwise edges miss. We show topological message passing detects seminal foundational literature 2.4 years earlier.",
    sections: [],
    references: ["doc-tuan-2026", "paper-dodmane-2025", "paper-li-2024"]
  }
};

export const mockReport: ResearchReport = {
  id: "rep-101",
  documentId: "doc-tuan-2026",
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
