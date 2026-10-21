import React, { useState } from "react";
import { ChevronDown, Maximize2 } from "lucide-react";
import { mockReport } from "../../services/mockData";

export const ResearchReportView: React.FC = () => {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    "rep-abstract": true,
    "rep-method": false,
    "rep-results": true,
    "sub-characteristics": false,
    "sub-effects": false,
    "sub-cross-study": false,
    "sub-limitations": true, // Expanded by default per reference design
    "sub-synthesis": false,
    "rep-references": false
  });

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="report-viewport">
      <div className="report-header-banner">
        <div>
          <div className="report-date">{mockReport.date}</div>
          <h2 className="report-headline">{mockReport.title}</h2>
          <p className="report-lead-text">{mockReport.lead}</p>
        </div>
        <button className="toolbar-btn" title="Expand Report View" aria-label="Expand Report">
          <Maximize2 size={18} strokeWidth={1.8} />
        </button>
      </div>

      <div className="report-accordion">
        {/* Section: ABSTRACT */}
        <div className={`accordion-item ${expandedSections["rep-abstract"] ? "expanded" : ""}`}>
          <button 
            className="accordion-trigger" 
            onClick={() => toggleSection("rep-abstract")}
            aria-expanded={expandedSections["rep-abstract"]}
          >
            <span className="accordion-title">ABSTRACT</span>
            <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
          </button>
          <div className="accordion-content">
            <p className="paper-paragraph">{mockReport.abstract}</p>
          </div>
        </div>

        {/* Section: METHOD */}
        <div className={`accordion-item ${expandedSections["rep-method"] ? "expanded" : ""}`}>
          <button 
            className="accordion-trigger" 
            onClick={() => toggleSection("rep-method")}
            aria-expanded={expandedSections["rep-method"]}
          >
            <span className="accordion-title">METHOD</span>
            <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
          </button>
          <div className="accordion-content">
            <p className="paper-paragraph">
              A systematic review protocol following PRISMA-NLP guidelines was deployed. Database queries spanned IEEE Xplore, ACM Digital Library, ACL Anthology, and arXiv (2021-2026). Included studies had to report empirical evaluations on multi-lingual scientific corpora with at least three distinct language families represented.
            </p>
          </div>
        </div>

        {/* Section: RESULT with nested collapsibles */}
        <div className={`accordion-item ${expandedSections["rep-results"] ? "expanded" : ""}`}>
          <button 
            className="accordion-trigger" 
            onClick={() => toggleSection("rep-results")}
            aria-expanded={expandedSections["rep-results"]}
          >
            <span className="accordion-title">RESULT</span>
            <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
          </button>
          <div className="accordion-content">
            
            {/* Characteristics */}
            <div className={`accordion-item ${expandedSections["sub-characteristics"] ? "expanded" : ""}`} style={{ marginBottom: 10 }}>
              <button 
                className="accordion-trigger" 
                onClick={() => toggleSection("sub-characteristics")}
                aria-expanded={expandedSections["sub-characteristics"]}
              >
                <span className="sub-accordion-title" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                  Characteristics of Included Studies
                </span>
                <ChevronDown size={14} strokeWidth={2} className="accordion-chevron" />
              </button>
              <div className="accordion-content">
                <p className="paper-paragraph">
                  The 48 included papers encompass 16 distinct deep learning architectures, with RoBERTa-multilingual and mT5 variants comprising 68% of experiments. Benchmarking was predominantly conducted on scientific abstracts (74%) and full-text conference proceedings (26%).
                </p>
              </div>
            </div>

            {/* Effects */}
            <div className={`accordion-item ${expandedSections["sub-effects"] ? "expanded" : ""}`} style={{ marginBottom: 10 }}>
              <button 
                className="accordion-trigger" 
                onClick={() => toggleSection("sub-effects")}
                aria-expanded={expandedSections["sub-effects"]}
              >
                <span className="sub-accordion-title" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                  Effects
                </span>
                <ChevronDown size={14} strokeWidth={2} className="accordion-chevron" />
              </button>
              <div className="accordion-content">
                <p className="paper-paragraph">
                  Cross-lingual alignment demonstrated statistically significant improvements in retrieval accuracy (p &lt; 0.001). Dense retrieval pipelines consistently outperformed BM25 lexical baselines by an average of 18.4% MRR@10 across cross-lingual evaluation pairs.
                </p>
              </div>
            </div>

            {/* Cross-Study Findings */}
            <div className={`accordion-item ${expandedSections["sub-cross-study"] ? "expanded" : ""}`} style={{ marginBottom: 10 }}>
              <button 
                className="accordion-trigger" 
                onClick={() => toggleSection("sub-cross-study")}
                aria-expanded={expandedSections["sub-cross-study"]}
              >
                <span className="sub-accordion-title" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                  Cross-Study Findings
                </span>
                <ChevronDown size={14} strokeWidth={2} className="accordion-chevron" />
              </button>
              <div className="accordion-content">
                <p className="paper-paragraph">
                  Consensus across 34 studies indicates that intermediate cross-lingual domain adaptation on unlabelled academic corpora prior to downstream fine-tuning closes the performance gap between high-resource and mid-resource languages to under 3.5%.
                </p>
              </div>
            </div>

            {/* Limitations (Expanded by default per reference) */}
            <div className={`accordion-item ${expandedSections["sub-limitations"] ? "expanded" : ""}`} style={{ marginBottom: 10 }}>
              <button 
                className="accordion-trigger" 
                onClick={() => toggleSection("sub-limitations")}
                aria-expanded={expandedSections["sub-limitations"]}
              >
                <span className="sub-accordion-title" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                  Limitations
                </span>
                <ChevronDown size={14} strokeWidth={2} className="accordion-chevron" />
              </button>
              <div className="accordion-content">
                <ul className="bullet-findings-list">
                  <li className="bullet-finding-item">
                    <span className="bullet-dot" />
                    <span>Low statistical power observed in non-English low-resource language subsets (F1 degradation of 14.2% on morphologically complex corpora).</span>
                  </li>
                  <li className="bullet-finding-item">
                    <span className="bullet-dot" />
                    <span>Variations in syntactic parsing depth across multilingual benchmarks (Europarl vs. PubMed multi-lingual subsets).</span>
                  </li>
                  <li className="bullet-finding-item">
                    <span className="bullet-dot" />
                    <span>Divergence in domain-specific technical terminology alignments, requiring specialized sub-word vocabulary expansion.</span>
                  </li>
                  <li className="bullet-finding-item">
                    <span className="bullet-dot" />
                    <span>Sensitivity to cross-lingual embedding alignment drift under varying quantization thresholds.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Synthesis */}
            <div className={`accordion-item ${expandedSections["sub-synthesis"] ? "expanded" : ""}`}>
              <button 
                className="accordion-trigger" 
                onClick={() => toggleSection("sub-synthesis")}
                aria-expanded={expandedSections["sub-synthesis"]}
              >
                <span className="sub-accordion-title" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                  Synthesis
                </span>
                <ChevronDown size={14} strokeWidth={2} className="accordion-chevron" />
              </button>
              <div className="accordion-content">
                <p className="paper-paragraph">
                  The aggregated evidence confirms that multilingual dense representation learning has achieved operational viability for scientific literature search, provided domain vocabulary constraints are addressed during pre-training.
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* Section: REFERENCES */}
        <div className={`accordion-item ${expandedSections["rep-references"] ? "expanded" : ""}`}>
          <button 
            className="accordion-trigger" 
            onClick={() => toggleSection("rep-references")}
            aria-expanded={expandedSections["rep-references"]}
          >
            <span className="accordion-title">REFERENCES</span>
            <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
          </button>
          <div className="accordion-content">
            <p className="paper-paragraph" style={{ whiteSpace: "pre-line" }}>
              [1] Rostova et al. (2026). Cross-Lingual Representation Learning for Multilingual Scientific Literature. Journal of Computational Linguistics.{"\n"}
              [2] Lindqvist & Chen (2025). Multilingual Contrastive Embeddings in Scholarly Search. ACL Proceedings.{"\n"}
              [3] Vance et al. (2025). Interaction Patterns in Multilingual Academic Discovery. ACM TOCHI.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
