import React, { useMemo, useCallback, useRef } from "react";

// Static parser extension - instantiated once to avoid reconfiguring CodeMirror on every render
const stexLanguage = StreamLanguage.define(stex);
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { autocompletion, CompletionContext } from "@codemirror/autocomplete";
import { linter, Diagnostic } from "@codemirror/lint";
import { EditorView, keymap } from "@codemirror/view";
import { selectAll } from "@codemirror/commands";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { useResearch } from "../../context/ResearchContext";
import {
  FileCode,
  GitPullRequest,
  Check,
  X
} from "lucide-react";

interface OverleafEditorProps {
  activeFile: "main.tex" | "refs.bib";
  onSelectionChange?: (sel: { from: number; to: number; text: string }) => void;
}

export const OverleafEditor: React.FC<OverleafEditorProps> = ({
  activeFile,
  onSelectionChange
}) => {
  const { theme } = useResearch();
  const {
    source,
    bib,
    updateSource,
    updateBib,
    saveManuscript,
    compileManuscript,
    diagnostics,
    references,
    pendingPatch,
    applyPendingPatch,
    rejectPendingPatch
  } = useManuscriptStore();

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

  // Lint diagnostics extension
  const lintExtension = useMemo(() => {
    return linter((view) => {
      if (activeFile !== "main.tex") return [];
      const codeDiagnostics: Diagnostic[] = [];
      const doc = view.state.doc;
      const lineCount = doc.lines;

      for (const diag of diagnostics) {
        if (diag.line && diag.line >= 1 && diag.line <= lineCount) {
          const lineObj = doc.line(diag.line);
          codeDiagnostics.push({
            from: lineObj.from,
            to: lineObj.to,
            severity: diag.severity === "warning" ? "warning" : "error",
            message: diag.message
          });
        }
      }
      return codeDiagnostics;
    });
  }, [diagnostics, activeFile]);

  const editorRef = useRef<ReactCodeMirrorRef>(null);

  // Keymaps: Ctrl+S to save/compile, Ctrl+A to select all
  const saveKeymap = useMemo(() => {
    return keymap.of([
      {
        key: "Mod-s",
        run: () => {
          saveManuscript();
          compileManuscript();
          return true;
        }
      },
      {
        key: "Mod-a",
        run: selectAll
      }
    ]);
  }, [saveManuscript, compileManuscript]);

  const handleChange = useCallback(
    (val: string) => {
      if (activeFile === "main.tex") {
        updateSource(val);
      } else {
        updateBib(val);
      }
    },
    [activeFile, updateSource, updateBib]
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
  const extensions = useMemo(() => [
    stexLanguage,
    latexCompletion,
    lintExtension,
    saveKeymap,
    EditorView.lineWrapping
  ], [latexCompletion, lintExtension, saveKeymap]);

  // Compute metrics
  const words = useMemo(() => {
    const text = activeContent.trim();
    return text ? text.split(/\s+/).length : 0;
  }, [activeContent]);

  const lines = useMemo(() => {
    return activeContent.split("\n").length;
  }, [activeContent]);

  return (
    <div className="ol-editor-pane">
      {/* Editor Header Bar */}
      <div className="ol-editor-header">
        <div className="ol-editor-breadcrumb">
          <FileCode size={14} color="#38bdf8" />
          <span>Editor</span>
          <span>/</span>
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
              background: "rgba(232, 67, 42, 0.08)",
              border: "1px solid rgba(232, 67, 42, 0.2)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "11px",
              fontWeight: 500,
              color: "var(--brand-primary, #E8432A)",
              cursor: "pointer",
              marginLeft: "10px"
            }}
          >
            Select All
          </button>
        </div>

        <div className="ol-editor-metrics">
          <span>{lines} lines</span>
          <span>•</span>
          <span>{words} words</span>
          <span>•</span>
          <span>{activeContent.length} chars</span>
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
          theme={theme === "dark" ? "dark" : "light"}
          extensions={extensions}
          onChange={handleChange}
          onUpdate={handleUpdate}
          readOnly={false}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            history: true,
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
            historyKeymap: true,
            foldKeymap: true,
            completionKeymap: true,
            lintKeymap: true
          }}
        />
      </div>
    </div>
  );
};
