"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/store/useStore";
import Link from "next/link";
import {
  FileText,
  LineChart,
  Bot,
  Compass,
  Briefcase,
  Award,
  TrendingUp,
  Target,
  Sparkles,
  ArrowRight,
  UploadCloud,
  CheckCircle2,
  Clock,
  Layers,
  Building2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";

export default function DashboardPage() {
  const { user } = useStore();

  // 1. Fetch Primary Resume
  const { data: primaryData, isLoading: resumeLoading } = useQuery({
    queryKey: ["primary-resume"],
    queryFn: () => apiFetch<any>("/resumes/primary"),
  });
  const primaryResume = primaryData?.data?.resume;

  // 2. Fetch Top Job Recommendations
  const { data: recsData, isLoading: recsLoading } = useQuery({
    queryKey: ["dashboard-recommendations"],
    queryFn: () => apiFetch<any>("/jobs/discovery/recommend?limit=3"),
  });
  const recommendations = recsData?.data?.recommendations || [];

  // 3. Fetch Tracked Applications
  const { data: appsData, isLoading: appsLoading } = useQuery({
    queryKey: ["dashboard-applications"],
    queryFn: () => apiFetch<any>("/jobs"),
  });
  const applications = appsData?.data?.jobs || [];

  // 4. Fetch Skill Gap Matrix
  const { data: skillGapData } = useQuery({
    queryKey: ["dashboard-skill-gap"],
    queryFn: () => apiFetch<any>("/career/skill-gap"),
  });
  const skillGap = skillGapData?.data;

  // Calculate real profile completion percentage
  const onboarding = user?.onboarding;
  let completedFields = 0;
  const totalFields = 7;
  if (user?.name) completedFields++;
  if (onboarding?.targetRole) completedFields++;
  if (onboarding?.skills && onboarding.skills.length > 0) completedFields++;
  if (onboarding?.college || onboarding?.degree) completedFields++;
  if (onboarding?.experienceLevel) completedFields++;
  if (primaryResume) completedFields++;
  if (applications.length > 0) completedFields++;
  const profileCompletion = Math.round((completedFields / totalFields) * 100);

  // Group applications by status
  const appliedCount = applications.filter((a: any) => a.status === "applied").length;
  const interviewCount = applications.filter((a: any) => a.status === "interview").length;
  const offerCount = applications.filter((a: any) => a.status === "offer").length;
  const wishlistCount = applications.filter((a: any) => a.status === "wishlist").length;

  const primaryName = primaryResume?.fileMeta?.originalName || primaryResume?.fileName;
  const matchedSkills: string[] = skillGap?.existingSkills || skillGap?.matchedSkills || [];
  const missingSkills: string[] = skillGap?.missingMandatorySkills || skillGap?.missingSkills || [];
  const userSkills: string[] = onboarding?.skills || [];

  // Personalized Greeting
  const firstName = user?.name ? user.name.split(" ")[0] : "Candidate";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto">
      {/* Executive Command Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {greeting}, {firstName}
            </h1>
            <Sparkles className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            Welcome to your executive career intelligence workspace. Here is your placement readiness overview.
          </p>
        </div>

        {/* Quick Action Shortcuts */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/resumes"
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-xs font-semibold text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-gray-700 transition-all flex items-center gap-1.5 shadow-sm"
          >
            <UploadCloud className="w-3.5 h-3.5 text-indigo-500" /> Upload Resume
          </Link>
          <Link
            href="/jobs"
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-xs font-semibold text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-gray-700 transition-all flex items-center gap-1.5 shadow-sm"
          >
            <Briefcase className="w-3.5 h-3.5 text-indigo-500" /> Discover Jobs
          </Link>
          <Link
            href="/copilot"
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition-all flex items-center gap-1.5"
          >
            <Bot className="w-3.5 h-3.5" /> Ask AI Copilot
          </Link>
        </div>
      </div>

      {/* Top 4 Telemetry Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Profile Completion */}
        <div className="p-5 rounded-2xl glass-card space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-gray-400">Profile Readiness</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">{profileCompletion}%</span>
              <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                {completedFields}/{totalFields} steps
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
                style={{ width: `${profileCompletion}%` }}
              />
            </div>
          </div>
        </div>

        {/* Primary Resume Status */}
        <div className="p-5 rounded-2xl glass-card space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-gray-400">Resume Status</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div>
            {resumeLoading ? (
              <div className="h-6 w-32 rounded bg-slate-200 dark:bg-gray-800 animate-pulse" />
            ) : (
              <>
                <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {primaryName || "No Resume Uploaded"}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                  {primaryResume ? (
                    primaryResume.status === "ocr_required" ? (
                      <Link href="/resumes" className="text-amber-600 dark:text-amber-400 hover:underline">
                        Scanned PDF (OCR required)
                      </Link>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        <span>Status: {primaryResume.status || "parsed"}</span>
                      </>
                    )
                  ) : (
                    <Link href="/resumes" className="text-indigo-600 dark:text-indigo-400 hover:underline">
                      + Upload PDF, DOCX, or TXT
                    </Link>
                  )}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Recommended Matches */}
        <div className="p-5 rounded-2xl glass-card space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-gray-400">Curated Job Matches</span>
            <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 flex items-center justify-center text-violet-600 dark:text-violet-400">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div>
            {recsLoading ? (
              <div className="h-7 w-16 rounded bg-slate-200 dark:bg-gray-800 animate-pulse" />
            ) : (
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {recsData?.data?.total ?? recommendations.length}
              </span>
            )}
            <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
              Ranked by semantic &amp; skill overlap
            </p>
          </div>
        </div>

        {/* Application Pipeline */}
        <div className="p-5 rounded-2xl glass-card space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-gray-400">Active Pipeline</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              {appsLoading ? (
                <div className="h-7 w-12 rounded bg-slate-200 dark:bg-gray-800 animate-pulse" />
              ) : (
                <span className="text-2xl font-bold text-slate-900 dark:text-white">{applications.length}</span>
              )}
              <span className="text-xs text-slate-500 dark:text-gray-400">tracked</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
              {interviewCount} interviewing • {offerCount} offers
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Content: Recommended Jobs (Left 60%) + Skills & Pipeline (Right 40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left Column (3/5): Curated Job Matches */}
        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-indigo-500" />
                Recommended Opportunities
              </h2>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Matches derived from dense semantic vector alignment and required skill coverage
              </p>
            </div>
            <Link
              href="/jobs"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recsLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-32 rounded-2xl glass-card animate-pulse bg-slate-100/50 dark:bg-gray-900/40" />
              ))}
            </div>
          ) : recommendations.length > 0 ? (
            <div className="space-y-3">
              {recommendations.slice(0, 3).map((rec: any) => {
                const job = rec.job || rec;
                const rawScore = rec.match_score ?? rec.score;
                const scoreText =
                  typeof rawScore === "number"
                    ? `${rawScore <= 1 ? Math.round(rawScore * 100) : Math.round(rawScore)}% Match`
                    : "Matched";
                const reqSkills: string[] = Array.isArray(job.required_skills)
                  ? job.required_skills
                  : Array.isArray(job.skills)
                    ? job.skills
                    : [];
                return (
                  <div
                    key={job.job_id || job._id || job.id}
                    className="p-5 rounded-2xl glass-card hover:border-slate-300 dark:hover:border-gray-700 transition-all space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-gray-300">{job.company}</span>
                          <span className="text-slate-300 dark:text-gray-600">•</span>
                          <span className="text-xs text-slate-500 dark:text-gray-400">{job.location || "Location unspecified"}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                          {job.title}
                        </h3>
                      </div>
                      <div className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                        {scoreText}
                      </div>
                    </div>

                    {reqSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {reqSkills.slice(0, 4).map((sk: string) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-[11px] text-slate-600 dark:text-gray-300 border border-slate-200 dark:border-gray-700"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-gray-800/80 text-xs">
                      <span className="text-slate-500 dark:text-gray-400">
                        {job.salary?.min_amount
                          ? `${job.salary.currency || "USD"} ${job.salary.min_amount}${job.salary.max_amount ? ` - ${job.salary.max_amount}` : "+"}`
                          : job.employment_type || "View listing details"}
                      </span>
                      <Link
                        href="/jobs"
                        className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                      >
                        Inspect Match Breakdown <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 rounded-2xl glass-card text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <Compass className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">No Recommendations Yet</h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 max-w-sm mx-auto">
                Upload your resume to trigger dense vector search and match your qualifications against active opportunities.
              </p>
              <Link
                href="/resumes"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-all"
              >
                Upload Resume Now
              </Link>
            </div>
          )}
        </div>

        {/* Right Column (2/5): Skill Gap Snapshot & Pipeline Status */}
        <div className="lg:col-span-2 space-y-6">
          {/* Skill Gap Snapshot Card */}
          <div className="p-5 rounded-2xl glass-card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-indigo-500" />
                  Target Skill Gap Snapshot
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Target: {skillGap?.targetRole || onboarding?.targetRole || "Set target role in Profile"}
                </p>
              </div>
              <Link
                href="/career"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Deep Matrix
              </Link>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 font-semibold">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Verified Strengths
                  </span>
                  <span>{(matchedSkills.length ? matchedSkills : userSkills).length} detected</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(matchedSkills.length ? matchedSkills : userSkills).length > 0 ? (
                    (matchedSkills.length ? matchedSkills : userSkills).slice(0, 6).map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-gray-800 text-[10px] text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">
                      Add your verified skills in Profile or upload a resume.
                    </span>
                  )}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-1">
                <div className="flex items-center justify-between text-rose-800 dark:text-rose-300 font-semibold">
                  <span className="flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" /> High-Priority Gaps
                  </span>
                  <span>{missingSkills.length} missing</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {missingSkills.length > 0 ? (
                    missingSkills.slice(0, 5).map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-gray-800 text-[10px] text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50">
                        + {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">
                      {skillGap ? "No critical missing skills detected for your target role." : "Open Skill Gaps to compute your role matrix."}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Application Pipeline Status Card */}
          <div className="p-5 rounded-2xl glass-card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  Application Pipeline
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Tracked stages in Kanban
                </p>
              </div>
              <Link
                href="/jobs"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Kanban View
              </Link>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
                <span className="text-[10px] text-slate-500 dark:text-gray-400">Wishlist</span>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{wishlistCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                <span className="text-[10px] text-blue-600 dark:text-blue-400">Applied</span>
                <p className="text-base font-bold text-blue-700 dark:text-blue-300 mt-0.5">{appliedCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <span className="text-[10px] text-amber-600 dark:text-amber-400">Interview</span>
                <p className="text-base font-bold text-amber-700 dark:text-amber-300 mt-0.5">{interviewCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Offer</span>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">{offerCount}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
