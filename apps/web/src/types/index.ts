export interface Author {
  id: string;
  name: string;
  institution?: string;
  citationCount?: number;
  paperCount?: number;
  hIndex?: number;
}

export interface Paper {
  id: string;
  title: string;
  authors: { name: string; institution?: string }[];
  year: number;
  venue?: string;
  doi?: string;
  citationCount: number;
  referenceCount: number;
  similarCount?: number;
  abstract?: string;
  keywords?: string[];
  pdfUrl?: string;
  paperUrl?: string;
  isOpenAccess?: boolean;
  isIncomplete?: boolean;
}

export interface Collection {
  id: string;
  name: string;
  color?: string;
  paperIds: string[];
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
  isReadingList?: boolean;
}

export interface Note {
  id: string;
  paperId?: string;
  collectionId?: string;
  title?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface GraphNode {
  id: string;
  title: string;
  year: number;
  citationCount: number;
  isSeed: boolean;
  cluster: number;
  authors: string;
  firstAuthor: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type?: 'cites' | 'similar';
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface SearchFilters {
  query: string;
  yearRange: [number, number];
  minCitations: number;
  openAccessOnly: boolean;
  type?: 'all' | 'journal' | 'conference' | 'preprint';
}

export interface Workspace {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  workspaces: Workspace[];
  activeWorkspaceId: string;
}

export interface UniversityPartner {
  name: string;
  location: string;
  shortName: string;
}

export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  institution: string;
  avatarUrl?: string;
}

export interface PricingFeature {
  name: string;
  category: "Discovery" | "Organization" | "Integrations" | "Enterprise";
  free: string | boolean;
  institutional: string | boolean;
  description?: string;
}

export interface WorkspaceColumns {
  sidebarOpen: boolean;
  candidateListOpen: boolean;
  detailOpen: boolean;
  deepDiveOpen: boolean;
}

export interface WorkspaceState {
  columns: WorkspaceColumns;
  activePaper: Paper | null;
  selectedSeedIds: string[];
  deepDiveMode: "similar" | "references" | "citations" | null;
  graphLayoutMode: "network" | "timeline";
  searchQuery: string;
  searchResults: Paper[];
  // Actions
  setSearchQuery: (query: string) => void;
  openPaperDetail: (paper: Paper) => void;
  closePaperDetail: () => void;
  toggleSeedSelection: (paperId: string) => void;
  openDeepDive: (mode: "similar" | "references" | "citations", paper: Paper) => void;
  closeDeepDive: () => void;
  setGraphLayoutMode: (mode: "network" | "timeline") => void;
}
