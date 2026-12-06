"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { Activity, Database, Building2, AlertCircle, CheckCircle2, Clock } from "lucide-react";

export default function StatusPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["public-system-status"],
    queryFn: () => apiFetch<any>("/status"),
  });

  const statusData = data?.data;
  const idx = statusData?.index;
  const llm = statusData?.llm;
  const jobsBySource: Record<string, number> = idx?.jobs_by_source || {};
  const recentRuns: any[] = idx?.recent_runs || [];
  const latestRun = recentRuns[0];

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-200 dark:border-surface-border pb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          System Status &amp; Index Health
          <Activity className="w-5 h-5 text-emerald-500" />
        </h1>
        <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
          Live PostgreSQL + pgvector job index counts, per-source crawl status, and gateway health
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 rounded-2xl glass-card text-center text-xs text-slate-500 dark:text-gray-400">
          Loading live database status...
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl glass-card border border-rose-200 dark:border-rose-800 flex items-center gap-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{(error as Error).message || "Unable to reach backend status endpoint."}</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl glass-card space-y-1 text-xs">
              <span className="text-slate-500 dark:text-gray-400 font-semibold">Backend &amp; MongoDB</span>
              <p className={`text-base font-bold capitalize ${statusData?.gateway === "connected" ? "text-emerald-500" : "text-rose-500"}`}>
                {statusData?.gateway || "unknown"}
              </p>
            </div>
            <div className="p-4 rounded-2xl glass-card space-y-1 text-xs">
              <span className="text-slate-500 dark:text-gray-400 font-semibold">AI Microservice &amp; pgvector</span>
              <p className={`text-base font-bold capitalize ${statusData?.aiService === "connected" ? "text-emerald-500" : "text-amber-500"}`}>
                {statusData?.aiService || "unknown"}
              </p>
            </div>
            <div className="p-4 rounded-2xl glass-card space-y-1 text-xs">
              <span className="text-slate-500 dark:text-gray-400 font-semibold">LLM Provider Mode</span>
              <p className={`text-base font-bold ${llm?.operating_mode === "full_ai" ? "text-emerald-500" : "text-amber-500"}`}>
                {llm?.operating_mode || "deterministic_fallback"}
              </p>
              {llm?.provider && (
                <p className="text-[11px] text-slate-400">
                  {llm.provider} / {llm.model}
                </p>
              )}
            </div>
            <div className="p-4 rounded-2xl glass-card space-y-1 text-xs">
              <span className="text-slate-500 dark:text-gray-400 font-semibold">Circuit Breaker</span>
              <p className={`text-base font-bold ${llm?.circuit_open ? "text-rose-500" : "text-emerald-500"}`}>
                {llm?.circuit_open ? "OPEN (Degraded)" : "Closed (Healthy)"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="p-6 rounded-2xl glass-card space-y-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400 flex items-center gap-1.5">
                <Database className="w-4 h-4 text-indigo-500" /> Active Indexed Jobs
              </span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {(idx?.active_jobs ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400">
                Stale: {idx?.stale_jobs ?? 0} · Closed: {idx?.closed_jobs ?? 0}
              </p>
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-500" /> Tracked Employers
              </span>
              <p className="text-3xl font-extrabold text-emerald-500">
                {idx?.tracked_companies ?? 0}
              </p>
              <p className="text-[11px] text-slate-400">
                Across {Object.keys(jobsBySource).length} live sources
              </p>
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-gray-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-indigo-500" /> Last Crawl Status
              </span>
              <p className="text-2xl font-extrabold text-indigo-500 capitalize">
                {latestRun?.status || "none"}
              </p>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {latestRun?.finished_at
                  ? new Date(latestRun.finished_at).toLocaleString()
                  : "No completed crawl yet"}
              </p>
            </div>
          </div>

          <div className="p-6 rounded-2xl glass-card space-y-4">
            <h2 className="font-bold text-base text-slate-900 dark:text-white">Active Jobs by Source</h2>
            {Object.keys(jobsBySource).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-gray-400">
                No active jobs indexed yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {Object.entries(jobsBySource).map(([source, count]) => (
                  <div
                    key={source}
                    className="p-3 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40"
                  >
                    <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-gray-400">
                      {source}
                    </p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {count.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
