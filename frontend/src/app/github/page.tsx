"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Github,
  Star,
  GitFork,
  Code2,
  Compass,
  RefreshCw,
  Award,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Lightbulb,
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
  const connStatus: string = analysis?.connectionStatus || "not_configured";
  const isConnected = analysis && connStatus === "connected";

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            GitHub Intelligence &amp; Portfolio Signals
            <Github className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400">
            Live public GitHub REST API repository scanner, language breakdown, README hygiene &amp; recruiter impact rating
          </p>
        </div>

        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="text"
            placeholder="Enter GitHub handle..."
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && usernameInput.trim() && syncMutation.mutate(usernameInput.trim())}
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
      ) : !isConnected ? (
        <div className="p-12 rounded-2xl glass-card border border-slate-200 dark:border-surface-border text-center space-y-3">
          <Github className="w-10 h-10 text-slate-400 dark:text-gray-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {connStatus === "rate_limited"
              ? "GitHub API Rate Limit Reached"
              : connStatus === "not_found"
                ? `GitHub user "@${analysis?.username}" not found`
                : connStatus === "error"
                  ? "Unable to reach GitHub API"
                  : "No GitHub profile synced yet"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto">
            {analysis?.message ||
              "Enter your public GitHub username above and click Sync to analyze your public repositories, languages, and README quality."}
          </p>
        </div>
      ) : (
        <>
          {/* Recruiter Impact Banner */}
          <div className="p-8 rounded-2xl glass-card border border-indigo-200 dark:border-indigo-500/30 flex flex-col md:flex-row items-center justify-between gap-8 bg-gradient-to-r from-indigo-50/70 via-white to-slate-50 dark:from-indigo-950/40 dark:via-surface-card dark:to-gray-900">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-200 dark:border-indigo-500/30">
                  @{analysis.username}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                  Public Repositories Only
                </span>
              </div>
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
                Recruiter Appeal Rating: {analysis.recruiterImpactScore} / 100
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400">
                {analysis.totalRepos} public repositories · {analysis.totalStars} stars · {analysis.totalForks} forks ·{" "}
                Portfolio Completeness: {analysis.portfolioCompleteness}%
              </p>
            </div>

            <div className="w-28 h-28 rounded-full border-4 border-indigo-200 dark:border-indigo-500/20 border-t-indigo-600 dark:border-t-indigo-500 flex flex-col items-center justify-center shadow-xl shadow-indigo-500/10">
              <Award className="w-6 h-6 text-indigo-600 dark:text-indigo-400 mb-0.5" />
              <span className="text-2xl font-black text-slate-900 dark:text-white">{analysis.recruiterImpactScore}%</span>
            </div>
          </div>

          {/* Languages, Role Fit & Improvement Suggestions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl glass-card space-y-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 className="w-5 h-5 text-indigo-500" />
                Top Languages &amp; Role Alignment
              </h3>
              {Array.isArray(analysis.topLanguages) && analysis.topLanguages.length > 0 ? (
                <div className="space-y-2.5">
                  {analysis.topLanguages.map((lang: { language: string; percentage: number }) => (
                    <div key={lang.language} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-800 dark:text-gray-200">{lang.language}</span>
                        <span className="text-slate-500">{lang.percentage}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-gray-800 overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${lang.percentage}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No primary languages detected across public repositories.</p>
              )}

              {Array.isArray(analysis.roleSuitability) && analysis.roleSuitability.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-gray-800 flex flex-wrap gap-1.5">
                  {analysis.roleSuitability.map((role: string) => (
                    <span
                      key={role}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Compass className="w-3 h-3" /> {role}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 rounded-2xl glass-card space-y-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-5 h-5 text-amber-500" />
                Actionable Portfolio Recommendations
              </h3>
              {Array.isArray(analysis.improvementSuggestions) && analysis.improvementSuggestions.length > 0 ? (
                <ul className="space-y-2 text-xs text-slate-700 dark:text-gray-300">
                  {analysis.improvementSuggestions.map((tip: string, i: number) => (
                    <li
                      key={i}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800"
                    >
                      {tip}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Your public repositories have descriptions, active commits, and clean metadata!</span>
                </div>
              )}
            </div>
          </div>

          {/* Top Repositories Grid */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Analyzed Public Repositories ({(analysis.repositories || []).length})
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(analysis.repositories || []).map((repo: any) => (
                <div key={repo.id || repo.name} className="p-6 rounded-2xl glass-card space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={repo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-base text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5"
                    >
                      {repo.name}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold border border-indigo-500/20">
                      {repo.language || "Unknown"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                    {repo.description || "No repository description provided."}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-gray-400">
                    <span className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-400" /> {repo.stars ?? 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <GitFork className="w-3.5 h-3.5 text-indigo-400" /> {repo.forks ?? 0}
                    </span>
                    <span className={repo.hasReadme ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-slate-400"}>
                      {repo.hasReadme ? "README / Metadata present" : "Missing README/topics"}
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
