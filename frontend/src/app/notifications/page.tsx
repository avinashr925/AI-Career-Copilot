"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { Bell, CheckCircle2, Info, AlertTriangle, Sparkles, CheckCheck } from "lucide-react";

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<any>("/notifications"),
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const notifications = data?.data?.notifications || [
    {
      _id: "1",
      title: "Welcome to AI Career Copilot",
      message: "Your AI Career Copilot profile is fully configured. Explore your ATS score and RAG Copilot chat.",
      type: "success",
      read: false,
      createdAt: new Date().toISOString(),
    },
    {
      _id: "2",
      title: "Skill Gap Matrix Updated",
      message: "See how your technical skills match against requirements at Google, Microsoft, and OpenAI.",
      type: "info",
      read: true,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ];

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            Notification Center
            <Bell className="w-5 h-5 text-indigo-400" />
          </h1>
          <p className="text-sm text-gray-400">Platform activity, system alerts, and career analysis updates</p>
        </div>

        <button
          onClick={() => markAllReadMutation.mutate()}
          className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-xs font-semibold text-gray-300 transition-colors flex items-center gap-1.5"
        >
          <CheckCheck className="w-4 h-4 text-indigo-400" /> Mark All as Read
        </button>
      </div>

      <div className="space-y-3">
        {notifications.map((n: any) => (
          <div
            key={n._id}
            className={`p-5 rounded-2xl glass-card flex items-start gap-4 transition-all ${
              !n.read ? "border-l-4 border-indigo-500 bg-indigo-950/20" : "border-surface-border"
            }`}
          >
            <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-white">{n.title}</h3>
                <span className="text-[11px] text-gray-500">{new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">{n.message}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
