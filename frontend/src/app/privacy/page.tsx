"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { apiFetch, setAccessToken } from "@/lib/api";
import { useStore } from "@/store/useStore";
import { Shield, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";

export default function PrivacyPage() {
  const router = useRouter();
  const { setUser } = useStore();
  const [confirmText, setConfirmText] = useState("");

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch("/settings/account", { method: "DELETE" }),
    onSuccess: () => {
      setAccessToken(null);
      setUser(null, null);
      router.push("/");
    },
  });

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-6 animate-in fade-in duration-300">
      <div className="space-y-2 border-b border-slate-200 dark:border-surface-border pb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          Data Privacy &amp; Account Deletion
          <Shield className="w-5 h-5 text-indigo-500" />
        </h1>
        <p className="text-sm text-slate-500 dark:text-gray-400">
          How your resume, embeddings, and agent memories are stored and how to delete them permanently.
        </p>
      </div>

      <div className="p-6 rounded-2xl glass-card space-y-3 text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">What We Store</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Account credentials, profile preferences, and job tracker entries in MongoDB.</li>
          <li>Parsed resume sections, 384-d pgvector embeddings, and long-term agent memories in PostgreSQL.</li>
          <li>PII (emails and phone numbers) is redacted before LLM error logging.</li>
        </ul>
      </div>

      <div className="p-6 rounded-2xl border border-rose-300 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">
              Permanently Delete Account &amp; All AI Data
            </h2>
            <p className="text-xs text-rose-700 dark:text-rose-300">
              This removes your user account, uploaded resumes, pgvector resume chunks, embeddings, agent sessions, memories, and job tracker history.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Type DELETE to confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-rose-200 dark:border-rose-800 text-xs text-slate-900 dark:text-white"
          />
          <button
            onClick={() => deleteMutation.mutate()}
            disabled={confirmText !== "DELETE" || deleteMutation.isPending}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deleteMutation.isPending ? "Deleting..." : "Delete Everything"}
          </button>
        </div>

        {deleteMutation.isSuccess && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" /> Account and all AI data deleted.
          </p>
        )}
      </div>
    </div>
  );
}
