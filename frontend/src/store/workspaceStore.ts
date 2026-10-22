import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { 
  WorkspaceStoreState, 
  PaperTabState 
} from '../types/workspace';
import { cleanPaper } from '../utils/documentSanitizer';

// Pre-seeded academic papers for instant multi-tab demonstration
const initialPapers: PaperTabState[] = [
  {
    documentId: 'doc-101',
    title: 'Cross-Lingual Representation Learning for Multilingual Scientific Literature',
    authors: 'Dr. Elena Rostova & K. Lindqvist',
    year: 2026,
    doi: '10.1145/3618480.3624012',
    currentPage: 1,
    totalPages: 9,
    zoomLevel: 100,
    scrollPosition: 0,
    languages: ['EN', 'DE', 'FR', 'ES', 'ZH'],
    abstract: 'Cross-lingual representation learning has emerged as a cornerstone for democratizing access to scientific discoveries published across heterogeneous linguistic corpora [1]. In this investigation, we present an empirical evaluation of contrastive sentence encoders trained over multilingual academic repositories.',
    sections: [
      { id: 'sec-intro', label: '1. INTRODUCTION & METHODOLOGY', page: 1 },
      { id: 'sec-align', label: '2. KNOWLEDGE ALIGNMENT & INFONCE', page: 2 },
      { id: 'sec-arch', label: '3. DUAL-ENCODER ARCHITECTURE', page: 3 },
      { id: 'sec-results', label: '5. EMPIRICAL RESULTS & DOMAIN TRANSFER', page: 4 },
      { id: 'sec-ablation', label: '7. ABLATION STUDY: QUANTIZATION & LATENCY', page: 6 },
      { id: 'sec-limitations', label: '8. LIMITATIONS & EMBEDDING DRIFT', page: 7 }
    ]
  },
  {
    documentId: 'doc-102',
    title: 'Designing with Generative AI: Co-Creation Dynamics in Multilingual Semantic Retrieval',
    authors: 'M. Vance, A. Tanaka & P. Moreau',
    year: 2025,
    doi: '10.1145/3544548.3581234',
    currentPage: 1,
    totalPages: 14,
    zoomLevel: 100,
    scrollPosition: 0,
    languages: ['EN', 'JA', 'FR'],
    abstract: 'Investigating interaction patterns when researchers co-create scholarly queries alongside generative retrieval agents in cross-domain environments.',
    sections: [
      { id: 'sec-102-intro', label: '1. EXECUTIVE OVERVIEW', page: 1 },
      { id: 'sec-102-method', label: '2. QUALITATIVE CO-DESIGN STUDY', page: 3 },
      { id: 'sec-102-results', label: '3. INTERACTION DYNAMICS', page: 7 },
      { id: 'sec-102-discussion', label: '4. DESIGN IMPLICATIONS', page: 11 }
    ]
  },
  {
    documentId: 'doc-103',
    title: 'SPECTER: Document-level Representation Learning using Citation-informed Transformers',
    authors: 'Arman Cohan, Sergey Feldman, Iz Beltagy et al.',
    year: 2020,
    doi: '10.18653/v1/2020.acl-main.207',
    currentPage: 1,
    totalPages: 12,
    zoomLevel: 100,
    scrollPosition: 0,
    languages: ['EN'],
    abstract: 'Scientific paper representation learning relies on inter-document citation networks to construct dense topological embeddings for document classification, recommendation, and link prediction.',
    sections: [
      { id: 'sec-103-intro', label: '1. INTRODUCTION', page: 1 },
      { id: 'sec-103-method', label: '2. CITATION-INFORMED TRIPLET LOSS', page: 3 },
      { id: 'sec-103-experiments', label: '3. SCIENTIFIC DOWNSTREAM EVALUATION', page: 6 },
      { id: 'sec-103-conclusion', label: '4. CONCLUSION', page: 10 }
    ]
  },
  {
    documentId: 'doc-104',
    title: 'SciFact: Automated Verification of Scientific Claims against Scholarly Evidence',
    authors: 'David Wadden, Shanchuan Lin, Kyle Lo et al.',
    year: 2020,
    doi: '10.18653/v1/2020.emnlp-main.256',
    currentPage: 1,
    totalPages: 16,
    zoomLevel: 100,
    scrollPosition: 0,
    languages: ['EN', 'DE'],
    abstract: 'We introduce the task of scientific claim verification: given an academic hypothesis, systems retrieve relevant rationale abstracts and classify the claim as Supported, Refuted, or Not Enough Info.',
    sections: [
      { id: 'sec-104-task', label: '1. TASK FORMULATION & CORPUS', page: 1 },
      { id: 'sec-104-rationale', label: '2. RATIONALE EXTRACTION PIPELINE', page: 4 },
      { id: 'sec-104-nli', label: '3. CROSS-ENCODER NLI CLASSIFICATION', page: 8 },
      { id: 'sec-104-error', label: '4. ERROR ANALYSIS & SCIENTIFIC NOISE', page: 12 }
    ]
  },
  {
    documentId: 'doc-105',
    title: 'SciCite: Categorizing Citations by Intent in Academic Literature',
    authors: 'Arman Cohan, Waleed Ammar, Madeleine van Zuylen et al.',
    year: 2019,
    doi: '10.18653/v1/n19-1099',
    currentPage: 1,
    totalPages: 11,
    zoomLevel: 100,
    scrollPosition: 0,
    languages: ['EN'],
    abstract: 'Citing behavior carries distinct academic intentions. We categorize citation contexts into Method, Background, and Result Comparison using contextualized representations and scientific scaffolding.',
    sections: [
      { id: 'sec-105-intro', label: '1. INTRODUCTION & MOTIVATION', page: 1 },
      { id: 'sec-105-annot', label: '2. SCIENTIFIC CITATION ANNOTATION', page: 3 },
      { id: 'sec-105-models', label: '3. INTENT CLASSIFICATION ARCHITECTURES', page: 5 },
      { id: 'sec-105-results', label: '4. EMPIRICAL BENCHMARKS', page: 8 }
    ]
  }
];

export const useWorkspaceStore = create<WorkspaceStoreState>()(
  devtools(
    (set, get) => ({
      editorPanelRatio: 50,
      setEditorPanelRatio: (ratio) => 
        set({ editorPanelRatio: Math.min(80, Math.max(20, ratio)) }),

      openTabs: initialPapers,
      activeTabId: 'doc-101',

      openPaperInTab: (paper) => {
        const clean = cleanPaper(paper);
        const { openTabs } = get();
        const existingIdx = openTabs.findIndex((t) => t.documentId === clean.documentId);
        if (existingIdx >= 0) {
          const updatedTabs = [...openTabs];
          updatedTabs[existingIdx] = {
            ...updatedTabs[existingIdx],
            ...clean,
          };
          set({ openTabs: updatedTabs, activeTabId: clean.documentId });
          return;
        }

        const newTab: PaperTabState = {
          ...clean,
          currentPage: 1,
          zoomLevel: 100,
          scrollPosition: 0,
        };

        set({
          openTabs: [...openTabs, newTab],
          activeTabId: newTab.documentId,
        });
      },

      closeTab: (documentId) => {
        const { openTabs, activeTabId } = get();
        if (openTabs.length <= 1) return; // Keep at least one tab open

        const filtered = openTabs.filter((t) => t.documentId !== documentId);
        let nextActive = activeTabId;

        if (activeTabId === documentId) {
          nextActive = filtered.length > 0 ? filtered[filtered.length - 1].documentId : null;
        }

        set({ openTabs: filtered, activeTabId: nextActive });
      },

      setActiveTab: (documentId) => set({ activeTabId: documentId }),

      updateTabViewport: (documentId, updates) => {
        set((state) => ({
          openTabs: state.openTabs.map((tab) =>
            tab.documentId === documentId ? { ...tab, ...updates } : tab
          ),
        }));
      },

      jumpToCitation: (citation) => {
        const { openTabs, openPaperInTab, setActiveTab, updateTabViewport } = get();
        const existing = openTabs.find((t) => t.documentId === citation.paperId);

        if (!existing) {
          openPaperInTab({
            documentId: citation.paperId,
            title: citation.paperTitle,
            authors: citation.authors,
            year: citation.year,
            doi: citation.doi,
            totalPages: 10,
            sections: [],
          });
        }

        setActiveTab(citation.paperId);
        updateTabViewport(citation.paperId, {
          currentPage: citation.targetPage,
        });
      },

      citationsInDraft: {
        'cit-1': {
          id: 'cit-1',
          paperId: 'doc-101',
          paperTitle: 'Cross-Lingual Representation Learning for Multilingual Scientific Literature',
          authors: 'Rostova & Lindqvist',
          year: 2026,
          doi: '10.1145/3618480.3624012',
          targetPage: 6,
          targetSection: '7. ABLATION STUDY',
          snippetText: 'When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%.',
          verificationStatus: 'ENTAILED',
          verificationConfidence: 0.94,
          intent: 'METHOD'
        }
      },

      registerDraftCitation: (citation) => {
        set((state) => ({
          citationsInDraft: { ...state.citationsInDraft, [citation.id]: citation },
        }));
      },

      removeDraftCitation: (citationId) => {
        set((state) => {
          const updated = { ...state.citationsInDraft };
          delete updated[citationId];
          return { citationsInDraft: updated };
        });
      },

      updateVerificationResult: (citationId, status, confidence) => {
        set((state) => {
          const current = state.citationsInDraft[citationId];
          if (!current) return state;
          return {
            citationsInDraft: {
              ...state.citationsInDraft,
              [citationId]: {
                ...current,
                verificationStatus: status,
                verificationConfidence: confidence,
              },
            },
          };
        });
      },

      isOutlineDrawerOpen: false,
      toggleOutlineDrawer: () => 
        set((state) => ({ isOutlineDrawerOpen: !state.isOutlineDrawerOpen })),

      workspaceMode: 'split',
      setWorkspaceMode: (mode) => set({ workspaceMode: mode }),

      selectedPdfText: null,
      setSelectedPdfText: (sel) => set({ selectedPdfText: sel }),
    }),
    { name: 'ResearchSathi-Workspace' }
  )
);
