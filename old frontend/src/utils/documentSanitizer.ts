/**
 * Document Sanitizer Utility
 * 
 * Ensures that uploaded documents only display their genuine content
 * without any synthetic/placeholder metadata such as:
 * - Fake authors ("Uploaded Reference Document", "Local Academic Ingestion")
 * - Fake abstracts ("Document uploaded successfully. Real-time section, image, and text parsing synchronized.")
 * - Fake DOIs ("LOCAL:...")
 * - Fake affiliations ("Local Academic Ingestion", "Uploaded Scholarly Reference Document")
 * - Fake section labels ("1. MANUSCRIPT SECTION (PAGE 1)", "PAGE 1 SECTION", "DOCUMENT CONTENT")
 * - Fake placeholder content ("Extracted content for Page 1 of... Document visual assets...")
 */

export function isSyntheticAuthor(author?: string | null): boolean {
  if (!author) return true;
  const a = author.trim().toLowerCase();
  return (
    a === "" ||
    a === "uploaded reference document" ||
    a === "uploaded scholarly reference document" ||
    a === "local academic ingestion" ||
    a === "academic researcher" ||
    a === "unknown" ||
    a === "user" ||
    a === "admin" ||
    a === "microsoft" ||
    a.startsWith("%") ||
    a.includes("%pdf")
  );
}

export function isSyntheticAbstract(abstract?: string | null): boolean {
  if (!abstract) return true;
  const abs = abstract.trim().toLowerCase();
  return (
    abs === "" ||
    abs.includes("document uploaded successfully") ||
    abs.includes("real-time section, image, and text parsing synchronized") ||
    abs.includes("no abstract available for this ingested paper") ||
    abs.includes("academic literature synthesis abstract") ||
    abs.startsWith("%") ||
    abs.includes("obj <<") ||
    abs.includes("%pdf")
  );
}

export function isSyntheticDoi(doi?: string | null): boolean {
  if (!doi) return true;
  const d = doi.trim();
  if (d === "" || d.toUpperCase().startsWith("LOCAL:") || d.toLowerCase().startsWith("local:")) return true;
  return !d.startsWith("10.");
}

export function isSyntheticAffiliation(aff?: string | null): boolean {
  if (!aff) return true;
  const a = aff.trim().toLowerCase();
  return (
    a === "" ||
    a === "local academic ingestion" ||
    a === "uploaded scholarly reference document" ||
    a === "uploaded reference document"
  );
}

export function isSyntheticSectionLabel(label?: string | null): boolean {
  if (!label) return true;
  const l = label.trim().toUpperCase();
  return (
    l === "" ||
    l.includes("MANUSCRIPT SECTION") ||
    /^\d+\.?\s*MANUSCRIPT SECTION/i.test(l) ||
    /^PAGE\s+\d+\s+SECTION$/i.test(l) ||
    l === "DOCUMENT CONTENT" ||
    l === "1. OVERVIEW & EXTRACTED TEXT" ||
    l === "OVERVIEW & EXTRACTED TEXT" ||
    l === "1. INTRODUCTION & OVERVIEW" ||
    l === "INTRODUCTION & OVERVIEW" ||
    l === "SECTION 1" ||
    l === "EMPIRICAL ANALYSIS"
  );
}

export function isSyntheticContent(content?: string | null): boolean {
  if (!content) return true;
  const c = content.trim();
  return (
    c === "" ||
    (c.includes("Extracted content for Page") && c.includes("Document visual assets and formatting synchronized cleanly")) ||
    c.includes("Document parsed with no readable text layer.") ||
    c.includes("Document visual assets and formatting synchronized cleanly without binary artifacts.")
  );
}

/**
 * Sanitizes an academic paper or paper tab object, stripping all synthetic placeholders.
 */
export function cleanPaper<T extends Record<string, any>>(paper: T): T {
  if (!paper) return paper;

  const totalPages = paper.totalPages || (paper.sections ? paper.sections.length : 1);

  const cleanSections = (paper.sections || []).map((sec: any, idx: number) => {
    const isSyntheticLbl = isSyntheticSectionLabel(sec.label);
    const isSyntheticTxt = isSyntheticContent(sec.content);

    let cleanLabel = isSyntheticLbl ? "" : (sec.label || "");
    // If multi-page and label was synthetic, use clean "Page X"
    if (!cleanLabel && totalPages > 1) {
      cleanLabel = `Page ${sec.page || idx + 1}`;
    }

    return {
      ...sec,
      label: cleanLabel,
      content: isSyntheticTxt ? "" : (sec.content || "")
    };
  });

  return {
    ...paper,
    author: isSyntheticAuthor(paper.author) ? "" : paper.author,
    authors: isSyntheticAuthor(paper.authors) ? "" : paper.authors,
    affiliation: isSyntheticAffiliation(paper.affiliation) ? "" : paper.affiliation,
    doi: isSyntheticDoi(paper.doi) ? "" : paper.doi,
    abstract: isSyntheticAbstract(paper.abstract) ? "" : paper.abstract,
    languages: (() => {
      let raw: string[] = [];
      if (Array.isArray(paper.languages) && paper.languages.length > 0) {
        raw = paper.languages;
      } else if (typeof paper.language === "string" && paper.language.trim()) {
        raw = paper.language.split(/[\/,]/).map(s => s.trim());
      } else if (typeof paper.languages === "string" && (paper.languages as any).trim()) {
        raw = (paper.languages as any).split(/[\/,]/).map((s: string) => s.trim());
      }
      const upper = raw.map(l => String(l).trim().toUpperCase()).filter(Boolean);
      // Strictly 1 dominant language: prioritize authentic non-EN body language if citations or abstracts included English
      if (upper.length > 1) {
        const nonEn = upper.find(l => l !== "EN");
        return nonEn ? [nonEn] : [upper[0]];
      }
      return upper.length > 0 ? [upper[0]] : ["EN"];
    })(),
    sections: cleanSections
  };
}

/**
 * Sanitizes a dictionary of custom papers (e.g. from localStorage).
 */
export function sanitizeDocumentsMap(docs: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [id, paper] of Object.entries(docs)) {
    result[id] = cleanPaper(paper);
  }
  return result;
}
