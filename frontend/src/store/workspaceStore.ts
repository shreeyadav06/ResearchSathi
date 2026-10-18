import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { 
  WorkspaceStoreState, 
  PaperTabState, 
  CitationReference, 
  ClaimVerificationStatus 
} from '../types/workspace';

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
        const { openTabs } = get();
        const existing = openTabs.find((t) => t.documentId === paper.documentId);
        if (existing) {
          set({ activeTabId: existing.documentId });
          return;
        }

        const newTab: PaperTabState = {
          ...paper,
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
