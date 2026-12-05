"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { BarChart3, RefreshCw, AlertCircle, CheckCircle2, ShieldCheck, Activity } from "lucide-react";

export default function EvalsPage() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["eval-suite"],
    queryFn: () => apiFetch<any>("/evaluation/suite"),
  });

  const runMutation = useMutation({
    mutationFn: () =>
      apiFetch("/evaluation/suite/run?fast=true", {
        method: "POST",
        timeoutMs: 120000,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["eval-suite"] }),
  });

  const current = data?.data?.current;
  const previous = data?.data?.previous;
  const models = current?.retrieval?.models || {};
  const prevModels = previous?.retrieval?.models || {};

  const headlineModel = models.hybrid_rerank_personalisation;
  const prevHeadline = prevModels.hybrid_rerank_personalisation;

  const formatDelta = (curVal?: number, prevVal?: number) => {
    if (curVal === undefined || prevVal === undefined) return null;
    const diff = curVal - prevVal;
    const sign = diff >= 0 ? "+" : "";
    return `${sign}${diff.toFixed(4)}`;
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            AI Evaluation &amp; Benchmark Suite
            <BarChart3 className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            Measured retrieval, RAG faithfulness, agent tool accuracy, and judge calibration metrics
          </p>
        </div>

        <button
          onClick={() => runMutation.mutate()}
          disabled={runMutation.isPending}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${runMutation.isPending ? "animate-spin" : ""}`} />
          {runMutation.isPending ? "Running Evals..." : "Run Eval Suite"}
        </button>
      </div>

      {isLoading ? (
        <div className="p-12 rounded-2xl glass-card text-center text-xs text-slate-500 dark:text-gray-400">
          Loading evaluation results...
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl glass-card border border-rose-200 dark:border-rose-800 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs text-slate-600 dark:text-gray-400">{(error as Error).message}</p>
        </div>
      ) : !current ? (
        <div className="p-12 rounded-2xl glass-card text-center space-y-3">
          <Activity className="w-10 h-10 text-indigo-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">No evaluation run recorded yet</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Click &quot;Run Eval Suite&quot; above to execute the retrieval, RAG, and agent benchmarks.
          </p>
        </div>
      ) : (
        <>
          {/* Headline Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-6 rounded-2xl glass-card space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Retrieval nDCG@10</span>
              <p className="text-3xl font-extrabold text-indigo-500">{headlineModel?.ndcg_at_10 ?? "-"}</p>
              <p className="text-[11px] text-slate-400">
                95% CI: [{headlineModel?.ndcg_at_10_ci95?.[0]}, {headlineModel?.ndcg_at_10_ci95?.[1]}]
                {formatDelta(headlineModel?.ndcg_at_10, prevHeadline?.ndcg_at_10) && (
                  <span className="ml-2 font-semibold text-emerald-500">
                    ({formatDelta(headlineModel?.ndcg_at_10, prevHeadline?.ndcg_at_10)})
                  </span>
                )}
              </p>
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">RAG Hit / Abstention</span>
              <p className="text-3xl font-extrabold text-emerald-500">
                {Math.round((current.rag?.retrieval_hit_rate ?? 0) * 100)}%
              </p>
              <p className="text-[11px] text-slate-400">
                Abstention acc: {Math.round((current.rag?.abstention_accuracy ?? 0) * 100)}% ({current.rag?.num_cases} cases)
              </p>
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Agent Task Success</span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {Math.round((current.agent?.task_success_rate ?? 0) * 100)}%
              </p>
              <p className="text-[11px] text-slate-400">
                Adversarial refusal: {Math.round((current.agent?.adversarial_refusal_rate ?? 0) * 100)}% ({current.agent?.num_tasks} tasks)
              </p>
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Judge Calibration</span>
              <p className="text-3xl font-extrabold text-amber-500">
                &kappa; = {current.judge_calibration?.cohens_kappa ?? "-"}
              </p>
              <p className="text-[11px] text-slate-400">
                Prompt: {current.judge_calibration?.prompt_version} (n={current.judge_calibration?.sample_size})
              </p>
            </div>
          </div>

          {/* Retrieval Models Comparison Table */}
          <div className="p-6 rounded-2xl glass-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                Retrieval Pipeline Comparison ({current.retrieval?.num_queries} queries, {current.retrieval?.num_profiles} profiles)
              </h2>
              <span className="text-xs text-slate-400">
                Generated {new Date(current.generated_at).toLocaleString()}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-gray-800 text-slate-500 dark:text-gray-400">
                    <th className="pb-3 font-semibold">Pipeline Variant</th>
                    <th className="pb-3 font-semibold">Precision@3</th>
                    <th className="pb-3 font-semibold">Recall@10</th>
                    <th className="pb-3 font-semibold">MRR</th>
                    <th className="pb-3 font-semibold">nDCG@10 (95% CI)</th>
                    <th className="pb-3 font-semibold">Latency p50 / p95</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800/60">
                  {Object.entries(models).map(([name, m]: [string, any]) => (
                    <tr key={name} className="hover:bg-slate-50 dark:hover:bg-gray-800/30">
                      <td className="py-3 font-mono font-bold text-slate-900 dark:text-white">{name}</td>
                      <td className="py-3">{m.precision_at_3}</td>
                      <td className="py-3">{m.recall_at_10}</td>
                      <td className="py-3">{m.mrr}</td>
                      <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400">
                        {m.ndcg_at_10} [{m.ndcg_at_10_ci95?.[0]}, {m.ndcg_at_10_ci95?.[1]}]
                      </td>
                      <td className="py-3 text-slate-500 dark:text-gray-400">
                        {m.latency_p50_ms}ms / {m.latency_p95_ms}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Case Failures */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl glass-card space-y-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                RAG Failure Traces ({current.rag?.failures?.length ?? 0})
              </h3>
              {!current.rag?.failures?.length ? (
                <p className="text-xs text-slate-500 dark:text-gray-400">Zero RAG failures in this run.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {current.rag.failures.map((f: any, idx: number) => (
                    <li key={idx} className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
                      <span className="font-mono font-bold">{f.case_id}</span>: {f.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-500" />
                Agent Failure Traces ({current.agent?.failures?.length ?? 0})
              </h3>
              {!current.agent?.failures?.length ? (
                <p className="text-xs text-slate-500 dark:text-gray-400">Zero Agent failures in this run.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {current.agent.failures.map((f: any, idx: number) => (
                    <li key={idx} className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
                      <span className="font-mono font-bold">{f.task_id}</span> ({f.kind}): {f.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
