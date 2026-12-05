"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useTheme } from "@/components/ThemeProvider";
import {
  Settings,
  User,
  Shield,
  Laptop,
  Trash2,
  Key,
  Check,
  Sun,
  Moon,
  Palette,
  BellRing,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [prefStatus, setPrefStatus] = useState<string>("");

  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<any>("/settings"),
  });

  const { data: memoriesData } = useQuery({
    queryKey: ["agent-memories"],
    queryFn: () => apiFetch<any>("/agent/memories"),
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch(`/settings/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings"] }),
  });

  const deleteMemoryMutation = useMutation({
    mutationFn: (memoryId: string) =>
      apiFetch(`/agent/memories/${memoryId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agent-memories"] }),
  });

  const prefMutation = useMutation({
    mutationFn: (patch: Record<string, any>) =>
      apiFetch("/settings/preferences", {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      setPrefStatus("Preferences saved");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      setTimeout(() => setPrefStatus(""), 2500);
    },
  });

  const settings = data?.data || {
    profile: { name: "-", email: "-", provider: "local" },
    preferences: {
      theme: "system",
      emailAlerts: true,
      weeklyReport: true,
      interviewReminders: true,
      deadlineReminders: true,
      jobMatchAlerts: true,
    },
    activeSessions: [],
  };
  const prefs = settings.preferences || {};
  const [localPrefs, setLocalPrefs] = useState(prefs);

  useEffect(() => {
    if (data?.data?.preferences) {
      setLocalPrefs(data.data.preferences);
    }
  }, [data?.data?.preferences]);

  const memories = memoriesData?.data?.memories ?? [];

  const handleThemeSelect = (nextTheme: "light" | "dark" | "system") => {
    setTheme(nextTheme);
    setLocalPrefs((p: any) => ({ ...p, theme: nextTheme }));
    prefMutation.mutate({ theme: nextTheme });
  };

  const togglePref = (key: string) => {
    const nextVal = !localPrefs[key];
    setLocalPrefs((p: any) => ({ ...p, [key]: nextVal }));
    prefMutation.mutate({ [key]: nextVal });
  };

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          Account Settings & Security
          <Settings className="w-5 h-5 text-indigo-500" />
        </h1>
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Manage your theme, profile details, and active JWT login sessions
        </p>
      </div>

      {/* Appearance & Theme Section */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Palette className="w-5 h-5 text-indigo-500" /> Appearance & Theme
        </h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          Customize how Career Copilot appears across your devices. System Mode syncs automatically with your OS.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {/* Light Mode Card */}
          <button
            type="button"
            onClick={() => handleThemeSelect("light")}
            className={`p-4 rounded-xl border text-left transition-all relative ${
              theme === "light"
                ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 ring-2 ring-indigo-500/20"
                : "border-slate-200 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700 bg-white dark:bg-gray-900/40"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                <Sun className="w-5 h-5" />
              </div>
              {theme === "light" && (
                <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </div>
              )}
            </div>
            <p className="font-bold text-sm text-slate-900 dark:text-white">Light Mode</p>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
              Crisp daylight contrast with high-contrast text and clean borders.
            </p>
          </button>

          {/* Dark Mode Card */}
          <button
            type="button"
            onClick={() => handleThemeSelect("dark")}
            className={`p-4 rounded-xl border text-left transition-all relative ${
              theme === "dark"
                ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 ring-2 ring-indigo-500/20"
                : "border-slate-200 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700 bg-white dark:bg-gray-900/40"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-950 text-indigo-400 border border-indigo-800 flex items-center justify-center">
                <Moon className="w-5 h-5" />
              </div>
              {theme === "dark" && (
                <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </div>
              )}
            </div>
            <p className="font-bold text-sm text-slate-900 dark:text-white">Dark Mode</p>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
              Deep slate & midnight palette designed for comfortable focus.
            </p>
          </button>

          {/* System Mode Card (Default) */}
          <button
            type="button"
            onClick={() => handleThemeSelect("system")}
            className={`p-4 rounded-xl border text-left transition-all relative ${
              theme === "system"
                ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 ring-2 ring-indigo-500/20"
                : "border-slate-200 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700 bg-white dark:bg-gray-900/40"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 flex items-center justify-center">
                <Laptop className="w-5 h-5" />
              </div>
              {theme === "system" && (
                <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-sm text-slate-900 dark:text-white">System Mode</p>
              <span className="px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-900/50 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                Default
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
              Automatically matches your OS preference (Currently: {resolvedTheme}).
            </p>
          </button>
        </div>
      </div>

      {/* Profile Info */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <User className="w-5 h-5 text-indigo-500" /> User Profile Information
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 space-y-1">
            <span className="text-slate-500 dark:text-gray-400 font-medium">Display Name</span>
            <p className="font-bold text-slate-900 dark:text-white text-sm">{settings.profile.name}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 space-y-1">
            <span className="text-slate-500 dark:text-gray-400 font-medium">Email Address</span>
            <p className="font-bold text-slate-900 dark:text-white text-sm">{settings.profile.email}</p>
          </div>
        </div>
      </div>

      {/* Active Login Sessions */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-500" /> Active Login Sessions ({settings.activeSessions.length})
        </h2>

        <div className="space-y-3">
          {settings.activeSessions.map((session: any) => (
            <div
              key={session.id}
              className="p-4 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <Laptop className="w-5 h-5 text-indigo-500" />
                <div className="text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">{session.userAgent}</p>
                  <p className="text-slate-500 dark:text-gray-400 mt-0.5">
                    {session.ip} • Logged in {new Date(session.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                onClick={() => revokeMutation.mutate(session.id)}
                className="px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold border border-red-200 dark:border-red-500/20 transition-colors"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Long-Term Agent Memories */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Key className="w-5 h-5 text-indigo-500" /> Remembered Preferences &amp; Facts ({memories.length})
        </h2>
        {memories.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">
            No saved agent memories yet. Preferences you share with the Copilot appear here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {memories.map((mem: any) => (
              <div
                key={mem.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center justify-between gap-4"
              >
                <div className="space-y-0.5 text-xs">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-[10px] font-semibold uppercase">
                    {mem.kind}
                  </span>
                  <p className="text-slate-800 dark:text-gray-200 pt-1">{mem.content}</p>
                </div>
                <button
                  onClick={() => deleteMemoryMutation.mutate(mem.id)}
                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0"
                  title="Delete memory"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Notification Preferences */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <BellRing className="w-5 h-5 text-indigo-500" /> Notification &amp; Alert Preferences
          </h2>
          {prefStatus && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{prefStatus}</span>
          )}
        </div>
        {prefMutation.isError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{(prefMutation.error as Error)?.message || "Failed to update preference."}</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { key: "emailAlerts", label: "Email Security & Account Alerts" },
            { key: "jobMatchAlerts", label: "High-Fit Job Match Notifications" },
            { key: "interviewReminders", label: "Upcoming Interview Reminders" },
            { key: "deadlineReminders", label: "Application Deadline Reminders" },
            { key: "weeklyReport", label: "Weekly Career Readiness Digest" },
          ].map((item) => (
            <label
              key={item.key}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="font-medium text-slate-800 dark:text-gray-200">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(localPrefs[item.key])}
                onChange={() => togglePref(item.key)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Data & Account Deletion Link */}
      <div className="p-6 rounded-2xl glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 dark:border-gray-800">
        <div>
          <h2 className="font-bold text-sm text-slate-900 dark:text-white">Data Privacy &amp; Account Deletion</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
            Inspect what data is stored in MongoDB and pgvector, or permanently delete your account.
          </p>
        </div>
        <Link
          href="/privacy"
          className="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          Privacy &amp; Delete Account <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
