/**
 * In-browser, zero-dependency, pure-TypeScript LaTeX to PDF generator.
 * Produces valid %PDF-1.4 binary data representing the exact LaTeX source text.
 */

export function stripLatexComments(raw: string): string {
  if (!raw) return "";
  // 1. Protect escaped percent signs \%
  const protectedText = raw.replace(/\\%/g, "___ESCAPED_PERCENT___");
  // 2. Remove all unescaped % comments to end of line
  const noComments = protectedText.replace(/%[^\r\n]*/g, "");
  // 3. Restore escaped percent signs
  return noComments.replace(/___ESCAPED_PERCENT___/g, "\\%");
}

export function cleanLatex(str: string): string {
  if (!str) return "";

  let s = str;

  // 1. Strip comments if any exist in snippet
  s = stripLatexComments(s);

  // 2. Protect escaped LaTeX special characters
  s = s
    .replace(/\\%/g, "___PCT___")
    .replace(/\\&/g, "___AMP___")
    .replace(/\\_/g, "___UND___")
    .replace(/\\\$/g, "___DOL___")
    .replace(/\\#/g, "___HSH___")
    .replace(/\\\{/g, "___LBR___")
    .replace(/\\\}/g, "___RBR___");

  // 3. Unwrap links: \href{url}{text} -> text, \url{url} -> url
  s = s.replace(/\\href\{[^}]*\}\{([^}]+)\}/g, "$1");
  s = s.replace(/\\url\{([^}]+)\}/g, "$1");

  // 4. Repeatedly unwrap formatting and styling macros (up to 5 passes for nested tags)
  const styleMacroRegex =
    /\\(?:textbf|textit|emph|underline|texttt|textsc|textrm|textsf|text|mathrm|mathbf|mathit|Huge|huge|LARGE|Large|large|small|footnotesize|tiny|normalsize)\{([^{}]*)\}/g;
  for (let i = 0; i < 5; i++) {
    if (!styleMacroRegex.test(s)) break;
    s = s.replace(styleMacroRegex, "$1");
  }

  // 5. Replace spacing and layout macros
  s = s.replace(/\\hfill/g, "  --  ");
  s = s.replace(/\\\\/g, "\n");
  s = s.replace(/\\(?:vspace|hspace)\*?\{[^}]*\}/g, " ");
  s = s.replace(
    /\\(?:noindent|centering|raggedright|raggedleft|newpage|clearpage|smallskip|medskip|bigskip)/g,
    " "
  );

  // 6. Remove environment delimiters
  s = s.replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, " ");

  // 7. Remove any remaining commands with optional arguments and braces: e.g. \rule{...}{...}, \color{...}
  s = s.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, " ");

  // 8. Remove any remaining bare commands
  s = s.replace(/\\[a-zA-Z]+\*?/g, " ");

  // 9. Standardize dashes, quotes, and math symbols
  s = s.replace(/\$([^\$]+)\$/g, "$1");
  s = s
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/``|''/g, '"')
    .replace(/`|'/g, "'");

  // 10. Restore escaped characters
  s = s
    .replace(/___PCT___/g, "%")
    .replace(/___AMP___/g, "&")
    .replace(/___UND___/g, "_")
    .replace(/___DOL___/g, "$")
    .replace(/___HSH___/g, "#")
    .replace(/___LBR___/g, "{")
    .replace(/___RBR___/g, "}");

  // 11. Clean up stray braces, backslashes, extra whitespace
  s = s.replace(/[{}\\]/g, "");
  s = s.replace(/[ \t]+/g, " ");

  return s.trim();
}

function parseSectionBody(bodyRaw: string): string[] {
  const lines: string[] = [];
  const cleanBody = stripLatexComments(bodyRaw).trim();
  if (!cleanBody) return lines;

  // Check if this body contains itemize or enumerate environments
  if (/\\begin\{(?:itemize|enumerate)\}/.test(cleanBody)) {
    const parts = cleanBody.split(/\\begin\{(?:itemize|enumerate)\}/);

    // parts[0] is pre-itemize content
    if (parts[0]) {
      const preLines = cleanLatex(parts[0]).split("\n");
      for (const pl of preLines) {
        const trimmed = pl.trim();
        if (trimmed) lines.push(trimmed);
      }
    }

    for (let k = 1; k < parts.length; k++) {
      const subParts = parts[k].split(/\\end\{(?:itemize|enumerate)\}/);
      const itemContent = subParts[0] || "";
      const postContent = subParts[1] || "";

      // Process items inside itemContent
      const rawItems = itemContent.split(/\\item\s+/);
      for (let m = 1; m < rawItems.length; m++) {
        const itemClean = cleanLatex(rawItems[m]);
        if (itemClean) {
          lines.push(`• ${itemClean}`);
        }
      }

      // Process any post-itemize content (e.g. next project or job title)
      if (postContent.trim()) {
        const postLines = cleanLatex(postContent).split("\n");
        for (const pl of postLines) {
          const trimmed = pl.trim();
          if (trimmed) lines.push(trimmed);
        }
      }
    }
  } else {
    // If no \begin{itemize}, check if there are standalone \item statements
    const itemSplit = cleanBody.split(/\\item\s+/);
    if (itemSplit.length > 1) {
      if (itemSplit[0].trim()) {
        const preLines = cleanLatex(itemSplit[0]).split("\n");
        for (const pl of preLines) {
          const trimmed = pl.trim();
          if (trimmed) lines.push(trimmed);
        }
      }
      for (let m = 1; m < itemSplit.length; m++) {
        const itemClean = cleanLatex(itemSplit[m]);
        if (itemClean) {
          lines.push(`• ${itemClean}`);
        }
      }
    } else {
      // Standard paragraphs or lines separated by \\ or \n
      const cleaned = cleanLatex(cleanBody);
      const rawSplit = cleaned.split("\n");
      for (const line of rawSplit) {
        const trimmed = line.trim();
        if (trimmed.length > 0) {
          lines.push(trimmed);
        }
      }
    }
  }

  return lines;
}

export interface ParsedLatexDoc {
  title: string;
  author: string;
  abstract: string;
  sections: Array<{ title: string; lines: string[] }>;
}

export function parseLatexStructure(source: string): ParsedLatexDoc {
  const cleanSource = stripLatexComments(source);

  // 1. Title Discovery
  let title = "Document";
  const titleMatch = cleanSource.match(/\\title(?:\[[^\]]*\])?\{([^}]+)\}/);
  if (titleMatch) {
    title = cleanLatex(titleMatch[1]);
  } else {
    // Check for resume style titles e.g. \Huge \textbf{Name} or \Huge{Name}
    const nameMatch = cleanSource.match(
      /\\(?:Huge|huge|LARGE|Large)\s*(?:\{|\s+)(?:\\textbf\{)?([^}\\\n\r]+)(?:\})?/i
    );
    if (nameMatch && nameMatch[1].trim().length < 60) {
      title = cleanLatex(nameMatch[1]);
    } else {
      const boldFirst = cleanSource.match(/\\textbf\{([^}]+)\}/);
      if (boldFirst && boldFirst[1].length < 60) {
        title = cleanLatex(boldFirst[1]);
      }
    }
  }

  // 2. Author / Affiliation
  let author = "";
  const authorMatch = cleanSource.match(/\\author(?:\[[^\]]*\])?\{([^}]+)\}/);
  if (authorMatch) {
    author = cleanLatex(authorMatch[1]);
  }

  // 3. Abstract
  let abstract = "";
  const abstractMatch = cleanSource.match(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/);
  if (abstractMatch) {
    abstract = cleanLatex(abstractMatch[1]);
  }

  // 4. Section parsing
  const sections: Array<{ title: string; lines: string[] }> = [];
  const secRegex = /\\(?:chapter|section|subsection|subsubsection)\*?\{([^}]+)\}/g;
  let match;
  const matches: Array<{ title: string; index: number; end: number }> = [];

  while ((match = secRegex.exec(cleanSource)) !== null) {
    matches.push({
      title: cleanLatex(match[1]),
      index: match.index,
      end: match.index + match[0].length
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : cleanSource.length;
    const bodyRaw = cleanSource.substring(cur.end, nextStart);
    const lines = parseSectionBody(bodyRaw);
    sections.push({ title: cur.title, lines });
  }

  if (sections.length === 0) {
    const rawLines = cleanSource
      .split("\n")
      .map((l) => cleanLatex(l))
      .filter((l) => l.length > 2);
    sections.push({ title: "Document Content", lines: rawLines.slice(0, 50) });
  }

  return { title, author, abstract, sections };
}

function wrapText(text: string, maxChars: number = 82): string[] {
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
    .replace(/[^\x00-\x7F\xA0-\xFF]/g, "");
}

export function generatePdfFromLatex(source: string): Uint8Array {
  const doc = parseLatexStructure(source);
  const objects: string[] = [];

  function addObj(content: string): number {
    objects.push(content);
    return objects.length;
  }

  const fontReg = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pages: number[] = [];
  const MARGIN_TOP = 790;
  const MARGIN_BOTTOM = 55;
  const MARGIN_LEFT = 50;

  let curY = MARGIN_TOP;
  let curLines: string[] = [];

  function flushPage() {
    if (curLines.length > 0) {
      const stream = "BT\n" + curLines.join("\n") + "\nET";
      const streamBytes = new TextEncoder().encode(stream);
      const cobj = addObj(`<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`);
      pages.push(cobj);
      curLines = [];
      curY = MARGIN_TOP;
    }
  }

  function addTextLine(text: string, fontTf: string, dy: number) {
    if (curY - dy < MARGIN_BOTTOM) {
      flushPage();
    }
    if (curLines.length === 0) {
      curLines.push(`${MARGIN_LEFT} ${curY} Td ${fontTf} (${escapePdfText(text)}) Tj`);
    } else {
      curLines.push(`0 -${dy} Td ${fontTf} (${escapePdfText(text)}) Tj`);
    }
    curY -= dy;
  }

  // Header: Document Title
  addTextLine(doc.title.slice(0, 60), "/F2 16 Tf", 0);
  curY -= 10;

  if (doc.author) {
    addTextLine(doc.author.slice(0, 80), "/F1 10.5 Tf", 18);
  }

  if (doc.abstract) {
    addTextLine("Abstract", "/F2 11 Tf", 20);
    const absLines = wrapText(doc.abstract, 84);
    for (const al of absLines.slice(0, 10)) {
      addTextLine(al, "/F1 9 Tf", 13);
    }
    curY -= 6;
  }

  // Render Sections
  for (const sec of doc.sections) {
    addTextLine(sec.title, "/F2 12 Tf", 22);
    curY -= 3;

    for (const rawLine of sec.lines) {
      const isBullet = rawLine.startsWith("•");
      const wrapped = wrapText(rawLine, 84);
      for (let idx = 0; idx < wrapped.length; idx++) {
        const wl = isBullet && idx > 0 ? `   ${wrapped[idx]}` : wrapped[idx];
        addTextLine(wl, "/F1 9.5 Tf", 13.5);
      }
      curY -= 3.5;
    }
  }

  flushPage();

  const pagesObjIdx = objects.length + pages.length + 1;
  const pageObjs: number[] = [];
  for (const cIdx of pages) {
    const pObj = addObj(
      `<< /Type /Page /Parent ${pagesObjIdx} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${cIdx} 0 R >>`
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
export function compileLatexToBlobUrl(source: string): string {
  const bytes = generatePdfFromLatex(source);
  const blob = new Blob([bytes as any], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}
