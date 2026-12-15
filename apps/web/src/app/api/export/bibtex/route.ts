import { NextRequest, NextResponse } from "next/server";
import { MockPaper, MOCK_PAPERS } from "@/lib/mock-data";

export async function POST(request: NextRequest) {
  try {
    const { papers, collectionName } = await request.json();
    const paperList: MockPaper[] = papers && papers.length > 0 ? papers : MOCK_PAPERS.slice(0, 3);

    const bibtexEntries = paperList.map((p) => {
      const citeKey = `${(p.authors?.[0]?.name?.split(" ").pop() || "Author").toLowerCase()}${p.year}`;
      const authorsStr = (p.authors || []).map((a) => a.name).join(" and ");
      
      return `@article{${citeKey},
  title = {${p.title}},
  author = {${authorsStr}},
  year = {${p.year}},
  journal = {${p.venue || "Academic Publication"}},
  doi = {${p.doi || ""}},
  url = {https://doi.org/${p.doi || ""}}
}`;
    }).join("\n\n");

    const header = `% ResearchSathi BibTeX Export: ${String(collectionName || "Collection").replace(/[\r\n]+/g, " ")}\n% Exported on ${new Date().toISOString()}\n\n`;
    const fullContent = header + bibtexEntries;
    const safeFilename =
      String(collectionName || "researchsathi_papers")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 64) || "researchsathi_papers";

    return new NextResponse(fullContent, {
      status: 200,
      headers: {
        "Content-Type": "application/x-bibtex",
        "Content-Disposition": `attachment; filename="${safeFilename}.bib"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to generate BibTeX export." }, { status: 500 });
  }
}

