/**
 * ResearchSathi - Commercial Academic Workspace & Multi-Paper Types
 */

export type ClaimVerificationStatus = 'ENTAILED' | 'CONTRADICTED' | 'NEUTRAL' | 'CHECKING';

export type CitationIntent = 'BACKGROUND' | 'METHOD' | 'RESULT_COMPARISON';

export interface DocumentSectionOutline {
  id: string;
  label: string;
  page: number;
  content?: string;
  images?: string[];
  tables?: Array<{
    id: string;
    title: string;
    headers: string[];
    rows: string[][];
  }>;
}

export interface CitationReference {
  id: string;
  paperId: string;
  paperTitle: string;
  authors: string;
  year: number;
  doi: string;
  targetPage: number;
  targetSection: string;
  snippetText: string;
  verificationStatus: ClaimVerificationStatus;
  verificationConfidence: number;
  intent: CitationIntent;
  orientation?: "portrait" | "landscape";
}

export interface PaperTabState {
  documentId: string;
  title: string;
  authors: string;
  year: number;
  doi: string;
  pdfUrl?: string;
  currentPage: number;
  totalPages: number;
  zoomLevel: number;
  scrollPosition: number;
  activeHighlightId?: string;
  sections: DocumentSectionOutline[];
  abstract?: string;
  languages?: string[];
  pageImages?: Record<number, string[]>;
  orientation?: "portrait" | "landscape";
  aspectRatio?: number;
}

export interface DocumentMatrixItem {
  id: string;
  title: string;
  authors: string;
  year: number;
  doi: string;
  keyFindings: string;
  methodology: string;
  citationSentiment: 'Supportive' | 'Neutral' | 'Critical' | 'Disputed';
  sentimentScore: number;
  language: string;
}

export interface WorkspaceStoreState {
  // Split Screen Sizing (Percentage 20% - 80%)
  editorPanelRatio: number;
  setEditorPanelRatio: (ratio: number) => void;

  // Multi-Tab PDF Manager
  openTabs: PaperTabState[];
  activeTabId: string | null;
  openPaperInTab: (paper: Omit<PaperTabState, 'currentPage' | 'zoomLevel' | 'scrollPosition'>) => void;
  closeTab: (documentId: string) => void;
  clearAllTabs: () => void;
  setActiveTab: (documentId: string) => void;
  updateTabViewport: (
    documentId: string, 
    updates: Partial<Pick<PaperTabState, 'currentPage' | 'zoomLevel' | 'scrollPosition' | 'activeHighlightId'>>
  ) => void;
  jumpToCitation: (citation: CitationReference) => void;

  // Active Citations in Current Draft Document
  citationsInDraft: Record<string, CitationReference>;
  registerDraftCitation: (citation: CitationReference) => void;
  removeDraftCitation: (citationId: string) => void;
  updateVerificationResult: (citationId: string, status: ClaimVerificationStatus, confidence: number) => void;

  // Document Outline Drawer
  isOutlineDrawerOpen: boolean;
  toggleOutlineDrawer: () => void;

  // Active View Mode (Workspace Split, Matrix Dashboard)
  workspaceMode: 'split' | 'matrix' | 'reader-only' | 'editor-only';
  setWorkspaceMode: (mode: 'split' | 'matrix' | 'reader-only' | 'editor-only') => void;

  // Selected Text from PDF for Action Toolbar
  selectedPdfText: {
    text: string;
    page: number;
    section: string;
    documentId: string;
  } | null;
  setSelectedPdfText: (sel: WorkspaceStoreState['selectedPdfText']) => void;
}
