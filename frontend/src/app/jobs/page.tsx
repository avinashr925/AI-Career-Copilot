"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  Briefcase,
  Search,
  Sparkles,
  MapPin,
  DollarSign,
  ExternalLink,
  Plus,
  Trash2,
  Calendar,
  Clock,
  X,
  Loader2,
  ChevronRight,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  Filter,
  RefreshCw,
  SlidersHorizontal,
  Compass,
  Layers,
  ArrowRight,
  Building2,
  Check,
} from "lucide-react";

interface JobApplication {
  _id: string;
  company: string;
  role: string;
  salary?: string;
  location?: string;
  status: "wishlist" | "applied" | "oa" | "interview" | "rejected" | "offer" | "accepted" | "archived";
  applicationUrl?: string;
  interviewDate?: string;
  notes?: string;
  createdAt: string;
}

interface DiscoveredJob {
  job_id: string;
  source?: string;
  status?: "active" | "stale" | "closed" | "unknown" | string;
  company: string;
  title: string;
  description: string;
  required_skills: string[];
  preferred_skills: string[];
  location: string;
  workplace_type: string;
  experience_level: string;
  is_internship: boolean;
  salary?: {
    min_amount?: number;
    max_amount?: number;
    currency: string;
    period: string;
  };
  application_url?: string;
  posted_date?: string | null;
  last_verified_at?: string | null;
  first_seen_at?: string | null;
  semantic_similarity?: number | null;
}

interface RecommendedJobMatch {
  job_id: string;
  match_score: number;
  signals: {
    semantic_similarity: number;
    required_skill_coverage: number;
    preferred_skill_coverage: number;
    experience_compatibility: number;
    role_relevance: number;
  };
  matched_skills?: string[];
  matched_required_skills?: string[];
  missing_required_skills: string[];
  matched_preferred_skills?: string[];
  missing_preferred_skills: string[];
  explanation: string;
  job: DiscoveredJob;
}

const KANBAN_COLUMNS: Array<{ key: JobApplication["status"]; label: string; color: string }> = [
  { key: "wishlist", label: "Wishlist", color: "border-t-slate-400 bg-slate-500/5 text-slate-500" },
  { key: "applied", label: "Applied", color: "border-t-blue-500 bg-blue-500/5 text-blue-500" },
  { key: "oa", label: "Assessment (OA)", color: "border-t-violet-500 bg-violet-500/5 text-violet-500" },
  { key: "interview", label: "Interviewing", color: "border-t-amber-500 bg-amber-500/5 text-amber-500" },
  { key: "offer", label: "Offer", color: "border-t-emerald-500 bg-emerald-500/5 text-emerald-500" },
  { key: "accepted", label: "Accepted", color: "border-t-teal-500 bg-teal-500/5 text-teal-500" },
  { key: "rejected", label: "Rejected", color: "border-t-rose-500 bg-rose-500/5 text-rose-500" },
  { key: "archived", label: "Archived", color: "border-t-gray-400 bg-gray-500/5 text-gray-500" },
];

export default function JobsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"discovery" | "tracker">("discovery");
  const [trackerView, setTrackerView] = useState<"kanban" | "list">("kanban");

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [workplaceFilter, setWorkplaceFilter] = useState<string>("all"); // "all", "Remote", "Hybrid", "On-site"
  const [expFilter, setExpFilter] = useState<string>("all"); // "all", "Junior", "Mid", "Senior", "Staff"
  const [typeFilter, setTypeFilter] = useState<string>("all"); // "all", "internship", "fulltime"
  const [page, setPage] = useState<number>(1);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [coverNoteJobId, setCoverNoteJobId] = useState<string | null>(null);
  const [coverNoteLoading, setCoverNoteLoading] = useState(false);

  // Selected Job for Split-Pane Detail Inspection
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  // Kanban Modal & Notification State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  // Form State for manual Kanban entry
  const [formCompany, setFormCompany] = useState("");
  const [formRole, setFormRole] = useState("");
  const [formSalary, setFormSalary] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formStatus, setFormStatus] = useState<JobApplication["status"]>("wishlist");
  const [formUrl, setFormUrl] = useState("");
  const [formNotes, setFormNotes] = useState("");

  // 1. Fetch Tracked Applications
  const { data: appsData } = useQuery({
    queryKey: ["jobs-tracker"],
    queryFn: () => apiFetch<{ success: boolean; data: { jobs: JobApplication[] } }>("/jobs"),
  });
  const trackedJobs = appsData?.data?.jobs || [];

  // 2. Fetch Personalized Recommendations
  const { data: recsData, isLoading: recsLoading, isError: recsError, error: recsErrObj } = useQuery({
    queryKey: ["jobs-recommended"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: { total: number; recommendations: RecommendedJobMatch[] } }>(
        "/jobs/discovery/recommend?limit=25"
      ),
  });
  const recommendations = recsData?.data?.recommendations || [];

  // 3. Search Query Mutation
  const searchMutation = useMutation({
    mutationFn: (body: any) =>
      apiFetch<{ success: boolean; data: { total_matches: number; jobs: Array<{ job: DiscoveredJob; semantic_similarity?: number | null }> } }>(
        "/jobs/discovery/search",
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      ),
  });

  // Track Application Mutation
  const createTrackerMutation = useMutation({
    mutationFn: (newJob: any) =>
      apiFetch("/jobs", {
        method: "POST",
        body: JSON.stringify(newJob),
      }),
    onSuccess: (_data, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ["jobs-tracker"] });
      setActionErrorMsg(null);
      setIsAddModalOpen(false);
      setFormCompany("");
      setFormRole("");
      setFormSalary("");
      setFormLocation("");
      setFormUrl("");
      setFormNotes("");
      if (variables?.role && variables?.company) {
        setSaveSuccessMsg(`Saved "${variables.role}" at ${variables.company} to your Application Tracker!`);
        setTimeout(() => setSaveSuccessMsg(null), 4000);
      }
    },
    onError: (err: any) => {
      setActionErrorMsg(err?.message || "Failed to save application.");
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: JobApplication["status"] }) =>
      apiFetch(`/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs-tracker"] });
    },
  });

  const deleteTrackerMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs-tracker"] });
    },
  });

  const handleSearch = (nextPage = 1) => {
    const filters: any = {};
    if (workplaceFilter !== "all") filters.workplace_type = workplaceFilter;
    if (expFilter !== "all") filters.experience_level = expFilter;
    if (typeFilter === "internship") filters.is_internship = true;
    if (typeFilter === "fulltime") filters.is_internship = false;

    setPage(nextPage);
    searchMutation.mutate({
      query: searchQuery || undefined,
      ...filters,
      limit: 25,
      offset: (nextPage - 1) * 25,
    });
  };

  const handleSaveToTracker = (job: DiscoveredJob, matchScore?: number) => {
    setActionErrorMsg(null);
    createTrackerMutation.mutate({
      company: job.company,
      role: job.title,
      location: job.location,
      salary: job.salary ? `${job.salary.currency} ${job.salary.min_amount} - ${job.salary.max_amount} / ${job.salary.period}` : undefined,
      status: "wishlist",
      applicationUrl: job.application_url || undefined,
      notes: matchScore ? `Discovered via Hybrid Matcher (Score: ${matchScore}%)` : "Discovered via Semantic Search",
    });
  };

  const handleGenerateCoverNote = async (jobId: string) => {
    setCoverNoteLoading(true);
    setActionErrorMsg(null);
    setCoverNote(null);
    setCoverNoteJobId(jobId);
    try {
      const res = await apiFetch<any>(`/jobs/discovery/${encodeURIComponent(jobId)}/cover-note`, {
        method: "POST",
        timeoutMs: 45000,
      });
      setCoverNote(res?.data?.cover_note || res?.data?.draft || JSON.stringify(res?.data || ""));
    } catch (err: any) {
      setActionErrorMsg(err?.message || "Failed to generate grounded cover note.");
    } finally {
      setCoverNoteLoading(false);
    }
  };

  // Determine current job list based on search vs recommendations
  const isSearchActive =
    searchMutation.isSuccess &&
    (searchQuery.trim().length > 0 || workplaceFilter !== "all" || expFilter !== "all" || typeFilter !== "all" || page > 1);

  const jobsList: Array<{ job: DiscoveredJob; matchScore?: number; recMatch?: RecommendedJobMatch }> = isSearchActive
    ? (searchMutation.data?.data?.jobs || []).map((item) => ({
        job: item.job,
        matchScore:
          typeof item.semantic_similarity === "number"
            ? Math.round(item.semantic_similarity * 100)
            : undefined,
      }))
    : recommendations.map((rec) => ({
        job: rec.job,
        matchScore: rec.match_score,
        recMatch: rec,
      }));
  const totalMatches = isSearchActive
    ? searchMutation.data?.data?.total_matches ?? jobsList.length
    : recsData?.data?.total ?? jobsList.length;

  // Active selected job for split-pane inspection
  const effectiveSelectedId = selectedJobId || (jobsList.length > 0 ? jobsList[0].job.job_id : null);
  const activeSelected = jobsList.find((j) => j.job.job_id === effectiveSelectedId) || (jobsList.length > 0 ? jobsList[0] : null);

  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Job Discovery & Applications
            <Sparkles className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            BGE-small semantic search, explainable 5-signal hybrid ranking, and Kanban application tracking
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-xl self-start sm:self-auto">
          <button
            onClick={() => setActiveTab("discovery")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === "discovery"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Compass className="w-4 h-4" /> Discover & Rank
          </button>
          <button
            onClick={() => setActiveTab("tracker")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === "tracker"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Layers className="w-4 h-4" /> Application Kanban ({trackedJobs.length})
          </button>
        </div>
      </div>

      {saveSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {actionErrorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-800 text-rose-800 dark:text-red-300 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionErrorMsg}</span>
        </div>
      )}

      {/* TAB 1: SPLIT-PANE JOB DISCOVERY & RANKING */}
      {activeTab === "discovery" && (
        <div className="space-y-5">
          {/* Search Bar & Filter Controls */}
          <div className="p-4 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400 dark:text-gray-500" />
                <input
                  type="text"
                  placeholder="Search role, skills, or tech stack (e.g., 'Distributed systems with Go and Kubernetes')..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-gray-900/80 border border-slate-200 dark:border-gray-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={workplaceFilter}
                  onChange={(e) => setWorkplaceFilter(e.target.value)}
                  className="py-2 px-3 rounded-xl bg-slate-50 dark:bg-gray-900/80 border border-slate-200 dark:border-gray-800 text-xs text-slate-700 dark:text-gray-300 focus:outline-none"
                >
                  <option value="all">Workplace: All</option>
                  <option value="Remote">Remote</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="On-site">On-site</option>
                </select>

                <select
                  value={expFilter}
                  onChange={(e) => setExpFilter(e.target.value)}
                  className="py-2 px-3 rounded-xl bg-slate-50 dark:bg-gray-900/80 border border-slate-200 dark:border-gray-800 text-xs text-slate-700 dark:text-gray-300 focus:outline-none"
                >
                  <option value="all">Experience: All</option>
                  <option value="Internship">Internship</option>
                  <option value="Junior">Junior</option>
                  <option value="Mid">Mid-Level</option>
                  <option value="Senior">Senior</option>
                  <option value="Staff">Staff</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter by employment type"
                  className="py-2 px-3 rounded-xl bg-slate-50 dark:bg-gray-900/80 border border-slate-200 dark:border-gray-800 text-xs text-slate-700 dark:text-gray-300 focus:outline-none"
                >
                  <option value="all">Type: All</option>
                  <option value="internship">Internship</option>
                  <option value="fulltime">Full-Time</option>
                </select>

                <button
                  type="button"
                  onClick={() => handleSearch(1)}
                  disabled={searchMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs shadow-md transition-all flex items-center gap-1.5 shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  {searchMutation.isPending ? "Searching..." : "Search"}
                </button>
              </div>
            </div>
          </div>

          {/* SPLIT-PANE: Left List (45%) & Right Sticky Detail (55%) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (5/12): Job Cards List */}
            <div className="lg:col-span-5 space-y-3 max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-gray-400 px-1 pb-1">
                <span className="font-semibold text-slate-700 dark:text-gray-300">
                  {totalMatches} opportunities indexed
                </span>
                <span>{isSearchActive ? "Semantic Search Mode" : "Personalized Hybrid Match"}</span>
              </div>

              {(recsError || searchMutation.isError) && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-800 text-rose-800 dark:text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {(searchMutation.error as any)?.message ||
                      (recsErrObj as any)?.message ||
                      "Failed to load live job index."}
                  </span>
                </div>
              )}

              {recsLoading || searchMutation.isPending ? (
                <div className="p-8 rounded-2xl glass-card flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                  <span>Querying live job index...</span>
                </div>
              ) : jobsList.length > 0 ? (
                <>
                  {jobsList.map(({ job, matchScore }) => {
                    const isSelected = activeSelected?.job.job_id === job.job_id;
                    const jobStatus = (job.status || "unknown").toLowerCase();
                    return (
                      <div
                        key={job.job_id}
                        onClick={() => setSelectedJobId(job.job_id)}
                        className={`p-4 rounded-2xl glass-card cursor-pointer border transition-all space-y-2.5 ${
                          isSelected
                            ? "border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/20"
                            : "border-slate-200 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-bold text-slate-700 dark:text-gray-300">{job.company}</span>
                              <span className="text-slate-300 dark:text-gray-600">•</span>
                              <span className="text-slate-500 dark:text-gray-400 truncate max-w-[130px]">{job.location}</span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
                              {job.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                jobStatus === "active"
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                  : jobStatus === "stale"
                                    ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                                    : "bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400"
                              }`}
                            >
                              {jobStatus === "active" ? "Live" : jobStatus}
                            </span>
                            {matchScore !== undefined && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                  matchScore >= 80
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                    : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                                }`}
                              >
                                {matchScore}%
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Required skills chips */}
                        <div className="flex flex-wrap gap-1">
                          {(job.required_skills || []).slice(0, 3).map((sk) => (
                            <span
                              key={sk}
                              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-[10px] text-slate-600 dark:text-gray-300 border border-slate-200 dark:border-gray-700"
                            >
                              {sk}
                            </span>
                          ))}
                          {(job.required_skills || []).length > 3 && (
                            <span className="px-1.5 py-0.5 text-[10px] text-slate-400">
                              +{job.required_skills.length - 3}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-gray-400 pt-1 border-t border-slate-100 dark:border-gray-800/60">
                          <span>
                            {job.source || "feed"} • {job.workplace_type || "Remote"} • {job.posted_date || "Date N/A"}
                          </span>
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5">
                            Inspect <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {(page > 1 || totalMatches > page * 25) && (
                    <div className="flex items-center justify-between pt-2 text-xs">
                      <button
                        type="button"
                        disabled={page <= 1 || searchMutation.isPending}
                        onClick={() => handleSearch(page - 1)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-gray-800 disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span className="text-slate-500">Page {page}</span>
                      <button
                        type="button"
                        disabled={page * 25 >= totalMatches || searchMutation.isPending}
                        onClick={() => handleSearch(page + 1)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-gray-800 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 rounded-2xl glass-card text-center space-y-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {isSearchActive ? "No jobs matched your query" : "No live jobs indexed yet"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {isSearchActive
                      ? "Try adjusting your keyword search or filters."
                      : "Trigger live ingestion from the Admin Crawl Health panel to populate jobs from real ATS feeds."}
                  </p>
                </div>
              )}
            </div>

            {/* Right Column (7/12): Sticky Selected Job Detail Panel */}
            <div className="lg:col-span-7 sticky top-20 max-h-[calc(100vh-8rem)] overflow-y-auto space-y-5 pr-1">
              {activeSelected ? (
                <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-6">
                  {/* Job Header & Action Buttons */}
                  <div className="space-y-4 border-b border-slate-200 dark:border-surface-border pb-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                            {activeSelected.job.company}
                          </span>
                          <span className="text-slate-300 dark:text-gray-600">•</span>
                          <span className="text-slate-500 dark:text-gray-400">{activeSelected.job.location}</span>
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                          {activeSelected.job.title}
                        </h2>
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600 dark:text-gray-400">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" /> {activeSelected.job.workplace_type}
                          </span>
                          <span className="flex items-center gap-1">
                            <Briefcase className="w-3.5 h-3.5 text-slate-400" /> {activeSelected.job.experience_level}
                          </span>
                          <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <DollarSign className="w-3.5 h-3.5" />
                            {activeSelected.job.salary &&
                            (activeSelected.job.salary.min_amount != null || activeSelected.job.salary.max_amount != null)
                              ? `${activeSelected.job.salary.currency} ${activeSelected.job.salary.min_amount ?? ""} - ${activeSelected.job.salary.max_amount ?? ""} / ${activeSelected.job.salary.period}`
                              : "Salary not disclosed"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-slate-500 dark:text-gray-400">
                          <span>Source: <strong>{activeSelected.job.source || "unknown"}</strong></span>
                          <span>•</span>
                          <span>Posted: {activeSelected.job.posted_date || "Unavailable"}</span>
                          <span>•</span>
                          <span>
                            Verified:{" "}
                            {activeSelected.job.last_verified_at
                              ? new Date(activeSelected.job.last_verified_at).toLocaleDateString()
                              : "Unavailable"}
                          </span>
                          <span>•</span>
                          <span className="uppercase font-semibold">
                            Status: {activeSelected.job.status || "unknown"}
                          </span>
                        </div>
                      </div>

                      {/* Primary Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {activeSelected.job.application_url ? (
                          <a
                            href={activeSelected.job.application_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md transition-all flex items-center gap-1.5"
                          >
                            Apply Directly <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <span className="px-3 py-2 rounded-xl border border-slate-200 dark:border-gray-700 text-[11px] text-slate-400">
                            Application link unavailable
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSaveToTracker(activeSelected.job, activeSelected.matchScore)}
                          disabled={createTrackerMutation.isPending}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-slate-700 dark:text-gray-200 hover:text-indigo-600 text-xs font-semibold shadow-sm transition-all flex items-center gap-1"
                        >
                          <Bookmark className="w-3.5 h-3.5" /> Save to Tracker
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGenerateCoverNote(activeSelected.job.job_id)}
                          disabled={coverNoteLoading}
                          className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-all flex items-center gap-1"
                        >
                          {coverNoteLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          Cover Note
                        </button>
                      </div>
                    </div>

                    {coverNoteJobId === activeSelected.job.job_id && coverNote && (
                      <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-indigo-700 dark:text-indigo-300">Grounded Cover Note Draft</span>
                          <button type="button" onClick={() => setCoverNote(null)} aria-label="Close cover note">
                            <X className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                        </div>
                        <div className="text-slate-700 dark:text-gray-200">
                          <MarkdownRenderer content={coverNote} />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 5-Signal Match Analysis Card */}
                  {activeSelected.recMatch && (
                    <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-indigo-500" />
                          5-Signal Hybrid Match Breakdown
                        </span>
                        <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                          {activeSelected.matchScore}% Overall
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800">
                          <span className="text-[10px] text-slate-400">Semantic Vector Alignment</span>
                          <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                            {Math.round(activeSelected.recMatch.signals.semantic_similarity * 100)}%
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800">
                          <span className="text-[10px] text-slate-400">Required Skills Coverage</span>
                          <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                            {Math.round(activeSelected.recMatch.signals.required_skill_coverage * 100)}%
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800">
                          <span className="text-[10px] text-slate-400">Experience Alignment</span>
                          <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                            {Math.round(activeSelected.recMatch.signals.experience_compatibility * 100)}%
                          </p>
                        </div>
                      </div>

                      {/* Explanation Snippet */}
                      <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed pt-1">
                        {activeSelected.recMatch.explanation}
                      </p>
                    </div>
                  )}

                  {/* Skills Alignment: Matched vs Missing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Matched Skills */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-2">
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />{" "}
                        {activeSelected.recMatch ? "Matched Required Skills" : "Required Skills"} (
                        {(
                          activeSelected.recMatch?.matched_skills ??
                          activeSelected.recMatch?.matched_required_skills ??
                          activeSelected.job.required_skills ??
                          []
                        ).length}
                        )
                      </span>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(
                          activeSelected.recMatch?.matched_skills ??
                          activeSelected.recMatch?.matched_required_skills ??
                          activeSelected.job.required_skills ??
                          []
                        ).map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium"
                          >
                            ✓ {sk}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Missing Required Skills */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-2">
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4" />{" "}
                        {activeSelected.recMatch ? "Missing Required Skills" : "Preferred Skills"}
                      </span>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {activeSelected.recMatch ? (
                          activeSelected.recMatch.missing_required_skills.length > 0 ? (
                            activeSelected.recMatch.missing_required_skills.map((sk) => (
                              <span
                                key={sk}
                                className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-medium"
                              >
                                + {sk}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">All required qualifications satisfied!</span>
                          )
                        ) : (activeSelected.job.preferred_skills || []).length > 0 ? (
                          activeSelected.job.preferred_skills.map((sk) => (
                            <span
                              key={sk}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 text-[11px] font-medium"
                            >
                              {sk}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-slate-400">None listed</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Full Job Description */}
                  <div className="space-y-3 pt-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Full Role Description</h4>
                    <div className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed whitespace-pre-line space-y-2 max-h-72 overflow-y-auto pr-2">
                      {activeSelected.job.description || "Detailed role specifications and team context."}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 rounded-2xl glass-card text-center text-xs text-slate-500">
                  Select a job on the left to view comprehensive match analysis and role details.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: APPLICATION KANBAN TRACKER */}
      {activeTab === "tracker" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Active Application Pipeline</h2>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Track your active job applications across all recruitment stages
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setTrackerView("kanban")}
                  className={`px-3 py-1 rounded-lg font-semibold ${trackerView === "kanban" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-gray-400"}`}
                >
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => setTrackerView("list")}
                  className={`px-3 py-1 rounded-lg font-semibold ${trackerView === "list" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-gray-400"}`}
                >
                  List
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md transition-all flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Application
              </button>
            </div>
          </div>

          {trackerView === "list" ? (
            <div className="rounded-2xl glass-card border border-slate-200 dark:border-gray-800 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-gray-900/70 border-b border-slate-200 dark:border-gray-800 text-slate-500 dark:text-gray-400">
                  <tr>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Salary</th>
                    <th className="py-3 px-4">Added</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {trackedJobs.map((app: any) => (
                    <tr key={app._id}>
                      <td className="py-3 px-4 font-bold text-indigo-600 dark:text-indigo-400">{app.company}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{app.role}</td>
                      <td className="py-3 px-4">
                        <select
                          value={app.status}
                          aria-label={`Stage for ${app.company} ${app.role}`}
                          onChange={(e) => updateStatusMutation.mutate({ id: app._id, status: e.target.value as any })}
                          className="bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded text-xs py-1 px-2 text-slate-800 dark:text-gray-200"
                        >
                          {KANBAN_COLUMNS.map((c) => (
                            <option key={c.key} value={c.key}>{c.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-gray-400">{app.salary || "—"}</td>
                      <td className="py-3 px-4 text-slate-400">{new Date(app.createdAt).toLocaleDateString()}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => deleteTrackerMutation.mutate(app._id)}
                          aria-label={`Delete ${app.role}`}
                          className="text-slate-400 hover:text-rose-500 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {trackedJobs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">No tracked applications yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {KANBAN_COLUMNS.map((col) => {
              const colJobs = trackedJobs.filter((j: any) => j.status === col.key);
              return (
                <div
                  key={col.key}
                  className="min-w-[240px] flex-1 rounded-2xl glass-card border border-slate-200 dark:border-gray-800 p-3 flex flex-col min-h-[450px] space-y-3"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-gray-800 px-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{col.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400 text-[10px] font-bold">
                      {colJobs.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto">
                    {colJobs.map((app: any) => (
                      <div
                        key={app._id}
                        className="p-3.5 rounded-xl bg-white dark:bg-gray-900/80 border border-slate-200 dark:border-gray-800 shadow-sm space-y-2 hover:border-indigo-400 transition-all text-xs"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 text-xs block truncate max-w-[140px]">
                              {app.company}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white text-xs block leading-tight mt-0.5">
                              {app.role}
                            </span>
                          </div>
                          <button
                            onClick={() => deleteTrackerMutation.mutate(app._id)}
                            className="text-slate-400 hover:text-red-500 transition-colors p-0.5"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        {app.salary && (
                          <div className="text-[11px] text-slate-500 dark:text-gray-400">{app.salary}</div>
                        )}

                        {/* Move stage control */}
                        <div className="pt-2 border-t border-slate-100 dark:border-gray-800/60 flex items-center justify-between">
                          <select
                            value={app.status}
                            onChange={(e) =>
                              updateStatusMutation.mutate({
                                id: app._id,
                                status: e.target.value as any,
                              })
                            }
                            className="bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded text-[10px] py-1 px-1.5 text-slate-700 dark:text-gray-300 focus:outline-none"
                          >
                            <option value="wishlist">Wishlist</option>
                            <option value="applied">Applied</option>
                            <option value="oa">Assessment (OA)</option>
                            <option value="interview">Interviewing</option>
                            <option value="offer">Offer</option>
                            <option value="accepted">Accepted</option>
                            <option value="rejected">Rejected</option>
                            <option value="archived">Archived</option>
                          </select>
                          <span className="text-[10px] text-slate-400">
                            {new Date(app.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}

                    {colJobs.length === 0 && (
                      <div className="p-4 text-center text-[11px] text-slate-400 italic">No applications</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* Manual Add Application Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add job application"
        >
          <div className="w-full max-w-md bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-3">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Add Application to Pipeline</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-gray-300 block mb-1">Company Name</label>
                <input
                  type="text"
                  placeholder="e.g. Stripe"
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-gray-300 block mb-1">Role Title</label>
                <input
                  type="text"
                  placeholder="e.g. Backend Engineer Intern"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-gray-300 block mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-900 dark:text-white"
                  >
                    <option value="wishlist">Wishlist</option>
                    <option value="applied">Applied</option>
                    <option value="interview">Interviewing</option>
                    <option value="offer">Offer Received</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-gray-300 block mb-1">Salary Range</label>
                  <input
                    type="text"
                    placeholder="e.g. $150k - $180k"
                    value={formSalary}
                    onChange={(e) => setFormSalary(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                onClick={() =>
                  createTrackerMutation.mutate({
                    company: formCompany,
                    role: formRole,
                    salary: formSalary,
                    location: formLocation,
                    status: formStatus,
                    applicationUrl: formUrl,
                    notes: formNotes,
                  })
                }
                disabled={!formCompany || !formRole || createTrackerMutation.isPending}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs shadow-md transition-all mt-2"
              >
                {createTrackerMutation.isPending ? "Saving..." : "Add to Pipeline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
