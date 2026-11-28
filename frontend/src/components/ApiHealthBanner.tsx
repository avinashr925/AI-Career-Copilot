"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export function ApiHealthBanner() {
  const [down, setDown] = useState(false);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch("/api/health", { cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      setDown(!res.ok);
    } catch {
      setDown(true);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkHealth();
    const onHealth = (e: Event) => {
      const detail = (e as CustomEvent<{ healthy: boolean }>).detail;
      if (detail) setDown(!detail.healthy);
    };
    window.addEventListener("cc:api-health", onHealth);
    const interval = setInterval(checkHealth, 30_000);
    return () => {
      window.removeEventListener("cc:api-health", onHealth);
      clearInterval(interval);
    };
  }, []);

  if (!down) return null;

  return (
    <div
      role="alert"
      className="w-full bg-amber-600/95 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-3 z-50"
    >
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>
        API gateway is unreachable. Sign in, search, and AI features will be unavailable until it is running.
      </span>
      <button
        type="button"
        onClick={checkHealth}
        disabled={checking}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/20 hover:bg-black/30 transition-colors disabled:opacity-50"
      >
        <RefreshCw className={`w-3 h-3 ${checking ? "animate-spin" : ""}`} />
        Retry
      </button>
    </div>
  );
}
