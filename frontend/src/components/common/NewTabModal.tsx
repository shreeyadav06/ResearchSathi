import React, { useRef } from "react";
import { Upload, FileEdit, X } from "lucide-react";

import { useResearch } from "../../context/ResearchContext";

interface NewTabModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewTabModal: React.FC<NewTabModalProps> = ({ isOpen, onClose }) => {
  const { uploadPaper, createSession, selectDraftAsActive, setContentView } = useResearch();
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onClose();
      await uploadPaper(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCreateDraft = async () => {
    onClose();
    await createSession("New Manuscript Draft", "authoring");
    selectDraftAsActive();
    setContentView("draft");
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "16px"
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          width: "100%",
          maxWidth: "520px",
          padding: "28px",
          boxShadow: "0 20px 40px -10px rgba(15, 23, 42, 0.25)",
          border: "1px solid #E2E8F0",
          position: "relative"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: 20,
            right: 20,
            background: "transparent",
            border: "none",
            color: "#94A3B8",
            cursor: "pointer",
            padding: "4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "6px"
          }}
          title="Close dialog"
        >
          <X size={18} />
        </button>

        <h3 style={{ margin: "0 0 6px 0", fontSize: "20px", fontWeight: 700, color: "#0F172A" }}>
          New Workspace Tab
        </h3>
        <p style={{ margin: "0 0 24px 0", fontSize: "13.5px", color: "#64748B" }}>
          Choose how you would like to begin:
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Option 1: Upload a Research Paper */}
          <div
            onClick={handleUploadClick}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "16px",
              padding: "18px",
              borderRadius: "12px",
              border: "1.5px solid #E2E8F0",
              background: "#FFFFFF",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "#E8432A";
              e.currentTarget.style.background = "#FFF9F8";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "#E2E8F0";
              e.currentTarget.style.background = "#FFFFFF";
            }}
          >
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                background: "#FFF0ED",
                color: "#E8432A",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}
            >
              <Upload size={22} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                <span style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                  Upload a Research Paper (PDF)
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    background: "#FEE2E2",
                    color: "#DC2626",
                    padding: "2px 7px",
                    borderRadius: "4px"
                  }}
                >
                  PDF
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.45 }}>
                Upload an existing research paper or preprint to analyze with AI, extract figures, verify claims, and inspect citations.
              </p>
            </div>
          </div>

          {/* Option 2: Create Blank Manuscript Draft */}
          <div
            onClick={handleCreateDraft}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "16px",
              padding: "18px",
              borderRadius: "12px",
              border: "1.5px solid #E2E8F0",
              background: "#FFFFFF",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "#6366F1";
              e.currentTarget.style.background = "#F8FAFF";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "#E2E8F0";
              e.currentTarget.style.background = "#FFFFFF";
            }}
          >
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                background: "#EEF2FF",
                color: "#6366F1",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}
            >
              <FileEdit size={22} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                <span style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                  Create Blank Manuscript Draft
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    background: "#E0E7FF",
                    color: "#4338CA",
                    padding: "2px 7px",
                    borderRadius: "4px"
                  }}
                >
                  Editable
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.45 }}>
                Start a fresh academic manuscript from scratch with live citation linking, LaTeX/DOCX export, and AI co-authoring.
              </p>
            </div>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
      </div>
    </div>
  );
};
