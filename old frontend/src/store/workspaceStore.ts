import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { 
  WorkspaceStoreState, 
  PaperTabState 
} from '../types/workspace';
import { cleanPaper } from '../utils/documentSanitizer';

// Clean initial state for new user workspace (no mock papers)
const initialPapers: PaperTabState[] = [];

export const useWorkspaceStore = create<WorkspaceStoreState>()(
  devtools(
    (set, get) => ({
      editorPanelRatio: 50,
      setEditorPanelRatio: (ratio) => 
        set({ editorPanelRatio: Math.min(80, Math.max(20, ratio)) }),

      openTabs: initialPapers,
      activeTabId: null,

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
        const filtered = openTabs.filter((t) => t.documentId !== documentId);
        let nextActive = activeTabId;

        if (activeTabId === documentId) {
          nextActive = filtered.length > 0 ? filtered[filtered.length - 1].documentId : null;
        }

        set({ openTabs: filtered, activeTabId: nextActive });
      },

      clearAllTabs: () => {
        set({ openTabs: [], activeTabId: null });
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

      citationsInDraft: {},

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
