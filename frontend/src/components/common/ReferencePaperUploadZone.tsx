import React, { useState, useRef } from "react";
import { Upload, FileText, Shield, Globe2, BookOpen } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

interface ReferencePaperUploadZoneProps {
  onUploaded?: () => void;
  style?: React.CSSProperties;
}

export const ReferencePaperUploadZone: React.FC<ReferencePaperUploadZoneProps> = ({ onUploaded, style }) => {
  const { uploadPaper, uploadProgress } = useResearch();
  const [isDragging, setIsDragging] = useState(false);
  const [technique, setTechnique] = useState<"auto" | "opendataloader" | "mineru" | "client">("auto");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith(".pdf")) {
      await uploadPaper(file, technique);
      onUploaded?.();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadPaper(file, technique);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onUploaded?.();
    }
  };

  const isUploading = !!uploadProgress?.isUploading;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        minHeight: "480px",
        height: "100%",
        width: "100%",
        boxSizing: "border-box",
        ...style
      }}
    >
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        style={{
          width: "100%",
          maxWidth: "560px",
          background: isDragging ? "#FFF5F3" : "#FFFFFF",
          border: isDragging ? "2px dashed #E8432A" : "2px dashed #CBD5E1",
          borderRadius: "14px",
          padding: "40px 28px",
          textAlign: "center",
          cursor: isUploading ? "wait" : "pointer",
          transition: "all 0.2s ease",
          boxShadow: isDragging ? "0 10px 25px -5px rgba(232, 67, 42, 0.15)" : "0 4px 12px rgba(15, 23, 42, 0.03)"
        }}
      >
        <div
          style={{
            width: "60px",
            height: "60px",
            borderRadius: "14px",
            background: "#FFF0ED",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 18px auto",
            color: "#E8432A"
          }}
        >
          <Upload size={28} strokeWidth={2.2} />
        </div>

        <h3 style={{ margin: "0 0 8px 0", fontSize: "19px", fontWeight: 700, color: "#0F172A" }}>
          Upload Reference Research Paper
        </h3>
        <p style={{ margin: "0 0 16px 0", fontSize: "13.5px", color: "#64748B", lineHeight: 1.5 }}>
          Drag & drop an academic PDF here, or click to browse. ResearchSathi automatically extracts sections, metadata, formulas, and scientific diagrams.
        </p>

        {/* Engine Selection Pills */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            marginBottom: "20px"
          }}
        >
          {[
            { id: "auto", label: "Auto (GPU / Hybrid)", desc: "Smart router" },
            { id: "opendataloader", label: "OpenDataLoader-PDF", desc: "Long & Heavy" },
            { id: "mineru", label: "MinerU Vision", desc: "Graphs & Figures" },
            { id: "client", label: "In-Browser (Zero GPU)", desc: "100% Client" }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTechnique(item.id as any)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 10px",
                fontSize: "11px",
                fontWeight: technique === item.id ? 600 : 500,
                color: technique === item.id ? "#E8432A" : "#64748B",
                background: technique === item.id ? "#FFF0ED" : "#F8FAFC",
                border: technique === item.id ? "1.5px solid #E8432A" : "1px solid #E2E8F0",
                borderRadius: "20px",
                cursor: "pointer",
                transition: "all 0.15s ease"
              }}
              title={item.desc}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={isUploading}
          style={{
            background: "linear-gradient(135deg, #E8432A 0%, #D43820 100%)",
            color: "#FFFFFF",
            border: "none",
            borderRadius: "8px",
            padding: "11px 22px",
            fontSize: "13.5px",
            fontWeight: 600,
            cursor: isUploading ? "wait" : "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            boxShadow: "0 4px 12px rgba(232, 67, 42, 0.25)"
          }}
        >
          <FileText size={16} />
          <span>{isUploading ? "Extracting Document..." : "Select Academic PDF"}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />

        <div style={{ marginTop: "16px", fontSize: "11.5px", color: "#94A3B8" }}>
          Supports standard PDF conference papers, arXiv preprints & journal articles
        </div>
      </div>

      {/* Feature Highlights Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "14px",
          width: "100%",
          maxWidth: "560px",
          marginTop: "24px"
        }}
      >
        <div style={{ padding: "12px", background: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#0F172A", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
            <BookOpen size={14} color="#E8432A" />
            <span>Dual-Mode Review</span>
          </div>
          <div style={{ fontSize: "11px", color: "#64748B" }}>
            Inspect original publication layouts with math and figure preservation
          </div>
        </div>

        <div style={{ padding: "12px", background: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#0F172A", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
            <Globe2 size={14} color="#E8432A" />
            <span>Cross-Lingual AI</span>
          </div>
          <div style={{ fontSize: "11px", color: "#64748B" }}>
            Deep literature query answering across 16+ scientific languages
          </div>
        </div>

        <div style={{ padding: "12px", background: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#0F172A", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
            <Shield size={14} color="#E8432A" />
            <span>Fact Verification</span>
          </div>
          <div style={{ fontSize: "11px", color: "#64748B" }}>
            SciFact verification of academic claims directly against retrieved rationale
          </div>
        </div>
      </div>
    </div>
  );
};
