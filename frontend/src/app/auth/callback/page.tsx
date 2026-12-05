"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { refreshAccessToken } from "@/lib/api";
import { useStore } from "@/store/useStore";
import { Loader2, AlertCircle } from "lucide-react";

function OAuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser, fetchUser, refreshUnreadCount } = useStore();
  const [error, setError] = useState("");

  useEffect(() => {
    const errParam = searchParams.get("error") || searchParams.get("oauthError");
    if (errParam) {
      setError(errParam);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const token = await refreshAccessToken();
        if (!token) {
          throw new Error("Could not establish session after Google sign-in.");
        }
        setUser(null, token);
        await fetchUser();
        await refreshUnreadCount();
        const currentUser = useStore.getState().user;
        if (!cancelled) {
          router.replace(currentUser?.onboarding?.completed ? "/dashboard" : "/onboarding");
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Failed to complete Google sign-in.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, router, setUser, fetchUser, refreshUnreadCount]);

  if (error) {
    return (
      <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-surface-card border border-slate-200 dark:border-gray-800 shadow-xl text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Google Sign-In Failed</h2>
        <p className="text-xs text-slate-600 dark:text-gray-400">{error}</p>
        <Link
          href="/login"
          className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-surface-card border border-slate-200 dark:border-gray-800 shadow-xl text-center space-y-3">
      <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mx-auto" />
      <h2 className="text-base font-bold text-slate-900 dark:text-white">Completing Google Sign-In...</h2>
      <p className="text-xs text-slate-500 dark:text-gray-400">Establishing secure session</p>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-[#0b0f19]">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </div>
      }
    >
      <OAuthCallbackHandler />
    </Suspense>
  );
}
