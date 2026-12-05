"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Github,
  Star,
  GitFork,
  ShieldCheck,
  Cpu,
  RefreshCw,
  Award,
  AlertCircle,
} from "lucide-react";

export default function GitHubPage() {
  const queryClient = useQueryClient();
  const [usernameInput, setUsernameInput] = useState("");

  const { data: analysisData, isLoading, error } = useQuery({
    queryKey: ["github-analysis"],
    queryFn: () => apiFetch<any>("/github/analysis"),
  });

  const syncMutation = useMutation({
    mutationFn: (username: string) =>
      apiFetch<any>("/github/sync", {
        method: "POST",
        body: JSON.stringify({ githubUsername: username }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github-analysis"] });
    },
  });

  const analysis = analysisData?.data?.analysis || null;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            GitHub Intelligence & Code Quality Analysis
            <Github className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400">
            Public repository scanner, test coverage estimator, security audit & recruiter appeal rating
          </p>
        </div>

        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="text"
            placeholder="Enter GitHub handle..."
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            className="bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={() => usernameInput.trim() && syncMutation.mutate(usernameInput.trim())}
            disabled={syncMutation.isPending || !usernameInput.trim()}
            className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`} /> Sync
          </button>
        </div>
      </div>

      {syncMutation.isError && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{(syncMutation.error as Error).message || "Failed to sync GitHub profile."}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-12 rounded-2xl glass-card text-center text-xs text-slate-500 dark:text-gray-400">
          Loading GitHub analysis...
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl glass-card border border-rose-200 dark:border-rose-800 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs text-slate-600 dark:text-gray-400">{(error as Error).message}</p>
        </div>
      ) : !analysis ? (
        <div className="p-12 rounded-2xl glass-card border border-slate-200 dark:border-surface-border text-center space-y-3">
          <Github className="w-10 h-10 text-slate-400 dark:text-gray-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">No GitHub profile synced yet</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto">
            Enter your public GitHub username above and click Sync to analyze your repositories, languages, and code quality.
          </p>
        </div>
      ) : (
        <>
          {/* Recruiter Impact Banner */}
          <div className="p-8 rounded-2xl glass-card border border-indigo-200 dark:border-indigo-500/30 flex flex-col md:flex-row items-center justify-between gap-8 bg-gradient-to-r from-indigo-50/70 via-white to-slate-50 dark:from-indigo-950/40 dark:via-surface-card dark:to-gray-900">
            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-200 dark:border-indigo-500/30">
                Profile: @{analysis.username}
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
                Recruiter Appeal Rating: {analysis.recruiterImpactScore} / 100
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400">
                Evaluated across {analysis.totalRepos} public repositories and {analysis.totalStars} stargazers.
              </p>
            </div>

            <div className="w-28 h-28 rounded-full border-4 border-indigo-200 dark:border-indigo-500/20 border-t-indigo-600 dark:border-t-indigo-500 flex flex-col items-center justify-center shadow-xl shadow-indigo-500/10">
              <Award className="w-6 h-6 text-indigo-600 dark:text-indigo-400 mb-0.5" />
              <span className="text-2xl font-black text-slate-900 dark:text-white">{analysis.recruiterImpactScore}%</span>
            </div>
          </div>

          {/* Security & Architecture Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {analysis.securityAnalysis && (
              <div className="p-6 rounded-2xl glass-card space-y-4">
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  Static Security Audit ({analysis.securityAnalysis.securityScore}% Score)
                </h3>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-2 text-xs">
                  <p className="text-emerald-600 dark:text-emerald-400 font-semibold">{analysis.securityAnalysis.riskSummary}</p>
                  <p className="text-slate-500 dark:text-gray-400">Total Scanned Files: {analysis.securityAnalysis.scannedFilesCount}</p>
                  <p className="text-slate-500 dark:text-gray-400">Hardcoded Secrets Leaked: {analysis.securityAnalysis.hardcodedSecretsFound}</p>
                </div>
              </div>
            )}

            <div className="p-6 rounded-2xl glass-card space-y-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-indigo-400" />
                Detected Architecture Patterns
              </h3>
              <div className="space-y-2">
                {(analysis.architecturePatterns || []).map((pat: string) => (
                  <div
                    key={pat}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 text-xs font-semibold text-slate-800 dark:text-gray-200"
                  >
                    {pat}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Repositories Grid */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Analyzed Repositories ({(analysis.repositories || []).length})
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(analysis.repositories || []).map((repo: any) => (
                <div key={repo.id || repo.name} className="p-6 rounded-2xl glass-card space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">{repo.name}</h3>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold border border-indigo-500/20">
                      {repo.codeQualityScore}/100 Quality
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">{repo.description}</p>
                  <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-gray-400">
                    <span className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-400" /> {repo.stars}
                    </span>
                    <span className="flex items-center gap-1">
                      <GitFork className="w-3.5 h-3.5 text-indigo-400" /> {repo.forks}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {repo.testCoverageEstimate}% Est. Test Coverage
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
