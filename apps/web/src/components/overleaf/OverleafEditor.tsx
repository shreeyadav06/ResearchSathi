"use client";

import React, { useMemo, useCallback, useRef, useEffect } from "react";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { autocompletion, CompletionContext } from "@codemirror/autocomplete";
import { linter, Diagnostic } from "@codemirror/lint";
import { EditorView, keymap } from "@codemirror/view";
import { selectAll } from "@codemirror/commands";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { useSettingsStore } from "@/store/settingsStore";
import {
  FileCode,
  GitPullRequest,
  Check,
  X,
  Undo2,
  Redo2
} from "lucide-react";

// Static parser extension - instantiated once to avoid reconfiguring CodeMirror on every render
const stexLanguage = StreamLanguage.define(stex);

function escapeLatexQuoteText(raw: string): string {
  return raw
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([%&#$_{}])/g, "\\$1")
    .replace(/\^/g, "\\^{}")
    .replace(/~/g, "\\~{}")
    .replace(/\s+/g, " ")
    .trim();
}

interface OverleafEditorProps {
  activeFile: "main.tex" | "refs.bib";
  onSelectFile?: (file: "main.tex" | "refs.bib") => void;
  onSelectionChange?: (sel: { from: number; to: number; text: string }) => void;
}

export const OverleafEditor: React.FC<OverleafEditorProps> = ({
  activeFile,
  onSelectFile,
  onSelectionChange
}) => {
  const theme = "light";
  const {
    source,
    bib,
    updateSource,
    updateBib,
    saveManuscript,
    compileManuscript,
    autoCompile,
    diagnostics,
    references,
    ensureCitationInBib,
    pendingPatch,
    applyPendingPatch,
    rejectPendingPatch,
    sourcePast,
    sourceFuture,
    bibPast,
    bibFuture,
    undoFile,
    redoFile
  } = useManuscriptStore();

  const editorFontSize = useSettingsStore((s) => s.settings.editorFontSize);
  const editorWordWrap = useSettingsStore((s) => s.settings.editorWordWrap);
  const editorLineNumbers = useSettingsStore((s) => s.settings.editorLineNumbers);
  const editorTabSize = useSettingsStore((s) => s.settings.editorTabSize);

  const canUndo = activeFile === "main.tex" ? sourcePast.length > 0 : bibPast.length > 0;
  const canRedo = activeFile === "main.tex" ? sourceFuture.length > 0 : bibFuture.length > 0;

  const activeContent = activeFile === "main.tex" ? source : bib;

  // Autocomplete extension
  const latexCompletion = useMemo(() => {
    return autocompletion({
      override: [
        (context: CompletionContext) => {
          const word = context.matchBefore(/\\?[a-zA-Z0-9_:]*/);
          if (!word || (word.from === word.to && !context.explicit)) return null;

          const beforeText = context.state.doc.sliceString(Math.max(0, context.pos - 40), context.pos);

          // \cite{...
          if (/\\cite\{[a-zA-Z0-9_-]*$/.test(beforeText)) {
            const citeMatch = beforeText.match(/\\cite\{([a-zA-Z0-9_-]*)$/);
            const fromPos = citeMatch ? context.pos - citeMatch[1].length : word.from;
            return {
              from: fromPos,
              options: references.map((r) => ({
                label: r.citeKey || r.id,
                detail: ` (${r.year || 2026})`,
                info: r.title,
                type: "keyword"
              }))
            };
          }

          // \ref{... or \eqref{...
          if (/\\(?:ref|eqref)\{[a-zA-Z0-9_:-]*$/.test(beforeText)) {
            const refMatch = beforeText.match(/\\(?:ref|eqref)\{([a-zA-Z0-9_:-]*)$/);
            const fromPos = refMatch ? context.pos - refMatch[1].length : word.from;

            const docText = context.state.doc.toString();
            const labelRegex = /\\label\{([^}]+)\}/g;
            const labels: string[] = [];
            let m;
            while ((m = labelRegex.exec(docText)) !== null) {
              if (!labels.includes(m[1])) labels.push(m[1]);
            }

            return {
              from: fromPos,
              options: labels.map((l) => ({
                label: l,
                detail: "label",
                type: "variable"
              }))
            };
          }

          // Common LaTeX commands
          const standardCommands = [
            { label: "\\chapter", detail: "{Title}", apply: "\\chapter{" },
            { label: "\\section", detail: "{Section Title}", apply: "\\section{" },
            { label: "\\subsection", detail: "{Subsection Title}", apply: "\\subsection{" },
            { label: "\\begin{table}", detail: "Table environment", apply: "\\begin{table}[htbp]\n\\centering\n\\caption{}\n\\label{tab:}\n\\begin{tabular}{ll}\n\\toprule\n \\\\\n\\midrule\n \\\\\n\\bottomrule\n\\end{tabular}\n\\end{table}" },
            { label: "\\begin{figure}", detail: "Figure environment", apply: "\\begin{figure}[htbp]\n\\centering\n\\includegraphics[width=0.8\\linewidth]{}\n\\caption{}\n\\label{fig:}\n\\end{figure}" },
            { label: "\\begin{equation}", detail: "Math equation", apply: "\\begin{equation}\n\\label{eq:}\n\n\\end{equation}" },
            { label: "\\cite", detail: "{key}", apply: "\\cite{" },
            { label: "\\ref", detail: "{label}", apply: "\\ref{" },
            { label: "\\eqref", detail: "{eq:label}", apply: "\\eqref{" },
            { label: "\\label", detail: "{name}", apply: "\\label{" },
            { label: "\\textbf", detail: "{bold}", apply: "\\textbf{" },
            { label: "\\textit", detail: "{italic}", apply: "\\textit{" },
            { label: "\\begin{itemize}", detail: "Bullet list", apply: "\\begin{itemize}\n    \\item \n\\end{itemize}" },
            { label: "\\begin{enumerate}", detail: "Numbered list", apply: "\\begin{enumerate}\n    \\item \n\\end{enumerate}" }
          ];

          return {
            from: word.from,
            options: standardCommands
          };
        }
      ]
    });
  }, [references]);

  // Linting diagnostics
  const lintExtension = useMemo(() => {
    return linter((view) => {
      if (activeFile !== "main.tex" || !diagnostics || diagnostics.length === 0) return [];
      const doc = view.state.doc;
      const issues: Diagnostic[] = [];

      diagnostics.forEach((diag) => {
        if (!diag.line) return;
        const lineNum = Math.min(Math.max(1, diag.line), doc.lines);
        const line = doc.line(lineNum);
        issues.push({
          from: line.from,
          to: line.to,
          severity: diag.severity === "error" ? "error" : "warning",
          message: diag.message
        });
      });

      return issues;
    });
  }, [diagnostics, activeFile]);

  // Keymap: Cmd+S / Ctrl+S saves and triggers compilation
  const saveKeymap = useMemo(() => {
    return keymap.of([
      {
        key: "Mod-s",
        run: () => {
          saveManuscript().then(() => compileManuscript());
          return true;
        }
      },
      {
        key: "Mod-Enter",
        run: () => {
          compileManuscript();
          return true;
        }
      },
      {
        key: "Mod-z",
        run: () => {
          return undoFile(activeFile);
        }
      },
      {
        key: "Mod-y",
        run: () => {
          return redoFile(activeFile);
        }
      },
      {
        key: "Mod-Shift-z",
        run: () => {
          return redoFile(activeFile);
        }
      }
    ]);
  }, [saveManuscript, compileManuscript, activeFile, undoFile, redoFile]);

  const editorRef = useRef<ReactCodeMirrorRef>(null);

  const autoCompileTimerRef = useRef<any>(null);

  useEffect(() => {
    const onInsertLatex = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        mode?: "cite" | "quote_cite";
        text?: string;
        ref?: any;
      };
      if (!detail?.ref) return;

      const citeKey = ensureCitationInBib(detail.ref);
      const rawText = (detail.text || "").trim();
      let snippet = `\\cite{${citeKey}}`;
      if (detail.mode === "quote_cite" && rawText) {
        const escaped = escapeLatexQuoteText(rawText);
        snippet =
          escaped.length > 180
            ? `\n\\begin{quote}\n${escaped}~\\cite{${citeKey}}\n\\end{quote}\n`
            : `\`\`${escaped}''~\\cite{${citeKey}}`;
      }

      if (activeFile !== "main.tex") {
        onSelectFile?.("main.tex");
      }

      const view = activeFile === "main.tex" ? editorRef.current?.view : undefined;
      if (view) {
        const sel = view.state.selection.main;
        const nextPos = sel.from + snippet.length;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: snippet },
          selection: { anchor: nextPos },
          scrollIntoView: true
        });
        view.focus();
      } else {
        const currentSource = useManuscriptStore.getState().source;
        const endDocIdx = currentSource.lastIndexOf("\\end{document}");
        const nextSource =
          endDocIdx >= 0
            ? `${currentSource.slice(0, endDocIdx).trimEnd()}\n\n${snippet}\n\n${currentSource.slice(endDocIdx)}`
            : `${currentSource.trimEnd()}\n\n${snippet}\n`;
        updateSource(nextSource);
      }

      window.dispatchEvent(
        new CustomEvent("rs:editor-toast", {
          detail: {
            type: "success",
            text:
              detail.mode === "quote_cite"
                ? `Inserted quote with \\cite{${citeKey}} into main.tex`
                : `Inserted \\cite{${citeKey}} into main.tex`
          }
        })
      );
    };

    window.addEventListener("rs:insert-latex", onInsertLatex as EventListener);
    return () => window.removeEventListener("rs:insert-latex", onInsertLatex as EventListener);
  }, [activeFile, ensureCitationInBib, onSelectFile, updateSource]);

  useEffect(() => {
    const onJumpToSection = (e: Event) => {
      const title = (e as CustomEvent<{ sectionTitle?: string }>).detail?.sectionTitle;
      const view = editorRef.current?.view;
      if (!title || !view) return;
      const docText = view.state.doc.toString();
      const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const m = docText.match(new RegExp(`\\\\(?:chapter|section|subsection)\\*?\\{${escaped}\\}`));
      if (m && typeof m.index === "number") {
        view.dispatch({
          selection: { anchor: m.index },
          scrollIntoView: true,
        });
        view.focus();
      }
    };
    window.addEventListener("rs:jump-to-section", onJumpToSection as EventListener);
    return () => window.removeEventListener("rs:jump-to-section", onJumpToSection as EventListener);
  }, []);

  const handleChange = useCallback(
    (value: string) => {
      if (activeFile === "main.tex") {
        updateSource(value);
      } else {
        updateBib(value);
      }

      // Live debounced real-time Tectonic compilation (Overleaf parity)
      if (autoCompile) {
        if (autoCompileTimerRef.current) clearTimeout(autoCompileTimerRef.current);
        autoCompileTimerRef.current = setTimeout(() => {
          compileManuscript();
        }, 1500);
      }
    },
    [activeFile, updateSource, updateBib, autoCompile, compileManuscript]
  );

  const lastSelRef = useRef<{ from: number; to: number; text: string }>({ from: 0, to: 0, text: "" });
  const selTimeoutRef = useRef<any>(null);

  const handleUpdate = useCallback(
    (viewUpdate: any) => {
      if (!onSelectionChange || !viewUpdate.selectionSet || !viewUpdate.state) return;
      const sel = viewUpdate.state.selection.main;
      const text = sel.empty ? "" : viewUpdate.state.sliceDoc(sel.from, sel.to);
      const prev = lastSelRef.current;
      if (prev.from !== sel.from || prev.to !== sel.to || prev.text !== text) {
        lastSelRef.current = { from: sel.from, to: sel.to, text };
        if (selTimeoutRef.current) clearTimeout(selTimeoutRef.current);
        selTimeoutRef.current = setTimeout(() => {
          onSelectionChange({ from: sel.from, to: sel.to, text });
        }, 150);
      }
    },
    [onSelectionChange]
  );

  // Memoize extensions to prevent @uiw/react-codemirror from reconfiguring on every render
  const extensions = useMemo(() => {
    const exts = [
      stexLanguage,
      latexCompletion,
      lintExtension,
      saveKeymap,
      EditorView.theme({
        "&": { fontSize: `${editorFontSize}px` },
        ".cm-content": { fontSize: `${editorFontSize}px` },
        ".cm-gutters": { fontSize: `${Math.max(11, editorFontSize - 1)}px` },
      }),
    ];
    if (editorWordWrap) {
      exts.push(EditorView.lineWrapping);
    }
    return exts;
  }, [latexCompletion, lintExtension, saveKeymap, editorFontSize, editorWordWrap]);

  // Compute live LaTeX document statistics
  const docStats = useMemo(() => {
    const lineCount = activeContent.split("\n").length;
    const charCount = activeContent.length;
    const strippedProse =
      activeFile === "main.tex"
        ? activeContent
            .replace(/%.*$/gm, " ")
            .replace(/\\[a-zA-Z@]+\*?(?:\[[^\]]*\])?/g, " ")
            .replace(/[{}~\\]/g, " ")
        : activeContent;
    const proseTrimmed = strippedProse.trim();
    const proseWords = proseTrimmed ? proseTrimmed.split(/\s+/).length : 0;
    const sectionMatches = activeContent.match(/\\(?:chapter|section|subsection)\*?\{/g);
    const sectionCount = sectionMatches ? sectionMatches.length : 0;
    const citeKeys = new Set<string>();
    const citeRe = /\\cite[a-zA-Z]*\{([^}]+)\}/g;
    let cm: RegExpExecArray | null;
    while ((cm = citeRe.exec(activeContent)) !== null) {
      for (const rawKey of cm[1].split(",")) {
        const cleaned = rawKey.trim();
        if (cleaned) citeKeys.add(cleaned);
      }
    }
    return {
      lines: lineCount,
      words: proseWords,
      chars: charCount,
      sections: sectionCount,
      citations: citeKeys.size,
    };
  }, [activeContent, activeFile]);

  return (
    <div className="ol-editor-pane">
      {/* Editor Header Bar */}
      <div className="ol-editor-header">
        <div className="ol-editor-breadcrumb">
          <FileCode size={14} color="#0284c7" className="shrink-0" />
          <strong>{activeFile}</strong>
          <button
            onClick={() => {
              if (editorRef.current?.view) {
                selectAll(editorRef.current.view);
                editorRef.current.view.focus();
              }
            }}
            title="Select All Code (Ctrl+A)"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              background: "rgba(2, 132, 199, 0.08)",
              border: "1px solid rgba(2, 132, 199, 0.25)",
              borderRadius: "4px",
              padding: "2px 6px",
              fontSize: "10.5px",
              fontWeight: 600,
              color: "#0284c7",
              cursor: "pointer",
              marginLeft: "4px",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            Select All
          </button>
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => {
              undoFile(activeFile);
              editorRef.current?.view?.focus();
            }}
            title="Undo Last Change (Ctrl+Z)"
            aria-label="Undo"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              background: canUndo ? "#ffffff" : "rgba(0, 0, 0, 0.02)",
              border: "1px solid rgba(15, 23, 42, 0.14)",
              borderRadius: "4px",
              padding: "2px 6px",
              fontSize: "10.5px",
              fontWeight: 600,
              color: canUndo ? "#0f172a" : "#94a3b8",
              cursor: canUndo ? "pointer" : "not-allowed",
              opacity: canUndo ? 1 : 0.65,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <Undo2 size={11} />
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={() => {
              redoFile(activeFile);
              editorRef.current?.view?.focus();
            }}
            title="Redo Change (Ctrl+Y / Ctrl+Shift+Z)"
            aria-label="Redo"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              background: canRedo ? "#ffffff" : "rgba(0, 0, 0, 0.02)",
              border: "1px solid rgba(15, 23, 42, 0.14)",
              borderRadius: "4px",
              padding: "2px 6px",
              fontSize: "10.5px",
              fontWeight: 600,
              color: canRedo ? "#0f172a" : "#94a3b8",
              cursor: canRedo ? "pointer" : "not-allowed",
              opacity: canRedo ? 1 : 0.65,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <Redo2 size={11} />
            <span>Redo</span>
          </button>
        </div>

        <div
          className="ol-editor-metrics tabular-nums"
          title={`${docStats.lines} lines | ${docStats.words} prose words | ${docStats.chars} chars | ${docStats.sections} sections | ${docStats.citations} unique citations`}
        >
          <span>{docStats.lines}L</span>
          <span>·</span>
          <span>{docStats.words}W</span>
        </div>
      </div>

      {/* Proposed Manuscript Update Review Banner */}
      {pendingPatch && (
        <div className="ol-ai-diff-banner">
          <div className="ol-ai-diff-text">
            <GitPullRequest size={15} strokeWidth={1.8} />
            <div>
              <strong>Proposed Manuscript Update</strong>
              <div style={{ fontSize: "11px", opacity: 0.85, marginTop: "2px" }}>
                {pendingPatch.explanation}
              </div>
            </div>
          </div>
          <div className="ol-ai-diff-actions">
            <button onClick={applyPendingPatch} className="ol-btn-accept">
              <Check size={13} />
              Apply Update
            </button>
            <button onClick={rejectPendingPatch} className="ol-btn-reject">
              <X size={13} />
              Discard
            </button>
          </div>
        </div>
      )}

      {/* CodeMirror Source Editor */}
      <div className="ol-codemirror-wrapper">
        <CodeMirror
          ref={editorRef}
          value={activeContent}
          height="100%"
          theme="light"
          extensions={extensions}
          onChange={handleChange}
          onUpdate={handleUpdate}
          readOnly={false}
          basicSetup={{
            lineNumbers: editorLineNumbers,
            tabSize: editorTabSize,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            history: false,
            foldGutter: true,
            drawSelection: true,
            dropCursor: true,
            allowMultipleSelections: true,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            rectangularSelection: true,
            crosshairCursor: true,
            highlightActiveLine: true,
            highlightSelectionMatches: true,
            closeBracketsKeymap: true,
            defaultKeymap: true,
            searchKeymap: true,
            historyKeymap: false,
            foldKeymap: true,
            completionKeymap: true,
            lintKeymap: true
          }}
        />
      </div>

      {/* Live Document Statistics Footer */}
      <div
        aria-label="LaTeX Document Statistics"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "5px 12px",
          borderTop: "2px solid #141413",
          background: "#EEE4D1",
          color: "#141413",
          fontSize: "11px",
          fontWeight: 700,
        }}
        className="tabular-nums"
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <span>Words: {docStats.words}</span>
          <span>Chars: {docStats.chars}</span>
          <span>Sections: {docStats.sections}</span>
          <span>Unique Citations: {docStats.citations}</span>
        </div>
        <div style={{ color: "#4A443A", fontSize: "10.5px" }}>
          {editorFontSize}px · {editorTabSize}sp · {editorWordWrap ? "Wrap On" : "Wrap Off"}
        </div>
      </div>
    </div>
  );
};
