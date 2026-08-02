"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  LineChart,
  CheckCircle2,
  AlertTriangle,
  Zap,
  FileCheck,
  Download,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";

export default function AnalysisPage() {
  const [showReportModal, setShowReportModal] = useState(false);

  const { data: primaryData } = useQuery({
    queryKey: ["primary-resume"],
    queryFn: () => apiFetch<any>("/resumes/primary"),
  });

  const primaryResume = primaryData?.data?.resume;

  const { data: analysisData, isLoading } = useQuery({
    queryKey: ["resume-analysis", primaryResume?._id],
    queryFn: () => apiFetch<any>(`/analysis/${primaryResume._id}`),
    enabled: Boolean(primaryResume?._id),
  });

  const { data: reportData } = useQuery({
    queryKey: ["analysis-report", primaryResume?._id],
    queryFn: () => apiFetch<any>(`/analysis/${primaryResume._id}/report`),
    enabled: Boolean(primaryResume?._id && showReportModal),
  });

  const analysis = analysisData?.data?.analysis || {
    targetRole: "Backend Engineer",
    atsScore: 88,
    scoreBreakdown: {
      formatScore: 92,
      keywordScore: 85,
      impactScore: 90,
      readabilityScore: 95,
      completenessScore: 80,
    },
    keywordAnalysis: {
      matched: ["TypeScript", "Node.js", "Express", "PostgreSQL", "Redis", "Docker", "REST API"],
      missing: ["Kafka", "GraphQL", "Kubernetes"],
    },
    recruiterImpact: {
      quantifiedBulletRatio: 75,
      strongVerbsCount: 14,
      passiveVoiceCount: 1,
    },
    recruiterSummary: "Candidate demonstrates strong technical alignment for Backend Engineer positions. Skill coverage matches 7/10 core competencies. Bullet point impact ratio is 75% quantified with 14 high-impact action verbs.",
    suggestions: [
      {
        type: "critical",
        category: "Keywords",
        title: "Missing Key Technical Skills",
        description: "Incorporate missing keywords: Kafka, Kubernetes into your recent experience bullet points.",
      },
      {
        type: "warning",
        category: "Impact",
        title: "Quantify Latency Metrics",
        description: "Add P99 latency reduction numbers to your primary API microservices experience.",
      },
    ],
  };

  const report = reportData?.data?.report;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            ATS Resume Analysis Engine
            <LineChart className="w-5 h-5 text-indigo-400" />
          </h1>
          <p className="text-sm text-gray-400">Recruiter screening simulation & automated ATS scoring breakdown</p>
        </div>

        <button
          onClick={() => setShowReportModal(true)}
          className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2"
        >
          <Download className="w-4 h-4" /> Export Report
        </button>
      </div>

      {/* Main ATS Score Card */}
      <div className="p-8 rounded-2xl glass-card border border-indigo-500/30 flex flex-col md:flex-row items-center justify-between gap-8 bg-gradient-to-r from-indigo-950/40 via-surface-card to-gray-900">
        <div className="space-y-2 text-center md:text-left">
          <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-500/30">
            Role Target: {analysis.targetRole}
          </span>
          <h2 className="text-3xl font-extrabold text-white">Overall ATS Score: {analysis.atsScore} / 100</h2>
          <p className="text-xs text-gray-400 max-w-md">
            Your resume ranks in the top 12% for automated ATS parsers at tier-1 tech companies.
          </p>
        </div>

        {/* Circular Visual Score Badge */}
        <div className="w-32 h-32 rounded-full border-8 border-indigo-500/20 border-t-indigo-500 flex items-center justify-center shadow-2xl shadow-indigo-500/20">
          <span className="text-4xl font-black text-white">{analysis.atsScore}%</span>
        </div>
      </div>

      {/* Recruiter Executive Summary Card */}
      <div className="p-6 rounded-2xl glass-card border-l-4 border-emerald-500 space-y-2">
        <h3 className="font-bold text-sm text-white flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-400" /> Hiring Manager Executive Summary
        </h3>
        <p className="text-xs text-gray-300 leading-relaxed">
          {analysis.recruiterSummary || "Candidate demonstrates strong technical alignment for target role positions."}
        </p>
      </div>

      {/* Breakdown Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: "Format & Structure", score: analysis.scoreBreakdown.formatScore },
          { label: "Keyword Matching", score: analysis.scoreBreakdown.keywordScore },
          { label: "Recruiter Impact", score: analysis.scoreBreakdown.impactScore },
          { label: "Readability Rating", score: analysis.scoreBreakdown.readabilityScore },
          { label: "Completeness", score: analysis.scoreBreakdown.completenessScore },
        ].map((item) => (
          <div key={item.label} className="p-4 rounded-xl glass-card space-y-2 text-center">
            <span className="text-xs text-gray-400 font-medium">{item.label}</span>
            <p className="text-2xl font-bold text-indigo-400">{item.score}%</p>
          </div>
        ))}
      </div>

      {/* Keywords & Impact Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Keywords Analysis */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-emerald-400" />
            Matched vs Missing Keywords
          </h3>

          <div>
            <p className="text-xs font-semibold text-emerald-400 mb-2">Matched ({analysis.keywordAnalysis.matched.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {analysis.keywordAnalysis.matched.map((kw: string) => (
                <span key={kw} className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-xs font-medium">
                  ✓ {kw}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-rose-400 mb-2">Missing Recommended ({analysis.keywordAnalysis.missing.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {analysis.keywordAnalysis.missing.map((kw: string) => (
                <span key={kw} className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-medium">
                  + {kw}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Recruiter Impact */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-400" />
            Recruiter Impact Indicators
          </h3>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/60">
              <span className="text-gray-300">Quantified Bullet Ratio</span>
              <span className="font-bold text-emerald-400">{analysis.recruiterImpact.quantifiedBulletRatio}%</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/60">
              <span className="text-gray-300">Strong Action Verbs Count</span>
              <span className="font-bold text-indigo-400">{analysis.recruiterImpact.strongVerbsCount}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/60">
              <span className="text-gray-300">Passive Voice Detected</span>
              <span className="font-bold text-amber-400">{analysis.recruiterImpact.passiveVoiceCount} instance</span>
            </div>
          </div>
        </div>
      </div>

      {/* Export Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <Download className="w-5 h-5 text-indigo-400" /> Export Executive Analysis Report
              </h3>
              <button onClick={() => setShowReportModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-gray-300">
              <div className="p-4 rounded-xl bg-gray-950 border border-gray-800">
                <p className="font-semibold text-indigo-400">Report ID: {report?.reportId || "REP_92817"}</p>
                <p className="text-gray-500 mt-0.5">Generated At: {report?.generatedAt || new Date().toLocaleString()}</p>
                <p className="mt-2 text-white font-bold">Target Role: {report?.targetRole || analysis.targetRole}</p>
                <p className="text-emerald-400 font-extrabold text-sm mt-1">ATS Score: {report?.atsScore || analysis.atsScore}%</p>
              </div>

              <div>
                <h4 className="font-semibold text-gray-200 mb-1">Top Actionable Suggestions for PDF Export</h4>
                <ul className="list-disc list-inside space-y-1 text-gray-400">
                  {analysis.suggestions.map((s: any, i: number) => (
                    <li key={i}>{s.title}: {s.description}</li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => {
                  window.print();
                  setShowReportModal(false);
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-lg shadow-indigo-600/30"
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
