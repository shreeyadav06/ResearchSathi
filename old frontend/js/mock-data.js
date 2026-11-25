/**
 * Multi-Lingual Research Assistant — Mock Data Service
 * Decoupled data store providing rich multi-lingual academic literature,
 * research reports, and conversational agent memory.
 * No emojis used throughout.
 */

const MockResearchData = {
  // Active research sessions (Tabs in top bar)
  sessions: [
    {
      id: "session-1",
      title: "From Novice to Expert: A Multi-Dim...",
      fullTitle: "From Novice to Expert: A Multi-Dimensional Analysis of Cross-Lingual Literature Comprehension",
      status: "active",
      documentId: "doc-101"
    },
    {
      id: "session-2",
      title: "Designing with Generative AI: Co-Creat...",
      fullTitle: "Designing with Generative AI: Co-Creation Dynamics in Multi-Lingual Semantic Retrieval",
      status: "inactive",
      documentId: "doc-102"
    }
  ],

  // Academic Papers Library
  documents: {
    "doc-101": {
      id: "doc-101",
      title: "Cross-Lingual Representation Learning for Multilingual Scientific Literature: Analysis of Cross-Domain Transferability",
      author: "By: Dr. Elena Rostova & K. Lindqvist",
      affiliation: "Department of Computational Linguistics & Artificial Intelligence - Stockholm & Zurich Research Labs",
      languages: ["EN", "DE", "FR", "ES"],
      totalPages: 122,
      currentPage: 1,
      doi: "10.1145/3618480.3624012",
      abstract: "Cross-lingual representation learning has emerged as a cornerstone for democratizing access to scientific discoveries published across heterogeneous linguistic corpora [1]. In this investigation, we present an empirical evaluation of contrastive cross-lingual sentence encoders trained over multilingual academic repositories spanning English, German, French, and Spanish [2]. Our findings reveal that parameter-efficient cross-lingual alignment maintains upwards of 91.4% semantic fidelity compared to monolingual specialized baselines, while mitigating the catastrophic forgetting commonly observed in zero-shot cross-lingual transfer [3].",
      sections: [
        {
          id: "sec-intro",
          label: "1. INTRODUCTION & CROSS-LINGUAL METHODOLOGY",
          page: 1,
          content: "The exponential growth of multilingual scientific repositories poses significant indexing and retrieval hurdles for modern researchers. Traditional translation pipelines introduce semantic drift and lexical distortion, particularly when handling specialized academic jargon and mathematical formulation [1]. To circumvent lexical degradation, we formulate a dual-encoder architecture with language-invariant topological mapping. By anchoring vector embeddings in a shared semantic manifold, our system facilitates direct semantic retrieval across language boundaries without requiring exhaustive bilingual dictionaries."
        },
        {
          id: "sec-alignment",
          label: "2. CROSS-LINGUAL KNOWLEDGE ALIGNMENT & CONTRASTIVE OBJECTIVE",
          page: 2,
          content: "We evaluated cross-lingual token alignment across 4.2 million peer-reviewed conference proceedings from Europarl, arXiv, and PubMed multi-lingual subsets [2]. Sentence embeddings are calibrated using multi-task bidirectional contrastive loss with InfoNCE formulation. Sub-token vocabularies were dynamically balanced across Germanic, Romance, and Slavic language stems to eliminate tokenization skewness and prevent representation bias in non-English evaluation splits."
        },
        {
          id: "sec-architecture",
          label: "3. DUAL-ENCODER ARCHITECTURE & TOPOLOGICAL MANIFOLD MAPPING",
          page: 2,
          content: "Our deep neural architecture incorporates a 24-layer transformer backbone with shared cross-attention projections. By regularizing the latent space via Wasserstein distance constraints, we force representations of semantic equivalents into identical topological neighborhoods within 1024-dimensional hyperspherical space."
        },
        {
          id: "sec-corpus",
          label: "4. MULTILINGUAL CORPUS CURATION & SUB-TOKEN BALANCING",
          page: 3,
          content: "The pre-training scientific corpus aggregates 4.2 million peer-reviewed publications spanning Computer Science, Computational Biology, Physics, and Material Science. Subword tokenization was standardized using Byte-Pair Encoding (BPE) with a shared vocabulary of 250,000 merge operations."
        },
        {
          id: "sec-results",
          label: "5. EMPIRICAL RESULTS & DOMAIN TRANSFERABILITY",
          page: 4,
          content: "Across 14 evaluation tasks including multi-lingual document summarization, cross-lingual citation linking, and semantic question answering, the multilingual encoder exceeded monolingual baselines by 4.8 BLEURT points [3]. Zero-shot transfer from English training sets to German technical literature yielded an F1 score of 87.2%."
        },
        {
          id: "sec-zeroshot",
          label: "6. ZERO-SHOT CROSS-LINGUAL RETRIEVAL ON LOW-RESOURCE BENCHMARKS",
          page: 5,
          content: "To examine domain robustness, we subjected the model to zero-shot semantic retrieval on specialized biomedical and chemical corpora without fine-tuning [4]. The dense retriever achieved Mean Reciprocal Rank (MRR@10) of 0.814 on German biomedical literature and 0.832 on French technical patents."
        },
        {
          id: "sec-ablation",
          label: "7. ABLATION STUDY: QUANTIZATION THRESHOLDS & INFERENCE LATENCY",
          page: 6,
          content: "We conducted systematic ablation experiments measuring embedding fidelity under post-training dynamic quantization [5]. When compressing the dense model from 32-bit floating point (FP32) to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%."
        },
        {
          id: "sec-error",
          label: "8. ERROR ANALYSIS & VOCABULARY EMBEDDING DRIFT",
          page: 7,
          content: "A detailed qualitative audit of 500 retrieval failures revealed three recurring failure modes: (1) compound German nominal compounds misaligned with periphrastic English constructions, (2) polysemous technical acronyms across disparate sub-disciplines, and (3) mathematical equation representation drift [6]."
        },
        {
          id: "sec-discussion",
          label: "9. DISCUSSION & IMPLICATIONS FOR MULTILINGUAL RESEARCH ENGINES",
          page: 8,
          content: "These empirical findings demonstrate that cross-lingual representation learning has transitioned from theoretical exploration to practical necessity for global scientific discovery [7]. By deploying language-agnostic dense embeddings inside conversational research interfaces, scholarly platforms can dismantle linguistic barriers."
        },
        {
          id: "sec-conclusion",
          label: "10. CONCLUSION & FUTURE DIRECTIONS",
          page: 9,
          content: "In this work, we demonstrated that contrastive cross-lingual representation learning achieves 91.4% semantic fidelity transfer across scientific corpora without bilingual supervision [8]."
        }
      ],
      references: [
        "[1] Rostova, E., & Lindqvist, K. (2026). Cross-Lingual Representation Learning for Multilingual Scientific Literature. Journal of Computational Linguistics, 42(3), 401-428.",
        "[2] Lindqvist, K., & Chen, W. (2025). Multilingual Contrastive Embeddings in Scholarly Search. Proceedings of ACL, 112-126.",
        "[3] Vance, M., Tanaka, A., & Moreau, P. (2025). Interaction Patterns in Multilingual Academic Discovery. ACM TOCHI, 32(1), 1-28.",
        "[4] Devlin, J., Chang, M. W., Lee, K., & Toutanova, K. (2019). BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding. NAACL-HLT, 4171-4186.",
        "[5] Conneau, A., Khandelwal, K., Goyal, N., et al. (2020). Unsupervised Cross-lingual Representation Learning at Scale. ACL, 8440-8451.",
        "[6] Reimers, N., & Gurevych, I. (2020). Making Monolingual Sentence Embeddings Multilingual using Knowledge Distillation. EMNLP, 4512-4525.",
        "[7] Beltagy, I., Lo, K., & Cohan, A. (2019). SciBERT: A Pretrained Language Model for Scientific Text. EMNLP, 3615-3620.",
        "[8] Xue, L., Constant, N., Roberts, A., et al. (2021). mT5: A Massively Multilingual Pre-trained Text-to-Text Transformer. NAACL, 483-498."
      ]
    },
    "doc-102": {
      id: "doc-102",
      title: "Designing with Generative AI: Co-Creation Dynamics in Multi-Lingual Semantic Retrieval",
      author: "By: Marcus Vance, A. Tanaka & P. Moreau",
      affiliation: "Human-Computer Interaction Laboratory, University of Tokyo & Inria Paris",
      languages: ["EN", "JA", "FR"],
      totalPages: 48,
      currentPage: 1,
      doi: "10.1145/3544548.3581200",
      abstract: "As natural language processing models scale to hundreds of languages, interaction interfaces must evolve beyond basic keyword search. We explore how generative AI assistants facilitate interactive literature review for multilingual researchers [1]. Through a controlled user study of 36 researchers analyzing foreign-language papers, we document that integrated cross-lingual synthesis panels reduce cognitive fatigue by 42% while improving extraction accuracy [2].",
      sections: [
        {
          id: "sec-dynamics",
          label: "1. CO-CREATIVE SEARCH INTERFACES",
          content: "Interactive search requires continuous alignment between the researcher's mental model and the retrieval engine's latent space. We examine how real-time translation previews and structured synthesis cards bridge domain discrepancies in cross-lingual literature discovery."
        }
      ]
    }
  },

  // Research Report (Screen 2 Data)
  report: {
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
  },

  // Initial Discussion Chat History (Screen 1 & 2)
  chatHistory: [
    {
      id: "msg-1",
      sender: "user",
      timestamp: "10:42 AM",
      text: "Summarize the core cross-lingual findings from the Munich and Zurich datasets."
    },
    {
      id: "msg-2",
      sender: "assistant",
      timestamp: "10:42 AM",
      text: "Based on the cross-lingual analysis across the Munich and Zurich academic benchmarks, the authors demonstrate that shared multilingual semantic projections achieve a 91.4% semantic fidelity transfer without explicit bilingual dictionaries [1]. However, performance degrades on domain-specific scientific taxonomy in morphologically rich languages like German and Finnish [2]. The authors propose an adaptive vocabulary re-weighting layer that recovers 8.6% of this loss.",
      citations: [
        { id: 1, text: "Section 3: Empirical Results, Page 14" },
        { id: 2, text: "Section 2: Cross-Lingual Knowledge Alignment, Page 9" }
      ]
    }
  ],

  // Multi-lingual automated responses for interactive simulation
  agentResponses: [
    {
      match: ["limitation", "drawback", "weakness"],
      response: "The primary limitations identified in the cross-lingual evaluation include: (1) marked performance degradation in low-resource non-English languages (14.2% F1 loss on morphologically complex datasets), (2) uneven syntactic parsing depth across multi-domain corpora, and (3) alignment drift when quantized below 8-bit precision [1]."
    },
    {
      match: ["method", "architecture", "how does it work"],
      response: "The research utilizes a dual-encoder architecture with language-invariant topological mapping. Instead of machine translating foreign texts, sentence vectors are anchored in a shared multilingual semantic manifold using multi-task bidirectional contrastive loss across 4.2M scientific publications [2]."
    },
    {
      match: ["deutsch", "german", "germanic", "sprache"],
      response: "Für deutschsprachige wissenschaftliche Texte erzielte das System eine Zero-Shot-Genauigkeit von 87.2% F1. Die größte Herausforderung stellten zusammengesetzte Fachbegriffe dar, welche durch eine adaptive Sub-Token-Segmentierung erfolgreich aufgelöst wurden [1]."
    },
    {
      match: ["francais", "french", "romance"],
      response: "Sur le corpus francophone, le modèle démontre une fidélité sémantique de 93.1%, surpassant les méthodes de traduction automatique classiques grâce à l'alignement contrastif direct des structures syntaxiques complexes [3]."
    },
    {
      default: true,
      response: "Analysis of the multi-lingual scientific corpus indicates that cross-lingual semantic alignment effectively bridges language boundaries for scholarly retrieval [1]. The model extracts cross-lingual relationships with high precision while maintaining citation graph topology. Would you like me to generate a comparative breakdown across specific language pairs?"
    }
  ]
};

// Export for browser scope
window.MockResearchData = MockResearchData;
