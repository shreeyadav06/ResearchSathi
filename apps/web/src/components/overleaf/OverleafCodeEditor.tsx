"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  FileText,
  Eye,
  Search,
  Maximize2,
  Copy,
  Check,
  Undo2,
  Redo2,
  Code2,
  Sparkles,
} from "lucide-react";

export const DEFAULT_LATEX_CONTENT = `% =========================================================================
% ResearchSathi: Multilingual Scholarly Section Classification & Assistant
% IEEE / ACM Conference Format Reference Template
% =========================================================================

\\documentclass[10pt,journal,compsoc]{IEEEtran}
\\usepackage{amsmath,amsfonts,amssymb}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{xcolor}
\\usepackage{hyperref}

\\newcommand{\\fillin}[1]{\\textcolor{blue}{#1}}

\\begin{document}

% ------------------------- title block -------------------------
\\twocolumn[{%
\\begin{center}
{\\fontsize{20}{24}\\selectfont ResearchSathi: A Multilingual Academic Research Assistant Using XLM-RoBERTa for Cross-Lingual Scholarly Section Classification and Evidence-Grounded Question Answering\\par}
\\vspace{14pt}
{\\large \\fillin{YOUR NAME}$^{1}$, \\fillin{CO-AUTHOR NAME}$^{2}$ (if any)}\\\\
[3pt]
{\\small\\itshape $^{1}$\\fillin{Your Department}, \\fillin{Your University/College}, \\fillin{City, Country}}\\\\
[2pt]
{\\small\\itshape $^{2}$\\fillin{Co-author affiliation} (remove if solo)}\\\\
[2pt]
{\\small Correspondence: \\fillin{your.email@university.edu}}
\\end{center}
\\vspace{6pt}
}]

% --------------------------- abstract ---------------------------
{\\bfseries\\fontsize{9}{10.8}\\selectfont
\\noindent\\textit{Abstract}--- Academic research tools have historically been designed for English-speaking audiences, leaving a significant portion of the global research community underserved. This paper presents ResearchSathi, a multilingual academic research assistant that integrates three core NLP modules: (1) a fine-tuned XLM-RoBERTa section classifier for categorizing academic text into six IMRaD-aligned sections across five languages, (2) a hybrid semantic retriever combining dense cosine similarity (paraphrase-multilingual-MiniLM-L12-v2) with sparse BM25 keyword search under score fusion, and (3) an evidence-constrained generative assistant (Qwen2.5-1.5B-Instruct) that grounds every response in retrieved document evidence with inline citations.

The system enables researchers to upload multilingual academic PDFs and query them in any of five supported languages---English, French, German, Simplified Chinese, and Spanish---receiving hallucination-free, citation-backed scholarly answers. The entire pipeline runs locally on a consumer-grade NVIDIA RTX 4050 (6 GB VRAM), requiring no cloud subscription or API key.
}

\\vspace{4pt}
\\noindent\\textbf{\\textit{Index Terms}}---XLM-RoBERTa, multilingual NLP, cross-lingual transfer, retrieval-augmented generation, scholarly document understanding, academic section classification, evidence grounding.

\\vspace{8pt}
\\begin{tcolorbox}[colback=yellow!10!white,colframe=yellow!70!black]
\\textbf{[YOUR CONTRIBUTION HERE --- 2--3 sentences max]} Add your key result numbers here once you run experiments, for example: "Evaluation on [X] multilingual academic text blocks shows the XLM-RoBERTa classifier achieves a macro F1 of [X]\% in zero-shot cross-lingual transfer. The hybrid retriever achieves Hit@3 of [X]\% for dense-only retrieval..."
\\end{tcolorbox}

\\section{Introduction}
\\IEEEPARstart{M}{odern} scientific discovery faces unprecedented fragmentation across linguistic barriers. While English remains the primary medium of publication, crucial regional clinical trials and societal observations are published in German, French, Hindi, and Mandarin.

\\subsection{Problem Statement}
Existing academic tools such as Semantic Scholar and ResearchRabbit are:
\\begin{itemize}
  \\item \\textbf{Language-restricted:} operate exclusively on English documents;
  \\item \\textbf{Cloud-dependent:} require API keys, subscriptions, and persistent internet access;
  \\item \\textbf{Structurally unaware:} treat papers as flat text rather than structured IMRaD sections;
  \\item \\textbf{Hallucination-prone:} return LLM-generated outputs without strict attribution to source evidence.
\\end{itemize}

\\subsection{Research Contributions}
This paper makes the following specific contributions:
\\begin{enumerate}
  \\item A fine-tuned \\textbf{XLM-RoBERTa-base} model for scholarly section classification across six classes (ABSTRACT, INTRODUCTION, METHODOLOGY, RESULTS, DISCUSSION, LIMITATIONS) with zero-shot transfer from English to four additional languages.
  \\item A cross-lingual hybrid retrieval engine using score fusion between dense multilingual sentence embeddings and sparse BM25 keyword indexing.
  \\item An evidence-grounded generative assistant deploying quantized \\textbf{Qwen2.5-1.5B-Instruct} to enforce verifiable in-text citations.
\\end{enumerate}

\\section{Methodology}
We construct a dual-stream citation network where textual semantics are captured via multilingual sentence embeddings and citation topology is encoded via relational graph convolutions.

\\end{document}
`;

export interface OverleafCodeEditorProps {
  value?: string;
  onChange?: (val: string) => void;
  activeFilename?: string;
  onRecompile?: () => void;
  targetLine?: number | null;
}

export function OverleafCodeEditor({
  value = DEFAULT_LATEX_CONTENT,
  onChange,
  activeFilename = "main.tex",
  onRecompile,
  targetLine = null,
}: OverleafCodeEditorProps) {
  const [editorMode, setEditorMode] = useState<"code" | "visual">("code");
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = value.split("\n");

  const handleCopy = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+Enter / Cmd+Enter recompiles
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (onRecompile) onRecompile();
    }
    // Tab inserts 2 spaces
    if (e.key === "Tab") {
      e.preventDefault();
      const start = e.currentTarget.selectionStart;
      const end = e.currentTarget.selectionEnd;
      const next = value.substring(0, start) + "  " + value.substring(end);
      if (onChange) onChange(next);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 2;
        }
      }, 0);
    }
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-[#111827] text-gray-200 overflow-hidden font-mono text-xs select-text">
      {/* 1. Code Editor Top Bar (34px) */}
      <div className="h-[34px] bg-[#1e293b] border-b border-[#334155] px-3 flex items-center justify-between shrink-0 select-none font-sans">
        {/* Active Tab */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1 bg-[#111827] border-t-2 border-emerald-500 rounded-t text-white text-xs font-medium">
            <FileText className="w-3.5 h-3.5 text-emerald-400" />
            <span>{activeFilename}</span>
          </div>
        </div>

        {/* View Mode Toggle: Code | Visual */}
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center p-0.5 bg-[#0f172a] rounded-lg border border-gray-700">
            <button
              type="button"
              onClick={() => setEditorMode("code")}
              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                editorMode === "code"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Code
            </button>
            <button
              type="button"
              onClick={() => setEditorMode("visual")}
              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                editorMode === "visual"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Visual
            </button>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1 text-gray-400">
            <button
              type="button"
              onClick={handleCopy}
              className="p-1 rounded hover:bg-gray-700 hover:text-white transition-colors"
              title="Copy LaTeX source"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onRecompile) onRecompile();
              }}
              className="p-1 rounded hover:bg-gray-700 hover:text-white transition-colors"
              title="Recompile (Ctrl+Enter)"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Editor Body with Monospace & Line Gutter */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Line Numbers Gutter */}
        <div className="w-12 bg-[#0f172a] border-r border-[#334155] py-3 select-none text-right pr-2 text-gray-500 font-mono text-[11px] leading-relaxed shrink-0 overflow-hidden">
          {lines.map((_, i) => (
            <div
              key={i + 1}
              className={`${
                targetLine === i + 1 ? "text-emerald-400 font-bold bg-emerald-950/40" : ""
              }`}
            >
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea Code Input */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange && onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          className="flex-1 h-full p-3 bg-transparent text-gray-100 outline-none resize-none font-mono text-[12px] leading-relaxed selection:bg-emerald-800/60 selection:text-white overflow-y-auto whitespace-pre tab-4"
          placeholder="Type or paste LaTeX document markup..."
        />
      </div>

      {/* 3. Bottom Status Bar */}
      <div className="h-6 bg-[#0f172a] border-t border-[#334155] px-3 flex items-center justify-between text-[10.5px] text-gray-400 select-none font-sans">
        <div className="flex items-center gap-3">
          <span>LaTeX (pdfLaTeX 2024)</span>
          <span>UTF-8</span>
          <span>{lines.length} lines</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Sync Ready
          </span>
          <span className="text-gray-500">Ctrl+Enter to Recompile</span>
        </div>
      </div>
    </div>
  );
}

