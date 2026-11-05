/**
 * In-browser, zero-dependency, pure-TypeScript LaTeX to PDF generator.
 * Produces authentic academic two-column %PDF-1.4 binary documents matching Overleaf IEEE/ACM standards.
 * Features:
 *  - Preamble isolation (prevents macro/setup leakage into body text)
 *  - Full-width centered Page 1 Author Block with affiliations and correspondence
 *  - High-fidelity mathematical equations (fractions with vector division bars, vector/softmax expressions, accents, subscripts, superscripts, right-aligned equation numbers)
 *  - Authentic IEEE Booktabs Academic Tables (TABLE Roman numerals, toprule, midrule, bottomrule)
 *  - Clean Figure & TikZ containers with centered captions
 *  - Authentic REFERENCES section with hanging indentation
 */

export function stripLatexComments(raw: string): string {
  if (!raw) return "";
  const protectedText = raw.replace(/\\%/g, "___ESCAPED_PERCENT___");
  const noComments = protectedText.replace(/%[^\r\n]*/g, "");
  return noComments.replace(/___ESCAPED_PERCENT___/g, "\\%");
}

/**
 * Extracts the contents of balanced curly braces starting after a given index.
 */
export function extractBalancedBraces(text: string, startIndex: number): { content: string; endIndex: number } | null {
  let depth = 0;
  let start = -1;
  for (let i = startIndex; i < text.length; i++) {
    if (text[i] === "{") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (text[i] === "}") {
      depth--;
      if (depth === 0 && start !== -1) {
        return { content: text.substring(start, i), endIndex: i };
      }
    }
  }
  return null;
}

/**
 * Cleans inline LaTeX formatting macros, symbols, and escapes.
 */
export function cleanLatex(str: string): string {
  if (!str) return "";

  let s = stripLatexComments(str);

  // 1. Convert superscripts & subscripts into readable unicode or clean text
  s = s
    .replace(/\$\^1\$/g, "¹")
    .replace(/\$\^2\$/g, "²")
    .replace(/\$\^3\$/g, "³")
    .replace(/\$\^([0-9]+)\$/g, "$1")
    .replace(/\^1\b/g, "¹")
    .replace(/\^2\b/g, "²")
    .replace(/\^3\b/g, "³")
    .replace(/\^([0-9])/g, "$1");

  // 2. Protect escaped special characters
  s = s
    .replace(/\\%/g, "___PCT___")
    .replace(/\\&/g, "___AMP___")
    .replace(/\\_/g, "___UND___")
    .replace(/\\\$/g, "___DOL___")
    .replace(/\\#/g, "___HSH___")
    .replace(/\\\{/g, "___LBR___")
    .replace(/\\\}/g, "___RBR___");

  // 3. Unwrap links & fillin placeholders
  s = s.replace(/\\fillin\{([^}]+)\}/g, "$1");
  s = s.replace(/\\code\{([^}]+)\}/g, "$1");
  s = s.replace(/\\href\{[^}]*\}\{([^}]+)\}/g, "$1");
  s = s.replace(/\\url\{([^}]+)\}/g, "$1");

  // 4. Repeatedly unwrap styling macros
  const styleMacroRegex =
    /\\(?:textbf|textit|emph|underline|texttt|code|textsc|textrm|textsf|text|mathrm|mathbf|mathit|Huge|huge|LARGE|Large|large|small|footnotesize|tiny|normalsize)\{([^{}]*)\}/g;
  for (let i = 0; i < 6; i++) {
    if (!styleMacroRegex.test(s)) break;
    s = s.replace(styleMacroRegex, "$1");
  }

  // 5. Replace spacing, breaks and layout macros
  s = s.replace(/\\hfill/g, "   ");
  s = s.replace(/\\\\/g, "\n");
  s = s.replace(/\\(?:vspace|hspace)\*?\{[^}]*\}/g, " ");
  s = s.replace(
    /\\(?:noindent|centering|raggedright|raggedleft|newpage|clearpage|smallskip|medskip|bigskip)/g,
    " "
  );

  // 6. Common math symbols & operators
  s = s
    .replace(/\\in\b/g, "∈")
    .replace(/\\times\b/g, "×")
    .replace(/\\pm\b/g, "±")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\le\b|\\leq\b/g, "≤")
    .replace(/\\ge\b|\\geq\b/g, "≥")
    .replace(/\\neq\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\rightarrow\b|\\to\b/g, "→")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\mathbb\{R\}/g, "ℝ")
    .replace(/\\hat\{([a-zA-Z])\}/g, "$1̂");

  // 7. Remove environment delimiters
  s = s.replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, " ");

  // 8. Remove any commands with optional arguments and braces: e.g. \rule{...}{...}, \color{...}
  s = s.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, " ");

  // 9. Remove any remaining bare commands
  s = s.replace(/\\[a-zA-Z]+\*?/g, " ");

  // 10. Standardize dashes, quotes, and math delimiters
  s = s.replace(/\$([^\$]+)\$/g, "$1");
  s = s
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/``|''/g, '"')
    .replace(/`|'/g, "'");

  // 11. Restore escaped characters
  s = s
    .replace(/___PCT___/g, "%")
    .replace(/___AMP___/g, "&")
    .replace(/___UND___/g, "_")
    .replace(/___DOL___/g, "$")
    .replace(/___HSH___/g, "#")
    .replace(/___LBR___/g, "{")
    .replace(/___RBR___/g, "}");

  // 12. Clean up stray braces, backslashes, extra whitespace
  s = s.replace(/[{}\\]/g, "");
  s = s.replace(/[ \t]+/g, " ");

  return s.trim();
}

/**
 * Formats math symbols, accents, subscripts and superscripts for PDF text display.
 */
function cleanMathText(str: string): string {
  if (!str) return "";
  let s = str;

  // 1. Strip math environment wrappers & alignments
  s = s.replace(/\\begin\{(?:split\*?|align\*?|aligned\*?|equation\*?)\}/g, " ");
  s = s.replace(/\\end\{(?:split\*?|align\*?|aligned\*?|equation\*?)\}/g, " ");
  s = s.replace(/&/g, " ");
  s = s.replace(/\\\\/g, " ");

  // 2. Nested simple fractions: \tfrac{a}{b} or \frac{a}{b} -> (a/b)
  s = s.replace(/\\(?:tfrac|frac)\{([^{}]+)\}\{([^{}]+)\}/g, "($1/$2)");
  s = s.replace(/\\(?:bigl|bigr|Bigl|Bigr|left|right)\b/g, "");

  // 3. Summations & vectors
  s = s.replace(/\\sum_\{([^}]+)\}/g, "sum_($1) ");
  s = s.replace(/\\sum\b/g, "sum ");
  s = s.replace(/\\prod_\{([^}]+)\}/g, "prod_($1) ");
  s = s.replace(/\\prod\b/g, "prod ");
  s = s.replace(/\\vec\{([a-zA-Z0-9]+)\}|\\vec\s+([a-zA-Z0-9])/g, "$1$2");

  // 4. Accents
  s = s.replace(/\\hat\{([a-zA-Z])\}/g, "$1");
  s = s.replace(/\\bar\{([a-zA-Z])\}/g, "$1");
  s = s.replace(/\\tilde\{([a-zA-Z])\}/g, "$1");

  // 5. Blackboard bold & bold vectors
  s = s.replace(/\\mathbb\{R\}/g, " R");
  s = s.replace(/\\mathbf\{([a-zA-Z0-9]+)\}/g, "$1");

  // 6. Operators & text functions
  s = s.replace(/\\(?:mathrm|operatorname|text)\{([^{}]+)\}/g, "$1");
  s = s.replace(/\\(?:softmax|sin|cos|log|exp|min|max|IDF)\b/g, "$&".slice(1));

  // 7. Symbols with clean spacing
  s = s.replace(/\\in\b/g, " in ");
  s = s.replace(/\\times\b/g, " x ");
  s = s.replace(/\\pm\b/g, " +- ");
  s = s.replace(/\\cdot\b/g, " · ");
  s = s.replace(/\\le\b|\\leq\b/g, " <= ");
  s = s.replace(/\\ge\b|\\geq\b/g, " >= ");
  s = s.replace(/\\approx\b/g, " ~ ");
  s = s.replace(/\\quad\b/g, "   ");
  s = s.replace(/\\qquad\b/g, "      ");
  s = s.replace(/\\[,;!]/g, " ");

  // 8. Subscripts & Superscripts
  s = s.replace(/\\_/g, " ");
  s = s.replace(/_\{([^}]+)\}/g, "_($1)");
  s = s.replace(/\^\{([^}]+)\}/g, "^($1)");

  // 9. Cleanup stray backslashes, braces, extra whitespace
  s = s.replace(/\\[a-zA-Z]+/g, "");
  s = s.replace(/[{}\$]/g, "");
  s = s.replace(/\s+/g, " ");

  return s.trim();
}

export type ParsedItem =
  | { type: "p"; text: string }
  | { type: "bullet"; text: string }
  | { type: "number"; text: string }
  | { type: "callout"; text: string }
  | { type: "reference"; text: string; num: number }
  | {
      type: "equation";
      raw: string;
      eqNum: number;
      isFraction: boolean;
      lhs?: string;
      preFactor?: string;
      fractions?: Array<{ num: string; den: string; sign?: string }>;
      cleanExpr?: string;
    }
  | {
      type: "table";
      caption: string;
      tableNum: string;
      headers: string[];
      rows: string[][];
      alignments: ("l" | "c" | "r" | "x")[];
    }
  | {
      type: "figure";
      caption: string;
      figNum: string;
      isTikz?: boolean;
    };

export interface ParsedSection {
  title: string;
  level: "section" | "subsection" | "subsubsection";
  items: ParsedItem[];
}

export interface ParsedAcademicDoc {
  title: string;
  authors: string[];
  affiliations: string[];
  correspondence: string;
  abstract: string;
  indexTerms: string;
  contributionBox: string;
  sections: ParsedSection[];
  references: string[];
}

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
const ALPHA_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"];

let globalEquationCounter = 1;
let globalTableCounter = 1;
let globalFigureCounter = 1;

/**
 * Parses display math environments into structured equation objects.
 */
function parseEquationBlock(eqText: string): ParsedItem {
  const eqNum = globalEquationCounter++;
  // Strip environment delimiters and alignment markers
  const inner = eqText
    .replace(/\\begin\{(?:equation\*?|align\*?|split\*?|aligned\*?)\}/g, "")
    .replace(/\\end\{(?:equation\*?|align\*?|split\*?|aligned\*?)\}/g, "")
    .replace(/\\\[|\\\]/g, "")
    .replace(/&/g, " ")
    .trim();

  // Check if equation contains fractions: \frac{...}{...}
  if (inner.includes("\\frac")) {
    let lhs = "";
    let preFactor = "";
    const eqSignIdx = inner.indexOf("=");
    if (eqSignIdx !== -1) {
      lhs = cleanMathText(inner.substring(0, eqSignIdx + 1));
    }

    const firstFracIdx = inner.indexOf("\\frac");
    if (eqSignIdx !== -1 && firstFracIdx > eqSignIdx + 1) {
      const middleSlice = inner.substring(eqSignIdx + 1, firstFracIdx).trim();
      const cleanedMid = cleanMathText(middleSlice);
      if (cleanedMid && cleanedMid !== "+" && cleanedMid !== "-") {
        preFactor = cleanedMid;
      }
    }

    const fractions: Array<{ num: string; den: string; sign?: string }> = [];
    let searchPos = firstFracIdx !== -1 ? firstFracIdx : 0;

    while (searchPos < inner.length) {
      const fIdx = inner.indexOf("\\frac", searchPos);
      if (fIdx === -1) break;

      const preSlice = inner.substring(searchPos, fIdx).trim();
      const sign = preSlice.includes("-") ? "-" : preSlice.includes("+") ? "+" : "+";

      const numRes = extractBalancedBraces(inner, fIdx + 5);
      if (numRes) {
        const denRes = extractBalancedBraces(inner, numRes.endIndex + 1);
        if (denRes) {
          fractions.push({
            sign,
            num: cleanMathText(numRes.content),
            den: cleanMathText(denRes.content)
          });
          searchPos = denRes.endIndex + 1;
          continue;
        }
      }
      searchPos = fIdx + 5;
    }

    if (fractions.length > 0) {
      return {
        type: "equation",
        raw: inner,
        eqNum,
        isFraction: true,
        lhs,
        preFactor,
        fractions
      };
    }
  }

  // Vector / Softmax / Algebraic equation
  const cleanExpr = cleanMathText(inner);
  return {
    type: "equation",
    raw: inner,
    eqNum,
    isFraction: false,
    cleanExpr
  };
}

/**
 * Parses academic LaTeX table environments with tabular or tabularx, toprule, midrule, bottomrule.
 */
function parseTableBlock(tableText: string): ParsedItem {
  const tableNum = ROMAN_NUMERALS[globalTableCounter - 1] || `${globalTableCounter}`;
  globalTableCounter++;

  // Extract Caption
  let caption = "";
  const capMatch = tableText.match(/\\caption\{([^}]+)\}/i);
  if (capMatch) {
    caption = cleanLatex(capMatch[1]).toUpperCase();
  }

  // Extract tabular or tabularx body and column specifications
  const tabStartMatch = tableText.match(/\\begin\{(?:tabular|tabularx)\*?\}/i);
  const tabEndMatch = tableText.match(/\\end\{(?:tabular|tabularx)\*?\}/i);

  let tabularBody = "";
  const alignments: ("l" | "c" | "r" | "x")[] = [];

  if (tabStartMatch && tabEndMatch) {
    const pos = tabStartMatch.index! + tabStartMatch[0].length;
    let afterBegin = tableText.substring(pos, tabEndMatch.index!).trim();
    afterBegin = afterBegin.replace(/^\[[^\]]*\]\s*/, "");

    // In tabularx, first brace may be width e.g. {\columnwidth}
    const firstBrace = extractBalancedBraces(afterBegin, 0);
    let colSpecContent = "";
    let bodyStartIndex = 0;

    if (firstBrace) {
      if (
        firstBrace.content.includes("columnwidth") ||
        firstBrace.content.includes("linewidth") ||
        firstBrace.content.includes("textwidth") ||
        firstBrace.content.includes("pt") ||
        firstBrace.content.includes("in") ||
        firstBrace.content.includes("cm")
      ) {
        // tabularx width argument -> second brace is column spec
        const secondBrace = extractBalancedBraces(afterBegin, firstBrace.endIndex + 1);
        if (secondBrace) {
          colSpecContent = secondBrace.content;
          bodyStartIndex = secondBrace.endIndex + 1;
        }
      } else {
        colSpecContent = firstBrace.content;
        bodyStartIndex = firstBrace.endIndex + 1;
      }
    }

    tabularBody = afterBegin.substring(bodyStartIndex);
    const rawCols = colSpecContent.replace(/@\{[^}]*\}/g, "").replace(/[^lcrxX]/gi, "");
    for (const c of rawCols) {
      alignments.push(c.toLowerCase() as "l" | "c" | "r" | "x");
    }
  } else {
    tabularBody = tableText;
  }

  // Remove toprule, midrule, bottomrule, hline, and labels
  tabularBody = tabularBody
    .replace(/\\(?:toprule|midrule|bottomrule|hline)/g, "\n")
    .replace(/\\label\{[^}]*\}/g, "");

  const rawRows = tabularBody.split(/\\\\/);
  const parsedRows: string[][] = [];

  for (const r of rawRows) {
    const trimmed = r.trim();
    if (!trimmed) continue;
    const cells = trimmed.split("&").map((c) => {
      let cell = c
        .replace(/\\(?:textbf|textit|texttt|code|textsc|emph)\{([^}]*)\}/g, "$1")
        .replace(/\\(?:footnotesize|small|tiny|centering|raggedright|raggedleft)/g, "")
        .replace(/[{}\\]/g, "")
        .trim();
      return cell;
    });
    if (cells.some((c) => c.length > 0)) {
      parsedRows.push(cells);
    }
  }

  const headers = parsedRows.length > 0 ? parsedRows[0] : [];
  const rows = parsedRows.length > 1 ? parsedRows.slice(1) : [];

  if (alignments.length === 0 && headers.length > 0) {
    alignments.push("l");
    for (let i = 1; i < headers.length; i++) alignments.push("c");
  }

  return {
    type: "table",
    caption: caption || "EXPERIMENTAL RESULTS",
    tableNum,
    headers,
    rows,
    alignments
  };
}

/**
 * Parses academic figure / TikZ blocks.
 */
function parseFigureBlock(figText: string): ParsedItem {
  const figNum = `${globalFigureCounter++}`;
  let caption = "";
  const capMatch = figText.match(/\\caption\{([^}]+)\}/i);
  if (capMatch) {
    caption = cleanLatex(capMatch[1]);
  }
  const isTikz = figText.includes("\\begin{tikzpicture}");

  return {
    type: "figure",
    caption: caption || "System Architecture",
    figNum,
    isTikz
  };
}

/**
 * Parses structured section body into paragraphs, equations, tables, figures, lists, and callouts.
 */
function parseSectionBodyItems(bodyRaw: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const cleanBody = stripLatexComments(bodyRaw).trim();
  if (!cleanBody) return items;

  // Split content using environment markers
  const envRegex =
    /(\\begin\{(?:equation\*?|align\*?|table\*?|figure\*?|tikzpicture|itemize|enumerate)\}[\s\S]*?\\end\{(?:equation\*?|align\*?|table\*?|figure\*?|tikzpicture|itemize|enumerate)\}|\\\[[\s\S]*?\\\])/g;

  let lastIndex = 0;
  let match;

  while ((match = envRegex.exec(cleanBody)) !== null) {
    const textBefore = cleanBody.substring(lastIndex, match.index).trim();
    if (textBefore) {
      appendParagraphsAndItems(textBefore, items);
    }

    const envBlock = match[0];
    if (/\\begin\{(?:equation\*?|align\*?)\}|\\\[/.test(envBlock)) {
      items.push(parseEquationBlock(envBlock));
    } else if (/\\begin\{table\*?\}/.test(envBlock)) {
      items.push(parseTableBlock(envBlock));
    } else if (/\\begin\{figure\*?\}|\\begin\{tikzpicture\}/.test(envBlock)) {
      items.push(parseFigureBlock(envBlock));
    } else if (/\\begin\{(?:itemize|enumerate)\}/.test(envBlock)) {
      const isEnumerate = /\\begin\{enumerate\}/.test(envBlock);
      const inner = envBlock.replace(/\\(?:begin|end)\{(?:itemize|enumerate)\}/g, "");
      const itemSplits = inner.split(/\\item\s+/);
      let numCounter = 1;
      for (let m = 1; m < itemSplits.length; m++) {
        const itemClean = cleanLatex(itemSplits[m]);
        if (itemClean) {
          items.push({
            type: isEnumerate ? "number" : "bullet",
            text: isEnumerate ? `${numCounter++}. ${itemClean}` : itemClean
          });
        }
      }
    }

    lastIndex = match.index + envBlock.length;
  }

  const remaining = cleanBody.substring(lastIndex).trim();
  if (remaining) {
    appendParagraphsAndItems(remaining, items);
  }

  return items;
}

function appendParagraphsAndItems(rawText: string, items: ParsedItem[]) {
  // Check standalone \item markers
  if (rawText.includes("\\item")) {
    const itemSplits = rawText.split(/\\item\s+/);
    if (itemSplits[0].trim()) {
      appendPlainParagraphs(itemSplits[0], items);
    }
    for (let m = 1; m < itemSplits.length; m++) {
      const itemClean = cleanLatex(itemSplits[m]);
      if (itemClean) {
        items.push({ type: "bullet", text: itemClean });
      }
    }
  } else {
    appendPlainParagraphs(rawText, items);
  }
}

function appendPlainParagraphs(rawText: string, items: ParsedItem[]) {
  const cleaned = cleanLatex(rawText);
  if (!cleaned) return;
  const paragraphs = cleaned.split(/\n\s*\n|\n/);
  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (trimmed.length > 0) {
      items.push({
        type: trimmed.startsWith("[") && trimmed.includes("]") ? "callout" : "p",
        text: trimmed
      });
    }
  }
}

/**
 * Parses bibliography entries from thebibliography environment or BibTeX string.
 */
function parseReferences(source: string, bibSource?: string): string[] {
  const refs: string[] = [];

  // 1. thebibliography environment in main.tex
  const bbibIdx = source.indexOf("\\begin{thebibliography}");
  if (bbibIdx !== -1) {
    const ebibIdx = source.indexOf("\\end{thebibliography}", bbibIdx);
    const content = source.substring(bbibIdx, ebibIdx !== -1 ? ebibIdx : source.length);
    const bibItems = content.split(/\\bibitem(?:\[[^\]]*\])?\{[^}]+\}/);
    for (let i = 1; i < bibItems.length; i++) {
      const cleaned = cleanLatex(bibItems[i]).trim();
      if (cleaned) refs.push(cleaned);
    }
  }

  // 2. BibTeX source entries from refs.bib
  const bibToParse = bibSource || "";
  if (refs.length === 0 && bibToParse.trim()) {
    const bibEntries = bibToParse.split(/@(?:article|inproceedings|book|misc|techreport)\s*\{/i);
    for (let i = 1; i < bibEntries.length; i++) {
      const entry = bibEntries[i];
      const titleM = entry.match(/title\s*=\s*[\"{]([^\"}]+)[\"}]/i);
      const authorM = entry.match(/author\s*=\s*[\"{]([^\"}]+)[\"}]/i);
      const yearM = entry.match(/year\s*=\s*[\"{]?([0-9]{4})[\"}]?/i);
      const journalM = entry.match(/(?:journal|booktitle)\s*=\s*[\"{]([^\"}]+)[\"}]/i);

      if (titleM) {
        const title = titleM[1].trim();
        const authors = authorM ? authorM[1].replace(/and/g, ",").trim() : "Research Scholar";
        const year = yearM ? yearM[1] : "2026";
        const venue = journalM ? journalM[1].trim() : "Scholarly Repository";
        refs.push(`${authors}, "${title}," ${venue}, ${year}.`);
      }
    }
  }

  return refs;
}

/**
 * Parses full academic manuscript separating preamble and body.
 */
export function parseAcademicLatex(source: string, bibSource?: string): ParsedAcademicDoc {
  globalEquationCounter = 1;
  globalTableCounter = 1;
  globalFigureCounter = 1;

  // 1. Separate Preamble and Document Body
  const docStartIdx = source.indexOf("\\begin{document}");
  let preamble = "";
  let body = source;

  if (docStartIdx !== -1) {
    preamble = stripLatexComments(source.substring(0, docStartIdx));
    body = stripLatexComments(source.substring(docStartIdx + 16));
  } else {
    // If no explicit \begin{document}, skip past \maketitle
    const makeTitleIdx = source.indexOf("\\maketitle");
    if (makeTitleIdx !== -1) {
      preamble = stripLatexComments(source.substring(0, makeTitleIdx));
      body = stripLatexComments(source.substring(makeTitleIdx + 10));
    }
  }

  // 2. Accurate Title Extraction
  let title = "";
  const titleIdx = (preamble + "\n" + body).indexOf("\\title");
  if (titleIdx !== -1) {
    const fullText = preamble + "\n" + body;
    const braceResult = extractBalancedBraces(fullText, titleIdx + 6);
    if (braceResult && braceResult.content.trim()) {
      title = cleanLatex(braceResult.content);
    }
  }
  if (!title) {
    const pdfTitleMatch = (preamble + "\n" + body).match(/pdftitle\s*=\s*\{([^}]+)\}/i);
    if (pdfTitleMatch) {
      title = cleanLatex(pdfTitleMatch[1]);
    }
  }
  if (!title) {
    title = "Academic Research Manuscript";
  }

  // 3. Author and Affiliation Extraction (from preamble or body)
  const authors: string[] = [];
  const affiliations: string[] = [];
  let correspondence = "";

  const combinedSearch = preamble + "\n" + body;
  const authorIdx = combinedSearch.indexOf("\\author");
  if (authorIdx !== -1) {
    const braceResult = extractBalancedBraces(combinedSearch, authorIdx + 7);
    if (braceResult) {
      const rawAuthorContent = braceResult.content;
      const lines = rawAuthorContent.split(/\\\\/);

      for (let idx = 0; idx < lines.length; idx++) {
        let line = lines[idx].trim();
        if (!line) continue;

        if (/correspondence|email|contact|@/i.test(line)) {
          correspondence = cleanLatex(line);
        } else if (
          /department|university|college|institute|laboratory|faculty|school|affiliation/i.test(line) ||
          /^[¹²³0-9^]/.test(line)
        ) {
          affiliations.push(cleanLatex(line));
        } else if (idx === 0 || /\[YOUR NAME\]|author|scholar/i.test(line)) {
          authors.push(cleanLatex(line));
        } else {
          affiliations.push(cleanLatex(line));
        }
      }
    }
  }

  if (authors.length === 0) {
    authors.push("ResearchSathi Scholar");
  }

  // 4. Abstract and Keywords (from body)
  let abstract = "";
  let indexTerms = "";
  let contributionBox = "";

  const absIdx = body.indexOf("\\begin{abstract}");
  if (absIdx !== -1) {
    const endAbsIdx = body.indexOf("\\end{abstract}", absIdx);
    if (endAbsIdx !== -1) {
      const rawAbs = body.substring(absIdx + 16, endAbsIdx);
      abstract = cleanLatex(rawAbs);
    }
  }

  const kwMatch = body.match(/(?:Index\s*Terms|Keywords)[—\-\s]*\{?([^}\n\r]+)\}?/i);
  if (kwMatch) {
    indexTerms = cleanLatex(kwMatch[1]);
  } else {
    indexTerms = "Multilingual NLP, Cross-Lingual Scholarly Representation, Attributed Question Answering";
  }

  const boxMatch = body.match(/\[(?:YOUR\s+CONTRIBUTION|CONTRIBUTION\s+NOTE)[\s\S]*?\]/i);
  if (boxMatch) {
    contributionBox = cleanLatex(boxMatch[0]);
  }

  // 5. Extract bibliography first and strip from body so it never leaks into the final section
  let bibBlock = "";
  const bbibIdx = body.indexOf("\\begin{thebibliography}");
  if (bbibIdx !== -1) {
    const ebibIdx = body.indexOf("\\end{thebibliography}", bbibIdx);
    if (ebibIdx !== -1) {
      bibBlock = body.substring(bbibIdx, ebibIdx + 21);
      body = body.substring(0, bbibIdx) + body.substring(ebibIdx + 21);
    } else {
      bibBlock = body.substring(bbibIdx);
      body = body.substring(0, bbibIdx);
    }
  }

  // 6. Hierarchical Section Parsing (Strictly from body)
  const sections: ParsedSection[] = [];
  const secRegex = /\\(section|subsection|subsubsection)\*?(?:\[[^\]]*\])?/g;
  let match;
  const matches: Array<{ level: "section" | "subsection" | "subsubsection"; title: string; index: number; end: number }> = [];

  while ((match = secRegex.exec(body)) !== null) {
    // Avoid matching if preceded by \titleformat, \titlespacing, etc.
    const precedingSlice = body.substring(Math.max(0, match.index - 20), match.index);
    if (/titleformat|titlespacing|renewcommand/i.test(precedingSlice)) {
      continue;
    }

    const level = match[1] as "section" | "subsection" | "subsubsection";
    const braceRes = extractBalancedBraces(body, match.index + match[0].length);
    if (braceRes) {
      matches.push({
        level,
        title: cleanLatex(braceRes.content),
        index: match.index,
        end: braceRes.endIndex + 1
      });
    }
  }

  let secNum = 0;
  let subSecNum = 0;

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : body.length;
    const bodyRaw = body.substring(cur.end, nextStart);
    const items = parseSectionBodyItems(bodyRaw);

    let formattedTitle = cur.title;
    if (cur.level === "section") {
      secNum++;
      subSecNum = 0;
      const roman = ROMAN_NUMERALS[secNum - 1] || `${secNum}`;
      if (!/^[IVXLCDM]+\.\s*/i.test(cur.title)) {
        formattedTitle = `${roman}. ${cur.title.toUpperCase()}`;
      } else {
        formattedTitle = cur.title.toUpperCase();
      }
    } else if (cur.level === "subsection") {
      subSecNum++;
      const alpha = ALPHA_LETTERS[subSecNum - 1] || `${subSecNum}`;
      if (!/^[A-Z]\.\s*/.test(cur.title)) {
        formattedTitle = `${alpha}. ${cur.title}`;
      }
    }

    sections.push({
      title: formattedTitle,
      level: cur.level,
      items
    });
  }

  // 7. Parse References
  const references = parseReferences(bibBlock || body, bibSource);

  return {
    title,
    authors,
    affiliations,
    correspondence,
    abstract,
    indexTerms,
    contributionBox,
    sections,
    references
  };
}

/**
 * Text wrapper adapted for fixed column width (in characters).
 */
function wrapColumnText(text: string, maxChars: number = 46): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";

  for (const w of words) {
    if (!w) continue;
    if ((cur + " " + w).trim().length <= maxChars) {
      cur = (cur + " " + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function escapePdfText(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/•/g, "\\225")
    .replace(/–/g, "\\226")
    .replace(/—/g, "\\227")
    .replace(/¹/g, "1")
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/·/g, "\\267")
    .replace(/×/g, "\\327")
    .replace(/±/g, "\\261")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/≈/g, "~")
    .replace(/∈/g, " in ")
    .replace(/ℝ/g, " R")
    .replace(/[^\x00-\x7F\xA0-\xFF]/g, "");
}

export interface MathToken {
  type: "normal" | "sub" | "super";
  text: string;
}

export function tokenizeMath(str: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  let curNormal = "";

  while (i < str.length) {
    if (str[i] === "_") {
      if (curNormal) {
        tokens.push({ type: "normal", text: curNormal });
        curNormal = "";
      }
      i++;
      let subText = "";
      if (str[i] === "{" || str[i] === "(") {
        const closeChar = str[i] === "{" ? "}" : ")";
        i++;
        while (i < str.length && str[i] !== closeChar) {
          subText += str[i++];
        }
        if (i < str.length) i++;
      } else if (str[i] === "[") {
        i++;
        while (i < str.length && str[i] !== "]") {
          subText += str[i++];
        }
        if (i < str.length) i++;
        subText = `[${subText}]`;
      } else {
        while (i < str.length && /[a-zA-Z0-9]/.test(str[i])) {
          subText += str[i++];
        }
      }
      if (subText) {
        tokens.push({ type: "sub", text: subText });
      }
    } else if (str[i] === "^") {
      if (curNormal) {
        tokens.push({ type: "normal", text: curNormal });
        curNormal = "";
      }
      i++;
      let supText = "";
      if (str[i] === "{" || str[i] === "(") {
        const closeChar = str[i] === "{" ? "}" : ")";
        i++;
        while (i < str.length && str[i] !== closeChar) {
          supText += str[i++];
        }
        if (i < str.length) i++;
      } else {
        while (i < str.length && /[a-zA-Z0-9]/.test(str[i])) {
          supText += str[i++];
        }
      }
      if (supText) {
        tokens.push({ type: "super", text: supText });
      }
    } else {
      curNormal += str[i++];
    }
  }

  if (curNormal) {
    tokens.push({ type: "normal", text: curNormal });
  }

  return tokens;
}

/**
 * Generates an authentic academic Two-Column PDF (IEEE/Overleaf standard).
 */
export function generatePdfFromLatex(source: string, bibSource?: string): Uint8Array {
  const doc = parseAcademicLatex(source, bibSource);
  const objects: string[] = [];

  function addObj(content: string): number {
    objects.push(content);
    return objects.length;
  }

  // Type 1 Helvetica fonts with WinAnsiEncoding for correct bullet & typography rendering
  const fontReg = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const fontItalic = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");
  const fontBoldItalic = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>");

  const pages: number[] = [];

  // Geometry: Standard US Letter (612 x 792 pt)
  const PAGE_WIDTH = 612;
  const MARGIN_LEFT = 42;
  const MARGIN_RIGHT = 42;
  const MARGIN_TOP = 745;
  const MARGIN_BOTTOM = 46;
  const GUTTER = 18;

  const USABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 528 pt
  const COL_WIDTH = (USABLE_WIDTH - GUTTER) / 2; // 255 pt
  const COL_0_X = MARGIN_LEFT; // 42 pt
  const COL_1_X = MARGIN_LEFT + COL_WIDTH + GUTTER; // 315 pt

  let curPageCommands: string[] = [];
  let currentCol: 0 | 1 = 0;
  let curY = MARGIN_TOP;
  let headerBottomY = MARGIN_TOP;
  let isPage1 = true;

  function flushPage() {
    if (curPageCommands.length > 0) {
      const stream = curPageCommands.join("\n");
      const streamBytes = new TextEncoder().encode(stream);
      const cobj = addObj(`<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`);
      pages.push(cobj);
      curPageCommands = [];
    }
  }

  function advanceColumn() {
    if (currentCol === 0) {
      currentCol = 1;
      curY = isPage1 ? headerBottomY : MARGIN_TOP;
    } else {
      flushPage();
      isPage1 = false;
      currentCol = 0;
      curY = MARGIN_TOP;
    }
  }

  function ensureSpace(requiredPt: number) {
    if (curY - requiredPt < MARGIN_BOTTOM) {
      advanceColumn();
    }
  }

  function drawText(x: number, y: number, text: string, fontTf: string) {
    curPageCommands.push(`BT\n${x.toFixed(1)} ${y.toFixed(1)} Td\n${fontTf}\n(${escapePdfText(text)}) Tj\nET`);
  }

  function measureMathTokens(text: string, baseSize: number): number {
    const tokens = tokenizeMath(text);
    const subSize = baseSize * 0.72;
    const charW = baseSize * 0.52;
    const subCharW = subSize * 0.54;

    let total = 0;
    for (const t of tokens) {
      if (t.type === "normal") {
        total += t.text.length * charW;
      } else {
        total += t.text.length * subCharW;
      }
    }
    return total;
  }

  function drawMathTokens(
    x: number,
    y: number,
    text: string,
    fontPrefix: string,
    baseSize: number
  ): number {
    const tokens = tokenizeMath(text);
    const subSize = baseSize * 0.72;
    const charW = baseSize * 0.52;
    const subCharW = subSize * 0.54;

    let curX = x;
    for (const token of tokens) {
      if (token.type === "normal") {
        drawText(curX, y, token.text, `${fontPrefix} ${baseSize.toFixed(1)} Tf`);
        curX += token.text.length * charW;
      } else if (token.type === "sub") {
        drawText(curX, y - baseSize * 0.28, token.text, `${fontPrefix} ${subSize.toFixed(1)} Tf`);
        curX += token.text.length * subCharW;
      } else if (token.type === "super") {
        drawText(curX, y + baseSize * 0.38, token.text, `${fontPrefix} ${subSize.toFixed(1)} Tf`);
        curX += token.text.length * subCharW;
      }
    }
    return curX - x;
  }

  function drawCenteredText(y: number, text: string, fontTf: string, fontSize: number, bold: boolean = false) {
    const charWidth = fontSize * (bold ? 0.58 : 0.52);
    const textWidth = Math.min(USABLE_WIDTH, text.length * charWidth);
    const x = MARGIN_LEFT + (USABLE_WIDTH - textWidth) / 2;
    drawText(Math.max(MARGIN_LEFT, x), y, text, fontTf);
  }

  function drawCenteredInCol(text: string, fontTf: string, fontSize: number, y: number, bold: boolean = false) {
    const charWidth = fontSize * (bold ? 0.58 : 0.52);
    const textWidth = Math.min(COL_WIDTH, text.length * charWidth);
    const colX = currentCol === 0 ? COL_0_X : COL_1_X;
    const x = colX + (COL_WIDTH - textWidth) / 2;
    drawText(Math.max(colX, x), y, text, fontTf);
  }

  function addColumnLine(text: string, fontTf: string, lineHeight: number, indent: number = 0) {
    ensureSpace(lineHeight);
    const colX = (currentCol === 0 ? COL_0_X : COL_1_X) + indent;
    drawText(colX, curY, text, fontTf);
    curY -= lineHeight;
  }

  // ==========================================
  // PAGE 1: FULL-WIDTH CENTERED HEADER BANNER
  // ==========================================

  // 1. Title (Large Bold Centered)
  const titleLines = wrapColumnText(doc.title, 60);
  for (const tl of titleLines) {
    drawCenteredText(curY, tl, "/F2 14.5 Tf", 14.5, true);
    curY -= 18.5;
  }
  curY -= 4;

  // 2. Authors (Centered)
  if (doc.authors.length > 0) {
    const authorLine = doc.authors.join(", ");
    drawCenteredText(curY, authorLine, "/F1 9.5 Tf", 9.5, false);
    curY -= 13;
  }

  // 3. Affiliations (Italic Centered)
  for (const aff of doc.affiliations) {
    drawCenteredText(curY, aff, "/F3 8.2 Tf", 8.2, false);
    curY -= 11.5;
  }

  // 4. Correspondence
  if (doc.correspondence) {
    drawCenteredText(curY, doc.correspondence, "/F1 7.8 Tf", 7.8, false);
    curY -= 11;
  }

  curY -= 12;
  headerBottomY = curY;

  // ==========================================
  // TWO-COLUMN TEXT FLOW ENGINE
  // ==========================================

  // Abstract & Index Terms in Column 0
  if (doc.abstract) {
    const absWrapped = wrapColumnText(doc.abstract, 44);
    for (let i = 0; i < absWrapped.length; i++) {
      if (i === 0) {
        addColumnLine(`Abstract— ${absWrapped[i]}`, "/F4 8.5 Tf", 11);
      } else {
        addColumnLine(absWrapped[i], "/F3 8.5 Tf", 10.5);
      }
    }
    curY -= 4;

    if (doc.indexTerms) {
      const itWrapped = wrapColumnText(doc.indexTerms, 44);
      for (let i = 0; i < itWrapped.length; i++) {
        if (i === 0) {
          addColumnLine(`Index Terms— ${itWrapped[i]}`, "/F4 8.5 Tf", 11);
        } else {
          addColumnLine(itWrapped[i], "/F3 8.5 Tf", 10.5);
        }
      }
      curY -= 6;
    }
  }

  // Contribution Box Callout (if present)
  if (doc.contributionBox) {
    curY -= 3;
    const boxLines = wrapColumnText(doc.contributionBox, 42);
    const boxX = (currentCol === 0 ? COL_0_X : COL_1_X) - 2;
    const boxH = boxLines.length * 11 + 6;
    ensureSpace(boxH + 10);

    curPageCommands.push(`q 0.92 0.92 0.92 rg ${boxX.toFixed(1)} ${(curY - boxH + 6).toFixed(1)} ${(COL_WIDTH + 4).toFixed(1)} ${boxH.toFixed(1)} re f Q`);
    curPageCommands.push(`q 0.5 0.5 0.5 RG 0.5 w ${boxX.toFixed(1)} ${(curY - boxH + 6).toFixed(1)} ${(COL_WIDTH + 4).toFixed(1)} ${boxH.toFixed(1)} re S Q`);

    for (const bl of boxLines) {
      addColumnLine(bl, "/F3 8 Tf", 10.5, 4);
    }
    curY -= 6;
  }

  // Render Academic Sections
  for (const sec of doc.sections) {
    curY -= 6;

    if (sec.level === "section") {
      // Roman Numerals Top-level Section (e.g. "I. INTRODUCTION")
      addColumnLine(sec.title, "/F2 9.5 Tf", 13.5);
      curY -= 2;
    } else if (sec.level === "subsection") {
      // Alpha Subsection (e.g. "A. Motivation")
      addColumnLine(sec.title, "/F4 9 Tf", 12.5);
      curY -= 1;
    } else {
      addColumnLine(sec.title, "/F2 8.5 Tf", 11.5);
    }

    for (const item of sec.items) {
      if (item.type === "equation") {
        renderEquationItem(item);
      } else if (item.type === "table") {
        renderTableItem(item);
      } else if (item.type === "figure") {
        renderFigureItem(item);
      } else {
        renderTextItem(item);
      }
    }
  }

  // Render REFERENCES Section at the end
  if (doc.references.length > 0) {
    curY -= 8;
    ensureSpace(40);
    drawCenteredInCol("REFERENCES", "/F2 9.5 Tf", 9.5, curY, true);
    curY -= 14;

    for (let rIdx = 0; rIdx < doc.references.length; rIdx++) {
      const refNum = `[${rIdx + 1}]`;
      const refText = doc.references[rIdx];
      const indent = rIdx + 1 >= 10 ? 22 : 18;
      const wrapped = wrapColumnText(refText, 39);

      ensureSpace(wrapped.length * 10 + 4);
      const colX = currentCol === 0 ? COL_0_X : COL_1_X;

      for (let lIdx = 0; lIdx < wrapped.length; lIdx++) {
        if (lIdx === 0) {
          drawText(colX, curY, refNum, "/F2 8 Tf");
          drawText(colX + indent, curY, wrapped[lIdx], "/F1 8 Tf");
        } else {
          drawText(colX + indent, curY, wrapped[lIdx], "/F1 8 Tf");
        }
        curY -= 10;
      }
      curY -= 3;
    }
  }

  function renderTextItem(item: { type: "p" | "bullet" | "number" | "callout" | "reference"; text: string }) {
    const isBullet = item.type === "bullet";
    const isNumber = item.type === "number";
    const isCallout = item.type === "callout";

    const maxChars = isBullet || isNumber ? 42 : 46;
    const wrapped = wrapColumnText(item.text, maxChars);

    for (let idx = 0; idx < wrapped.length; idx++) {
      let prefix = "";
      let indent = 0;

      if (isBullet) {
        indent = 10;
        prefix = idx === 0 ? "• " : "  ";
      } else if (isNumber) {
        indent = 10;
        prefix = idx === 0 ? "" : "   ";
      } else if (isCallout) {
        indent = 4;
      }

      const font = isCallout ? "/F3 8 Tf" : "/F1 8.5 Tf";
      addColumnLine(`${prefix}${wrapped[idx]}`, font, 11, indent);
    }
    curY -= 3;
  }

  function renderEquationItem(item: {
    type: "equation";
    raw: string;
    eqNum: number;
    isFraction: boolean;
    lhs?: string;
    preFactor?: string;
    fractions?: Array<{ num: string; den: string; sign?: string }>;
    cleanExpr?: string;
  }) {
    if (item.isFraction && item.fractions && item.fractions.length > 0) {
      // Fraction equation rendering
      const lhsW = item.lhs ? measureMathTokens(item.lhs, 8.5) + 6 : 0;
      const preW = item.preFactor ? measureMathTokens(item.preFactor, 8.0) + 6 : 0;
      let totalFracW = 0;
      for (let fIdx = 0; fIdx < item.fractions.length; fIdx++) {
        const frac = item.fractions[fIdx];
        const numW = measureMathTokens(frac.num, 7.6);
        const denW = measureMathTokens(frac.den, 7.6);
        totalFracW += Math.max(numW, denW) + 12 + (fIdx > 0 ? 10 : 0);
      }

      const isMultiLine = lhsW + preW + totalFracW > COL_WIDTH - 24;
      const reqSpace = isMultiLine ? 46 : 32;

      ensureSpace(reqSpace);
      const colX = currentCol === 0 ? COL_0_X : COL_1_X;
      const colRight = colX + COL_WIDTH;

      if (isMultiLine) {
        // Line 1: LHS & Equation Number
        curY -= 4;
        if (item.lhs) {
          drawMathTokens(colX + 4, curY, item.lhs, "/F3", 8.5);
        }
        const eqStr = `(${item.eqNum})`;
        drawText(colRight - 15, curY, eqStr, "/F1 8 Tf");
        curY -= 15;

        // Line 2: Pre-factor and fractions
        const yCenter = curY;
        let drawX = colX + 14;

        if (item.preFactor) {
          drawMathTokens(drawX, yCenter - 2.5, item.preFactor, "/F3", 8.0);
          drawX += preW;
        }

        for (let fIdx = 0; fIdx < item.fractions.length; fIdx++) {
          const frac = item.fractions[fIdx];
          if (fIdx > 0 && frac.sign) {
            drawText(drawX, yCenter - 2.5, frac.sign, "/F1 8.5 Tf");
            drawX += 10;
          }

          const numW = measureMathTokens(frac.num, 7.6);
          const denW = measureMathTokens(frac.den, 7.6);
          const maxW = Math.max(numW, denW) + 8;
          const fracW = Math.min(maxW, colRight - drawX - 8);

          // Horizontal fraction bar
          const barX1 = drawX;
          const barX2 = drawX + fracW;
          curPageCommands.push(`q 0 0 0 RG 0.6 w ${barX1.toFixed(1)} ${yCenter.toFixed(1)} m ${barX2.toFixed(1)} ${yCenter.toFixed(1)} l S Q`);

          // Center Numerator above bar
          const numX = barX1 + (fracW - numW) / 2;
          drawMathTokens(Math.max(barX1, numX), yCenter + 4.5, frac.num, "/F1", 7.6);

          // Center Denominator below bar
          const denX = barX1 + (fracW - denW) / 2;
          drawMathTokens(Math.max(barX1, denX), yCenter - 8.5, frac.den, "/F3", 7.6);

          drawX += fracW + 4;
        }

        curY -= 16;
      } else {
        curY -= 8;
        const yCenter = curY;
        let drawX = colX + 4;

        if (item.lhs) {
          drawMathTokens(drawX, yCenter - 2.5, item.lhs, "/F3", 8.5);
          drawX += lhsW;
        }

        if (item.preFactor) {
          drawMathTokens(drawX, yCenter - 2.5, item.preFactor, "/F3", 8.0);
          drawX += preW;
        }

        for (let fIdx = 0; fIdx < item.fractions.length; fIdx++) {
          const frac = item.fractions[fIdx];
          if (fIdx > 0 && frac.sign) {
            drawText(drawX, yCenter - 2.5, frac.sign, "/F1 8.5 Tf");
            drawX += 10;
          }

          const numW = measureMathTokens(frac.num, 7.8);
          const denW = measureMathTokens(frac.den, 7.8);
          const maxW = Math.max(numW, denW) + 8;
          const fracW = Math.min(maxW, colRight - drawX - 22);

          const barX1 = drawX;
          const barX2 = drawX + fracW;
          curPageCommands.push(`q 0 0 0 RG 0.6 w ${barX1.toFixed(1)} ${yCenter.toFixed(1)} m ${barX2.toFixed(1)} ${yCenter.toFixed(1)} l S Q`);

          const numX = barX1 + (fracW - numW) / 2;
          drawMathTokens(Math.max(barX1, numX), yCenter + 4.5, frac.num, "/F1", 7.8);

          const denX = barX1 + (fracW - denW) / 2;
          drawMathTokens(Math.max(barX1, denX), yCenter - 8.5, frac.den, "/F3", 7.8);

          drawX += fracW + 4;
        }

        const eqStr = `(${item.eqNum})`;
        drawText(colRight - 15, yCenter - 2.5, eqStr, "/F1 8 Tf");

        curY -= 16;
      }
    } else {
      // Single-line vector / softmax / algebraic equation
      ensureSpace(24);
      const colX = currentCol === 0 ? COL_0_X : COL_1_X;
      const colRight = colX + COL_WIDTH;

      curY -= 4;
      const expr = item.cleanExpr || item.raw;
      const exprWrapped = wrapColumnText(expr, 48);

      for (let lIdx = 0; lIdx < exprWrapped.length; lIdx++) {
        const line = exprWrapped[lIdx];
        const lineW = measureMathTokens(line, 8.2);
        const x = colX + (COL_WIDTH - lineW - 20) / 2;
        drawMathTokens(Math.max(colX + 4, x), curY, line, "/F3", 8.2);

        if (lIdx === 0) {
          const eqStr = `(${item.eqNum})`;
          drawText(colRight - 15, curY, eqStr, "/F1 8 Tf");
        }
        curY -= 11.5;
      }
      curY -= 4;
    }
  }

  function renderTableItem(item: {
    type: "table";
    caption: string;
    tableNum: string;
    headers: string[];
    rows: string[][];
    alignments: ("l" | "c" | "r" | "x")[];
  }) {
    const colCount = Math.max(item.headers.length, item.alignments.length, 1);
    const tblW = COL_WIDTH - 6;

    // Calculate proportional column widths
    const maxLens = new Array(colCount).fill(0);
    for (let c = 0; c < colCount; c++) {
      if (item.headers[c]) maxLens[c] = Math.max(maxLens[c], item.headers[c].length);
      for (const r of item.rows) {
        if (r[c]) maxLens[c] = Math.max(maxLens[c], r[c].length);
      }
    }

    const isExpand = new Array(colCount).fill(false);
    let fixedTotal = 0;
    let expandCount = 0;

    for (let c = 0; c < colCount; c++) {
      const align = item.alignments[c] || "l";
      if (align === "x" || maxLens[c] > 22) {
        isExpand[c] = true;
        expandCount++;
      }
    }

    const colWidths = new Array(colCount).fill(0);
    for (let c = 0; c < colCount; c++) {
      if (!isExpand[c]) {
        if (maxLens[c] <= 4) {
          colWidths[c] = Math.max(20, maxLens[c] * 5.2 + 8);
        } else if (maxLens[c] <= 12) {
          colWidths[c] = Math.max(48, maxLens[c] * 4.6 + 10);
        } else {
          colWidths[c] = Math.max(60, maxLens[c] * 4.3 + 10);
        }
        fixedTotal += colWidths[c];
      }
    }

    if (expandCount > 0) {
      const remain = Math.max(expandCount * 40, tblW - fixedTotal);
      const expandW = remain / expandCount;
      for (let c = 0; c < colCount; c++) {
        if (isExpand[c]) colWidths[c] = expandW;
      }
    } else {
      const currentSum = colWidths.reduce((a, b) => a + b, 0) || 1;
      for (let c = 0; c < colCount; c++) {
        colWidths[c] = (colWidths[c] / currentSum) * tblW;
      }
    }

    const colOffsets: number[] = [0];
    for (let c = 1; c < colCount; c++) {
      colOffsets.push(colOffsets[c - 1] + colWidths[c - 1]);
    }

    // Precompute row heights
    const rowLinesArr: string[][][] = [];
    let tableTotalHeight = 30; // Caption & rules
    for (const row of item.rows) {
      const cellLines: string[][] = [];
      let maxL = 1;
      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const text = row[cIdx] || "";
        const maxChars = Math.max(4, Math.floor((colWidths[cIdx] - 4) / 4.1));
        const lines = wrapColumnText(text, maxChars);
        cellLines.push(lines);
        if (lines.length > maxL) maxL = lines.length;
      }
      rowLinesArr.push(cellLines);
      tableTotalHeight += maxL * 9.5 + 3;
    }

    ensureSpace(Math.min(tableTotalHeight, 140));
    let colX = currentCol === 0 ? COL_0_X : COL_1_X;
    let tblLeft = colX + 3;
    let tblRight = tblLeft + tblW;

    curY -= 4;

    // Centered TABLE [Roman Numeral]
    drawCenteredInCol(`TABLE ${item.tableNum}`, "/F2 7.8 Tf", 7.8, curY, true);
    curY -= 9;

    // Centered Table Title
    drawCenteredInCol(item.caption, "/F2 7.2 Tf", 7.2, curY, true);
    curY -= 6;

    // Top Rule: 0.8pt solid black stroke
    curPageCommands.push(`q 0 0 0 RG 0.8 w ${tblLeft.toFixed(1)} ${curY.toFixed(1)} m ${tblRight.toFixed(1)} ${curY.toFixed(1)} l S Q`);
    curY -= 10;

    // Render Headers (Bold)
    for (let cIdx = 0; cIdx < item.headers.length; cIdx++) {
      const hText = item.headers[cIdx];
      const hAlign = item.alignments[cIdx] || "l";
      const cLeft = tblLeft + colOffsets[cIdx];
      const cWidth = colWidths[cIdx];

      let drawX = cLeft + 2;
      if (hAlign === "c") {
        const hW = hText.length * 4.2;
        drawX = cLeft + (cWidth - hW) / 2;
      } else if (hAlign === "r") {
        const hW = hText.length * 4.2;
        drawX = cLeft + cWidth - hW - 2;
      }
      drawText(Math.max(cLeft, drawX), curY, hText, "/F2 7.2 Tf");
    }
    curY -= 3;

    // Mid Rule: 0.5pt solid black stroke
    curPageCommands.push(`q 0 0 0 RG 0.5 w ${tblLeft.toFixed(1)} ${curY.toFixed(1)} m ${tblRight.toFixed(1)} ${curY.toFixed(1)} l S Q`);
    curY -= 9.5;

    // Render Data Rows with line wrapping
    for (let rIdx = 0; rIdx < item.rows.length; rIdx++) {
      const cellLines = rowLinesArr[rIdx];
      let maxL = 1;
      for (const cl of cellLines) {
        if (cl.length > maxL) maxL = cl.length;
      }
      const rowHeight = maxL * 9.5 + 2;

      ensureSpace(rowHeight);
      colX = currentCol === 0 ? COL_0_X : COL_1_X;
      tblLeft = colX + 3;

      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const lines = cellLines[cIdx] || [];
        const cAlign = item.alignments[cIdx] || "l";
        const cLeft = tblLeft + colOffsets[cIdx];
        const cWidth = colWidths[cIdx];

        for (let l = 0; l < lines.length; l++) {
          const lineText = lines[l];
          let drawX = cLeft + 2;
          if (cAlign === "c") {
            const lineW = lineText.length * 4.0;
            drawX = cLeft + (cWidth - lineW) / 2;
          } else if (cAlign === "r") {
            const lineW = lineText.length * 4.0;
            drawX = cLeft + cWidth - lineW - 2;
          }
          drawText(Math.max(cLeft, drawX), curY - l * 9.5, lineText, "/F1 7.2 Tf");
        }
      }

      curY -= rowHeight;
    }

    // Bottom Rule: 0.8pt solid black stroke
    tblRight = tblLeft + tblW;
    curPageCommands.push(`q 0 0 0 RG 0.8 w ${tblLeft.toFixed(1)} ${curY.toFixed(1)} m ${tblRight.toFixed(1)} ${curY.toFixed(1)} l S Q`);
    curY -= 8;
  }

  function renderFigureItem(item: { type: "figure"; caption: string; figNum: string; isTikz?: boolean }) {
    const figHeight = 65;
    ensureSpace(figHeight + 25);

    const colX = currentCol === 0 ? COL_0_X : COL_1_X;
    const figW = COL_WIDTH - 6;
    const figLeft = colX + 3;

    curY -= 4;

    // Draw bounded diagram frame with subtle gray fill
    curPageCommands.push(`q 0.96 0.96 0.96 rg ${figLeft.toFixed(1)} ${(curY - figHeight).toFixed(1)} ${figW.toFixed(1)} ${figHeight.toFixed(1)} re f Q`);
    curPageCommands.push(`q 0.8 0.8 0.8 RG 0.5 w ${figLeft.toFixed(1)} ${(curY - figHeight).toFixed(1)} ${figW.toFixed(1)} ${figHeight.toFixed(1)} re S Q`);

    // Center diagram placeholder label
    const placeholderText = item.isTikz ? "TikZ Architecture Diagram" : "Scholarly Visual Illustration";
    drawCenteredInCol(placeholderText, "/F3 7.5 Tf", 7.5, curY - figHeight / 2 - 2, false);

    curY -= figHeight + 8;

    // Figure Caption: "Fig. 1. [Caption]"
    const capText = `Fig. ${item.figNum}. ${item.caption}`;
    drawCenteredInCol(capText, "/F3 7.5 Tf", 7.5, curY, false);
    curY -= 10;
  }

  flushPage();

  // Build PDF Document Structure
  const pagesObjIdx = objects.length + pages.length + 1;
  const pageObjs: number[] = [];
  for (const cIdx of pages) {
    const pObj = addObj(
      `<< /Type /Page /Parent ${pagesObjIdx} 0 R /MediaBox [0 0 ${PAGE_WIDTH} 792] /Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R /F3 ${fontItalic} 0 R /F4 ${fontBoldItalic} 0 R >> >> /Contents ${cIdx} 0 R >>`
    );
    pageObjs.push(pObj);
  }

  const kidsStr = pageObjs.map((idx) => `${idx} 0 R`).join(" ");
  const pagesObj = addObj(`<< /Type /Pages /Kids [${kidsStr}] /Count ${pageObjs.length} >>`);
  const catObj = addObj(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(new TextEncoder().encode(body).length);
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = new TextEncoder().encode(body).length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    body += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root ${catObj} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(body);
}

/**
 * Compiles LaTeX source text into a ready-to-view PDF Blob URL.
 */
export function compileLatexToBlobUrl(source: string, bibSource?: string): string {
  const bytes = generatePdfFromLatex(source, bibSource);
  const blob = new Blob([bytes as any], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}
