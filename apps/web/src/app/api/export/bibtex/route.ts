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

    const header = `% ResearchRabbit BibTeX Export: ${collectionName || "Collection"}\n% Exported on ${new Date().toISOString()}\n\n`;
    const fullContent = header + bibtexEntries;

    return new NextResponse(fullContent, {
      status: 200,
      headers: {
        "Content-Type": "application/x-bibtex",
        "Content-Disposition": `attachment; filename="${(collectionName || "researchrabbit_papers").replace(/\s+/g, "_")}.bib"`,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

