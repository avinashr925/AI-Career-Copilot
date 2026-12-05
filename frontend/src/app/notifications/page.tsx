"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/store/useStore";
import { Bell, Sparkles, CheckCheck, Check, Loader2 } from "lucide-react";

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { refreshUnreadCount } = useStore();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<any>("/notifications"),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      await refreshUnreadCount();
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/notifications/read-all", { method: "PATCH" }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      await refreshUnreadCount();
    },
  });

  const notifications = data?.data?.notifications || [];

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Notification Center
            <Bell className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400">Platform activity, interview reminders, and career alerts</p>
        </div>

        <button
          type="button"
          onClick={() => markAllReadMutation.mutate()}
          disabled={markAllReadMutation.isPending || notifications.every((n: any) => n.isRead || n.read)}
          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-900 hover:bg-slate-200 dark:hover:bg-gray-800 disabled:opacity-50 border border-slate-200 dark:border-gray-800 text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors flex items-center gap-1.5"
        >
          <CheckCheck className="w-4 h-4 text-indigo-500" /> Mark All as Read
        </button>
      </div>

      {isLoading ? (
        <div className="p-10 rounded-2xl glass-card flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="p-10 rounded-2xl glass-card text-center space-y-2 border border-slate-200 dark:border-surface-border">
          <Bell className="w-8 h-8 text-slate-400 dark:text-gray-500 mx-auto" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">No notifications yet</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Interview reminders, skill gap updates, and job application milestones will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n: any) => {
            const isRead = Boolean(n.isRead ?? n.read);
            return (
              <div
                key={n._id}
                className={`p-5 rounded-2xl glass-card flex items-start gap-4 transition-all ${
                  !isRead
                    ? "border-l-4 border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20"
                    : "border-slate-200 dark:border-surface-border"
                }`}
              >
                <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{n.title}</h3>
                    <span className="text-[11px] text-slate-400 dark:text-gray-500 shrink-0">
                      {new Date(n.createdAt).toLocaleDateString()} {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-1 leading-relaxed">{n.message}</p>
                </div>

                {!isRead && (
                  <button
                    type="button"
                    onClick={() => markReadMutation.mutate(n._id)}
                    aria-label={`Mark notification ${n.title} as read`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                    title="Mark as read"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
