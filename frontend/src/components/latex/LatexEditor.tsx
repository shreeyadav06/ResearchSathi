import React, { useMemo, useCallback } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { autocompletion, CompletionContext } from "@codemirror/autocomplete";
import { linter, Diagnostic } from "@codemirror/lint";
import { EditorView, keymap } from "@codemirror/view";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { Check, X, Sparkles, BookOpen } from "lucide-react";

interface LatexEditorProps {
  onSelectionChange?: (selection: { from: number; to: number; text: string }) => void;
}

export const LatexEditor: React.FC<LatexEditorProps> = ({ onSelectionChange }) => {
  const {
    source,
    updateSource,
    compileManuscript,
    saveManuscript,
    diagnostics,
    references,
    pendingPatch,
    applyPendingPatch,
    rejectPendingPatch
  } = useManuscriptStore();

  // Autocomplete extension
  const latexCompletion = useMemo(() => {
    return autocompletion({
      override: [
        (context: CompletionContext) => {
          const word = context.matchBefore(/\\?[a-zA-Z0-9_:]*/);
          if (!word || (word.from === word.to && !context.explicit)) return null;

          const beforeText = context.state.doc.sliceString(Math.max(0, context.pos - 40), context.pos);

          // Citation autocomplete: \cite{...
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

          // Label reference autocomplete: \ref{... or \eqref{...
          if (/\\(?:ref|eqref)\{[a-zA-Z0-9_:-]*$/.test(beforeText)) {
            const refMatch = beforeText.match(/\\(?:ref|eqref)\{([a-zA-Z0-9_:-]*)$/);
            const fromPos = refMatch ? context.pos - refMatch[1].length : word.from;

            // Extract all \label{...} from document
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

          // General LaTeX commands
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
            { label: "\\footnote", detail: "{text}", apply: "\\footnote{" },
            { label: "\\begin{itemize}", detail: "Bulleted list", apply: "\\begin{itemize}\n    \\item \n\\end{itemize}" },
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
  }, [diagnostics]);

  // Keyboard shortcut Ctrl+S / Cmd+S
  const saveKeymap = useMemo(() => {
    return keymap.of([
      {
        key: "Mod-s",
        run: () => {
          saveManuscript();
          compileManuscript();
          return true;
        }
      }
    ]);
  }, [saveManuscript, compileManuscript]);

  const handleUpdate = useCallback(
    (val: string) => {
      updateSource(val);
    },
    [updateSource]
  );

  const handleStatistics = useCallback(
    (viewUpdate: any) => {
      if (onSelectionChange && viewUpdate.state) {
        const sel = viewUpdate.state.selection.main;
        if (!sel.empty) {
          const selectedText = viewUpdate.state.sliceDoc(sel.from, sel.to);
          onSelectionChange({ from: sel.from, to: sel.to, text: selectedText });
        } else {
          onSelectionChange({ from: sel.from, to: sel.to, text: "" });
        }
      }
    },
    [onSelectionChange]
  );

  return (
    <div className="flex flex-col h-full bg-[#1e1e1e] text-[#d4d4d4] font-mono relative overflow-hidden">
      {/* Pending AI Patch Review Banner */}
      {pendingPatch && (
        <div className="bg-[#2d2438] border-b border-[#a855f7]/40 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs z-10 animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded bg-purple-500/20 text-purple-300">
              <Sparkles className="w-4 h-4 animate-pulse" />
            </span>
            <div>
              <div className="font-semibold text-purple-200 flex items-center gap-2">
                AI Direct-Authoring Patch Ready
                {pendingPatch.citations.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-900/60 text-purple-300 text-[10px]">
                    Cites: {pendingPatch.citations.join(", ")}
                  </span>
                )}
              </div>
              <p className="text-gray-300 text-[11px] mt-0.5 max-w-xl">{pendingPatch.explanation}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={applyPendingPatch}
              className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-medium flex items-center gap-1.5 shadow transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Accept & Apply Code
            </button>
            <button
              onClick={rejectPendingPatch}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-gray-300 font-medium flex items-center gap-1.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Reject
            </button>
          </div>
        </div>
      )}

      {/* CodeMirror Source Editor */}
      <div className="flex-1 overflow-auto">
        <CodeMirror
          value={source}
          height="100%"
          theme="dark"
          extensions={[
            StreamLanguage.define(stex),
            latexCompletion,
            lintExtension,
            saveKeymap,
            EditorView.lineWrapping
          ]}
          onChange={handleUpdate}
          onUpdate={handleStatistics}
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
          className="h-full text-sm leading-relaxed"
        />
      </div>

      {/* Editor Footer Status Bar */}
      <div className="h-6 bg-[#181818] border-t border-white/10 px-3 flex items-center justify-between text-[11px] text-gray-400 select-none">
        <div className="flex items-center gap-3">
          <span>LaTeX (Tectonic)</span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <BookOpen className="w-3 h-3 text-cyan-400" />
            {references.length} Reference(s) Indexed
          </span>
          {diagnostics.length > 0 && (
            <>
              <span>•</span>
              <span className="text-red-400 font-medium">
                {diagnostics.length} diagnostic error(s)
              </span>
            </>
          )}
        </div>
        <div>
          <span>Press Ctrl+S to save & compile</span>
        </div>
      </div>
    </div>
  );
};

