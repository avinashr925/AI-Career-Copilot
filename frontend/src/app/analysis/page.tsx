"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/store/useStore";
import {
  LineChart,
  Zap,
  FileCheck,
  Download,
  UserCheck,
  X,
  RefreshCw,
  Loader2,
  AlertCircle,
  Info,
  FileText,
} from "lucide-react";
import Link from "next/link";

export default function AnalysisPage() {
  const queryClient = useQueryClient();
  const { user } = useStore();
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [customRole, setCustomRole] = useState<string>(user?.onboarding?.targetRole || "");
  const [actionError, setActionError] = useState<string>("");

  const { data: resumesData } = useQuery({
    queryKey: ["user-resumes"],
    queryFn: () => apiFetch<any>("/resumes"),
  });
  const resumes = resumesData?.data?.resumes || [];

  const { data: primaryData, isLoading: resumeLoading } = useQuery({
    queryKey: ["primary-resume"],
    queryFn: () => apiFetch<any>("/resumes/primary"),
  });

  const primaryResume = primaryData?.data?.resume;
  const activeResumeId = selectedResumeId || primaryResume?._id;
  const targetRoleParam = customRole.trim() ? `?targetRole=${encodeURIComponent(customRole.trim())}` : "";

  const { data: analysisData, isLoading, error: analysisError } = useQuery({
    queryKey: ["resume-analysis", activeResumeId, customRole.trim()],
    queryFn: () => apiFetch<any>(`/analysis/${activeResumeId}${targetRoleParam}`),
    enabled: Boolean(activeResumeId),
  });

  const { data: reportData } = useQuery({
    queryKey: ["analysis-report", activeResumeId],
    queryFn: () => apiFetch<any>(`/analysis/${activeResumeId}/report`),
    enabled: Boolean(activeResumeId && showReportModal),
  });

  const runAnalysisMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>(`/analysis/run/${activeResumeId}`, {
        method: "POST",
        body: JSON.stringify({ targetRole: customRole.trim() || undefined }),
      }),
    onSuccess: () => {
      setActionError("");
      queryClient.invalidateQueries({ queryKey: ["resume-analysis", activeResumeId] });
      queryClient.invalidateQueries({ queryKey: ["analysis-report", activeResumeId] });
    },
    onError: (err: any) => {
      setActionError(err?.message || "Failed to run diagnostics.");
    },
  });

  const analysis = analysisData?.data?.analysis;
  const report = reportData?.data?.report;

  return (
    <div className="space-y-8 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Resume Compatibility Diagnostics
            <LineChart className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            Internal heuristic diagnostics for structure, keyword coverage, readability, and quantified impact
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {resumes.length > 0 && (
            <select
              value={activeResumeId || ""}
              onChange={(e) => setSelectedResumeId(e.target.value)}
              aria-label="Select resume version to analyze"
              className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-xs text-slate-900 dark:text-white"
            >
              {resumes.map((r: any) => (
                <option key={r._id} value={r._id}>
                  v{r.version} — {r.fileMeta?.originalName || r.fileName || "Resume"}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={customRole}
            onChange={(e) => setCustomRole(e.target.value)}
            placeholder="Target role (e.g. Backend Engineer)"
            aria-label="Target role for keyword diagnostics"
            className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-xs text-slate-900 dark:text-white w-52"
          />

          <button
            type="button"
            onClick={() => runAnalysisMutation.mutate()}
            disabled={!activeResumeId || runAnalysisMutation.isPending}
            className="py-2 px-4 rounded-xl bg-slate-900 dark:bg-gray-800 hover:bg-slate-800 dark:hover:bg-gray-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5"
          >
            {runAnalysisMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Re-run Diagnostics
          </button>

          {analysis && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Report
            </button>
          )}
        </div>
      </div>

      {(actionError || analysisError) && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-red-500/10 border border-rose-200 dark:border-red-500/20 text-rose-700 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError || (analysisError as any)?.message || "Unable to load resume analysis."}</span>
        </div>
      )}

      {resumeLoading || isLoading ? (
        <div className="p-12 rounded-2xl glass-card flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
          <p className="text-xs text-slate-500 dark:text-gray-400">Computing diagnostic breakdown from your parsed resume...</p>
        </div>
      ) : !activeResumeId ? (
        <div className="p-10 rounded-2xl glass-card text-center space-y-3">
          <FileText className="w-10 h-10 text-indigo-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">No Resume Found</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto">
            Upload your first resume in the Resume Workspace to compute heuristic compatibility scores, missing keywords, and action-verb feedback.
          </p>
          <Link
            href="/resumes"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            Go to Resume Workspace
          </Link>
        </div>
      ) : !analysis ? (
        <div className="p-10 rounded-2xl glass-card text-center space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Diagnostics Not Yet Run</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">Click &ldquo;Re-run Diagnostics&rdquo; above to analyze this resume version.</p>
        </div>
      ) : (
        <>
          {/* Main Score Card */}
          <div className="p-8 rounded-2xl glass-card border border-indigo-200 dark:border-indigo-900/50 flex flex-col md:flex-row items-center justify-between gap-8 bg-gradient-to-r from-indigo-50/60 via-white to-slate-50 dark:from-indigo-950/40 dark:via-surface-card dark:to-gray-900 shadow-sm">
            <div className="space-y-2 text-center md:text-left">
              <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-200 dark:border-indigo-500/30">
                Target Role: {analysis.targetRole || customRole || "General Engineering"}
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
                Internal Compatibility Score: {analysis.atsScore ?? 0} / 100
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400 max-w-xl flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                <span>
                  {analysis.scoringMethodology ||
                    "Weighted internal heuristic across structure (20%), role keyword overlap (30%), quantified impact (25%), readability (15%), and completeness (10%). Not an official employer ATS verdict."}
                </span>
              </p>
            </div>

            {/* Circular Score Visual */}
            <div className="w-28 h-28 rounded-full border-8 border-indigo-200 dark:border-indigo-500/20 border-t-indigo-600 dark:border-t-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/10 shrink-0">
              <span className="text-3xl font-black text-slate-900 dark:text-white">{analysis.atsScore ?? 0}%</span>
            </div>
          </div>

          {/* Recruiter Executive Summary Card */}
          {analysis.recruiterSummary && (
            <div className="p-6 rounded-2xl glass-card border-l-4 border-emerald-500 space-y-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-500" /> Diagnostic Executive Summary
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                {analysis.recruiterSummary}
              </p>
            </div>
          )}

          {/* Breakdown Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: "Format & Structure", score: analysis.scoreBreakdown?.formatScore ?? 0 },
              { label: "Keyword Matching", score: analysis.scoreBreakdown?.keywordScore ?? 0 },
              { label: "Impact & Metrics", score: analysis.scoreBreakdown?.impactScore ?? 0 },
              { label: "Readability", score: analysis.scoreBreakdown?.readabilityScore ?? 0 },
              { label: "Completeness", score: analysis.scoreBreakdown?.completenessScore ?? 0 },
            ].map((item) => (
              <div key={item.label} className="p-4 rounded-xl glass-card space-y-2 text-center border border-slate-200 dark:border-gray-800">
                <span className="text-xs text-slate-500 dark:text-gray-400 font-medium">{item.label}</span>
                <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{item.score}%</p>
              </div>
            ))}
          </div>

          {/* Keywords & Impact Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Keywords Analysis */}
            <div className="p-6 rounded-2xl glass-card space-y-4 border border-slate-200 dark:border-surface-border">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-500" />
                Matched vs Missing Keywords
              </h3>

              <div>
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-2">
                  Matched ({analysis.keywordAnalysis?.matched?.length ?? 0})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(analysis.keywordAnalysis?.matched || []).length > 0 ? (
                    analysis.keywordAnalysis.matched.map((kw: string) => (
                      <span
                        key={kw}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
                      >
                        ✓ {kw}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">No role keywords detected yet.</span>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 mb-2">
                  Missing Recommended ({analysis.keywordAnalysis?.missing?.length ?? 0})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(analysis.keywordAnalysis?.missing || []).length > 0 ? (
                    analysis.keywordAnalysis.missing.map((kw: string) => (
                      <span
                        key={kw}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
                      >
                        + {kw}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">No critical target-role keywords missing.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Recruiter Impact */}
            <div className="p-6 rounded-2xl glass-card space-y-4 border border-slate-200 dark:border-surface-border">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                Impact &amp; Clarity Signals
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
                  <span className="text-slate-600 dark:text-gray-300">Quantified Bullet Ratio</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {analysis.recruiterImpact?.quantifiedBulletRatio ?? 0}%
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
                  <span className="text-slate-600 dark:text-gray-300">Strong Action Verbs Count</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {analysis.recruiterImpact?.strongVerbsCount ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
                  <span className="text-slate-600 dark:text-gray-300">Passive Voice Instances</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {analysis.recruiterImpact?.passiveVoiceCount ?? 0}
                  </span>
                </div>
              </div>

              {Array.isArray(analysis.suggestions) && analysis.suggestions.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-gray-300">Actionable Improvements</p>
                  {analysis.suggestions.slice(0, 4).map((s: any, i: number) => (
                    <div key={i} className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-900/40 border border-slate-200 dark:border-gray-800 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.title}</p>
                      <p className="text-slate-500 dark:text-gray-400 mt-0.5">{s.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Export Report Modal */}
      {showReportModal && analysis && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Export analysis report"
        >
          <div className="w-full max-w-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-4">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <Download className="w-5 h-5 text-indigo-500" /> Export Diagnostic Analysis Report
              </h3>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                aria-label="Close report modal"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-600 dark:text-gray-300">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800">
                <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                  Report ID: {report?.reportId || activeResumeId}
                </p>
                <p className="text-slate-400 dark:text-gray-500 mt-0.5">
                  Generated At: {report?.generatedAt ? new Date(report.generatedAt).toLocaleString() : new Date().toLocaleString()}
                </p>
                <p className="mt-2 text-slate-900 dark:text-white font-bold">
                  Target Role: {report?.targetRole || analysis.targetRole}
                </p>
                <p className="text-emerald-600 dark:text-emerald-400 font-extrabold text-sm mt-1">
                  Diagnostic Score: {report?.atsScore ?? analysis.atsScore}%
                </p>
              </div>

              {Array.isArray(analysis.suggestions) && analysis.suggestions.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-gray-200 mb-1">Top Actionable Recommendations:</h4>
                  <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-gray-400">
                    {analysis.suggestions.map((s: any, i: number) => (
                      <li key={i}>{s.title}: {s.description}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  window.print();
                  setShowReportModal(false);
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md shadow-indigo-600/30"
              >
                Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
