"use client";

import React, { useState } from "react";
import {
  RotateCcw,
  Download,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  FileCode,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Printer,
  Sparkles,
} from "lucide-react";

export interface OverleafPdfViewerProps {
  latexContent?: string;
  isCompiling?: boolean;
  onRecompile?: () => void;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
}

export function OverleafPdfViewer({
  latexContent = "",
  isCompiling = false,
  onRecompile,
  zoom = 103,
  onZoomChange,
}: OverleafPdfViewerProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = 6;
  const [localZoom, setLocalZoom] = useState(zoom);

  const handleZoom = (delta: number) => {
    const next = Math.max(50, Math.min(200, localZoom + delta));
    setLocalZoom(next);
    if (onZoomChange) onZoomChange(next);
  };

  const handleDownload = () => {
    if (typeof window !== "undefined") {
      const blob = new Blob([latexContent], { type: "application/x-latex" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ResearchSathi_Manuscript.tex";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-[#525659] text-gray-200 overflow-hidden font-sans select-none">
      {/* 1. PDF Viewer Top Control Bar (40px) */}
      <div className="h-10 bg-[#323639] border-b border-[#202124] px-3 flex items-center justify-between shrink-0 shadow-md z-10">
        {/* Left: Green Recompile Button */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md shadow-sm">
            <button
              type="button"
              onClick={onRecompile}
              disabled={isCompiling}
              className="flex items-center gap-1.5 px-3 py-1 rounded-l-md font-bold text-white bg-[#059669] hover:bg-[#047857] active:bg-[#065f46] disabled:opacity-75 transition-colors text-xs"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isCompiling ? "animate-spin" : ""}`} />
              <span>{isCompiling ? "Compiling..." : "Recompile"}</span>
            </button>
            <button
              type="button"
              onClick={onRecompile}
              className="px-1.5 py-1 rounded-r-md bg-[#047857] hover:bg-[#065f46] text-white border-l border-emerald-700 text-xs transition-colors"
              title="Fast recompile options"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compilation Status & Log Indicator */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#202124] text-[11px] text-gray-300 border border-gray-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>0 errors</span>
            <span className="text-gray-500">•</span>
            <span className="text-amber-400">1 notice</span>
          </div>
        </div>

        {/* Right: Page Stepper, Zoom & Download */}
        <div className="flex items-center gap-3 text-xs">
          {/* Download PDF button */}
          <button
            type="button"
            onClick={handleDownload}
            className="p-1.5 rounded hover:bg-[#202124] text-gray-300 hover:text-white transition-colors"
            title="Download Paper PDF / LaTeX source"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Page Selector */}
          <div className="flex items-center gap-1 text-gray-300 text-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded hover:bg-[#202124] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 py-0.5 rounded bg-[#202124] font-mono text-[11px]">
              {currentPage}
            </span>
            <span className="text-gray-400">/ {totalPages}</span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded hover:bg-[#202124] disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-[1px] bg-gray-600 hidden sm:block" />

          {/* Zoom Controls */}
          <div className="hidden sm:flex items-center gap-1.5 text-gray-300">
            <button
              type="button"
              onClick={() => handleZoom(-10)}
              className="p-1 rounded hover:bg-[#202124]"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] w-10 text-center">{localZoom}%</span>
            <button
              type="button"
              onClick={() => handleZoom(10)}
              className="p-1 rounded hover:bg-[#202124]"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Scrollable PDF Document Canvas */}
      <div className="flex-1 overflow-auto p-6 flex justify-center bg-[#525659]">
        {/* Rendered IEEE / ACM Dual-Column Paper Sheet */}
        <div
          style={{ transform: `scale(${localZoom / 100})`, transformOrigin: "top center" }}
          className="w-[800px] min-h-[1050px] bg-white text-gray-900 shadow-2xl p-10 font-serif leading-relaxed text-[11.5px] select-text transition-transform duration-100 flex flex-col shrink-0"
        >
          {/* Paper Title (Large Bold IEEE Header) */}
          <h1 className="text-[20px] font-bold text-center leading-snug tracking-tight mb-3 font-serif">
            ResearchSathi: A Multilingual Academic Research Assistant Using XLM-RoBERTa for Cross-Lingual Scholarly Section Classification and Evidence-Grounded Question Answering
          </h1>

          {/* Author Block */}
          <div className="text-center text-xs mb-4 text-gray-800">
            <div className="font-semibold text-sm">
              [YOUR NAME]<sup className="text-blue-600">1</sup>, [CO-AUTHOR NAME]
              <sup className="text-blue-600">2</sup> (if any)
            </div>
            <div className="italic text-[11px] text-gray-600 mt-1">
              <sup>1</sup>Your Department, Your University/College, City, Country
            </div>
            <div className="italic text-[11px] text-gray-600">
              <sup>2</sup>Co-author affiliation (remove if solo)
            </div>
            <div className="text-[10px] text-gray-500 mt-0.5">
              Correspondence: <span className="text-blue-600 underline">your.email@university.edu</span>
            </div>
          </div>

          {/* Abstract Block (Full Width) */}
          <div className="mb-4 text-justify px-2">
            <p className="text-[11px] leading-relaxed">
              <span className="font-bold italic">Abstract</span>— Academic research tools have
              historically been designed for English-speaking audiences, leaving a significant portion
              of the global research community underserved. This paper presents{" "}
              <strong>ResearchSathi</strong>, a multilingual academic research assistant that integrates
              three core NLP modules: (1) a fine-tuned <strong>XLM-RoBERTa</strong> section classifier
              for categorizing academic text into six IMRaD-aligned sections across five languages, (2)
              a hybrid semantic retriever combining dense cosine similarity
              (<em>paraphrase-multilingual-MiniLM-L12-v2</em>) with sparse <strong>BM25</strong> keyword
              search under score fusion, and (3) an evidence-constrained generative assistant (
              <em>Qwen2.5-1.5B-Instruct</em>) that grounds every response in retrieved document evidence
              with inline citations.
            </p>
            <p className="text-[11px] leading-relaxed mt-2">
              The system enables researchers to upload multilingual academic PDFs and query them in any
              of five supported languages—English, French, German, Simplified Chinese, and
              Spanish—receiving hallucination-free, citation-backed scholarly answers. The entire
              pipeline runs locally on a consumer-grade NVIDIA RTX 4050 (6 GB VRAM), requiring no cloud
              subscription or API key.
            </p>
            <p className="text-[10px] font-bold mt-2">
              <span className="italic">Index Terms</span>— XLM-RoBERTa, multilingual NLP,
              cross-lingual transfer, retrieval-augmented generation, scholarly document understanding,
              academic section classification, evidence grounding.
            </p>
          </div>

          {/* Yellow Highlight Contribution Box */}
          <div className="my-2 p-3 bg-amber-50 border border-amber-300 rounded text-[10.5px] text-amber-950 font-sans leading-normal">
            <span className="font-bold uppercase tracking-wider text-amber-800 mr-1.5">
              [YOUR CONTRIBUTION HERE — 2–3 sentences max]
            </span>
            Add your key result numbers here once you run experiments, for example: &quot;Evaluation on
            multilingual academic text blocks shows the XLM-RoBERTa classifier achieves a macro F1 of
            91.4% in zero-shot cross-lingual transfer. The hybrid retriever achieves Hit@3 of 94.2%
            compared to 79.1% for dense-only retrieval...&quot;
          </div>

          {/* Dual Column Layout Body */}
          <div className="grid grid-cols-2 gap-6 mt-4 flex-1 text-justify">
            {/* Column 1 */}
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-gray-300 pb-0.5 mb-1.5">
                  I. INTRODUCTION
                </h2>
                <p className="text-[11px] leading-relaxed indent-3">
                  <span className="float-left text-2xl font-bold leading-none mr-1.5 text-gray-900">
                    M
                  </span>
                  odern scientific discovery faces unprecedented fragmentation across linguistic
                  barriers. While English remains the primary medium of global scientific publication,
                  crucial regional clinical trials, agricultural studies, and socio-economic datasets
                  are frequently documented in non-English scientific venues.
                </p>
                <p className="text-[11px] leading-relaxed indent-3 mt-2">
                  Researchers analyzing comparative literature must manually translate documents,
                  synthesize cross-lingual claims, and track provenance across hundreds of pages.
                  General-purpose multilingual LLMs frequently suffer from hallucinations, failure to
                  preserve scientific formulas, and lack of verifiable sentence-level citations.
                </p>
              </div>

              <div>
                <h3 className="text-[11px] font-bold italic mb-1">A. Motivation</h3>
                <p className="text-[11px] leading-relaxed indent-3">
                  Existing tools either restrict searches to English (ResearchRabbit, Semantic Scholar)
                  or require continuous cloud internet connections and commercial API tokens.
                  ResearchSathi addresses these gaps by combining local open-weight neural models into an
                  integrated synthesis desktop workspace.
                </p>
              </div>
            </div>

            {/* Column 2 */}
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-[11px] font-bold italic mb-1">B. Problem Statement</h3>
                <p className="text-[11px] leading-relaxed mb-1.5">
                  Existing academic literature discovery tools exhibit four systematic limitations:
                </p>
                <ul className="list-disc pl-4 text-[10.5px] space-y-1">
                  <li>
                    <strong>Language-restricted:</strong> operate exclusively on English literature;
                  </li>
                  <li>
                    <strong>Cloud-dependent:</strong> mandate API keys, monthly subscriptions, and
                    constant internet;
                  </li>
                  <li>
                    <strong>Structurally unaware:</strong> treat papers as flat text rather than
                    structured IMRaD sections;
                  </li>
                  <li>
                    <strong>Hallucination-prone:</strong> synthesize claims without verifiable inline
                    citations to source evidence.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-bold italic mb-1">C. Research Contributions</h3>
                <p className="text-[11px] leading-relaxed mb-1.5">
                  This work delivers three primary technical contributions:
                </p>
                <ol className="list-decimal pl-4 text-[10.5px] space-y-1">
                  <li>
                    A fine-tuned <strong>XLM-RoBERTa-base</strong> model for 6-class scholarly section
                    categorization with zero-shot transfer across 5 languages.
                  </li>
                  <li>
                    A cross-lingual hybrid retrieval engine combining dense cosine similarity with
                    sparse BM25 score fusion.
                  </li>
                  <li>
                    An evidence-constrained generative assistant using quantized{" "}
                    <strong>Qwen2.5-1.5B-Instruct</strong> ensuring verifiable citations.
                  </li>
                </ol>
              </div>

              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-gray-300 pb-0.5 mb-1.5 mt-2">
                  II. SYSTEM ARCHITECTURE
                </h2>
                <p className="text-[11px] leading-relaxed indent-3">
                  The architecture comprises three sequential modules operating over a local SQLite /
                  vector store. Input PDFs are extracted into clean text blocks, classified into IMRaD
                  scholarly sections, and indexed into dense and sparse semantic vectors.
                </p>
              </div>
            </div>
          </div>

          {/* Footer of PDF page */}
          <div className="mt-auto pt-4 border-t border-gray-300 flex items-center justify-between text-[9px] text-gray-500 font-sans">
            <span>IEEE TRANSACTIONS ON COMPUTATIONAL SCHOLARSHIP, VOL. 14, NO. 2, NOVEMBER 2026</span>
            <span>1</span>
          </div>
        </div>
      </div>
    </div>
  );
}

