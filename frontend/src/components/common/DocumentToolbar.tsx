import React, { useRef } from "react";
import { 
  Search, 
  Download, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  ChevronLeft, 
  ChevronRight, 
  MoreHorizontal,
  Upload
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const DocumentToolbar: React.FC = () => {
  const { currentPage, totalPages, prevPage, nextPage, zoomIn, zoomOut, uploadPaper } = useResearch();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadPaper(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="document-toolbar">
      <div className="toolbar-group">
        <button 
          className="toolbar-btn" 
          onClick={() => fileInputRef.current?.click()} 
          title="Upload Academic Reference PDF" 
          aria-label="Upload PDF"
          style={{ display: "flex", alignItems: "center", gap: 5, color: "#E8432A", fontWeight: 600, padding: "4px 8px" }}
        >
          <Upload size={14} strokeWidth={2} />
          <span style={{ fontSize: "11px" }}>+ Upload Paper</span>
        </button>
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept=".pdf" 
          style={{ display: "none" }} 
        />

        <div style={{ width: 1, height: 16, background: "var(--border-light)", margin: "0 4px" }} />

        <button className="toolbar-btn" title="Search in Document" aria-label="Search">
          <Search size={15} strokeWidth={1.8} />
        </button>

        <button 
          className="toolbar-btn" 
          onClick={() => alert("Downloading document package...")} 
          title="Download Document" 
          aria-label="Download"
        >
          <Download size={15} strokeWidth={1.8} />
        </button>

        <button className="toolbar-btn" onClick={zoomIn} title="Zoom In" aria-label="Zoom In">
          <ZoomIn size={15} strokeWidth={1.8} />
        </button>

        <button className="toolbar-btn" onClick={zoomOut} title="Zoom Out" aria-label="Zoom Out">
          <ZoomOut size={15} strokeWidth={1.8} />
        </button>

        <button className="toolbar-btn" title="Expand Viewport" aria-label="Expand Viewport">
          <Maximize2 size={15} strokeWidth={1.8} />
        </button>
      </div>

      <div className="toolbar-group">
        <span className="page-counter">{currentPage} From {totalPages}</span>

        <button 
          className="toolbar-btn" 
          onClick={prevPage} 
          disabled={currentPage <= 1}
          title="Previous Page" 
          aria-label="Previous Page"
        >
          <ChevronLeft size={15} strokeWidth={2} />
        </button>

        <button 
          className="toolbar-btn" 
          onClick={nextPage} 
          disabled={currentPage >= totalPages}
          title="Next Page" 
          aria-label="Next Page"
        >
          <ChevronRight size={15} strokeWidth={2} />
        </button>

        <button className="toolbar-btn" title="More Document Options" aria-label="More Options">
          <MoreHorizontal size={15} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};
