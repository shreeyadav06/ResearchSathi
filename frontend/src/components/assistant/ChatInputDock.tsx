import React, { useState, useRef, useEffect } from "react";
import { 
  Paperclip, 
  Mic, 
  MicOff, 
  ChevronDown, 
  ArrowUp, 
  RefreshCw, 
  PenTool, 
  BookOpen, 
  Sparkles,
  AlertCircle,
  X,
  FileEdit
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";
import { apiService } from "../../services/api";

const VOICE_LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi (हिन्दी)" },
  { code: "mr-IN", label: "Marathi (मराठी)" },
  { code: "de-DE", label: "German (Deutsch)" },
  { code: "fr-FR", label: "French (Français)" },
  { code: "es-ES", label: "Spanish (Español)" },
  { code: "ja-JP", label: "Japanese (日本語)" },
];

export const ChatInputDock: React.FC = () => {
  const [text, setText] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechLang, setSpeechLang] = useState("en-US");
  const [interimText, setInterimText] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);

  const { 
    sendMessage, 
    isProcessingQuery, 
    chatMode, 
    setChatMode, 
    createSession, 
    uploadPaper,
    activeDocument,
    setContentView,
    selectDraftAsActive
  } = useResearch();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  const startListening = (langCode: string = speechLang) => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechError("Speech recognition is not supported in this browser. Please use Google Chrome, Edge, or Safari.");
      return;
    }

    setSpeechError(null);

    try {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }

      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = langCode;

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      recognition.onresult = (event: any) => {
        let interim = "";
        let finalSegment = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalSegment += transcript + " ";
          } else {
            interim += transcript;
          }
        }

        if (finalSegment) {
          setText(prev => {
            const trimmed = prev.trim();
            return trimmed ? `${trimmed} ${finalSegment.trim()}` : finalSegment.trim();
          });
        }
        setInterimText(interim);
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event.error);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setSpeechError("Microphone permission denied. Please allow microphone access in your browser settings.");
          stopListening();
        } else if (event.error === "no-speech") {
          // Benign pause
        } else if (event.error === "network") {
          setSpeechError("Network error with speech recognition service.");
          stopListening();
        } else {
          setSpeechError(`Voice error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText("");
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.error("Failed to start speech recognition:", err);
      setSpeechError("Could not access microphone.");
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText("");
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening(speechLang);
    }
  };

  const handleLanguageChange = (newLang: string) => {
    setSpeechLang(newLang);
    if (isListening) {
      stopListening();
      setTimeout(() => startListening(newLang), 150);
    }
  };

  // Clean up recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  const handleSend = () => {
    if (!text.trim() || isProcessingQuery) return;
    if (isListening) {
      stopListening();
    }
    sendMessage(text);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSyncPapers = async () => {
    setIsSyncing(true);
    setSyncStatus("Indexing ./data/papers/...");
    try {
      const res = await apiService.syncLocalPapers();
      if (res.success && res.data) {
        setSyncStatus(`Synced ${res.data.totalPapers || res.data.syncedCount || "all"} local papers`);
        setTimeout(() => setSyncStatus(null), 3000);
      }
    } catch {
      setSyncStatus("Local papers up-to-date");
      setTimeout(() => setSyncStatus(null), 2500);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadPaper(file);
    } catch (err) {
      console.error("Paper attachment error:", err);
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 90)}px`;
    }
  }, [text]);

  return (
    <div className="chat-input-dock" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* Hidden file input for paperclip */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md"
        style={{ display: "none" }}
        onChange={handleFileSelect}
      />

      {/* Mode Selector and Quick Actions Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            onClick={() => setChatMode("qa")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 12,
              border: "1px solid",
              borderColor: chatMode === "qa" ? "var(--brand-primary)" : "#E2E8F0",
              background: chatMode === "qa" ? "#FFF5F3" : "#FFFFFF",
              color: chatMode === "qa" ? "var(--brand-primary)" : "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            title="Q&A Mode: Ask questions grounded in papers with citations"
          >
            <BookOpen size={12} />
            <span>Q&A Mode</span>
          </button>

          <button
            onClick={() => setChatMode("authoring")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 12,
              border: "1px solid",
              borderColor: chatMode === "authoring" ? "#2563EB" : "#E2E8F0",
              background: chatMode === "authoring" ? "#EFF6FF" : "#FFFFFF",
              color: chatMode === "authoring" ? "#2563EB" : "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            title="Authoring Mode: Draft sections, synthesize outlines, and format exports"
          >
            <PenTool size={12} />
            <span>Authoring Mode</span>
          </button>

          <button
            onClick={() => {
              if (activeDocument.id === "doc-draft") {
                setContentView("pdf");
              } else {
                selectDraftAsActive();
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 12,
              border: "1px solid",
              borderColor: activeDocument.id === "doc-draft" ? "#10B981" : "#E2E8F0",
              background: activeDocument.id === "doc-draft" ? "#ECFDF5" : "#FFFFFF",
              color: activeDocument.id === "doc-draft" ? "#047857" : "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            title="Toggle chatbot grounding between your Editable Draft and Reference Paper"
          >
            <FileEdit size={12} />
            <span>{activeDocument.id === "doc-draft" ? "Synced: Editable Draft" : "Ground in Draft"}</span>
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {syncStatus && (
            <span style={{ fontSize: 10, color: "#10B981", fontWeight: 600 }}>{syncStatus}</span>
          )}
          <button
            onClick={handleSyncPapers}
            disabled={isSyncing}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              fontSize: 10.5,
              fontWeight: 600,
              color: "#64748B",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "2px 6px"
            }}
            title="Sync local PDF papers from ./data/papers/ directory"
          >
            <RefreshCw size={11} className={isSyncing ? "animate-spin" : ""} />
            <span>Sync Papers</span>
          </button>
        </div>
      </div>

      {/* Voice Dictation Active Banner */}
      {isListening && (
        <div className="voice-active-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 7, overflow: "hidden" }}>
            <span className="voice-pulse-dot" />
            <span style={{ fontWeight: 600 }}>Listening:</span>
            <span style={{ fontStyle: "italic", color: "#475569", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {interimText || "Speak now into microphone..."}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <select
              value={speechLang}
              onChange={(e) => handleLanguageChange(e.target.value)}
              style={{
                fontSize: 11,
                padding: "2px 6px",
                borderRadius: 4,
                border: "1px solid #FCA5A5",
                background: "#FFFFFF",
                color: "#374151",
                cursor: "pointer"
              }}
              title="Speech Recognition Language"
            >
              {VOICE_LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.label}</option>
              ))}
            </select>
            <button
              onClick={stopListening}
              style={{
                fontSize: 10.5,
                padding: "2px 8px",
                borderRadius: 4,
                border: "none",
                background: "#DC2626",
                color: "#FFFFFF",
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Speech Error Banner */}
      {speechError && (
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 11,
          color: "#DC2626",
          background: "#FEF2F2",
          padding: "4px 8px",
          borderRadius: 6,
          border: "1px solid #FECACA"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <AlertCircle size={13} />
            <span>{speechError}</span>
          </div>
          <button
            onClick={() => setSpeechError(null)}
            style={{ background: "transparent", border: "none", color: "#991B1B", cursor: "pointer", padding: 0 }}
            title="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        className="chat-input-field"
        placeholder={
          activeDocument.id === "doc-draft"
            ? "Ask questions about your editable draft (e.g. 'Critique my intro', 'Verify claims', 'Check formulas')..."
            : chatMode === "authoring"
            ? "Authoring prompt: 'Draft the Methodology section citing InfoNCE'..."
            : "Ask anything about methodology, equations, or past discussion..."
        }
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="Research Query Input"
      />

      <div className="chat-controls-row">
        <div className="chat-controls-left">
          <button 
            className="input-media-btn" 
            onClick={() => createSession("New Research Discussion", chatMode)}
            title="Start New Discussion Session" 
            aria-label="New Session"
          >
            <Sparkles size={14} strokeWidth={1.8} />
          </button>

          <button 
            className="input-media-btn" 
            onClick={handleAttachClick}
            title="Attach Document or Citation" 
            aria-label="Attach File"
          >
            <Paperclip size={15} strokeWidth={1.8} />
          </button>

          <button 
            className={`input-media-btn ${isListening ? "listening" : ""}`}
            onClick={toggleListening}
            title={isListening ? `Stop Dictation (${speechLang})` : `Dictate Voice Query (${speechLang})`}
            aria-label="Voice Query"
          >
            {isListening ? (
              <MicOff size={15} strokeWidth={2} />
            ) : (
              <Mic size={15} strokeWidth={1.8} />
            )}
          </button>

          <div className="model-selector-badge" title="Active Model Checkpoint">
            <span className="model-dot" />
            <span>arc-1a (Qwen2.5)</span>
            <ChevronDown size={12} strokeWidth={2} />
          </div>
        </div>

        <button 
          className="send-prompt-btn" 
          onClick={handleSend}
          disabled={!text.trim() || isProcessingQuery}
          title="Send Question" 
          aria-label="Send Query"
        >
          <ArrowUp size={14} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
};

