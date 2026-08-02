"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { Settings, User, Shield, Laptop, Trash2, Key, Check } from "lucide-react";

export default function SettingsPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<any>("/settings"),
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => apiFetch(`/settings/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings"] }),
  });

  const settings = data?.data || {
    profile: { name: "Avinash Kumar", email: "avinash@example.com", provider: "local" },
    activeSessions: [
      { id: "s1", userAgent: "Chrome 126 (macOS)", ip: "192.168.1.1", createdAt: new Date().toISOString() },
    ],
  };

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          Account Settings & Security
          <Settings className="w-5 h-5 text-indigo-400" />
        </h1>
        <p className="text-sm text-gray-400">Manage your profile, security preferences, and active JWT login sessions</p>
      </div>

      {/* Profile Info */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <User className="w-5 h-5 text-indigo-400" /> User Profile Information
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 space-y-1">
            <span className="text-gray-400">Display Name</span>
            <p className="font-bold text-white text-sm">{settings.profile.name}</p>
          </div>

          <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 space-y-1">
            <span className="text-gray-400">Email Address</span>
            <p className="font-bold text-white text-sm">{settings.profile.email}</p>
          </div>
        </div>
      </div>

      {/* Active Login Sessions */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-400" /> Active Login Sessions ({settings.activeSessions.length})
        </h2>

        <div className="space-y-3">
          {settings.activeSessions.map((session: any) => (
            <div key={session.id} className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Laptop className="w-5 h-5 text-indigo-400" />
                <div className="text-xs">
                  <p className="font-bold text-white">{session.userAgent}</p>
                  <p className="text-gray-400 mt-0.5">{session.ip} • Logged in {new Date(session.createdAt).toLocaleDateString()}</p>
                </div>
              </div>

              <button
                onClick={() => revokeMutation.mutate(session.id)}
                className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-semibold border border-red-500/20 transition-colors"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
