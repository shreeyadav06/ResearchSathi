import React, { createContext, useContext, useState, useEffect } from "react";
import { 
  AcademicPaper, 
  ResearchSession, 
  ChatMessage, 
  ActivePage, 
  ContentViewMode 
} from "../types";
import { 
  initialSessions, 
  mockDocuments, 
  initialChatHistory 
} from "../services/mockData";
import { apiService } from "../services/api";

interface ResearchContextType {
  activeSession: ResearchSession;
  sessions: ResearchSession[];
  switchSession: (sessionId: string) => void;
  closeSession: (sessionId: string) => void;
  createSession: (title?: string, mode?: "qa" | "authoring") => Promise<void>;
  uploadPaper: (file: File) => Promise<void>;
  chatMode: "qa" | "authoring";
  setChatMode: (mode: "qa" | "authoring") => void;
  activeDocument: AcademicPaper;
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;
  contentView: ContentViewMode;
  setContentView: (mode: ContentViewMode) => void;
  currentPage: number;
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
}

const ResearchContext = createContext<ResearchContextType | undefined>(undefined);

export const ResearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<ResearchSession[]>(initialSessions);
  const [customDocuments, setCustomDocuments] = useState<Record<string, AcademicPaper>>({});
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    return localStorage.getItem("researchsathi_active_session") || "session-1";
  });
  const [chatMode, setChatMode] = useState<"qa" | "authoring">("qa");
  const [activePage, setActivePage] = useState<ActivePage>("assistant");
  const [contentView, setContentView] = useState<ContentViewMode>("pdf");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [messages, setMessages] = useState<ChatMessage[]>(initialChatHistory);
  const [isProcessingQuery, setIsProcessingQuery] = useState<boolean>(false);

  const uploadPaper = async (file: File) => {
    try {
      const res = await apiService.uploadDocument(file);
      if (res.success && res.data) {
        const d = res.data;
        const newPaper: AcademicPaper = {
          id: d.id,
          title: d.title,
          author: d.author || "Uploaded Reference Document",
          affiliation: d.affiliation || "Local Academic Ingestion",
          languages: (d.languages || ["EN"]) as any,
          totalPages: d.totalPages || 1,
          currentPage: 1,
          doi: d.doi,
          abstract: d.abstract,
          sections: d.sections || [],
          pageImages: d.pageImages || {}
        };

        setCustomDocuments(prev => ({ ...prev, [d.id]: newPaper }));

        const newSessionId = `session-${Date.now()}`;
        const newSession: ResearchSession = {
          id: newSessionId,
          title: d.title.length > 25 ? d.title.slice(0, 24) + "..." : d.title,
          fullTitle: d.title,
          status: "active",
          documentId: d.id
        };

        setSessions(prev => [newSession, ...prev]);
        setActiveSessionId(newSessionId);
        setCurrentPage(1);
        setContentView("pdf");
      }
    } catch (err) {
      console.error("[ResearchContext] Error uploading paper:", err);
    }
  };

  // Sync activeSessionId with localStorage
  useEffect(() => {
    if (activeSessionId) {
      localStorage.setItem("researchsathi_active_session", activeSessionId);
    }
  }, [activeSessionId]);

  // Initial load: Fetch sessions from SQLite backend
  const refreshSessions = async () => {
    try {
      const res = await apiService.getSessions();
      if (res.success && res.data && res.data.length > 0) {
        const mappedSessions: ResearchSession[] = res.data.map(s => ({
          id: s.id,
          title: s.title,
          fullTitle: s.title,
          status: "active",
          documentId: s.activeDocumentId || "doc-101"
        }));
        setSessions(mappedSessions);

        // If current active session is in backend, load its messages
        const targetId = mappedSessions.some(s => s.id === activeSessionId)
          ? activeSessionId
          : mappedSessions[0].id;
        
        setActiveSessionId(targetId);
        loadSessionMessages(targetId);
      }
    } catch (err) {
      console.info("[ResearchContext] Loaded initial local session state.");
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
  }, []);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0] || initialSessions[0];
  const activeDocument = (activeSession?.documentId && customDocuments[activeSession.documentId])
    || mockDocuments[activeSession?.documentId || "doc-101"] 
    || mockDocuments["doc-101"];
  const totalPages = activeDocument.totalPages || 1;

  const switchSession = async (sessionId: string) => {
    setActiveSessionId(sessionId);
    setCurrentPage(1);
    setContentView("pdf");
    await loadSessionMessages(sessionId);
  };

  const closeSession = async (sessionId: string) => {
    if (sessions.length <= 1) return;
    const remaining = sessions.filter(s => s.id !== sessionId);
    setSessions(remaining);
    try {
      await apiService.deleteSession(sessionId);
    } catch {
      // offline
    }
    if (activeSessionId === sessionId) {
      const nextId = remaining[0].id;
      setActiveSessionId(nextId);
      await loadSessionMessages(nextId);
    }
  };

  const createSession = async (title?: string, mode: "qa" | "authoring" = "qa") => {
    const sessTitle = title || "New Research Discussion";
    try {
      const res = await apiService.createSession(sessTitle, activeDocument.id, mode);
      if (res.success && res.data) {
        const newSession: ResearchSession = {
          id: res.data.id,
          title: res.data.title,
          fullTitle: res.data.title,
          status: "active",
          documentId: res.data.activeDocumentId || activeDocument.id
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
      documentId: activeDocument.id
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
      const res = await apiService.askQuestion(
        text.trim(), 
        activeDocument.id, 
        "arc-1a", 
        activeSession.id, 
        chatMode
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
        createSession,
        uploadPaper,
        chatMode,
        setChatMode,
        activeDocument,
        activePage,
        setActivePage,
        contentView,
        setContentView,
        currentPage,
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
        refreshSessions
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
