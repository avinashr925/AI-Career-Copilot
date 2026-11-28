"use client";

import Link from "next/link";
import { Check } from "lucide-react";

const INCLUDED = [
  "Resume parsing & section-aware pgvector RAG with citations",
  "Hybrid RRF + Cross-Encoder job search & explainable 6-signal ranking",
  "12-tool SSE streaming Copilot agent with long-term preference memory",
  "Application tracker, skill gap matrix & live /evals suite",
];

export function Pricing() {
  return (
    <section id="pricing" className="py-24 px-6 bg-surface-card/30">
      <div className="max-w-4xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            Open Source
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Free to run, inspect, and self-host
          </h2>
          <p className="mt-4 text-gray-400 text-sm">
            MIT-licensed monorepo. Bring your own OpenAI, Anthropic, or Gemini API key for LLM features.
          </p>
        </div>

        <div className="rounded-2xl p-8 bg-gradient-to-b from-indigo-600/20 to-violet-600/5 border border-indigo-500/40 space-y-6">
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-gray-200">
            {INCLUDED.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/signup"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
            >
              Get Started
            </Link>
            <Link
              href="/evals"
              className="px-5 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 border border-gray-700 text-gray-200 text-sm font-semibold transition-colors"
            >
              View Live Evals
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
