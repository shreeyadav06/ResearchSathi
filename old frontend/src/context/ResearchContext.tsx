import React, { createContext, useContext, useState, useEffect } from "react";
import { 
  AcademicPaper, 
  ResearchSession, 
  ChatMessage, 
  ActivePage, 
  ContentViewMode,
  PAGE_ROUTES,
  getPageFromPath,
  UploadProgressState
} from "../types";
import { 
  mockDocuments, 
  initialSessions,
  initialChatHistory 
} from "../services/mockData";
import { apiService } from "../services/api";
import { useWorkspaceStore } from "../store/workspaceStore";
import { useManuscriptStore } from "../store/manuscriptStore";
import { cleanPaper, sanitizeDocumentsMap } from "../utils/documentSanitizer";

interface ResearchContextType {
  activeSession: ResearchSession;
  sessions: ResearchSession[];
  switchSession: (sessionId: string) => void;
  closeSession: (sessionId: string) => void;
  clearAllSessions: () => void;
  createSession: (title?: string, mode?: "qa" | "authoring") => Promise<void>;
  uploadPaper: (file: File, technique?: "auto" | "opendataloader" | "mineru" | "client") => Promise<void>;
  uploadProgress: UploadProgressState | null;
  chatMode: "qa" | "authoring";
  setChatMode: (mode: "qa" | "authoring") => void;
  activeDocument: AcademicPaper;
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;
  contentView: ContentViewMode;
  setContentView: (mode: ContentViewMode) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalPages: number;
  nextPage: () => void;
  prevPage: () => void;
  zoomLevel: number;
  zoomIn: () => void;
  zoomOut: () => void;
  messages: ChatMessage[];
  sendMessage: (text: string) => Promise<void>;
  deleteMessage: (id: string) => void;
  isProcessingQuery: boolean;
  refreshSessions: () => Promise<void>;
  allPapers: AcademicPaper[];
  openPaperInAssistant: (paperId: string) => void;
  syncedDraft: AcademicPaper;
  selectDraftAsActive: () => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  brandTheme: "researchrabbit" | "researchsathi";
  toggleBrandTheme: () => void;
  setBrandTheme: (theme: "researchrabbit" | "researchsathi") => void;
  activeMode: "search" | "library";
  setActiveMode: (mode: "search" | "library") => void;
  selectedPaperIds: string[];
  toggleSelectPaper: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const ResearchContext = createContext<ResearchContextType | undefined>(undefined);

export const ResearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Extract and persist workspace project ID for isolated workspace storage
  const currentProjectId = React.useMemo(() => {
    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(/\/workspace\/([^\/]+)/);
      if (match && match[1]) {
        try {
          sessionStorage.setItem("rs_active_project_id", match[1]);
        } catch {}
        return match[1];
      }
      try {
        const stored = sessionStorage.getItem("rs_active_project_id");
        if (stored) return stored;
      } catch {}
    }
    return "";
  }, []);

  const getStorageKey = React.useCallback((base: string) => {
    return currentProjectId ? `${base}_${currentProjectId}` : base;
  }, [currentProjectId]);
  const [sessions, setSessions] = useState<ResearchSession[]>(() => {
    return initialSessions && initialSessions.length > 0 ? initialSessions : [
      {
        id: "session-tuan-2026",
        title: "Tuan, 2026 - Citation Network",
        fullTitle: "Cross-Lingual Knowledge Transfer and Multi-Task Reasoning in Scientific Citation Graphs",
        status: "active",
        documentId: "doc-tuan-2026"
      }
    ];
  });
  const [syncedDraft, setSyncedDraft] = useState<AcademicPaper>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(getStorageKey("researchsathi_editable_draft"));
        if (saved) {
          const parsed = JSON.parse(saved);
          return cleanPaper(parsed);
        }
      } catch {}
    }
    return {
      id: "doc-draft",
      title: "Untitled Manuscript Draft",
      author: "Author (Manuscript Draft)",
      affiliation: "Active Authoring Workspace",
      languages: ["EN"] as any,
      totalPages: 1,
      currentPage: 1,
      doi: "draft/local-authoring",
      abstract: "Abstract of the proposed academic study.",
      sections: [
        {
          id: "sec-1",
          label: "1. Introduction",
          page: 1,
          content: "Begin drafting your manuscript here or use the AI assistant to outline your sections..."
        }
      ]
    };
  });

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("researchsathi_theme");
      if (saved === "dark" || saved === "light") return saved;
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (theme === "dark") {
      document.body.classList.add("dark");
    } else {
      document.body.classList.remove("dark");
    }
    localStorage.setItem("researchsathi_theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === "light" ? "dark" : "light"));
  };

  const [brandTheme, setBrandThemeState] = useState<"researchrabbit" | "researchsathi">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("research_brand_theme");
      if (saved === "researchsathi" || saved === "researchrabbit") return saved;
    }
    return "researchrabbit";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-brand", brandTheme);
    localStorage.setItem("research_brand_theme", brandTheme);
  }, [brandTheme]);

  const toggleBrandTheme = () => {
    setBrandThemeState(prev => (prev === "researchrabbit" ? "researchsathi" : "researchrabbit"));
  };

  const setBrandTheme = (newBrand: "researchrabbit" | "researchsathi") => {
    setBrandThemeState(newBrand);
  };

  const [activeMode, setActiveMode] = useState<"search" | "library">("search");
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const toggleSelectPaper = (id: string) => {
    setSelectedPaperIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };
  const [customDocuments, setCustomDocuments] = useState<Record<string, AcademicPaper>>(() => {
    if (typeof window !== "undefined") {
      try {
        const key = currentProjectId ? `researchsathi_custom_documents_${currentProjectId}` : "researchsathi_custom_documents";
        const saved = localStorage.getItem(key);
        if (saved) {
          const parsed = JSON.parse(saved);
          const sanitized = sanitizeDocumentsMap(parsed);
          if (Object.keys(sanitized).length > 0) return sanitized;
        }
      } catch (err) {
        console.warn("Error restoring customDocuments:", err);
      }
    }
    return mockDocuments;
  });

  // Sync customDocuments to localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(getStorageKey("researchsathi_custom_documents"), JSON.stringify(customDocuments));
      } catch (err) {
        console.warn("Error saving customDocuments to localStorage:", err);
      }
    }
  }, [customDocuments]);

  // Restore custom documents into workspace store and sync with backend
  useEffect(() => {
    const list = Object.values(customDocuments);
    if (list.length > 0) {
      apiService.syncDocuments(list).catch(() => {});
      list.forEach(d => {
        try {
          const cleanDoc = cleanPaper(d);
          useWorkspaceStore.getState().openPaperInTab({
            documentId: cleanDoc.id,
            title: cleanDoc.title,
            authors: cleanDoc.author || "",
            year: new Date().getFullYear(),
            doi: cleanDoc.doi || "",
            totalPages: cleanDoc.totalPages || 1,
            orientation: cleanDoc.orientation || "portrait",
            aspectRatio: cleanDoc.aspectRatio || 0.707,
            sections: (cleanDoc.sections || []).map((s: any, idx: number) => ({
              id: s.id || `sec-${idx + 1}`,
              label: s.label || "",
              page: s.page || idx + 1,
              content: s.content,
              images: s.images,
              tables: s.tables
            })),
            abstract: cleanDoc.abstract || "",
            languages: (cleanDoc.languages && cleanDoc.languages.length > 0) ? cleanDoc.languages : ["EN"],
            pageImages: cleanDoc.pageImages || {}
          });
        } catch (e) {
          console.warn("Failed to sync custom document to workspace store:", e);
        }
      });
    }
  }, []);

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(getStorageKey("researchsathi_active_session"));
      if (saved && saved !== "session-1" && saved !== "session-2" && saved !== "session-doc-101") {
        return saved;
      }
    }
    return "session-tuan-2026";
  });
  const [chatMode, setChatMode] = useState<"qa" | "authoring">("qa");
  const [activePage, setActivePageState] = useState<ActivePage>(() => {
    if (typeof window !== "undefined") {
      return getPageFromPath(window.location.pathname);
    }
    return "assistant";
  });

  const setActivePage = (page: ActivePage) => {
    setActivePageState(page);
    if (typeof window !== "undefined") {
      const targetPath = PAGE_ROUTES[page] || "/active-document-assistant";
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page }, "", targetPath);
      }
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePopState = () => {
      const page = getPageFromPath(window.location.pathname);
      setActivePageState(page);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const [contentView, setContentView] = useState<ContentViewMode>("pdf");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [messages, setMessages] = useState<ChatMessage[]>(initialChatHistory);
  const [isProcessingQuery, setIsProcessingQuery] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);

  // Sync activeSessionId with localStorage
  useEffect(() => {
    if (activeSessionId) {
      localStorage.setItem(getStorageKey("researchsathi_active_session"), activeSessionId);
    }
  }, [activeSessionId]);

  const uploadPaper = async (
    file: File,
    technique: "auto" | "opendataloader" | "mineru" | "client" = "auto"
  ) => {
    setUploadProgress({
      isUploading: true,
      fileName: file.name,
      progress: 15,
      stage: technique === "client" 
        ? "Parsing PDF locally in browser (zero GPU)..." 
        : "Reading PDF bytes & extracting document structure...",
      stepIndex: 1
    });

    let currentProgress = 15;
    const progressTimer = setInterval(() => {
      currentProgress += Math.floor(Math.random() * 8) + 4;
      if (currentProgress > 92) {
        currentProgress = 92;
        clearInterval(progressTimer);
      }

      let stage = technique === "client"
        ? "Extracting text, sections and metadata locally in browser..."
        : "Reading PDF stream & extracting document structure...";
      let stepIndex = 1;
      if (currentProgress >= 28 && currentProgress < 58) {
        stage = "Parsing scholarly metadata, authors & section hierarchy...";
        stepIndex = 2;
      } else if (currentProgress >= 58 && currentProgress < 85) {
        stage = "Extracting high-resolution figures & scientific diagrams...";
        stepIndex = 3;
      } else if (currentProgress >= 85) {
        stage = "Indexing into multi-lingual corpus & synchronizing workspace...";
        stepIndex = 4;
      }

      setUploadProgress({
        isUploading: true,
        fileName: file.name,
        progress: currentProgress,
        stage,
        stepIndex
      });
    }, 180);

    try {
      const res = await apiService.uploadDocument(file, technique);
      clearInterval(progressTimer);

      if (res.success && res.data) {
        const cleanDoc = cleanPaper(res.data);
        const newPaper: AcademicPaper = {
          id: cleanDoc.id,
          title: cleanDoc.title,
          author: cleanDoc.author || "",
          affiliation: cleanDoc.affiliation || "",
          languages: (cleanDoc.languages || ["EN"]) as any,
          totalPages: cleanDoc.totalPages || 1,
          currentPage: 1,
          doi: cleanDoc.doi || "",
          abstract: cleanDoc.abstract || "",
          sections: cleanDoc.sections || [],
          pageImages: cleanDoc.pageImages || {},
          orientation: cleanDoc.orientation || "portrait",
          aspectRatio: cleanDoc.aspectRatio || 0.707
        };

        setCustomDocuments(prev => ({ ...prev, [cleanDoc.id]: newPaper }));

        // Bidirectional sync: Immediately open uploaded paper in Split Workspace tabs
        try {
          useWorkspaceStore.getState().openPaperInTab({
            documentId: cleanDoc.id,
            title: cleanDoc.title,
            authors: cleanDoc.author || "",
            year: new Date().getFullYear(),
            doi: cleanDoc.doi || "",
            totalPages: cleanDoc.totalPages || 1,
            orientation: cleanDoc.orientation || "portrait",
            aspectRatio: cleanDoc.aspectRatio || 0.707,
            sections: (cleanDoc.sections || []).map((s: any, idx: number) => ({
              id: s.id || `sec-${idx + 1}`,
              label: s.label || "",
              page: s.page || idx + 1,
              content: s.content,
              images: s.images,
              tables: s.tables
            })),
            abstract: cleanDoc.abstract || "",
            languages: (cleanDoc.languages && cleanDoc.languages.length > 0) ? cleanDoc.languages : ["EN"],
            pageImages: cleanDoc.pageImages || {}
          });
        } catch (syncErr) {
          console.warn("[ResearchContext] Error syncing with workspace store:", syncErr);
        }

        // Bidirectional sync: notify ManuscriptStore to reload reference catalog
        try {
          useManuscriptStore.getState().loadReferences();
        } catch (refErr) {
          console.warn("[ResearchContext] Error reloading manuscript references:", refErr);
        }

        const newSessionId = `session-${Date.now()}`;
        const newSession: ResearchSession = {
          id: newSessionId,
          title: cleanDoc.title.length > 25 ? cleanDoc.title.slice(0, 24) + "..." : cleanDoc.title,
          fullTitle: cleanDoc.title,
          status: "active",
          documentId: cleanDoc.id
        };

        // Persist session to backend scoped to current project
        apiService.createSession(
          newSession.title,
          cleanDoc.id,
          "qa",
          currentProjectId || undefined
        ).catch(() => {});

        setSessions(prev => [newSession, ...prev]);
        setActiveSessionId(newSessionId);
        setCurrentPage(1);
        setContentView("pdf");
        setMessages([]);

        // Flash 100% completion screen
        setUploadProgress({
          isUploading: true,
          fileName: file.name,
          progress: 100,
          stage: "Ingestion complete! Loading workspace...",
          stepIndex: 4
        });
        await new Promise(resolve => setTimeout(resolve, 600));
      }
    } catch (err) {
      clearInterval(progressTimer);
      console.error("[ResearchContext] Error uploading paper:", err);
    } finally {
      clearInterval(progressTimer);
      setUploadProgress(null);
    }
  };

  // Initial load: Fetch sessions from SQLite backend scoped to current project
  const refreshSessions = async () => {
    try {
      const res = await apiService.getSessions(currentProjectId || undefined);
      if (res.success && res.data && res.data.length > 0) {
        const mappedSessions: ResearchSession[] = res.data.map(s => ({
          id: s.id,
          title: s.title,
          fullTitle: s.title,
          status: "active",
          documentId: s.activeDocumentId || "doc-draft"
        }));
        setSessions(mappedSessions);

        // If current active session is in backend, load its messages
        const targetId = mappedSessions.some(s => s.id === activeSessionId)
          ? activeSessionId
          : mappedSessions[0].id;
        
        setActiveSessionId(targetId);
        loadSessionMessages(targetId);
      } else {
        // Clean default session for a new workspace
        const initSess: ResearchSession = {
          id: "session-init",
          title: "New Research Discussion",
          fullTitle: "New Research Discussion",
          status: "active",
          documentId: "doc-draft"
        };
        setSessions([initSess]);
        setActiveSessionId("session-init");
        setMessages([]);
      }
    } catch (err) {
      console.info("[ResearchContext] Offline mode: loaded fallback session state.");
      if (sessions.length === 0) {
        setSessions(initialSessions);
        setActiveSessionId("session-tuan-2026");
      }
    }
  };

  const loadSessionMessages = async (sessId: string) => {
    try {
      const res = await apiService.getSessionHistory(sessId);
      if (res.success && res.data && res.data.messages && res.data.messages.length > 0) {
        setMessages(res.data.messages);
      }
    } catch (err) {
      console.info(`[ResearchContext] Using cached messages for ${sessId}`);
    }
  };

  useEffect(() => {
    refreshSessions();

    const handleUploadedSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      const raw = customEvent.detail;
      if (!raw || !raw.id) return;
      const cleanDoc = cleanPaper(raw);
      const newPaper: AcademicPaper = {
        id: cleanDoc.id,
        title: cleanDoc.title,
        author: cleanDoc.author || "",
        affiliation: cleanDoc.affiliation || "",
        languages: (cleanDoc.languages || ["EN"]) as any,
        totalPages: cleanDoc.totalPages || 1,
        currentPage: 1,
        doi: cleanDoc.doi || "",
        abstract: cleanDoc.abstract || "",
        sections: cleanDoc.sections || [],
        pageImages: cleanDoc.pageImages || {},
        orientation: cleanDoc.orientation || "portrait",
        aspectRatio: cleanDoc.aspectRatio || 0.707
      };
      setCustomDocuments(prev => ({ ...prev, [cleanDoc.id]: newPaper }));
      const newSessionId = `session-${Date.now()}`;
      const newSession: ResearchSession = {
        id: newSessionId,
        title: cleanDoc.title.length > 25 ? cleanDoc.title.slice(0, 24) + "..." : cleanDoc.title,
        fullTitle: cleanDoc.title,
        status: "active",
        documentId: cleanDoc.id
      };
      setSessions(prev => [newSession, ...prev]);
      setActiveSessionId(newSessionId);
    };

    const handleDraftSynced = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      const draftPaper: AcademicPaper = {
        id: "doc-draft",
        title: detail.title || "Multilingual Scholarly Synthesis Draft",
        author: "Author (Manuscript Draft)",
        affiliation: "Active Authoring Workspace",
        languages: ["EN"] as any,
        totalPages: Math.max(1, detail.sections?.length || 1),
        currentPage: 1,
        doi: "draft/local-workspace",
        abstract: detail.abstract || "",
        sections: (detail.sections || []).map((s: any, idx: number) => ({
          id: s.id || `sec-${idx + 1}`,
          label: s.title || s.label || `Section ${idx + 1}`,
          page: idx + 1,
          content: s.content || "",
          images: s.images || []
        }))
      };
      setSyncedDraft(draftPaper);
      setCustomDocuments(prev => ({ ...prev, "doc-draft": draftPaper }));
      try {
        localStorage.setItem("researchsathi_editable_draft", JSON.stringify(draftPaper));
      } catch {}
    };

    window.addEventListener('academic-paper-uploaded', handleUploadedSync);
    window.addEventListener('academic-draft-synced', handleDraftSynced);
    return () => {
      window.removeEventListener('academic-paper-uploaded', handleUploadedSync);
      window.removeEventListener('academic-draft-synced', handleDraftSynced);
    };
  }, []);

  const EMPTY_DOCUMENT: AcademicPaper = React.useMemo(() => ({
    id: "",
    title: "",
    author: "",
    affiliation: "",
    languages: [],
    totalPages: 1,
    currentPage: 1,
    doi: "",
    abstract: "",
    sections: []
  }), []);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0] || {
    id: "",
    title: "New Discussion",
    fullTitle: "New Research Discussion",
    status: "inactive",
    documentId: ""
  };

  const activeDocument: AcademicPaper = React.useMemo(() => {
    if (contentView === "draft" || activeSession?.documentId === "doc-draft") {
      return customDocuments["doc-draft"] || syncedDraft;
    }
    if (activeSession?.documentId && customDocuments[activeSession.documentId]) {
      return customDocuments[activeSession.documentId];
    }
    if (activeSession?.documentId && mockDocuments[activeSession.documentId]) {
      return mockDocuments[activeSession.documentId];
    }
    const uploadedDocs = Object.values(customDocuments).filter(d => d.id && d.id !== "doc-draft");
    if (uploadedDocs.length > 0) {
      return uploadedDocs[0];
    }
    if (mockDocuments["doc-tuan-2026"]) {
      return mockDocuments["doc-tuan-2026"];
    }
    return EMPTY_DOCUMENT;
  }, [contentView, activeSession, customDocuments, syncedDraft, EMPTY_DOCUMENT]);

  const totalPages = activeDocument.totalPages || 1;

  // Reactive unified paper registry for all tabs (Corpus Library, Assistant, Split Workspace)
  const allPapers: AcademicPaper[] = React.useMemo(() => {
    const paperMap = new Map<string, AcademicPaper>();

    // 1. User uploaded documents
    Object.values(customDocuments).forEach(p => {
      if (p.id) paperMap.set(p.id, p);
    });

    // 2. Current active manuscript draft
    const draft = customDocuments["doc-draft"] || syncedDraft;
    if (draft && draft.id) {
      paperMap.set("doc-draft", draft);
    }

    // 3. Fallback mock papers for offline demo / no GPU
    if (paperMap.size <= 1) {
      Object.values(mockDocuments).forEach(p => {
        if (p.id) paperMap.set(p.id, p);
      });
    }

    return Array.from(paperMap.values());
  }, [customDocuments, syncedDraft]);

  const selectDraftAsActive = () => {
    let draftSession = sessions.find(s => s.documentId === "doc-draft");
    if (!draftSession) {
      draftSession = {
        id: "session-draft",
        title: "Draft Manuscript",
        fullTitle: syncedDraft.title || "Editable Draft Manuscript",
        status: "active",
        documentId: "doc-draft"
      };
      setSessions(prev => [draftSession!, ...prev]);
    }
    setActiveSessionId(draftSession.id);
    setContentView("draft");
  };

  const isSyncingFromStoreRef = React.useRef(false);
  const isSyncingToStoreRef = React.useRef(false);


  // Synchronize from ResearchContext (Active Document Assistant / TopBar) to useWorkspaceStore (Split Workspace)
  useEffect(() => {
    if (isSyncingFromStoreRef.current) return;
    const currentSession = sessions.find(s => s.id === activeSessionId);
    const targetDocId = currentSession?.documentId;
    if (targetDocId) {
      isSyncingToStoreRef.current = true;
      const store = useWorkspaceStore.getState();
      if (store.activeTabId !== targetDocId) {
        const isOpen = store.openTabs.some(t => t.documentId === targetDocId);
        if (!isOpen) {
          const doc = customDocuments[targetDocId] || mockDocuments[targetDocId] || allPapers.find(p => p.id === targetDocId);
          if (doc) {
            store.openPaperInTab({
              documentId: doc.id,
              title: doc.title,
              authors: doc.author || "",
              year: new Date().getFullYear(),
              doi: doc.doi || "",
              totalPages: doc.totalPages || 1,
              orientation: doc.orientation || "portrait",
              aspectRatio: doc.aspectRatio || 0.707,
              sections: (doc.sections || []).map((s: any, idx: number) => ({
                id: s.id || `sec-${idx + 1}`,
                label: s.label || "",
                page: s.page || 1,
                content: s.content,
                images: s.images,
                tables: s.tables
              })),
              abstract: doc.abstract || "",
              languages: (doc.languages && doc.languages.length > 0) ? doc.languages : ["EN"],
              pageImages: doc.pageImages || {}
            });
          }
        }
        store.setActiveTab(targetDocId);
      }
      setTimeout(() => {
        isSyncingToStoreRef.current = false;
      }, 120);
    }
  }, [activeSessionId, sessions, customDocuments, allPapers]);

  // Synchronize page viewport changes between assistant and workspace store
  useEffect(() => {
    const store = useWorkspaceStore.getState();
    const currentTab = store.openTabs.find(t => t.documentId === store.activeTabId);
    if (store.activeTabId && currentTab && currentTab.currentPage !== currentPage) {
      store.updateTabViewport(store.activeTabId, { currentPage });
    }
  }, [currentPage]);

  const openPaperInAssistant = (paperId: string) => {
    let targetSession = sessions.find(s => s.documentId === paperId);
    if (!targetSession) {
      const paper = allPapers.find(p => p.id === paperId);
      const newSessionId = `session-${Date.now()}`;
      const newSession: ResearchSession = {
        id: newSessionId,
        title: paper?.title ? (paper.title.length > 25 ? paper.title.slice(0, 24) + "..." : paper.title) : "Research Session",
        fullTitle: paper?.title || "Research Session",
        status: "active",
        documentId: paperId
      };
      setSessions(prev => [newSession, ...prev]);
      targetSession = newSession;
    }

    switchSession(targetSession.id);
    setActivePage("assistant");
  };

  const switchSession = async (sessionId: string) => {
    setActiveSessionId(sessionId);
    setCurrentPage(1);
    setContentView("pdf");
    const target = sessions.find(s => s.id === sessionId);
    if (target?.documentId) {
      useWorkspaceStore.getState().setActiveTab(target.documentId);
    }
    await loadSessionMessages(sessionId);
  };

  const closeSession = async (sessionId: string) => {
    const sessionToClose = sessions.find(s => s.id === sessionId);
    const remaining = sessions.filter(s => s.id !== sessionId);
    setSessions(remaining);
    if (sessionToClose?.documentId) {
      useWorkspaceStore.getState().closeTab(sessionToClose.documentId);
    }
    try {
      await apiService.deleteSession(sessionId);
    } catch {
      // offline
    }
    if (activeSessionId === sessionId) {
      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        setActiveSessionId(nextId);
        await loadSessionMessages(nextId);
      } else {
        setActiveSessionId("");
        setMessages([]);
      }
    }
  };

  const clearAllSessions = async () => {
    setSessions([
      {
        id: `session-${Date.now()}`,
        title: "New Research Discussion",
        fullTitle: "New Research Discussion",
        status: "active",
        documentId: "doc-draft"
      }
    ]);
    setActiveSessionId("");
    setMessages([]);
    setCustomDocuments({});
    useWorkspaceStore.getState().clearAllTabs();
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem(getStorageKey("researchsathi_active_session"));
        localStorage.removeItem(getStorageKey("researchsathi_custom_documents"));
        localStorage.removeItem(getStorageKey("researchsathi_sessions"));
        localStorage.removeItem("researchsathi_custom_documents");
        localStorage.removeItem("researchsathi_active_session");
        localStorage.removeItem("researchsathi_sessions");
        localStorage.removeItem("researchsathi_prisma_tasks");
      }
      await apiService.syncDocuments([], true);
    } catch {}
  };

  const createSession = async (title?: string, mode: "qa" | "authoring" = "qa") => {
    const sessTitle = title || (mode === "authoring" ? "New Manuscript Synthesis" : "New Research Discussion");
    const activeDocId = (activeDocument?.id && activeDocument.id !== "") ? activeDocument.id : "doc-draft";
    try {
      const res = await apiService.createSession(sessTitle, activeDocId, mode, currentProjectId || undefined);
      if (res.success && res.data) {
        const newSession: ResearchSession = {
          id: res.data.id,
          title: res.data.title,
          fullTitle: res.data.title,
          status: "active",
          documentId: res.data.activeDocumentId || activeDocId
        };
        setSessions(prev => [newSession, ...prev]);
        setActiveSessionId(newSession.id);
        setMessages([]);
        setChatMode(mode);
        return;
      }
    } catch {
      // fallback
    }

    const newId = `session-${Date.now()}`;
    const localSession: ResearchSession = {
      id: newId,
      title: sessTitle,
      fullTitle: sessTitle,
      status: "active",
      documentId: activeDocId
    };
    setSessions(prev => [localSession, ...prev]);
    setActiveSessionId(newId);
    setMessages([]);
    setChatMode(mode);
  };

  const nextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  const prevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  const zoomIn = () => {
    if (zoomLevel < 140) setZoomLevel(prev => prev + 10);
  };

  const zoomOut = () => {
    if (zoomLevel > 70) setZoomLevel(prev => prev - 10);
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || isProcessingQuery) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      text: text.trim()
    };

    setMessages(prev => [...prev, userMsg]);
    setIsProcessingQuery(true);

    try {
      const docCtx = activeDocument && activeDocument.id && activeDocument.id !== "doc-workspace" ? {
        id: activeDocument.id,
        title: activeDocument.title,
        author: activeDocument.author,
        abstract: activeDocument.abstract,
        sections: (activeDocument.sections || []).slice(0, 6).map((s: any) => ({
          label: s.label || "",
          page: s.page || 1,
          content: s.content || ""
        })),
        languages: activeDocument.languages || ["EN"]
      } : undefined;

      const res = await apiService.askQuestion(
        text.trim(), 
        activeDocument.id || "all", 
        "arc-1a", 
        activeSession.id || "default-session", 
        chatMode,
        docCtx
      );
      if (res.success && res.data) {
        setMessages(prev => [...prev, res.data]);
      }
    } catch (err) {
      console.error("Chat error:", err);
    } finally {
      setIsProcessingQuery(false);
    }
  };

  const deleteMessage = (id: string) => {
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  return (
    <ResearchContext.Provider
      value={{
        activeSession,
        sessions,
        switchSession,
        closeSession,
        clearAllSessions,
        createSession,
        chatMode,
        setChatMode,
        uploadPaper,
        activeDocument,
        activePage,
        setActivePage,
        contentView,
        setContentView,
        currentPage,
        setCurrentPage,
        totalPages,
        nextPage,
        prevPage,
        zoomLevel,
        zoomIn,
        zoomOut,
        messages,
        sendMessage,
        deleteMessage,
        isProcessingQuery,
        refreshSessions,
        allPapers,
        openPaperInAssistant,
        uploadProgress,
        syncedDraft,
        selectDraftAsActive,
        theme,
        toggleTheme,
        brandTheme,
        toggleBrandTheme,
        setBrandTheme,
        activeMode,
        setActiveMode,
        selectedPaperIds,
        toggleSelectPaper,
        searchQuery,
        setSearchQuery
      }}
    >
      {children}
    </ResearchContext.Provider>
  );
};

export const useResearch = (): ResearchContextType => {
  const ctx = useContext(ResearchContext);
  if (!ctx) {
    throw new Error("useResearch must be used within a ResearchProvider");
  }
  return ctx;
};
