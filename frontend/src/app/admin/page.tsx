"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { ShieldAlert, Users, Activity, FileText, Cpu, Clock, CheckCircle } from "lucide-react";

export default function AdminPage() {
  const queryClient = useQueryClient();

  const { data: usersData } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => apiFetch<any>("/admin/users"),
  });

  const { data: metricsData } = useQuery({
    queryKey: ["admin-metrics"],
    queryFn: () => apiFetch<any>("/admin/metrics"),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: any) =>
      apiFetch(`/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  const users = usersData?.data?.users || [
    { id: "u1", name: "Avinash Kumar", email: "avinash@example.com", role: "admin", onboardingCompleted: true },
    { id: "u2", name: "Candidate Dev", email: "candidate@example.com", role: "user", onboardingCompleted: true },
  ];

  const metrics = metricsData?.data || {
    overview: { totalUsers: 1248, totalResumes: 3410, totalInterviews: 890, systemHealth: "Operational" },
    aiPerformance: { ragLatencyMsP95: 142, vectorSearchLatencyMsP95: 18, tokenConsumptionDaily: 1485000 },
    auditLogs: [
      { id: "1", action: "USER_ROLE_UPDATED", actor: "admin@careercopilot.ai", target: "candidate@example.com", timestamp: new Date().toISOString() },
      { id: "2", action: "VECTOR_INDEX_REBUILT", actor: "system", target: "FAISS_GLOBAL_INDEX", timestamp: new Date(Date.now() - 3600000).toISOString() },
    ],
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          Enterprise Admin Portal
          <ShieldAlert className="w-5 h-5 text-indigo-400" />
        </h1>
        <p className="text-sm text-gray-400">User access administration, AI model telemetry, and security audit logs</p>
      </div>

      {/* System Telemetry Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-gray-400">Registered Users</span>
          <p className="text-3xl font-extrabold text-white">{metrics.overview.totalUsers}</p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-gray-400">Parsed Resumes</span>
          <p className="text-3xl font-extrabold text-indigo-400">{metrics.overview.totalResumes}</p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-gray-400">RAG Latency (P95)</span>
          <p className="text-3xl font-extrabold text-emerald-400">{metrics.aiPerformance.ragLatencyMsP95} ms</p>
        </div>
        <div className="p-6 rounded-2xl glass-card space-y-2">
          <span className="text-xs font-semibold text-gray-400">System Status</span>
          <p className="text-xl font-extrabold text-emerald-400 flex items-center gap-1.5 mt-1">
            <CheckCircle className="w-5 h-5 text-emerald-400" /> {metrics.overview.systemHealth}
          </p>
        </div>
      </div>

      {/* User Management Table */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-indigo-400" /> User Access Management
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400">
                <th className="pb-3 font-semibold">User</th>
                <th className="pb-3 font-semibold">Email</th>
                <th className="pb-3 font-semibold">Role</th>
                <th className="pb-3 font-semibold">Onboarding</th>
                <th className="pb-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60">
              {users.map((u: any) => (
                <tr key={u.id} className="hover:bg-gray-800/30 transition-colors">
                  <td className="py-3 font-semibold text-white">{u.name}</td>
                  <td className="py-3 text-gray-300">{u.email}</td>
                  <td className="py-3">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                      u.role === "admin" ? "bg-indigo-950 text-indigo-300 border-indigo-800" : "bg-gray-800 text-gray-400 border-gray-700"
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 text-emerald-400 font-semibold">{u.onboardingCompleted ? "Completed" : "In Progress"}</td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => roleMutation.mutate({ userId: u.id, role: u.role === "admin" ? "user" : "admin" })}
                      className="px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-300 transition-colors"
                    >
                      Toggle Role
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-400" /> Security Audit Log Trail
        </h2>

        <div className="space-y-2 text-xs">
          {metrics.auditLogs.map((log: any) => (
            <div key={log.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-800 flex items-center justify-between">
              <span className="font-mono text-indigo-300">{log.action}</span>
              <span className="text-gray-400">Actor: {log.actor} • Target: {log.target}</span>
              <span className="text-gray-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
