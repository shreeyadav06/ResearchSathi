import React, { createContext, useContext, useState } from "react";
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
  createSession: () => void;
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
}

const ResearchContext = createContext<ResearchContextType | undefined>(undefined);

export const ResearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<ResearchSession[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>("session-1");
  const [activePage, setActivePage] = useState<ActivePage>("assistant");
  const [contentView, setContentView] = useState<ContentViewMode>("pdf");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [messages, setMessages] = useState<ChatMessage[]>(initialChatHistory);
  const [isProcessingQuery, setIsProcessingQuery] = useState<boolean>(false);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const activeDocument = mockDocuments[activeSession.documentId] || mockDocuments["doc-101"];
  const totalPages = activeDocument.totalPages || 122;

  const switchSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    const target = sessions.find(s => s.id === sessionId);
    if (target) {
      setCurrentPage(1);
      setContentView("pdf");
    }
  };

  const closeSession = (sessionId: string) => {
    if (sessions.length <= 1) return;
    const remaining = sessions.filter(s => s.id !== sessionId);
    setSessions(remaining);
    if (activeSessionId === sessionId) {
      setActiveSessionId(remaining[0].id);
    }
  };

  const createSession = () => {
    const newId = `session-${Date.now()}`;
    const newSession: ResearchSession = {
      id: newId,
      title: "New Research Session...",
      fullTitle: "New Multi-Lingual Literature Exploration Session",
      status: "active",
      documentId: "doc-101"
    };
    setSessions([...sessions, newSession]);
    setActiveSessionId(newId);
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
      const res = await apiService.askQuestion(text.trim(), activeDocument.id, "arc-1a");
      if (res.success) {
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
        isProcessingQuery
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
