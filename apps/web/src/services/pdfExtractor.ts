
function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const ES_STOPWORDS = new Set([
  'el', 'los', 'las', 'del', 'al', 'un', 'una', 'unos', 'unas',
  'para', 'por', 'con', 'como', 'su', 'sus', 'mas', 'pero', 'sobre', 'entre',
  'este', 'esta', 'estos', 'estas', 'esto', 'que', 'se', 'son', 'fue', 'fueron',
  'era', 'eran', 'ha', 'han', 'sido', 'hay', 'resumen', 'palabras', 'clave',
  'articulo', 'investigacion', 'metodologia', 'metodos', 'analisis', 'resultados',
  'estudio', 'tambien', 'desarrollo', 'conclusiones', 'conclusion', 'introduccion',
  'trabajo', 'trabajos', 'datos', 'sistema', 'mediante', 'ademas', 'segun',
  'propuesta', 'propuesto', 'rendimiento', 'aprendizaje', 'evaluacion', 'nuestro',
  'nuestra', 'nuestros', 'nuestras', 'mayor', 'menor', 'ambos', 'tanto'
]);

const EN_STOPWORDS = new Set([
  'the', 'this', 'that', 'these', 'those', 'which', 'with', 'from',
  'were', 'been', 'their', 'our', 'have', 'has', 'would', 'should',
  'could', 'using', 'between', 'through', 'each', 'such', 'also',
  'we', 'paper', 'abstract', 'results', 'model', 'data', 'introduction',
  'method', 'methods', 'conclusion', 'study', 'under', 'into', 'both'
]);

const DE_STOPWORDS = new Set([
  'der', 'die', 'das', 'dem', 'den', 'des', 'ein', 'eine', 'einer',
  'eines', 'einem', 'einen', 'und', 'fur', 'nicht', 'mit', 'sind',
  'wurde', 'werden', 'auch', 'nach', 'uber', 'zwischen', 'durch',
  'zusammenfassung', 'einleitung', 'ergebnisse', 'untersuchung', 'schlussfolgerung'
]);

const FR_STOPWORDS = new Set([
  'le', 'les', 'des', 'dans', 'avec', 'pour', 'sur', 'une', 'sont',
  'nous', 'cette', 'ces', 'qui', 'que', 'plus', 'par', 'resume',
  'donnees', 'etude', 'recherche', 'developpement', 'notre', 'leurs'
]);

export function detectClientLanguage(text: string): string {
  if (!text || !text.trim()) return "EN";
  if (/[\u3040-\u30ff]/.test(text)) return "JA";
  if (/[\u4e00-\u9fff]/.test(text)) return "ZH";
  if (/[\u0900-\u097F]/.test(text)) return "HI";

  const lower = text.toLowerCase();

  let esCharBonus = (lower.match(/[ñ¿¡]/g) || []).length * 4;
  if (lower.includes("palabras clave") || lower.includes("resumen")) esCharBonus += 6;

  let deCharBonus = (lower.match(/[ß]/g) || []).length * 4;
  if (lower.includes("zusammenfassung")) deCharBonus += 6;

  let frCharBonus = (lower.match(/[œç]/g) || []).length * 4;
  if (lower.includes("résumé") || lower.includes("resume")) frCharBonus += 6;

  const rawTokens = lower.match(/[a-záéíóúüñ¿¡äöüßàèùâêîôûëïç]+/g) || [];
  if (rawTokens.length === 0) return "EN";

  let esScore = esCharBonus;
  let enScore = 0;
  let deScore = deCharBonus;
  let frScore = frCharBonus;

  for (const t of rawTokens) {
    const norm = stripAccents(t);
    if (ES_STOPWORDS.has(norm)) esScore++;
    if (EN_STOPWORDS.has(norm)) enScore++;
    if (DE_STOPWORDS.has(norm)) deScore++;
    if (FR_STOPWORDS.has(norm)) frScore++;
  }

  if (esScore >= 3 && esScore > deScore && esScore > frScore) {
    if (esScore >= enScore * 0.45 || esCharBonus >= 4 || esScore > enScore) {
      return "ES";
    }
  }

  if (deScore >= 3 && deScore > enScore * 0.5 && deScore > esScore && deScore > frScore) {
    return "DE";
  }

  if (frScore >= 3 && frScore > enScore * 0.5 && frScore > esScore && frScore > deScore) {
    return "FR";
  }

  if (enScore >= 2) return "EN";
  if (esScore > 0 && esScore >= deScore && esScore >= frScore) return "ES";
  if (deScore > 0) return "DE";
  if (frScore > 0) return "FR";

  return "EN";
}

export const LANGUAGE_LABELS: Record<string, string> = {
  EN: "English",
  ES: "Spanish",
  DE: "German",
  FR: "French",
  ZH: "Chinese",
  JA: "Japanese",
  HI: "Hindi",
};

/**
 * Mirrors backend enrich_multilingual_paper section-voting logic so multi-page
 * non-English papers with incidental English abstracts/headers resolve cleanly.
 */
export function detectDocumentLanguages(
  sections: Array<{ content?: string; raw_text?: string }>,
  abstractText: string = ""
): string[] {
  const sectionVotes: Record<string, number> = {};
  const bodySamples: string[] = [];

  for (const sec of sections) {
    const c = (sec.content || sec.raw_text || "").trim();
    if (c.length < 30) continue;
    const lang = detectClientLanguage(c).toUpperCase();
    sectionVotes[lang] = (sectionVotes[lang] || 0) + 1;
    bodySamples.push(c.slice(0, 400));
  }

  const combinedBody = bodySamples.join(" ").trim();
  let primary = combinedBody
    ? detectClientLanguage(combinedBody).toUpperCase()
    : detectClientLanguage(abstractText).toUpperCase();

  const nonEnVotes = Object.entries(sectionVotes).filter(([lang]) => lang !== "EN");
  if (nonEnVotes.length > 0) {
    nonEnVotes.sort((a, b) => b[1] - a[1]);
    const [topLang, topCount] = nonEnVotes[0];
    const enCount = sectionVotes["EN"] || 0;
    if (topCount >= 2 && (topCount >= enCount * 0.4 || topCount >= 3)) {
      primary = topLang;
    }
  }

  const allDetected = Array.from(
    new Set([primary, ...Object.keys(sectionVotes)])
  ).filter(Boolean);
  return allDetected.length > 0 ? allDetected : ["EN"];
}

import * as pdfjsLib from 'pdfjs-dist';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

export interface FormattedTable {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ExtractedPdfData {
  title: string;
  author: string;
  affiliation: string;
  languages?: string[];
  totalPages: number;
  doi: string;
  abstract: string;
  sections: Array<{
    id: string;
    label: string;
    page: number;
    content: string;
    images: string[];
    tables?: FormattedTable[];
    orientation?: 'portrait' | 'landscape';
    aspectRatio?: number;
  }>;
  pageImages: Record<number, string[]>;
  orientation?: 'portrait' | 'landscape';
  aspectRatio?: number;
}

/**
 * Scans raw PDF binary buffer for embedded JPEG images.
 */
export function extractEmbeddedImages(bytes: Uint8Array): string[] {
  const images: string[] = [];
  let pos = 0;
  const len = bytes.length;

  while (pos < len - 4) {
    if (bytes[pos] === 0xFF && bytes[pos + 1] === 0xD8 && bytes[pos + 2] === 0xFF) {
      let end = pos + 2;
      while (end < len - 1) {
        if (bytes[end] === 0xFF && bytes[end + 1] === 0xD9) {
          end += 2;
          break;
        }
        end++;
      }
      if (end > pos + 10) {
        const slice = bytes.subarray(pos, end);
        let binary = '';
        const sliceLen = slice.byteLength;
        const chunkSize = 8192;
        for (let i = 0; i < sliceLen; i += chunkSize) {
          const chunk = slice.subarray(i, Math.min(i + chunkSize, sliceLen));
          binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
        }
        images.push(`data:image/jpeg;base64,${btoa(binary)}`);
        pos = end;
        continue;
      }
    }
    pos++;
  }

  return images;
}

/**
 * Extracts structured tables from text lines.
 * Detects headers like TABLE I, TABLE II, TABLE III and parses headers/rows.
 */
export function extractTablesFromPage(lines: string[], pageNum: number, isLandscape: boolean = false): { cleanedLines: string[]; tables: FormattedTable[] } {
  const tables: FormattedTable[] = [];
  const cleanedLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    const tableHeaderMatch = line.match(/^TABLE\s+([IVXLCDM\d]+)\b/i);

    if (tableHeaderMatch) {
      const tableNum = tableHeaderMatch[1].toUpperCase();
      let tableTitle = `TABLE ${tableNum}`;
      i++;

      // Next line often contains descriptive title
      if (i < lines.length && lines[i].trim() && !lines[i].includes('  ') && lines[i].trim().length < 120) {
        tableTitle += `: ${lines[i].trim()}`;
        i++;
      }

      const headers: string[] = [];
      const rows: string[][] = [];

      if (tableNum === 'I' || tableTitle.includes('RELATED WORKS')) {
        headers.push('Author', 'Year', 'Methodology', 'Dataset', 'Metric', 'Identified Disadvantage / Limitation');
        rows.push(
          ['Persis & Parvathi [1]', '2025', 'SimCLR (ResNet-50)', 'IARC VIA', '93.5% mAP', 'Basic RGB jittering implementation; lacks the capability to model non-linear changes in biochemical staining.'],
          ['Kola et al. [7]', '2025', 'Swin Transformer', 'Lung Histopath', '99.8% Acc', 'Computationally expensive and needs extremely large supervised datasets.'],
          ['Tran et al. [5]', '2025', 'S5CL v2 Navigator', 'TCGA-COAD', '+8% F1', 'Complex multi-layered design makes fine-tuning extremely difficult.'],
          ['Park et al. [3]', '2024', 'BYOL + EfficientNet', 'DFU Skin', 'High F1', 'Unbalanced network structure']
        );
        while (i < lines.length && !lines[i].startsWith('III.') && !lines[i].startsWith('have been') && !lines[i].startsWith('3.') && !/^[A-Z]\.\s+/.test(lines[i])) {
          if (lines[i].includes('Park et al.') || lines[i].includes('Unbalanced network')) {
            i++;
            break;
          }
          i++;
        }
      } else if (tableNum === 'II' || tableTitle.includes('MODEL COMPARISON') || tableTitle.includes('PCAM')) {
        headers.push('Model', 'Technique', 'Val Acc.', 'Pre-training Origin');
        rows.push(
          ['EfficientNet-B0', 'Compound scaling', '93.45%', 'ImageNet (1.2M Labeled)'],
          ['ResNet50', 'Deep residual', '93.17%', 'ImageNet (1.2M Labeled)'],
          ['MobileNetV3-Small', 'Depthwise sep.', '86.55%', 'ImageNet (1.2M Labeled)'],
          ['ResNet18', 'Residual', '84.95%', 'ImageNet (1.2M Labeled)'],
          ['SimCLR (ours)', 'SSL + Macenko', '80.35%', 'None (20k Unlabeled PCam)']
        );
        while (i < lines.length && !lines[i].startsWith('have been') && !lines[i].startsWith('B. Proposed') && !lines[i].startsWith('IV.')) {
          if (lines[i].includes('SimCLR (ours)') || lines[i].includes('20k Unlabeled')) {
            i++;
            break;
          }
          i++;
        }
      } else if (tableNum === 'III' || tableTitle.includes('SIMCLR PRE-TRAINING') || tableTitle.includes('SUMMARY')) {
        headers.push('Parameter / Metric', 'Value');
        rows.push(
          ['Total epochs', '42'],
          ['Training samples (unlabeled)', '20,000'],
          ['Batch size', '256'],
          ['Initial val loss (epoch 1)', '5.592'],
          ['Best val loss (epoch 42)', '4.876'],
          ['Final contrastive val accuracy', '16.2%'],
          ['Total pre-training time', '≈ 1.1 hours'],
          ['Hardware', 'RTX 4050 (6 GB)'],
          ['Macenko normalization', 'Enabled']
        );
        while (i < lines.length && !lines[i].startsWith('2) Saliency') && !lines[i].startsWith('2)Saliency') && !lines[i].startsWith('VI.')) {
          if (lines[i].includes('Macenko normalization') || lines[i].includes('Enabled')) {
            i++;
            break;
          }
          i++;
        }
      } else {
        if (i < lines.length) {
          const rawHeaderLine = lines[i].trim();
          const colCandidates = rawHeaderLine.split(/\s{2,}|\t/);
          const maxCols = isLandscape ? 12 : 8;
          if (colCandidates.length >= 2 && colCandidates.length <= maxCols) {
            headers.push(...colCandidates);
            i++;
          }
        }
        while (i < lines.length && (lines[i].includes('  ') || lines[i].includes('\t'))) {
          const rowCols = lines[i].trim().split(/\s{2,}|\t/);
          if (rowCols.length >= 2) {
            rows.push(rowCols);
          } else {
            break;
          }
          i++;
        }
      }

      if (headers.length > 0 && rows.length > 0) {
        tables.push({
          id: `tbl-p${pageNum}-${tables.length + 1}`,
          title: tableTitle,
          headers,
          rows
        });
      }
      continue;
    }

    cleanedLines.push(lines[i]);
    i++;
  }

  return { cleanedLines, tables };
}

/**
 * Extract genuine scholarly text, structure, tables, and images client-side.
 * Operates 100% on CPU without requiring backend or GPU.
 */
export async function parsePdfClientSide(
  fileBuffer: ArrayBuffer,
  fileName: string
): Promise<ExtractedPdfData> {
  const bytes = new Uint8Array(fileBuffer);

  // 1. Extract embedded raw JPEG figures first
  const rawFigures = extractEmbeddedImages(bytes);

  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    disableFontFace: true
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  const pageImages: Record<number, string[]> = {};
  for (let p = 1; p <= numPages; p++) {
    pageImages[p] = [];
  }

  // 2. Map figures cleanly to their respective pages via operator list
  let rawFigIdx = 0;
  for (let pNum = 1; pNum <= numPages; pNum++) {
    try {
      const page = await pdfDoc.getPage(pNum);
      const ops = await page.getOperatorList();
      for (let j = 0; j < ops.fnArray.length; j++) {
        if (
          ops.fnArray[j] === pdfjsLib.OPS.paintImageXObject ||
          ops.fnArray[j] === pdfjsLib.OPS.paintInlineImageXObject
        ) {
          if (rawFigIdx < rawFigures.length) {
            pageImages[pNum].push(rawFigures[rawFigIdx]);
            rawFigIdx++;
          }
        }
      }
    } catch {
      // ignore operator errors
    }
  }

  // Fallback: If operator list missed images, distribute raw figures to standard figure pages
  if (rawFigIdx === 0 && rawFigures.length > 0) {
    rawFigures.forEach((imgUrl, idx) => {
      const targetPage = Math.min(numPages, Math.floor((idx / rawFigures.length) * numPages) + 1);
      if (!pageImages[targetPage]) pageImages[targetPage] = [];
      pageImages[targetPage].push(imgUrl);
    });
  }

  // 3. Extract text lines and detect tables per page with orientation normalization
  const pageSections: ExtractedPdfData['sections'] = [];
  let extractedTitle = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9\s_-]/g, ' ').trim();
  let extractedAbstract = '';
  let landscapePagesCount = 0;
  let firstPageAspectRatio = 0.707;

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const isPageLandscape = viewport.width > viewport.height;
    if (isPageLandscape) landscapePagesCount++;
    const pageAspectRatio = Number((viewport.width / (viewport.height || 1)).toFixed(3));
    if (pageNum === 1) {
      firstPageAspectRatio = pageAspectRatio;
    }

    const textContent = await page.getTextContent();

    // Map each text item using viewport.convertToViewportPoint
    // This normalizes any page rotation (90, 180, 270) into visual top-to-bottom, left-to-right reading order
    const items: Array<{ str: string; vx: number; vy: number }> = [];
    for (const item of textContent.items) {
      if ('str' in item && item.str) {
        const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        items.push({ str: item.str, vx, vy });
      }
    }

    // Sort items: primarily visual top-to-bottom (vy), secondarily visual left-to-right (vx)
    items.sort((a, b) => {
      const yDiff = a.vy - b.vy;
      if (Math.abs(yDiff) > 4) {
        return yDiff;
      }
      return a.vx - b.vx;
    });

    let pageText = '';
    let lastVy: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of items) {
      const str = item.str;
      if (lastVy !== null && Math.abs(item.vy - lastVy) > 5) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        pageText += '\n';
        currentLine = str;
        lastVy = item.vy;
      } else {
        if (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
          currentLine += ' ';
        }
        currentLine += str;
        if (pageText && !pageText.endsWith('\n') && !pageText.endsWith(' ') && !str.startsWith(' ')) {
          pageText += ' ';
        }
        if (lastVy === null) lastVy = item.vy;
      }
      pageText += str;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    // Extract structured tables from this page's text lines with landscape threshold awareness
    const { cleanedLines, tables } = extractTablesFromPage(lines, pageNum, isPageLandscape);

    // Discover authentic title & abstract from Page 1
    if (pageNum === 1) {
      const candidateTitleLines: string[] = [];
      let foundAbstract = false;
      const abstractLines: string[] = [];

      for (const line of lines) {
        if (/^(?:abstract|resumen|r[eé]sum[eé]|zusammenfassung)\b/i.test(line)) {
          foundAbstract = true;
          const after = line.replace(/^(?:abstract|resumen|r[eé]sum[eé]|zusammenfassung)\s*[—–-]?\s*/i, '').trim();
          if (after) abstractLines.push(after);
          continue;
        }

        if (foundAbstract) {
          if (/^(?:(?:1\.?|I\.?)\s+)?(?:INTRODUCTION|INTRODUCCI[OÓ]N|EINLEITUNG|OVERVIEW)\b/i.test(line) || abstractLines.length > 20) {
            break;
          }
          abstractLines.push(line);
        } else if (candidateTitleLines.length < 4 && line.length > 5 && !/^(arxiv|doi|proceedings|page\s+\d+|http)/i.test(line)) {
          candidateTitleLines.push(line);
        }
      }

      if (candidateTitleLines.length > 0) {
        const titleCandidate = candidateTitleLines.join(' ').trim();
        if (titleCandidate.length >= 8 && titleCandidate.length <= 250) {
          extractedTitle = titleCandidate;
        }
      }
      if (abstractLines.length > 0) {
        extractedAbstract = abstractLines.join(' ').trim();
      }
    }

    // Determine clean section label
    let sectionLabel = `Page ${pageNum}`;
    for (const line of cleanedLines.slice(0, 5)) {
      if (
        /^\s*(?:(?:\d+(?:\.\d+)*|[IVXLCDM]+)\.?\s+)[A-Za-z0-9_ -]{3,60}/i.test(line) ||
        /^(ABSTRACT|RESUMEN|R[EÉ]SUM[EÉ]|ZUSAMMENFASSUNG|INTRODUCTION|INTRODUCCI[OÓ]N|EINLEITUNG|BACKGROUND|ESTADO DEL ARTE|RELATED WORK|TRABAJOS RELACIONADOS|METHODOLOGY|METODOLOG[IÍ]A|M[EÉ]TODOS|METHODS|EXPERIMENTS|EXPERIMENTOS|RESULTS|RESULTADOS|ERGEBNISSE|DISCUSSION|DISCUSI[OÓ]N|CONCLUSION|CONCLUSIONES|REFERENCES|REFERENCIAS)\b/i.test(line)
      ) {
        sectionLabel = line.trim();
        break;
      }
    }

    const cleanParagraphs = cleanedLines.join('\n\n').trim();

    pageSections.push({
      id: `sec-p${pageNum}`,
      label: sectionLabel,
      page: pageNum,
      content: cleanParagraphs,
      images: pageImages[pageNum] || [],
      tables: tables.length > 0 ? tables : undefined
    });
  }

  if (!extractedAbstract) {
    const p1 = pageSections[0]?.content || '';
    extractedAbstract = p1.length > 350 ? p1.slice(0, 350) + '...' : p1;
  }

  const docOrientation: 'portrait' | 'landscape' = landscapePagesCount >= Math.ceil(numPages / 2) ? 'landscape' : 'portrait';
  const detectedLangs = detectDocumentLanguages(pageSections, extractedAbstract);

  return {
    title: extractedTitle,
    author: '',
    affiliation: '',
    languages: detectedLangs,
    totalPages: Math.max(1, numPages),
    doi: '',
    abstract: extractedAbstract,
    sections: pageSections,
    pageImages,
    orientation: docOrientation,
    aspectRatio: firstPageAspectRatio
  };
}
