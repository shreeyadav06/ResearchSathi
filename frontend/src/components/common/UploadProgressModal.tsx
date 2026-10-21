import React from "react";
import { 
  FileText, 
  CheckCircle2, 
  Loader2, 
  Sparkles, 
  BookOpen, 
  Layers, 
  Network
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

const STAGES = [
  {
    step: 1,
    title: "Document Ingestion",
    description: "Reading PDF bytes & extracting raw stream",
    icon: FileText
  },
  {
    step: 2,
    title: "Scholarly Structure",
    description: "Parsing abstract, authors & section hierarchy",
    icon: BookOpen
  },
  {
    step: 3,
    title: "Visual Figures & Diagrams",
    description: "Extracting high-resolution figures & equations",
    icon: Layers
  },
  {
    step: 4,
    title: "Multi-Tab Synchronization",
    description: "Indexing corpus, active assistant & workspace",
    icon: Network
  }
];

export const UploadProgressModal: React.FC = () => {
  const { uploadProgress } = useResearch();

  if (!uploadProgress || !uploadProgress.isUploading) {
    return null;
  }

  const { fileName, progress, stage, stepIndex } = uploadProgress;

  return (
    <div 
      className="upload-progress-overlay"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        animation: "fadeIn 0.2s ease"
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Academic Paper Ingestion Progress"
    >
      <div 
        className="upload-progress-card"
        style={{
          width: "100%",
          maxWidth: "480px",
          background: "#FFFFFF",
          borderRadius: "16px",
          border: "1px solid rgba(226, 232, 240, 0.8)",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          padding: "28px 28px 24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px"
        }}
      >
        {/* Header Icon + Title */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{
            width: "48px",
            height: "48px",
            borderRadius: "12px",
            background: "#FFF1EE",
            border: "1px solid #FFDDD6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--brand-primary, #E8432A)",
            flexShrink: 0
          }}>
            <Sparkles size={24} strokeWidth={2} />
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ 
              fontSize: "18px", 
              fontWeight: 700, 
              color: "#0F172A", 
              margin: 0,
              fontFamily: "var(--font-serif, serif)"
            }}>
              Ingesting Academic Manuscript
            </h3>
            <p style={{ 
              fontSize: "12px", 
              color: "#64748B", 
              margin: "3px 0 0",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap"
            }}>
              {fileName}
            </p>
          </div>

          <span style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "18px",
            fontWeight: 700,
            color: "var(--brand-primary, #E8432A)"
          }}>
            {Math.round(progress)}%
          </span>
        </div>

        {/* Progress Bar */}
        <div>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "12px",
            marginBottom: "8px"
          }}>
            <span style={{ fontWeight: 600, color: "#334155" }}>
              {stage}
            </span>
            <span style={{ color: "#64748B" }}>
              Step {stepIndex} of 4
            </span>
          </div>

          <div style={{
            width: "100%",
            height: "8px",
            background: "#F1F5F9",
            borderRadius: "999px",
            overflow: "hidden"
          }}>
            <div style={{
              height: "100%",
              width: `${Math.min(100, Math.max(5, progress))}%`,
              background: "linear-gradient(90deg, #E8432A 0%, #EA580C 100%)",
              borderRadius: "999px",
              transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1)"
            }} />
          </div>
        </div>

        {/* Pipeline Checklist */}
        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          background: "#F8FAFC",
          padding: "14px 16px",
          borderRadius: "12px",
          border: "1px solid #E2E8F0"
        }}>
          {STAGES.map((s) => {
            const isDone = stepIndex > s.step || progress === 100;
            const isCurrent = stepIndex === s.step && progress < 100;
            const StepIcon = s.icon;

            return (
              <div 
                key={s.step}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  opacity: isDone ? 1 : (isCurrent ? 1 : 0.45),
                  transition: "all 0.2s ease"
                }}
              >
                <div style={{
                  width: "22px",
                  height: "22px",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  background: isDone 
                    ? "#ECFDF5" 
                    : (isCurrent ? "#FFF1EE" : "#F1F5F9"),
                  color: isDone 
                    ? "#10B981" 
                    : (isCurrent ? "var(--brand-primary, #E8432A)" : "#94A3B8")
                }}>
                  {isDone ? (
                    <CheckCircle2 size={16} strokeWidth={2.4} />
                  ) : isCurrent ? (
                    <Loader2 size={14} className="animate-spin" strokeWidth={2.4} />
                  ) : (
                    <StepIcon size={12} strokeWidth={2} />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: "12.5px",
                    fontWeight: isCurrent ? 700 : (isDone ? 600 : 500),
                    color: isCurrent ? "#0F172A" : (isDone ? "#334155" : "#64748B")
                  }}>
                    {s.title}
                  </div>
                  <div style={{ fontSize: "11px", color: "#64748B" }}>
                    {s.description}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info pill */}
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "6px",
          fontSize: "11.5px",
          color: "#64748B"
        }}>
          <span>Synchronizing across Assistant, Workspace & Corpus Library</span>
        </div>
      </div>
    </div>
  );
};
