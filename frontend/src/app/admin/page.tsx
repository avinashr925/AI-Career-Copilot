"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { ShieldAlert, Users, Database, RefreshCw, AlertCircle, CheckCircle } from "lucide-react";

export default function AdminPage() {
  const queryClient = useQueryClient();

  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => apiFetch<any>("/admin/users"),
  });

  const { data: metricsData, isLoading: metricsLoading } = useQuery({
    queryKey: ["admin-metrics"],
    queryFn: () => apiFetch<any>("/admin/metrics"),
  });

  const { data: crawlData, isLoading: crawlLoading, error: crawlError } = useQuery({
    queryKey: ["admin-crawl-health"],
    queryFn: () => apiFetch<any>("/admin/crawl-health"),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: any) =>
      apiFetch(`/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  const crawlMutation = useMutation({
    mutationFn: () => apiFetch("/admin/crawl-trigger", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-crawl-health"] }),
  });

  const users = usersData?.data?.users ?? [];
  const metrics = metricsData?.data;
  const crawl = crawlData?.data;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Admin & Crawl Health Portal
            <ShieldAlert className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400">
            Live job-index crawl telemetry, user management, and system metrics
          </p>
        </div>

        <button
          onClick={() => crawlMutation.mutate()}
          disabled={crawlMutation.isPending}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${crawlMutation.isPending ? "animate-spin" : ""}`} />
          {crawlMutation.isPending ? "Crawling..." : "Trigger Full Crawl"}
        </button>
      </div>

      {/* System Telemetry Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Registered Users</span>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {metricsLoading ? "..." : metrics?.overview?.totalUsers ?? 0}
          </p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Parsed Resumes</span>
          <p className="text-3xl font-extrabold text-indigo-500">
            {metricsLoading ? "..." : metrics?.overview?.totalResumes ?? 0}
          </p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Active Indexed Jobs</span>
          <p className="text-3xl font-extrabold text-emerald-500">
            {crawlLoading ? "..." : crawl?.active_jobs ?? 0}
          </p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">Tracked Employers</span>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {crawlLoading ? "..." : crawl?.tracked_companies ?? 0}
          </p>
        </div>
      </div>

      {/* Crawl Health Table */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-5 h-5 text-indigo-500" /> Job Index & Crawl Runs
          </h2>
          {crawl && (
            <div className="text-xs text-slate-500 dark:text-gray-400 flex gap-4">
              <span>Stale: {crawl.stale_jobs}</span>
              <span>Closed: {crawl.closed_jobs}</span>
            </div>
          )}
        </div>

        {crawlError ? (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{(crawlError as Error).message || "Unable to fetch crawl health."}</span>
          </div>
        ) : crawlLoading ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">Loading crawl history...</p>
        ) : !crawl?.recent_runs?.length ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">
            No crawl runs recorded yet. Click &quot;Trigger Full Crawl&quot; to ingest jobs.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-gray-800 text-slate-500 dark:text-gray-400">
                  <th className="pb-3 font-semibold">Source</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Added</th>
                  <th className="pb-3 font-semibold">Updated</th>
                  <th className="pb-3 font-semibold">Unchanged</th>
                  <th className="pb-3 font-semibold">Closed</th>
                  <th className="pb-3 font-semibold">Errors</th>
                  <th className="pb-3 font-semibold">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800/60">
                {crawl.recent_runs.map((run: any) => (
                  <tr key={run.id} className="hover:bg-slate-50 dark:hover:bg-gray-800/30">
                    <td className="py-3 font-bold text-slate-900 dark:text-white uppercase">{run.source}</td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          run.status === "completed"
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                            : run.status === "failed"
                            ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                            : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        <CheckCircle className="w-3 h-3" /> {run.status}
                      </span>
                    </td>
                    <td className="py-3 text-emerald-600 dark:text-emerald-400 font-semibold">{run.jobs_added}</td>
                    <td className="py-3 text-indigo-600 dark:text-indigo-400">{run.jobs_updated}</td>
                    <td className="py-3 text-slate-500 dark:text-gray-400">{run.jobs_unchanged}</td>
                    <td className="py-3 text-slate-500 dark:text-gray-400">{run.jobs_closed}</td>
                    <td className="py-3 text-rose-600 dark:text-rose-400">{run.error_count}</td>
                    <td className="py-3 text-slate-500 dark:text-gray-400">
                      {run.started_at ? new Date(run.started_at).toLocaleString() : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Management Table */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-indigo-500" /> User Access Management
        </h2>

        {usersLoading ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">Loading users...</p>
        ) : users.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">No users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-gray-800 text-slate-500 dark:text-gray-400">
                  <th className="pb-3 font-semibold">User</th>
                  <th className="pb-3 font-semibold">Email</th>
                  <th className="pb-3 font-semibold">Role</th>
                  <th className="pb-3 font-semibold">Onboarding</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800/60">
                {users.map((u: any) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-gray-800/30 transition-colors">
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">{u.name}</td>
                    <td className="py-3 text-slate-600 dark:text-gray-300">{u.email}</td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                          u.role === "admin"
                            ? "bg-indigo-950 text-indigo-300 border-indigo-800"
                            : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400 border-slate-200 dark:border-gray-700"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 text-emerald-600 dark:text-emerald-400 font-semibold">
                      {u.onboardingCompleted ? "Completed" : "In Progress"}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => roleMutation.mutate({ userId: u.id, role: u.role === "admin" ? "user" : "admin" })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors"
                      >
                        Toggle Role
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
