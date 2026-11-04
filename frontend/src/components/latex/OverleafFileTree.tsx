import React, { useRef, useMemo, useState } from "react";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { projectApi } from "../../services/projectApi";
import {
  FileText,
  FileCode,
  BookOpen,
  FolderOpen,
  Upload,
  Trash2,
  ChevronRight,
  Bookmark,
  Loader2
} from "lucide-react";

interface OverleafFileTreeProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  activeFile: "main.tex" | "refs.bib";
  onSelectFile: (file: "main.tex" | "refs.bib") => void;
  onJumpToSection?: (sectionTitle: string) => void;
}

export const OverleafFileTree: React.FC<OverleafFileTreeProps> = ({
  isCollapsed,
  onToggleCollapse,
  activeFile,
  onSelectFile,
  onJumpToSection
}) => {
  const {
    projectId,
    source,
    references,
    selectedReferenceId,
    selectReference,
    deleteReference,
    loadReferences,
    loadManuscript
  } = useManuscriptStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedEngine, setSelectedEngine] = useState<"auto" | "opendataloader" | "mineru" | "client">("auto");

  // Extract outline sections from main.tex
  const outline = useMemo(() => {
    const list: Array<{ level: number; title: string }> = [];
    const secRegex = /\\(chapter|section|subsection)\*?\{([^}]+)\}/g;
    let match;
    while ((match = secRegex.exec(source)) !== null) {
      const type = match[1];
      const title = match[2];
      const level = type === "chapter" ? 1 : type === "section" ? 2 : 3;
      list.push({ level, title });
    }
    return list;
  }, [source]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pdfs = Array.from(files).filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length === 0) return;

    setIsUploading(true);
    setUploadError(null);
    try {
      const { references: newRefs, jobs } = await projectApi.uploadReferences(projectId, pdfs, selectedEngine);
      if (jobs && jobs.length > 0) {
        await Promise.allSettled(jobs.map((j) => projectApi.pollJob(j.id)));
      }
      await loadReferences();
      await loadManuscript(projectId);
      if (newRefs && newRefs.length > 0) {
        selectReference(newRefs[0].id);
      }
    } catch (err: any) {
      setUploadError(err.message || "Failed to ingest reference PDF");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <aside className={`ol-filetree ${isCollapsed ? "collapsed" : ""}`}>
      {/* Header */}
      <div className="ol-filetree-header">
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <FolderOpen size={14} color="var(--ol-accent-blue)" />
          Files
        </span>
        <button
          onClick={onToggleCollapse}
          className="ol-icon-btn"
          style={{ width: "24px", height: "24px" }}
          title="Collapse file tree"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="ol-filetree-content">
        {/* Source Files Section */}
        <div className="ol-section-title">Manuscript Files</div>

        <div
          onClick={() => {
            selectReference(null);
            onSelectFile("main.tex");
          }}
          className={`ol-file-item ${activeFile === "main.tex" && !selectedReferenceId ? "active" : ""}`}
        >
          <FileCode size={15} color="#38bdf8" />
          <span>main.tex</span>
          <span className="ol-file-badge">TeX</span>
        </div>

        <div
          onClick={() => {
            selectReference(null);
            onSelectFile("refs.bib");
          }}
          className={`ol-file-item ${activeFile === "refs.bib" && !selectedReferenceId ? "active" : ""}`}
        >
          <BookOpen size={15} color="#a78bfa" />
          <span>refs.bib</span>
          <span className="ol-file-badge">BibTeX</span>
        </div>

        {/* References Section */}
        <div className="ol-section-title" style={{ marginTop: "12px" }}>
          <span>References ({references.length})</span>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="ol-icon-btn"
            style={{ width: "20px", height: "20px" }}
            title="Upload PDF Reference"
          >
            <Upload size={12} />
          </button>
        </div>

        {/* Engine Mode Selector */}
        <div style={{ padding: "4px 8px 6px 8px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
            <span style={{ fontSize: "10px", fontWeight: 600, color: "var(--ol-text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Parser Engine
            </span>
            <span
              style={{
                fontSize: "9px",
                padding: "1px 5px",
                borderRadius: "3px",
                background: selectedEngine === "client" ? "rgba(245, 158, 11, 0.15)" : "rgba(34, 197, 94, 0.15)",
                color: selectedEngine === "client" ? "#d97706" : "#16a34a",
                fontWeight: 600
              }}
            >
              {selectedEngine === "client" ? "0-GPU Client" : "GPU / Hybrid"}
            </span>
          </div>
          <select
            value={selectedEngine}
            onChange={(e) => setSelectedEngine(e.target.value as any)}
            style={{
              width: "100%",
              padding: "4px 6px",
              fontSize: "10.5px",
              background: "var(--ol-bg-header)",
              color: "var(--ol-text-main)",
              border: "1px solid var(--ol-border)",
              borderRadius: "4px",
              outline: "none",
              cursor: "pointer"
            }}
          >
            <option value="auto">Auto (Smart GPU / Client)</option>
            <option value="opendataloader">OpenDataLoader (Long & Heavy)</option>
            <option value="mineru">MinerU Vision (Graphs & Figures)</option>
            <option value="client">Client-Side (100% In-Browser)</option>
          </select>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          style={{ display: "none" }}
          onChange={(e) => handleUploadFiles(e.target.files)}
        />

        {/* Upload Dropzone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            handleUploadFiles(e.dataTransfer.files);
          }}
          className={`ol-upload-dropzone ${isDragOver ? "drag-over" : ""}`}
        >
          {isUploading ? (
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--ol-accent-blue)", fontSize: "11px" }}>
              <Loader2 size={13} className="spin" />
              <span>Parsing references...</span>
            </div>
          ) : (
            <>
              <Upload size={14} color="var(--ol-accent-blue)" />
              <span>+ Add Reference PDF</span>
            </>
          )}
        </div>

        {uploadError && (
          <div style={{ margin: "4px 6px", padding: "6px 8px", borderRadius: "4px", background: "rgba(239, 68, 68, 0.15)", color: "#f87171", fontSize: "10.5px" }}>
            {uploadError}
          </div>
        )}

        {/* List of Reference Papers */}
        {references.map((ref) => {
          const isSelected = selectedReferenceId === ref.id;
          return (
            <div
              key={ref.id}
              onClick={() => selectReference(ref.id)}
              className={`ol-file-item ${isSelected ? "active" : ""}`}
              style={{ position: "relative" }}
              title={ref.title}
            >
              <FileText size={14} color="#f472b6" style={{ flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {ref.citeKey || ref.filename}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`Remove "${ref.title}" from project?`)) {
                    deleteReference(ref.id);
                  }
                }}
                className="ol-icon-btn"
                style={{ width: "20px", height: "20px", marginLeft: "auto", opacity: 0.6 }}
                title="Delete reference"
              >
                <Trash2 size={12} color="#f87171" />
              </button>
            </div>
          );
        })}

        {/* Document Outline Section */}
        {outline.length > 0 && (
          <>
            <div className="ol-section-title" style={{ marginTop: "16px" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <Bookmark size={12} />
                Outline
              </span>
            </div>
            {outline.map((item, idx) => (
              <div
                key={idx}
                onClick={() => onJumpToSection && onJumpToSection(item.title)}
                className="ol-outline-item"
                style={{
                  paddingLeft: item.level === 1 ? "12px" : item.level === 2 ? "20px" : "28px",
                  fontWeight: item.level === 1 ? 600 : 400
                }}
              >
                <span>{item.title}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
};
