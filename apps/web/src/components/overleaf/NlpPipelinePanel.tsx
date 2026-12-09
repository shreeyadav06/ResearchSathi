"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PipelineStatusResponse,
  ReferenceBlock,
  ReferenceDetail,
} from "@/types/project";
import { projectApi } from "@/services/projectApi";
import { Activity, Cpu, Languages, Layers, RefreshCw, X } from "lucide-react";

const IMRAD_CLASSES = [
  "ABSTRACT",
  "INTRODUCTION",
  "METHODOLOGY",
  "RESULTS",
  "DISCUSSION",
  "LIMITATIONS",
] as const;

const SECTION_BADGE_STYLES: Record<string, { bg: string; fg: string }> = {
  ABSTRACT: { bg: "#F5D0A9", fg: "#141413" },
  INTRODUCTION: { bg: "#C8E6C9", fg: "#141413" },
  METHODOLOGY: { bg: "#BBDEFB", fg: "#141413" },
  RESULTS: { bg: "#E1BEE7", fg: "#141413" },
  DISCUSSION: { bg: "#FFF3B0", fg: "#141413" },
  LIMITATIONS: { bg: "#FFCDD2", fg: "#141413" },
  UNCLASSIFIED: { bg: "#E5DFD3", fg: "#4A443A" },
};

function normalizeSectionClass(raw?: string | null): string {
  const up = (raw || "").trim().toUpperCase();
  for (const cls of IMRAD_CLASSES) {
    if (up === cls || up.includes(cls)) return cls;
  }
  return up || "UNCLASSIFIED";
}

interface NlpPipelinePanelProps {
  detail?: ReferenceDetail | null;
  mode: "chunks" | "pipeline";
  loadingDetail?: boolean;
  onClose?: () => void;
}

export const NlpPipelinePanel: React.FC<NlpPipelinePanelProps> = ({
  detail,
  mode,
  loadingDetail = false,
  onClose,
}) => {
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [showTranslatedMap, setShowTranslatedMap] = useState<Record<string, boolean>>({});
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setSectionFilter("ALL");
    setShowTranslatedMap({});
  }, [detail?.id]);

  const loadPipelineStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await projectApi.getPipelineStatus();
      if (mountedRef.current) {
        setPipelineStatus(st);
      }
    } finally {
      if (mountedRef.current) {
        setStatusLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPipelineStatus();
  }, [loadPipelineStatus]);

  // Prefer text/list/heading/table/caption blocks; fallback to sections if blocks are absent
  const normalizedChunks = useMemo(() => {
    const blocks: ReferenceBlock[] = detail?.blocks || [];
    if (blocks.length > 0) {
      return blocks
        .filter((b) => (b.text || b.caption || "").trim().length > 0)
        .map((b, idx) => {
          const cls = normalizeSectionClass(b.section);
          return {
            id: b.id || `chunk-${idx}`,
            text: (b.text || b.caption || "").trim(),
            translatedText: b.translated_text,
            page: b.page || 1,
            sectionClass: cls,
            sectionSource: b.section_source || "unclassified",
            sectionConfidence: b.section_confidence ?? 0,
            language: (b.source_language || detail?.languages?.[0] || "EN").toUpperCase(),
            mathCount: b.math_entities_preserved ?? 0,
            blockType: b.type,
          };
        });
    }
    return (detail?.sections || []).map((s, idx) => {
      const cls = normalizeSectionClass(s.section_class || s.label);
      return {
        id: s.id || `sec-${idx}`,
        text: (s.content || "").trim(),
        translatedText: s.translated_content,
        page: s.page || 1,
        sectionClass: cls,
        sectionSource: (s.section_source as "heading" | "xlmr" | "unclassified") || "heading",
        sectionConfidence: s.section_confidence ?? 1.0,
        language: (s.source_language || detail?.languages?.[0] || "EN").toUpperCase(),
        mathCount: 0,
        blockType: "text",
      };
    });
  }, [detail]);

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cls of IMRAD_CLASSES) counts[cls] = 0;
    if (detail?.nlpSummary?.section_counts) {
      for (const cls of IMRAD_CLASSES) {
        counts[cls] = Number(detail.nlpSummary.section_counts[cls] || 0);
      }
      return counts;
    }
    for (const ch of normalizedChunks) {
      if (ch.sectionClass in counts) counts[ch.sectionClass] += 1;
    }
    return counts;
  }, [detail?.nlpSummary, normalizedChunks]);

  const sourceCounts = useMemo(() => {
    if (detail?.nlpSummary?.source_counts) {
      return detail.nlpSummary.source_counts;
    }
    const counts = { heading: 0, xlmr: 0, unclassified: 0 };
    for (const ch of normalizedChunks) {
      if (ch.sectionSource === "heading") counts.heading += 1;
      else if (ch.sectionSource === "xlmr") counts.xlmr += 1;
      else counts.unclassified += 1;
    }
    return counts;
  }, [detail?.nlpSummary, normalizedChunks]);

  const filteredChunks = useMemo(() => {
    if (sectionFilter === "ALL") return normalizedChunks;
    return normalizedChunks.filter((c) => c.sectionClass === sectionFilter);
  }, [normalizedChunks, sectionFilter]);

  const maxSectionCount = Math.max(1, ...Object.values(sectionCounts));
  const detectedLang = (detail?.nlpSummary?.detected_language || detail?.languages?.[0] || "EN").toUpperCase();
  const translatedChunksCount =
    detail?.nlpSummary?.translated_chunks ?? normalizedChunks.filter((c) => Boolean(c.translatedText)).length;
  const mathEntitiesCount =
    detail?.nlpSummary?.math_entities_preserved_count ??
    normalizedChunks.reduce((acc, c) => acc + (c.mathCount || 0), 0);

  return (
    <div
      style={{
        background: "#EEE4D1",
        color: "#141413",
        height: "100%",
        overflowY: "auto",
        padding: "16px",
        fontFamily: "var(--font-sans, system-ui, sans-serif)",
      }}
    >
      {onClose && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: "12px",
            marginBottom: "14px",
            borderBottom: "2.5px solid #141413",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Layers size={18} color="#C4452D" />
            <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 900, letterSpacing: "-0.01em" }}>
              Multilingual NLP Pipeline
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close NLP Pipeline"
            style={{
              background: "#FFFFFF",
              border: "2px solid #141413",
              borderRadius: "4px",
              padding: "4px",
              cursor: "pointer",
              boxShadow: "2px 2px 0 #141413",
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {mode === "chunks" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {/* Section Filter Bar */}
          <div
            style={{
              background: "#FFFFFF",
              border: "2.5px solid #141413",
              borderRadius: "6px",
              padding: "10px 12px",
              boxShadow: "3px 3px 0 #141413",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span style={{ fontSize: "11px", fontWeight: 900, textTransform: "uppercase", marginRight: "4px" }}>
              Filter Section:
            </span>
            <button
              type="button"
              onClick={() => setSectionFilter("ALL")}
              style={{
                padding: "4px 9px",
                fontSize: "11px",
                fontWeight: 800,
                border: "2px solid #141413",
                borderRadius: "4px",
                cursor: "pointer",
                background: sectionFilter === "ALL" ? "#C4452D" : "#EEE4D1",
                color: sectionFilter === "ALL" ? "#FFFFFF" : "#141413",
              }}
            >
              ALL ({normalizedChunks.length})
            </button>
            {IMRAD_CLASSES.map((cls) => {
              const active = sectionFilter === cls;
              const badge = SECTION_BADGE_STYLES[cls];
              const count = normalizedChunks.filter((c) => c.sectionClass === cls).length;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSectionFilter(cls)}
                  style={{
                    padding: "4px 9px",
                    fontSize: "11px",
                    fontWeight: 800,
                    border: "2px solid #141413",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: active ? "#141413" : badge.bg,
                    color: active ? "#FFFFFF" : badge.fg,
                  }}
                >
                  {cls} ({count})
                </button>
              );
            })}
          </div>

          {loadingDetail && (
            <div style={{ fontSize: "12px", fontWeight: 700, padding: "12px" }}>
              Loading annotated NLP chunks...
            </div>
          )}

          {!loadingDetail && filteredChunks.length === 0 && (
            <div
              style={{
                background: "#FFFFFF",
                border: "2px solid #141413",
                borderRadius: "6px",
                padding: "16px",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              No chunks match filter &ldquo;{sectionFilter}&rdquo;.
            </div>
          )}

          {/* Chunk Cards */}
          {filteredChunks.map((ch) => {
            const badge = SECTION_BADGE_STYLES[ch.sectionClass] || SECTION_BADGE_STYLES.UNCLASSIFIED;
            const pct = Math.round((ch.sectionConfidence || 0) * 1000) / 10;
            const hoverTitle =
              ch.sectionSource === "xlmr"
                ? `Confidence: ${pct}% (classified by XLM-RoBERTa)`
                : ch.sectionSource === "heading"
                  ? "Confidence: 100% (matched by PDF heading detector)"
                  : "Classifier unavailable — unclassified";
            const showTranslated = Boolean(showTranslatedMap[ch.id] && ch.translatedText);

            return (
              <div
                key={ch.id}
                style={{
                  background: "#FFFFFF",
                  border: "2px solid #141413",
                  borderRadius: "6px",
                  padding: "11px 13px",
                  boxShadow: "3px 3px 0 #141413",
                  display: "flex",
                  flexDirection: "column",
                  gap: "7px",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                  <span
                    title={hoverTitle}
                    style={{
                      background: badge.bg,
                      color: badge.fg,
                      border: "2px solid #141413",
                      borderRadius: "4px",
                      padding: "2px 7px",
                      fontSize: "10.5px",
                      fontWeight: 900,
                      letterSpacing: "0.02em",
                      cursor: "help",
                    }}
                  >
                    {ch.sectionClass}
                  </span>
                  <span
                    title={hoverTitle}
                    style={{
                      background: ch.sectionSource === "xlmr" ? "#141413" : "#EEE4D1",
                      color: ch.sectionSource === "xlmr" ? "#FFFFFF" : "#141413",
                      border: "1.5px solid #141413",
                      borderRadius: "4px",
                      padding: "2px 6px",
                      fontSize: "10px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                    }}
                  >
                    {ch.sectionSource === "xlmr" ? `XLM-R ${pct}%` : ch.sectionSource}
                  </span>
                  <span
                    style={{
                      background: "#EEE4D1",
                      border: "1.5px solid #141413",
                      borderRadius: "4px",
                      padding: "2px 6px",
                      fontSize: "10px",
                      fontWeight: 900,
                    }}
                  >
                    {ch.language}
                  </span>
                  <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#4A443A" }}>
                    Page {ch.page}
                  </span>
                  {ch.mathCount > 0 && (
                    <span
                      style={{
                        background: "#FFF3B0",
                        border: "1.5px solid #141413",
                        borderRadius: "4px",
                        padding: "2px 6px",
                        fontSize: "10px",
                        fontWeight: 800,
                      }}
                    >
                      {ch.mathCount} math preserved
                    </span>
                  )}
                  {ch.translatedText && (
                    <button
                      type="button"
                      onClick={() =>
                        setShowTranslatedMap((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                      }
                      style={{
                        marginLeft: "auto",
                        background: "#FFFFFF",
                        border: "1.5px solid #141413",
                        borderRadius: "4px",
                        padding: "2px 7px",
                        fontSize: "10px",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {showTranslated ? "Show Original" : "Show Translation"}
                    </button>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.5, color: "#141413" }}>
                  {showTranslated ? ch.translatedText : ch.text}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Current Paper NLP Metrics */}
          {detail ? (
            <div
              style={{
                background: "#FFFFFF",
                border: "2.5px solid #141413",
                borderRadius: "6px",
                padding: "14px",
                boxShadow: "4px 4px 0 #141413",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 800, color: "#4A443A", textTransform: "uppercase" }}>
                    Active Paper Analysis
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: 900 }}>{detail.title}</div>
                </div>
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      background: "#C4452D",
                      color: "#FFFFFF",
                      border: "2px solid #141413",
                      borderRadius: "4px",
                      padding: "3px 8px",
                      fontSize: "11px",
                      fontWeight: 900,
                    }}
                  >
                    <Languages size={12} />
                    Lang: {detectedLang}
                  </span>
                </div>
              </div>

              {/* KPI Strip */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))", gap: "8px" }}>
                <div style={{ background: "#EEE4D1", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, textTransform: "uppercase" }}>Heading Labels</div>
                  <div style={{ fontSize: "18px", fontWeight: 900 }}>{sourceCounts.heading}</div>
                </div>
                <div style={{ background: "#BBDEFB", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, textTransform: "uppercase" }}>XLM-RoBERTa Labels</div>
                  <div style={{ fontSize: "18px", fontWeight: 900 }}>{sourceCounts.xlmr}</div>
                </div>
                <div style={{ background: "#C8E6C9", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, textTransform: "uppercase" }}>Translated Chunks</div>
                  <div style={{ fontSize: "18px", fontWeight: 900 }}>{translatedChunksCount}</div>
                </div>
                <div style={{ background: "#FFF3B0", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, textTransform: "uppercase" }}>Math Entities Saved</div>
                  <div style={{ fontSize: "18px", fontWeight: 900 }}>{mathEntitiesCount}</div>
                </div>
              </div>

              {/* Real Chunks-per-Section Bar Chart */}
              <div>
                <div style={{ fontSize: "11px", fontWeight: 900, textTransform: "uppercase", marginBottom: "8px" }}>
                  Chunks per IMRaD Section (Real Count)
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {IMRAD_CLASSES.map((cls) => {
                    const cnt = sectionCounts[cls] || 0;
                    const widthPct = Math.round((cnt / maxSectionCount) * 100);
                    const badge = SECTION_BADGE_STYLES[cls];
                    return (
                      <div key={cls} style={{ display: "grid", gridTemplateColumns: "110px 1fr 36px", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "10.5px", fontWeight: 900 }}>{cls}</span>
                        <div style={{ height: "16px", background: "#EEE4D1", border: "1.5px solid #141413", borderRadius: "3px", overflow: "hidden" }}>
                          <div
                            style={{
                              height: "100%",
                              width: `${widthPct}%`,
                              background: cnt > 0 ? badge.bg : "transparent",
                              borderRight: cnt > 0 && widthPct < 100 ? "1.5px solid #141413" : "none",
                              transition: "width 0.25s ease",
                            }}
                          />
                        </div>
                        <span style={{ fontSize: "11px", fontWeight: 900, textAlign: "right" }}>{cnt}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                background: "#FFFFFF",
                border: "2px solid #141413",
                borderRadius: "6px",
                padding: "12px 14px",
                boxShadow: "3px 3px 0 #141413",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              Select any uploaded reference PDF in the explorer to inspect per-paper language detection, section bar chart, XLM-RoBERTa vs. heading labeling breakdown, and math preservation counts.
            </div>
          )}

          {/* Live Backend Pipeline Status */}
          <div
            style={{
              background: "#FFFFFF",
              border: "2.5px solid #141413",
              borderRadius: "6px",
              padding: "14px",
              boxShadow: "4px 4px 0 #141413",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 900, textTransform: "uppercase" }}>
                <Cpu size={14} color="#C4452D" />
                <span>
                  Backend Model Runtime Status (<code>/api/pipeline/status</code>)
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                {pipelineStatus?.vram && (
                  <span style={{ fontSize: "10.5px", fontWeight: 800, background: "#EEE4D1", border: "1.5px solid #141413", borderRadius: "4px", padding: "2px 6px" }}>
                    VRAM: {pipelineStatus.vram.allocated_mb} / {pipelineStatus.vram.ceiling_mb} MB
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void loadPipelineStatus()}
                  disabled={statusLoading}
                  aria-label="Refresh backend pipeline status"
                  title="Refresh backend status"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    background: "#EEE4D1",
                    color: "#141413",
                    border: "1.5px solid #141413",
                    borderRadius: "4px",
                    padding: "2px 7px",
                    cursor: statusLoading ? "not-allowed" : "pointer",
                  }}
                >
                  <RefreshCw size={11} className={statusLoading ? "animate-spin" : ""} />
                  <span>{statusLoading ? "Refreshing" : "Refresh"}</span>
                </button>
              </div>
            </div>

            {statusLoading && !pipelineStatus ? (
              <div style={{ fontSize: "12px", fontWeight: 700 }}>Probing backend pipeline status...</div>
            ) : pipelineStatus ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "8px" }}>
                <div style={{ background: "#EEE4D1", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 900 }}>XLM-RoBERTa Classifier</div>
                  <div style={{ fontSize: "11px", fontWeight: 700, marginTop: "2px" }}>
                    Status: <strong>{pipelineStatus.xlm_roberta.status}</strong> ({pipelineStatus.xlm_roberta.device || "none"} / {pipelineStatus.xlm_roberta.quant || "n/a"})
                  </div>
                </div>
                <div style={{ background: "#EEE4D1", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 900 }}>DeBERTa-v3 NLI Verifier</div>
                  <div style={{ fontSize: "11px", fontWeight: 700, marginTop: "2px" }}>
                    Status: <strong>{pipelineStatus.deberta_nli.status}</strong> ({pipelineStatus.deberta_nli.model || "n/a"})
                  </div>
                </div>
                <div style={{ background: "#EEE4D1", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 900 }}>Gemini Generation</div>
                  <div style={{ fontSize: "11px", fontWeight: 700, marginTop: "2px" }}>
                    Status: <strong>{pipelineStatus.gemini.status}</strong> ({pipelineStatus.gemini.model || "no key"})
                  </div>
                </div>
                <div style={{ background: "#EEE4D1", border: "2px solid #141413", borderRadius: "4px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 900 }}>Hybrid Dense+BM25 Retriever</div>
                  <div style={{ fontSize: "11px", fontWeight: 700, marginTop: "2px" }}>
                    Status: <strong>{pipelineStatus.retriever.status}</strong> ({pipelineStatus.retriever.indexed_chunks} chunks)
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: "12px", fontWeight: 700 }}>
                Could not reach <code>/api/pipeline/status</code> (backend offline).
              </div>
            )}

            {pipelineStatus?.classifier_eval?.finetuned && (
              <div style={{ fontSize: "11px", fontWeight: 700, background: "#FFF3B0", border: "1.5px solid #141413", borderRadius: "4px", padding: "7px 9px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Activity size={13} />
                <span>
                  Measured Benchmark (<code>classifier.json</code>, n_test={pipelineStatus.classifier_eval.n_test}):{" "}
                  Accuracy <strong>{((pipelineStatus.classifier_eval.finetuned.accuracy || 0) * 100).toFixed(1)}%</strong>,{" "}
                  Macro-F1 <strong>{(pipelineStatus.classifier_eval.finetuned.macro_f1 || 0).toFixed(4)}</strong>{" "}
                  on {pipelineStatus.classifier_eval.gpu_name}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
