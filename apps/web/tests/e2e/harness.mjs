/**
 * E2E Test Suite Harness & Opaque-Box Simulation Primitives
 * Standalone Node.js execution without external GPU, CUDA, or PyTorch dependencies.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const WEB_ROOT = path.resolve(__dirname, "..", "..");
export const PROJECT_ROOT = path.resolve(WEB_ROOT, "..", "..");

export class TestSuite {
  constructor(name) {
    this.name = name;
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
    this.failures = [];
    this.startTime = Date.now();
  }

  test(description, fn) {
    this.tests.push({ description, fn });
  }

  assert(condition, message, details = "") {
    if (!condition) {
      const err = new Error(message + (details ? ` -> ${details}` : ""));
      throw err;
    }
  }

  assertEqual(actual, expected, message) {
    const actStr = JSON.stringify(actual);
    const expStr = JSON.stringify(expected);
    if (actStr !== expStr) {
      throw new Error(`${message || "Assertion failed"}: expected ${expStr}, got ${actStr}`);
    }
  }

  assertIncludes(actual, expectedSubstring, message) {
    if (typeof actual !== "string" || !actual.includes(expectedSubstring)) {
      throw new Error(`${message || "String inclusion failed"}: expected to find "${expectedSubstring}" in "${String(actual).slice(0, 100)}..."`);
    }
  }

  assertMatch(actual, regex, message) {
    if (!regex.test(String(actual))) {
      throw new Error(`${message || "Pattern match failed"}: ${String(actual)} does not match ${regex}`);
    }
  }

  assertBetween(value, min, max, message) {
    if (value < min || value > max) {
      throw new Error(`${message || "Range assertion failed"}: ${value} not in range [${min}, ${max}]`);
    }
  }

  async run() {
    console.log(`\n===============================================================`);
    console.log(`  RUNNING SUITE: ${this.name}`);
    console.log(`===============================================================`);

    for (const t of this.tests) {
      try {
        await t.fn(this);
        this.passed++;
        console.log(`  ✓ PASS: ${t.description}`);
      } catch (err) {
        this.failed++;
        this.failures.push({ description: t.description, error: err.message });
        console.error(`  ✗ FAIL: ${t.description}`);
        console.error(`         ${err.message}`);
      }
    }

    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    console.log(`---------------------------------------------------------------`);
    console.log(`  Suite Summary [${this.name}]: ${this.passed} PASSED, ${this.failed} FAILED (${duration}s)`);
    console.log(`---------------------------------------------------------------`);

    return {
      name: this.name,
      total: this.tests.length,
      passed: this.passed,
      failed: this.failed,
      failures: this.failures,
      duration: parseFloat(duration),
    };
  }
}

// ----------------------------------------------------------------------------
// Deterministic Fixtures & Simulation Primitives
// ----------------------------------------------------------------------------

export const MOCK_PAPERS_FIXTURE = [
  {
    id: "W2963403868",
    title: "Attention Is All You Need",
    authors: [
      { name: "Ashish Vaswani", institution: "Google Brain" },
      { name: "Noam Shazeer", institution: "Google Brain" },
      { name: "Niki Parmar", institution: "Google Research" },
      { name: "Jakob Uszkoreit", institution: "Google Research" },
      { name: "Llion Jones", institution: "Google Research" },
      { name: "Aidan N. Gomez", institution: "University of Toronto" },
      { name: "Łukasz Kaiser", institution: "Google Brain" },
      { name: "Illia Polosukhin", institution: "Google Research" },
    ],
    year: 2017,
    venue: "NeurIPS 2017",
    doi: "10.48550/arXiv.1706.03762",
    citationCount: 112450,
    referenceCount: 42,
    similarCount: 1420,
    isOpenAccess: true,
    isIncomplete: false,
    abstract: "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.",
    keywords: ["Transformer", "Self-Attention", "Deep Learning", "NLP"],
  },
  {
    id: "W2100837269",
    title: "Deep Residual Learning for Image Recognition",
    authors: [
      { name: "Kaiming He", institution: "Microsoft Research" },
      { name: "Xiangyu Zhang", institution: "Microsoft Research" },
      { name: "Shaoqing Ren", institution: "Microsoft Research" },
      { name: "Jian Sun", institution: "Microsoft Research" },
    ],
    year: 2016,
    venue: "CVPR 2016 (Best Paper)",
    doi: "10.1109/CVPR.2016.90",
    citationCount: 184200,
    referenceCount: 41,
    similarCount: 2310,
    isOpenAccess: true,
    isIncomplete: false,
    abstract: "Deeper neural networks are more difficult to train. We present a residual learning framework to ease the training of networks that are substantially deeper than those used previously.",
    keywords: ["ResNet", "Residual Connections", "Computer Vision", "Convolutional Networks"],
  },
  {
    id: "W2964177724",
    title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
    authors: [
      { name: "Jacob Devlin", institution: "Google AI Language" },
      { name: "Ming-Wei Chang", institution: "Google AI Language" },
      { name: "Kenton Lee", institution: "Google AI Language" },
      { name: "Kristina Toutanova", institution: "Google AI Language" },
    ],
    year: 2018,
    venue: "NAACL 2019",
    doi: "10.18653/v1/N19-1423",
    citationCount: 89400,
    referenceCount: 45,
    similarCount: 980,
    isOpenAccess: true,
    isIncomplete: false,
    abstract: "We introduce a new language representation model called BERT, which stands for Bidirectional Encoder Representations from Transformers.",
    keywords: ["BERT", "Pre-training", "Language Models", "Bidirectional Encoder", "NLP"],
  },
  {
    id: "W3032549271",
    title: "Language Models are Few-Shot Learners (GPT-3)",
    authors: [
      { name: "Tom B. Brown", institution: "OpenAI" },
      { name: "Benjamin Mann", institution: "OpenAI" },
      { name: "Nick Ryder", institution: "OpenAI" },
    ],
    year: 2020,
    venue: "NeurIPS 2020",
    doi: "10.48550/arXiv.2005.14165",
    citationCount: 42100,
    referenceCount: 78,
    similarCount: 1120,
    isOpenAccess: true,
    isIncomplete: false,
    abstract: "Recent work has demonstrated substantial gains on many NLP tasks by scaling up language models.",
    keywords: ["GPT-3", "Few-Shot Learning", "Large Language Models"],
  },
  {
    id: "W-INCOMPLETE-1",
    title: "Preliminary Benchmarks on Sparse Attention Mechanics",
    authors: [{ name: "Alex Incomplete" }],
    year: NaN,
    venue: "",
    doi: "",
    citationCount: 0,
    referenceCount: 0,
    similarCount: 0,
    isOpenAccess: false,
    isIncomplete: true,
    abstract: "",
    keywords: [],
  },
];

export const MOCK_CITATION_LINKS = {
  "W2963403868": ["W2964177724", "W3032549271"],
  "W2100837269": ["W2963403868"],
  "W2964177724": ["W3032549271"],
  "W-INCOMPLETE-1": [],
};

export const MOCK_REFERENCE_LINKS = {
  "W2963403868": ["W2100837269"],
  "W2964177724": ["W2963403868"],
  "W3032549271": ["W2963403868", "W2964177724"],
  "W-INCOMPLETE-1": [],
};

// ----------------------------------------------------------------------------
// Opaque-Box Simulation Functions
// ----------------------------------------------------------------------------

export function simulateAcademicSearch(query, options = {}) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];

  const { minCitations = 0, openAccessOnly = false, yearMin, yearMax } = options;

  let results = MOCK_PAPERS_FIXTURE.filter((paper) => {
    const titleMatch = paper.title.toLowerCase().includes(q);
    const doiMatch = paper.doi ? paper.doi.toLowerCase().includes(q) : false;
    const authorMatch = paper.authors.some((a) => a.name.toLowerCase().includes(q));
    const keywordMatch = paper.keywords ? paper.keywords.some((k) => k.toLowerCase().includes(q)) : false;
    return titleMatch || doiMatch || authorMatch || keywordMatch;
  });

  if (minCitations > 0) {
    results = results.filter((p) => p.citationCount >= minCitations);
  }
  if (openAccessOnly) {
    results = results.filter((p) => p.isOpenAccess);
  }
  if (yearMin !== undefined) {
    results = results.filter((p) => !isNaN(p.year) && p.year >= yearMin);
  }
  if (yearMax !== undefined) {
    results = results.filter((p) => !isNaN(p.year) && p.year <= yearMax);
  }

  return results;
}

export function simulateGraphGeneration(seedIds) {
  if (!Array.isArray(seedIds) || seedIds.length === 0) {
    return { nodes: [], edges: [] };
  }

  const discoveredMap = new Map();

  seedIds.forEach((id, index) => {
    const paper = MOCK_PAPERS_FIXTURE.find((p) => p.id === id);
    if (paper) {
      discoveredMap.set(paper.id, {
        id: paper.id,
        title: paper.title,
        year: paper.year,
        citationCount: paper.citationCount,
        isSeed: true,
        cluster: index % 4,
        firstAuthor: paper.authors[0]?.name.split(" ").pop() || "Author",
        authors: paper.authors.map((a) => a.name).join(", "),
      });
    }
  });

  // Connect references and citations
  seedIds.forEach((id) => {
    const refs = MOCK_REFERENCE_LINKS[id] || [];
    const cites = MOCK_CITATION_LINKS[id] || [];

    [...refs, ...cites].forEach((linkedId) => {
      if (!discoveredMap.has(linkedId)) {
        const p = MOCK_PAPERS_FIXTURE.find((item) => item.id === linkedId);
        if (p) {
          discoveredMap.set(p.id, {
            id: p.id,
            title: p.title,
            year: p.year,
            citationCount: p.citationCount,
            isSeed: false,
            cluster: (discoveredMap.size + 1) % 4,
            firstAuthor: p.authors[0]?.name.split(" ").pop() || "Author",
            authors: p.authors.map((a) => a.name).join(", "),
          });
        }
      }
    });
  });

  const nodes = Array.from(discoveredMap.values());
  const edges = [];
  const nodeIds = new Set(nodes.map((n) => n.id));

  nodes.forEach((sourceNode) => {
    const targets = MOCK_CITATION_LINKS[sourceNode.id] || [];
    targets.forEach((targetId) => {
      if (nodeIds.has(targetId) && sourceNode.id !== targetId) {
        edges.push({
          id: `edge_${sourceNode.id}_${targetId}`,
          source: sourceNode.id,
          target: targetId,
          type: "cites",
        });
      }
    });
  });

  return { nodes, edges };
}

export function simulateTimelineProjection(nodes) {
  return nodes.map((node) => {
    const yearVal = isNaN(node.year) ? 2020 : node.year;
    const normX = (yearVal - 2010) * 120;
    const logCite = Math.log10(Math.max(node.citationCount, 1));
    const normY = -logCite * 150;

    return {
      id: node.id,
      x: normX,
      y: normY,
      label: `${node.firstAuthor} ${isNaN(node.year) ? "n.d." : node.year}`,
    };
  });
}

export function simulateBibtexFormat(papers, collectionName) {
  const colName = collectionName || "Export";
  const entries = papers.map((p) => {
    const firstAuthor = (p.authors?.[0]?.name?.split(" ").pop() || "Author").toLowerCase();
    const citeYear = isNaN(p.year) ? "nodate" : p.year;
    const citeKey = `${firstAuthor}${citeYear}`;
    const authors = (p.authors || []).map((a) => a.name).join(" and ");

    return `@article{${citeKey},
  title = {${p.title}},
  author = {${authors}},
  year = {${isNaN(p.year) ? "n.d." : p.year}},
  journal = {${p.venue || "Academic Publication"}},
  doi = {${p.doi || ""}},
  url = {https://doi.org/${p.doi || ""}}
}`;
  });

  const header = `% ResearchRabbit BibTeX Export: ${colName}\n% Exported on ${new Date().toISOString()}\n\n`;
  return header + entries.join("\n\n");
}

export function simulateCitationFormat(papers, style = "ieee") {
  if (style === "ieee") {
    return papers
      .map((p, idx) => {
        const authors = (p.authors || []).map((a) => a.name).join(", ");
        return `[${idx + 1}] ${authors}, "${p.title}," ${p.venue || "IEEE Trans."}, ${isNaN(p.year) ? "n.d." : p.year}.`;
      })
      .join("\n");
  } else if (style === "apa7") {
    return papers
      .map((p) => {
        const firstAuthor = p.authors?.[0]?.name || "Anonymous";
        const year = isNaN(p.year) ? "n.d." : p.year;
        return `${firstAuthor} (${year}). ${p.title}. ${p.venue || "Journal"}. https://doi.org/${p.doi || ""}`;
      })
      .join("\n");
  } else if (style === "acm") {
    return papers
      .map((p, idx) => {
        const authors = (p.authors || []).map((a) => a.name).join(", ");
        return `[${idx + 1}] ${authors}. ${isNaN(p.year) ? "n.d." : p.year}. ${p.title}. ${p.venue || "ACM Press"}.`;
      })
      .join("\n");
  }
  return "";
}

export function simulatePagination(totalCount, page = 1, pageSize = 10) {
  const start = Math.min((page - 1) * pageSize + 1, totalCount);
  const end = Math.min(page * pageSize, totalCount);
  const formattedTotal = totalCount.toLocaleString("en-US");
  return `< ${start} - ${end} of ${formattedTotal} >`;
}
