"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import {
  Compass,
  Building2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Target,
  BookOpen,
  Upload,
} from "lucide-react";

interface TargetCompany {
  company: string;
  matchPercentage: number;
  missingSkills: string[];
  matchedSkills?: string[];
}

interface DomainCluster {
  domain: string;
  coveragePercentage: number;
  matchedSkillsCount: number;
  totalDomainSkills: number;
  matchedSkills: string[];
}

interface RoadmapPhase {
  milestoneId?: string;
  step: number;
  title: string;
  timeline: string;
  status: string;
  completed?: boolean;
  deliverable: string;
}

export default function CareerPage() {
  const queryClient = useQueryClient();
  const [selectedRole, setSelectedRole] = useState("Backend Engineer");
  const roleParam = encodeURIComponent(selectedRole);

  const { data: scoreData, isLoading: scoreLoading, error: scoreError } = useQuery({
    queryKey: ["career-score", selectedRole],
    queryFn: () => apiFetch<any>(`/career/score?role=${roleParam}`),
  });

  const { data: matrixData, isLoading: matrixLoading } = useQuery({
    queryKey: ["skill-gap", selectedRole],
    queryFn: () => apiFetch<any>(`/career/skill-gap?role=${roleParam}`),
  });

  const { data: mlFitData, isLoading: mlLoading } = useQuery({
    queryKey: ["ml-predict-fit"],
    queryFn: () => apiFetch<any>("/ml/predict-fit"),
  });

  const { data: roadmapData, isLoading: roadmapLoading } = useQuery({
    queryKey: ["roadmap", selectedRole],
    queryFn: () => apiFetch<any>(`/career/roadmap?role=${roleParam}`),
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: ({ milestoneId, completed }: { milestoneId: string; completed: boolean }) =>
      apiFetch("/career/roadmap/milestone", {
        method: "PATCH",
        body: JSON.stringify({
          targetRole: roadmapData?.data?.targetRole || selectedRole,
          milestoneId,
          completed,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roadmap", selectedRole] });
    },
  });

  const score = scoreData?.data;
  const companies: TargetCompany[] = matrixData?.data?.targetCompanies ?? [];
  const clusters: DomainCluster[] = mlFitData?.data?.clusters ?? [];
  const hasResume: boolean = mlFitData?.data?.hasResume ?? true;
  const roadmapPhases: RoadmapPhase[] = roadmapData?.data?.phases ?? [];

  if (scoreError) {
    return (
      <div className="max-w-4xl mx-auto p-8 rounded-2xl glass-card border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Unable to load career intelligence</h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {(scoreError as Error).message || "Please try refreshing the page."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Skill Gap Matrix & Roadmap
            <Compass className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            Compare your parsed resume skills against target roles and track your preparation roadmap
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-gray-400 font-medium">Target Role:</span>
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            aria-label="Target role for skill gap and roadmap"
            className="py-1.5 px-3 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="Backend Engineer">Backend Engineer</option>
            <option value="Full-Stack Developer">Full-Stack Developer</option>
            <option value="AI/ML Engineer">AI/ML Engineer</option>
            <option value="Frontend Engineer">Frontend Engineer</option>
            <option value="DevOps / SRE">DevOps / SRE</option>
          </select>
        </div>
      </div>

      {/* Empty state if no resume uploaded */}
      {!mlLoading && !hasResume && (
        <div className="p-6 rounded-2xl glass-card border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Upload your resume to unlock personalized skill analysis</h2>
            <p className="text-xs text-slate-600 dark:text-gray-400">
              Your domain coverage and role fit scores are computed directly from your primary resume.
            </p>
          </div>
          <Link
            href="/resumes"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <Upload className="w-3.5 h-3.5" /> Upload Resume
          </Link>
        </div>
      )}

      {/* Top Banner: Readiness Rating */}
      <div className="p-6 rounded-2xl glass-card border border-indigo-200 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-50/50 via-white to-slate-50 dark:from-indigo-950/20 dark:via-surface-card dark:to-gray-900 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-sm">
        {scoreLoading ? (
          <div className="h-14 w-64 bg-slate-200 dark:bg-gray-800 rounded-xl animate-pulse" />
        ) : score ? (
          <>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                Placement Readiness Rating
              </span>
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  Overall Domain Match: {score.overallCareerScore}%
                </h2>
                <p className="text-xs text-slate-600 dark:text-gray-400">
                  Targeting {score.targetRole || selectedRole}
                  {typeof score.percentileVsPeers === "number" ? ` • ${score.percentileVsPeers}th percentile` : ""}
                </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Computed from Profile
              </span>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-gray-400">No career score data available yet.</p>
        )}
      </div>

      {/* Domain Skill Coverage Breakdown */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-indigo-500" />
            Domain Skill Coverage ({clusters.length} Domains)
          </h3>
        </div>

        <div className="rounded-2xl glass-card border border-slate-200 dark:border-surface-border overflow-hidden shadow-sm">
          {mlLoading ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-gray-400">Loading domain coverage...</div>
          ) : clusters.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-gray-400">
              No skill clusters available. Upload a resume with parsed skills to view domain coverage.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-gray-900/80 border-b border-slate-200 dark:border-gray-800 text-slate-500 dark:text-gray-400 font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Domain</th>
                    <th className="py-3 px-4">Matched Skills</th>
                    <th className="py-3 px-4">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800/60">
                  {clusters.map((cluster) => (
                    <tr key={cluster.domain} className="hover:bg-slate-50/50 dark:hover:bg-gray-800/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{cluster.domain}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-gray-400">
                        {cluster.matchedSkills.length > 0 ? cluster.matchedSkills.join(", ") : "None matched yet"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cluster.coveragePercentage >= 70
                                  ? "bg-emerald-500"
                                  : cluster.coveragePercentage >= 40
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${cluster.coveragePercentage}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-700 dark:text-gray-300">
                            {cluster.coveragePercentage}% ({cluster.matchedSkillsCount}/{cluster.totalDomainSkills})
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Split Section: Target Company Match Matrix + Learning Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-500" />
              Target Company Skill Match
            </h3>
          </div>

          {matrixLoading ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400">Loading target companies...</div>
          ) : companies.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400">
              No target companies configured yet.
            </div>
          ) : (
            <div className="space-y-3">
              {companies.map((comp) => (
                <div
                  key={comp.company}
                  className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{comp.company}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      {comp.matchPercentage}% Alignment
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">Missing Recommended Skills:</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {comp.missingSkills.length > 0 ? (
                        comp.missingSkills.map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[10px] font-medium"
                          >
                            + {sk}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400">All listed skills matched</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-500" />
              Actionable Learning Roadmap
            </h3>
            <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
              {roadmapPhases.length} Phases
            </span>
          </div>

          {roadmapLoading ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400">Loading roadmap...</div>
          ) : roadmapPhases.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400">No roadmap phases available.</div>
          ) : (
            <div className="space-y-3">
              {roadmapPhases.map((phase) => {
                const isDone = phase.completed || phase.status === "completed";
                const mId = phase.milestoneId || `step_${phase.step}`;
                return (
                  <div
                    key={mId}
                    className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isDone}
                          disabled={toggleMilestoneMutation.isPending}
                          onChange={(e) =>
                            toggleMilestoneMutation.mutate({
                              milestoneId: mId,
                              completed: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          {phase.step}. {phase.title}
                        </span>
                      </label>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 shrink-0 ${
                          isDone
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                            : phase.status === "in_progress"
                            ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                            : "bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400"
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : phase.status === "in_progress" ? (
                          <Clock className="w-3 h-3" />
                        ) : null}
                        {isDone ? "Completed" : phase.status === "in_progress" ? "In Progress" : "Upcoming"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-relaxed">{phase.deliverable}</p>
                    <div className="text-[10px] text-slate-400 dark:text-gray-500 pt-0.5">{phase.timeline}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
