import React, { useState, useRef } from "react";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { projectApi } from "../../services/projectApi";
import { NativePdfViewer } from "./NativePdfViewer";
import {
  UploadCloud,
  FileText,
  Trash2,
  Table,
  Image as ImageIcon,
  Sigma,
  Loader2
} from "lucide-react";

export const ReferencesPanel: React.FC = () => {
  const {
    projectId,
    references,
    selectedReferenceId,
    selectReference,
    deleteReference,
    loadReferences
  } = useManuscriptStore();

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadTasks, setUploadTasks] = useState<Array<{ name: string; stage: string; progress: number }>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pdfFiles = Array.from(files).filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (pdfFiles.length === 0) {
      alert("Please upload valid PDF files.");
      return;
    }

    setIsUploading(true);
    setUploadTasks(pdfFiles.map((f) => ({ name: f.name, stage: "Uploading...", progress: 0.1 })));

    try {
      const { references: newRefs, jobs } = await projectApi.uploadReferences(projectId, pdfFiles);

      // Poll each job
      const pollPromises = jobs.map((job, idx) =>
        projectApi.pollJob(job.id, (j) => {
          setUploadTasks((prev) =>
            prev.map((t, i) =>
              i === idx ? { ...t, stage: j.stage, progress: j.progress } : t
            )
          );
        })
      );

      await Promise.allSettled(pollPromises);
      await loadReferences();

      if (newRefs.length > 0) {
        selectReference(newRefs[0].id);
      }
    } catch (err: any) {
      alert(`Upload error: ${err.message}`);
    } finally {
      setIsUploading(false);
      setUploadTasks([]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const selectedRef = references.find((r) => r.id === selectedReferenceId) || references[0];

  return (
    <div className="flex h-full w-full bg-[#18181b] overflow-hidden">
      {/* Left Column: References Directory & Upload Dropzone */}
      <div className="w-80 md:w-96 h-full border-r border-white/10 flex flex-col bg-[#141416]">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Project References</h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {references.length} indexed paper(s) in this project
            </p>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-2.5 py-1.5 rounded bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Upload PDF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {/* Upload Progress Area */}
        {isUploading && uploadTasks.length > 0 && (
          <div className="p-3 bg-purple-950/30 border-b border-purple-500/30 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-purple-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Parsing & Extracting Multimodal Literature...
            </div>
            {uploadTasks.map((t, idx) => (
              <div key={idx} className="text-[11px] text-gray-300">
                <div className="flex justify-between truncate mb-1">
                  <span className="truncate max-w-[200px]">{t.name}</span>
                  <span className="text-purple-300 text-[10px]">{t.stage}</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-1 overflow-hidden">
                  <div
                    className="bg-purple-500 h-full transition-all duration-300"
                    style={{ width: `${Math.round(t.progress * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Multi-File Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="m-3 p-4 border border-dashed border-white/20 hover:border-purple-400/60 rounded-lg bg-white/5 hover:bg-purple-500/5 cursor-pointer transition-all text-center flex flex-col items-center justify-center gap-1.5"
        >
          <UploadCloud className="w-5 h-5 text-purple-400" />
          <div className="text-xs font-medium text-gray-300">
            Drop multiple PDF reference papers here
          </div>
          <div className="text-[10px] text-gray-500">
            High-throughput parsing via OpenDataLoader-PDF & MinerU
          </div>
        </div>

        {/* References List */}
        <div className="flex-1 overflow-auto p-2 space-y-1.5">
          {references.length === 0 && !isUploading && (
            <div className="text-center py-12 text-gray-500 text-xs px-4">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-40 text-gray-400" />
              <p className="font-medium text-gray-400">No Reference Papers</p>
              <p className="mt-1">Upload papers above to begin grounded LaTeX synthesis and authoring.</p>
            </div>
          )}

          {references.map((ref) => {
            const isSelected = selectedRef?.id === ref.id;
            return (
              <div
                key={ref.id}
                onClick={() => selectReference(ref.id)}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? "bg-[#27272a] border-purple-500 shadow-sm"
                    : "bg-[#1a1a1e] border-white/5 hover:border-white/15"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-semibold text-gray-200 line-clamp-2 leading-snug">
                    {ref.title}
                  </h3>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Remove reference "${ref.title}" from project?`)) {
                        deleteReference(ref.id);
                      }
                    }}
                    className="text-gray-500 hover:text-red-400 p-1 rounded transition-colors"
                    title="Delete reference"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[11px] text-gray-400 mt-1 line-clamp-1">
                  {ref.authors && ref.authors.length > 0
                    ? ref.authors.join(", ")
                    : "Unknown Authors"}{" "}
                  • {ref.year || 2026}
                </div>

                {/* Metadata Tags */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-purple-900/50 text-purple-300 font-mono font-medium">
                    {`\\cite{${ref.citeKey || "ref"}}`}
                  </span>

                  {ref.counts?.tables > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 flex items-center gap-1">
                      <Table className="w-2.5 h-2.5 text-cyan-400" />
                      {ref.counts.tables}
                    </span>
                  )}

                  {ref.counts?.figures > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 flex items-center gap-1">
                      <ImageIcon className="w-2.5 h-2.5 text-amber-400" />
                      {ref.counts.figures}
                    </span>
                  )}

                  {ref.counts?.equations > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 flex items-center gap-1">
                      <Sigma className="w-2.5 h-2.5 text-emerald-400" />
                      {ref.counts.equations}
                    </span>
                  )}

                  {ref.engines && ref.engines.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-900/40 text-indigo-300">
                      {ref.engines[0]}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Column: Native Embedded PDF Viewer */}
      <div className="flex-1 h-full overflow-hidden bg-[#121214]">
        {selectedRef ? (
          <NativePdfViewer
            fileUrl={selectedRef.fileUrl}
            title={selectedRef.title}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-gray-500 text-xs text-center p-6">
            <FileText className="w-10 h-10 mb-2 opacity-30" />
            <p className="font-medium text-gray-400">Select a Reference Document</p>
            <p className="mt-1 max-w-sm">
              Click any reference on the left to read its original pages with the native embedded PDF viewer.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
