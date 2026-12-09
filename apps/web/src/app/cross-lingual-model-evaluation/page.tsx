"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SlidersHorizontal,
  Zap,
  Award,
  BarChart3,
  CheckCircle2,
  Code2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, logoutUser, User } from "@/lib/auth";
import { projectApi } from "@/services/projectApi";
import type { PipelineStatusResponse } from "@/types/project";

interface ClassifierMetricsBlock {
  accuracy: number;
  macro_f1: number;
  weighted_f1: number;
  per_class: Record<string, { precision: number; recall: number; f1: number; support: number }>;
}

interface RetrievalMetricsBlock {
  n_queries: number;
  recall_at_1: number;
  recall_at_5: number;
  recall_at_10: number;
  mrr_at_10: number;
  ndcg_at_10: number;
  mean_latency_ms: number;
}

interface QuantModeBlock {
  status: string;
  peak_vram_mb?: number;
  perplexity?: number;
  latency_ms_per_token?: number;
  tokens_per_sec?: number;
  rmse_vs_fp16?: number;
  mae_vs_fp16?: number;
}

interface EvalBundle {
  classifier?: {
    labels: string[];
    n_train: number;
    n_test: number;
    n_papers_train: number;
    n_papers_test: number;
    gpu_name?: string;
    baseline_saved_classifier?: ClassifierMetricsBlock;
    finetuned?: ClassifierMetricsBlock;
    contextual_position_fusion?: ClassifierMetricsBlock;
  } | null;
  quant?: {
    gpu_name?: string;
    model_id?: string;
    configs?: Record<string, QuantModeBlock>;
  } | null;
  retrieval?: {
    embedding_model?: string;
    n_papers_test?: number;
    n_indexed_chunks?: number;
    n_queries_total?: number;
    overall?: Record<string, RetrievalMetricsBlock>;
    section_targeted?: Record<string, RetrievalMetricsBlock>;
  } | null;
  subsystems?: {
    math_masking?: {
      n_sentences: number;
      total_entities_masked: number;
      lossless_restoration_rate: number;
      mean_latency_ms: number;
    };
    nli_verifier?: {
      engine: string;
      n_pairs: number;
      accuracy: number;
      macro_f1: number;
      probability_invariant_pass_rate: number;
    };
  } | null;
}

export default function ModelEvaluationPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [evalData, setEvalData] = useState<EvalBundle | null>(null);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineError, setOfflineError] = useState(false);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setOfflineError(false);
    try {
      const [ev, pipe] = await Promise.all([
        projectApi.getEvalResults(),
        projectApi.getPipelineStatus(),
      ]);
      if (!ev && !pipe) {
        setOfflineError(true);
      }
      setEvalData((ev as EvalBundle | null) ?? null);
      setPipelineStatus(pipe);
    } catch {
      setOfflineError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const u = getStoredUser();
    if (u) setUser(u);
    void loadMetrics();
  }, [loadMetrics]);

  const cls = evalData?.classifier;
  const activeCls = cls?.contextual_position_fusion || cls?.finetuned;
  const ret = evalData?.retrieval;
  const quant = evalData?.quant;
  const sub = evalData?.subsystems;
  const retHybridSec = ret?.overall?.hybrid_rrf_section_filter;

  return (
    <div className="w-screen h-screen flex flex-col text-[#141413] overflow-hidden font-sans">
      <Navbar user={user} onLogout={() => { logoutUser(); router.push("/login"); }} />

      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5" />
                Live Measured Evaluation Artifacts (`backend/eval/results/*.json`)
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
              Cross-Lingual Model Evaluation &amp; Hardware Benchmarks
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Empirical held-out metrics loaded directly from `/api/eval/results` and `/api/pipeline/status`.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadMetrics()}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-900 font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <Link
              href="/split-academic-workspace"
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Code2 className="w-4 h-4 text-teal-100" />
              <span>Open LaTeX Workspace</span>
            </Link>
          </div>
        </div>

        {offlineError && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              FastAPI backend is offline or unreachable on `:8000`. Start the backend server (`npm run dev`) to inspect live measured JSON benchmarks.
            </span>
          </div>
        )}

        {/* 3 Live Metric Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex flex-col gap-2">
            <div className="flex items-center gap-2 text-teal-700 font-semibold text-xs">
              <Award className="w-4 h-4" />
              <span>6-Class IMRaD Held-Out F1</span>
            </div>
            <div className="text-3xl font-semibold text-gray-950 tabular-nums">
              {loading ? "Loading..." : activeCls ? `${(activeCls.macro_f1 * 100).toFixed(2)}%` : "NOT MEASURED"}
            </div>
            <div className="text-xs text-gray-500">
              {activeCls && cls
                ? `Accuracy ${(activeCls.accuracy * 100).toFixed(2)}% on n=${cls.n_test} chunks (${cls.n_papers_test} held-out papers)`
                : "Run backend/eval/eval_classifier.py to populate classifier.json."}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex flex-col gap-2">
            <div className="flex items-center gap-2 text-teal-700 font-semibold text-xs">
              <Zap className="w-4 h-4" />
              <span>Hybrid RRF (+Section Filter) R@5</span>
            </div>
            <div className="text-3xl font-semibold text-gray-950 tabular-nums">
              {loading ? "Loading..." : retHybridSec ? `${(retHybridSec.recall_at_5 * 100).toFixed(2)}%` : "NOT MEASURED"}
            </div>
            <div className="text-xs text-gray-500">
              {retHybridSec && ret
                ? `MRR@10 ${(retHybridSec.mrr_at_10 * 100).toFixed(2)}% across ${ret.n_queries_total} held-out queries (${retHybridSec.mean_latency_ms.toFixed(2)} ms/query)`
                : "Run backend/eval/bench_retrieval.py to populate retrieval.json."}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex flex-col gap-2">
            <div className="flex items-center gap-2 text-gray-700 font-semibold text-xs">
              <SlidersHorizontal className="w-4 h-4" />
              <span>Runtime &amp; Math Preservation</span>
            </div>
            <div className="text-2xl font-semibold text-gray-950 mt-1 tabular-nums">
              {loading
                ? "Loading..."
                : sub?.math_masking
                ? `${(sub.math_masking.lossless_restoration_rate * 100).toFixed(1)}% Lossless`
                : pipelineStatus?.gemini.model || "NOT MEASURED"}
            </div>
            <div className="text-xs text-gray-500">
              {pipelineStatus
                ? `VRAM ${pipelineStatus.vram.allocated_mb.toFixed(0)} / ${pipelineStatus.vram.ceiling_mb} MB • Gemini: ${pipelineStatus.gemini.model || "fallback"}`
                : quant?.gpu_name || "Awaiting live runtime telemetry."}
            </div>
          </div>
        </div>

        {/* Live 6-Class Per-Section Breakdown */}
        {activeCls && cls && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-gray-950">
                XLM-RoBERTa 6-Class Held-Out Per-Section Metrics
              </h2>
              <span className="text-xs text-gray-500">
                {cls.gpu_name || "CUDA"} • Baseline Acc {(cls.baseline_saved_classifier?.accuracy ? cls.baseline_saved_classifier.accuracy * 100 : 0).toFixed(2)}%
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 font-medium text-[11px]">
                    <th className="pb-3 pr-4">IMRaD Section Class</th>
                    <th className="pb-3 px-3">Test Support</th>
                    <th className="pb-3 px-3">Precision</th>
                    <th className="pb-3 px-3">Recall</th>
                    <th className="pb-3 px-3">F1-Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {cls.labels.map((lbl) => {
                    const row = activeCls.per_class[lbl];
                    if (!row) return null;
                    return (
                      <tr key={lbl} className="hover:bg-gray-50/80">
                        <td className="py-3 pr-4 font-semibold text-gray-950">{lbl}</td>
                        <td className="py-3 px-3 text-gray-600">{row.support}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{(row.precision * 100).toFixed(2)}%</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{(row.recall * 100).toFixed(2)}%</td>
                        <td className="py-3 px-3 font-mono font-semibold text-teal-700">{(row.f1 * 100).toFixed(2)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Retrieval & Quantization Measured Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-semibold text-base text-gray-950">Retrieval Benchmark (24 Held-Out Papers)</h2>
            {ret?.overall ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 font-medium text-[11px]">
                      <th className="pb-2 pr-3">Mode</th>
                      <th className="pb-2 px-2">Recall@5</th>
                      <th className="pb-2 px-2">MRR@10</th>
                      <th className="pb-2 pl-2">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {Object.entries(ret.overall).map(([mode, m]) => (
                      <tr key={mode}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-gray-900">{mode}</td>
                        <td className="py-2.5 px-2 text-teal-700 font-semibold">{(m.recall_at_5 * 100).toFixed(2)}%</td>
                        <td className="py-2.5 px-2 text-gray-700">{(m.mrr_at_10 * 100).toFixed(2)}%</td>
                        <td className="py-2.5 pl-2 text-gray-500">{m.mean_latency_ms.toFixed(2)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-gray-500">Retrieval results not loaded.</p>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-semibold text-base text-gray-950">
              Hardware Quantization Matrix ({quant?.gpu_name || "CUDA GPU"})
            </h2>
            {quant?.configs ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 font-medium text-[11px]">
                      <th className="pb-2 pr-3">Mode</th>
                      <th className="pb-2 px-2">Peak VRAM</th>
                      <th className="pb-2 px-2">PPL</th>
                      <th className="pb-2 px-2">RMSE vs FP16</th>
                      <th className="pb-2 pl-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {Object.entries(quant.configs).map(([mode, cfg]) => (
                      <tr key={mode}>
                        <td className="py-2.5 pr-3 font-mono font-semibold uppercase text-gray-900">{mode}</td>
                        <td className="py-2.5 px-2 text-gray-700">
                          {cfg.peak_vram_mb != null ? `${cfg.peak_vram_mb.toFixed(1)} MB` : "N/A"}
                        </td>
                        <td className="py-2.5 px-2 text-gray-700">
                          {cfg.perplexity != null ? cfg.perplexity.toFixed(2) : "N/A"}
                        </td>
                        <td className="py-2.5 px-2 text-gray-600">
                          {cfg.rmse_vs_fp16 != null ? cfg.rmse_vs_fp16.toFixed(4) : "0.0000"}
                        </td>
                        <td className="py-2.5 pl-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200">
                            <CheckCircle2 className="w-3 h-3 text-teal-700" />
                            {cfg.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-gray-500">Quantization benchmark results not loaded.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
