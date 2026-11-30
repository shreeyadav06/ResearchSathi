/**
 * Deterministic Two-Way Synchronizer: TipTap/AcademicPaper <-> LaTeX (main.tex)
 * Ensures Tab 1 (Editable Draft) and Tab 2 (LaTeX Overleaf Workspace) share a single source of truth.
 */

export interface SyncSection {
  id?: string;
  title?: string;
  label?: string;
  page?: number;
  content?: string;
}

export interface SyncManuscript {
  title: string;
  abstract: string;
  sections: Array<{
    id: string;
    label: string;
    title: string;
    page: number;
    content: string;
  }>;
}

export function sectionsToLatex(
  title: string,
  abstract: string,
  sections: SyncSection[]
): string {
  const cleanTitle = (title || "Academic Research Manuscript").trim();
  const cleanAbstract = (abstract || "").trim();

  let tex = `\\documentclass[conference]{IEEEtran}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage[hidelinks]{hyperref}

\\title{${cleanTitle}}
\\author{\\IEEEauthorblockN{ResearchSathi Scholar}
\\IEEEauthorblockA{Academic Research Workspace}}

\\begin{document}
\\maketitle
`;

  if (cleanAbstract) {
    tex += `\n\\begin{abstract}\n${cleanAbstract}\n\\end{abstract}\n\n\\begin{IEEEkeywords}\nResearch Synthesis, Literature Review, Automated Analysis\n\\end{IEEEkeywords}\n`;
  }

  (sections || []).forEach((s, idx) => {
    const rawTitle = (s.title || s.label || `Section ${idx + 1}`).trim();
    const cleanSectionTitle = rawTitle.replace(/^\\d+\\.\\s*/, "");
    tex += `\n\\section{${cleanSectionTitle}}\n`;
    if (s.content) {
      tex += `${s.content.trim()}\n`;
    }
  });

  tex += `\n\\bibliographystyle{IEEEtran}
\\bibliography{refs}

\\end{document}
`;

  return tex;
}

export function latexToSections(source: string): SyncManuscript {
  if (!source) {
    return {
      title: "Untitled Manuscript Draft",
      abstract: "",
      sections: [
        {
          id: "sec-1",
          label: "1. Introduction",
          title: "Introduction",
          page: 1,
          content: "Begin drafting your manuscript here or use the AI assistant..."
        }
      ]
    };
  }

  // Extract Title
  const titleM = source.match(/\\title\{([^}]+)\}/);
  const title = titleM
    ? titleM[1].replace(/\\\\/g, " ").replace(/[{}\\]/g, "").trim()
    : "Academic Research Manuscript";

  // Extract Abstract
  const absM = source.match(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/);
  const abstract = absM ? absM[1].trim() : "";

  // Separate preamble and document body so macro definitions in preamble are never parsed as content
  const docIdx = source.indexOf("\\begin{document}");
  const bodySource = docIdx !== -1 ? source.substring(docIdx + 16) : source;

  // Extract Chapters / Sections exclusively from document body
  const sections: SyncManuscript["sections"] = [];
  const secRegex = /\\(?:chapter|section)\*?\{([^}]+)\}/g;
  const matches: Array<{ title: string; index: number; end: number }> = [];
  let m;
  while ((m = secRegex.exec(bodySource)) !== null) {
    matches.push({ title: m[1].trim(), index: m.index, end: secRegex.lastIndex });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextIdx = i + 1 < matches.length ? matches[i + 1].index : -1;
    let endPos = nextIdx > 0 ? nextIdx : bodySource.indexOf("\\bibliography");
    if (endPos < 0) endPos = bodySource.indexOf("\\end{document}");
    if (endPos < 0) endPos = bodySource.length;

    const rawContent = bodySource.substring(cur.end, endPos);
    const cleanContent = rawContent
      .replace(/\\label\{[^}]*\}/g, "")
      .replace(/\\cite\{([^}]+)\}/g, "[$1]")
      .trim();

    sections.push({
      id: `sec-${i + 1}`,
      label: `${i + 1}. ${cur.title}`,
      title: cur.title,
      page: 1,
      content: cleanContent
    });
  }

  if (sections.length === 0) {
    sections.push({
      id: "sec-1",
      label: "1. Introduction & Overview",
      title: "Introduction & Overview",
      page: 1,
      content: source.replace(/\\documentclass[\s\S]*?\\begin\{document\}/, "").replace(/\\end\{document\}/, "").trim()
    });
  }

  return { title, abstract, sections };
}
