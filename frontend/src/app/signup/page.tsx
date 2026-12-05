"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, getApiBaseUrl } from "@/lib/api";
import { Sparkles, Loader2, AlertCircle, CheckCircle } from "lucide-react";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    apiFetch<{ success: boolean; data?: { googleEnabled?: boolean } }>("/auth/providers")
      .then((res) => {
        if (res.success && res.data?.googleEnabled) {
          setGoogleEnabled(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) return;

    if (!PASSWORD_RULE.test(password)) {
      setError("Password must be at least 8 characters with uppercase, lowercase, number, and symbol.");
      return;
    }

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const submittedEmail = email.trim();
      const res = await apiFetch<{ success: boolean; message: string }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), email: submittedEmail, password }),
      });

      if (res.success) {
        setRegisteredEmail(submittedEmail);
        setSuccess(res.message || "Account created! Please check your email to verify your address.");
        setName("");
        setEmail("");
        setPassword("");
      }
    } catch (err: any) {
      setError(err.message || "Failed to create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!registeredEmail) return;
    setResending(true);
    try {
      const res = await apiFetch<{ success: boolean; message?: string }>("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email: registeredEmail }),
      });
      setSuccess(res.message || "Verification email resent.");
    } catch (err: any) {
      setError(err.message || "Failed to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-surface-card border border-slate-200 dark:border-gray-800 shadow-xl space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 mx-auto">
          <Sparkles className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Create account</h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          Get started with your AI Career Copilot
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-red-500/10 border border-rose-200 dark:border-red-500/20 text-rose-700 dark:text-red-400 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs space-y-2">
          <div className="flex items-center gap-2.5">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
          {registeredEmail && (
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="text-xs font-semibold underline hover:no-underline"
            >
              {resending ? "Resending..." : "Resend verification email"}
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="signup-name" className="text-xs font-semibold text-slate-700 dark:text-gray-300">
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            required
            autoComplete="name"
            className="w-full bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-surface-border rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="Jane Doe"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="text-xs font-semibold text-slate-700 dark:text-gray-300">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            className="w-full bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-surface-border rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-password" className="text-xs font-semibold text-slate-700 dark:text-gray-300">
            Password
          </label>
          <input
            id="signup-password"
            type="password"
            required
            autoComplete="new-password"
            className="w-full bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-surface-border rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-[11px] text-slate-500 dark:text-gray-500">
            Min 8 characters including uppercase, lowercase, number, and symbol.
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Sign Up</span>
        </button>
      </form>

      {googleEnabled && (
        <div className="space-y-3 pt-1">
          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 dark:border-gray-800 w-full" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-slate-400 bg-white dark:bg-surface-card">
              or
            </span>
            <div className="border-t border-slate-200 dark:border-gray-800 w-full" />
          </div>
          <a
            href={`${getApiBaseUrl()}/auth/google`}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-slate-50 dark:hover:bg-gray-800 text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors shadow-xs"
          >
            <span>Continue with Google</span>
          </a>
        </div>
      )}

      <div className="text-center text-xs text-slate-500 dark:text-gray-400">
        Already have an account?{" "}
        <Link href="/login" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          Sign In
        </Link>
      </div>
    </div>
  );
}
