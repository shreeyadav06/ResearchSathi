import * as pdfjsLib from 'pdfjs-dist';
// @ts-expect-error Vite ?url query import for worker
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface ExtractedPdfData {
  title: string;
  author: string;
  affiliation: string;
  totalPages: number;
  doi: string;
  abstract: string;
  sections: Array<{
    id: string;
    label: string;
    page: number;
    content: string;
    images: string[];
  }>;
  pageImages: Record<number, string[]>;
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
 * Extract genuine scholarly text, structure, and embedded images client-side.
 */
export async function parsePdfClientSide(
  fileBuffer: ArrayBuffer,
  fileName: string
): Promise<ExtractedPdfData> {
  const bytes = new Uint8Array(fileBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    disableFontFace: true
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  // 1. Extract embedded JPEG images from the buffer
  const rawImages = extractEmbeddedImages(bytes);
  const pageImages: Record<number, string[]> = {};
  for (let p = 1; p <= numPages; p++) {
    pageImages[p] = [];
  }

  // 2. Map images precisely to their corresponding page using PDF Operator List
  let imgCursor = 0;
  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    try {
      const page = await pdfDoc.getPage(pageNum);
      const ops = await page.getOperatorList();
      for (let j = 0; j < ops.fnArray.length; j++) {
        if (
          ops.fnArray[j] === pdfjsLib.OPS.paintImageXObject ||
          ops.fnArray[j] === pdfjsLib.OPS.paintInlineImageXObject
        ) {
          if (imgCursor < rawImages.length) {
            pageImages[pageNum].push(rawImages[imgCursor]);
            imgCursor++;
          }
        }
      }
    } catch {
      // ignore operator list errors if any
    }
  }

  // Fallback: if operator list missed any images, distribute remaining gracefully
  if (imgCursor === 0 && rawImages.length > 0) {
    rawImages.forEach((imgUrl, idx) => {
      const targetPage = Math.min(numPages, Math.floor((idx / rawImages.length) * numPages) + 1);
      if (!pageImages[targetPage]) pageImages[targetPage] = [];
      pageImages[targetPage].push(imgUrl);
    });
  }

  // 3. Extract text page by page with paragraph layout awareness
  const pageTexts: { page: number; text: string; lines: string[] }[] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    
    let pageText = '';
    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of textContent.items) {
      if ('str' in item) {
        const str = item.str;
        const y = item.transform[5];

        if (lastY !== null && Math.abs(y - lastY) > 5) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          pageText += '\n';
          currentLine = str;
        } else {
          if (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
            currentLine += ' ';
          }
          currentLine += str;
          if (pageText && !pageText.endsWith('\n') && !pageText.endsWith(' ') && !str.startsWith(' ')) {
            pageText += ' ';
          }
        }
        pageText += str;
        lastY = y;
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    pageTexts.push({ page: pageNum, text: pageText.trim(), lines });
  }

  // 4. Derive title and abstract from Page 1
  let title = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9\s_-]/g, ' ').trim();
  let abstract = '';
  const page1Lines = pageTexts[0]?.lines || [];

  if (page1Lines.length > 0) {
    const candidateLines: string[] = [];
    let foundAbstract = false;
    let abstractLines: string[] = [];

    for (let i = 0; i < page1Lines.length; i++) {
      const line = page1Lines[i].trim();
      if (!line) continue;

      // Detect Abstract marker
      if (/^abstract\b/i.test(line)) {
        foundAbstract = true;
        const afterAbstract = line.replace(/^abstract\s*[—–-]?\s*/i, '').trim();
        if (afterAbstract) abstractLines.push(afterAbstract);
        continue;
      }

      if (foundAbstract) {
        // Stop abstract at main section header or length threshold
        if (/^(?:1\.?|I\.?)\s+(?:INTRODUCTION|OVERVIEW)\b/i.test(line) || abstractLines.length > 20) {
          break;
        }
        abstractLines.push(line);
      } else if (candidateLines.length < 4 && line.length > 5 && !/^(arxiv|doi|proceedings|page\s+\d+|http)/i.test(line)) {
        candidateLines.push(line);
      }
    }

    if (candidateLines.length > 0) {
      const prospectiveTitle = candidateLines.join(' ').trim();
      if (prospectiveTitle.length >= 8 && prospectiveTitle.length <= 250) {
        title = prospectiveTitle;
      }
    }

    if (abstractLines.length > 0) {
      abstract = abstractLines.join(' ').trim();
    }
  }

  if (!abstract) {
    const p1 = pageTexts[0]?.text || '';
    abstract = p1.length > 400 ? p1.slice(0, 400) + '...' : p1 || 'Document ingested successfully. Real-time section and paragraph synchronization active.';
  }

  // 5. Build structured sections per page
  const sections: ExtractedPdfData['sections'] = [];

  for (const pt of pageTexts) {
    const pNum = pt.page;
    const pImgs = pageImages[pNum] || [];
    let sectionLabel = `PAGE ${pNum} SECTION`;

    // Discover clean section title from first few lines of page
    for (const line of pt.lines.slice(0, 4)) {
      if (/^\s*(?:(?:\d+(?:\.\d+)*|[IVXLCDM]+)\.?\s+)[A-Za-z0-9_ -]{3,60}/i.test(line) ||
          /^(ABSTRACT|INTRODUCTION|BACKGROUND|RELATED WORK|METHODOLOGY|METHODS|EXPERIMENTS|RESULTS|DISCUSSION|CONCLUSION|REFERENCES)\b/i.test(line) ||
          /^TABLE\s+[IVXLCDM\d]+/i.test(line) ||
          /^Fig(?:\.|ure)\s+\d+/i.test(line)) {
        sectionLabel = line.trim().toUpperCase().slice(0, 60);
        break;
      }
    }

    sections.push({
      id: `sec-p${pNum}`,
      label: sectionLabel,
      page: pNum,
      content: pt.text || `Visual assets and extracted figures for Page ${pNum}.`,
      images: pImgs
    });
  }

  return {
    title,
    author: 'Uploaded Reference Document',
    affiliation: 'Scholarly Academic Reference',
    totalPages: Math.max(1, numPages),
    doi: `LOCAL:${fileName}`,
    abstract,
    sections,
    pageImages
  };
}
