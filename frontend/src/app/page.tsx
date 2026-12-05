"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
  Search,
  Award,
  Layers,
  ShieldCheck,
  TrendingUp,
  Terminal,
  ExternalLink,
  Sun,
  Moon,
  Laptop,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { apiFetch } from "@/lib/api";

interface LivePreviewJob {
  company: string;
  title: string;
  required_skills: string[];
  experience_level?: string;
  workplace_type?: string;
}

function LiveJobCard() {
  const [job, setJob] = useState<LivePreviewJob | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const fetchPreview = async () => {
      try {
        const res = await apiFetch<{
          success: boolean;
          data: { jobs: Array<{ job: any }> };
        }>("/jobs/discovery/preview", { timeoutMs: 3000 });
        if (mounted && res?.data?.jobs && res.data.jobs.length > 0) {
          const first = res.data.jobs[0].job;
          setJob({
            company: first.company || "Live Index",
            title: first.title || "Software Engineer",
            required_skills: (first.required_skills || []).slice(0, 4),
            experience_level: first.experience_level,
            workplace_type: first.workplace_type,
          });
        }
      } catch {
        // Fallback gracefully without fake hardcoded claim
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchPreview();
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-3 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-4 w-20 bg-slate-200 dark:bg-gray-800 rounded" />
          <div className="h-4 w-24 bg-slate-200 dark:bg-gray-800 rounded-full" />
        </div>
        <div className="h-5 w-3/4 bg-slate-200 dark:bg-gray-800 rounded" />
        <div className="flex gap-1.5 pt-1">
          <div className="h-4 w-12 bg-slate-200 dark:bg-gray-800 rounded" />
          <div className="h-4 w-14 bg-slate-200 dark:bg-gray-800 rounded" />
          <div className="h-4 w-12 bg-slate-200 dark:bg-gray-800 rounded" />
        </div>
        <div className="h-3 w-1/2 bg-slate-200 dark:bg-gray-800 rounded pt-2" />
      </div>
    );
  }

  if (job) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" />
            {job.company}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
            Live Corpus Match
          </span>
        </div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
          {job.title}
        </p>
        <div className="flex flex-wrap gap-1 pt-1">
          {job.required_skills.map((sk) => (
            <span
              key={sk}
              className="px-2 py-0.5 rounded bg-white dark:bg-gray-800 text-[10px] text-slate-600 dark:text-gray-300 border border-slate-200 dark:border-gray-700"
            >
              {sk}
            </span>
          ))}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-gray-400 pt-2 border-t border-slate-200 dark:border-gray-800">
          {[job.experience_level, job.workplace_type].filter(Boolean).join(" • ") || "Active Job Posting"}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-gray-700 bg-slate-50 dark:bg-gray-900/40 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700 dark:text-gray-300">
          Job Discovery Engine
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-gray-800 text-slate-600 dark:text-gray-400 text-xs font-medium">
          Hybrid IR
        </span>
      </div>
      <p className="text-sm font-semibold text-slate-800 dark:text-gray-200 leading-tight">
        Greenhouse, Lever &amp; Ashby Sync Ready
      </p>
      <p className="text-[11px] text-slate-500 dark:text-gray-400">
        Sign in or view <Link href="/status" className="text-indigo-600 dark:text-indigo-400 underline">live index status</Link> to inspect currently indexed roles.
      </p>
      <Link
        href="/jobs"
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline pt-1"
      >
        Explore Job Discovery &rarr;
      </Link>
    </div>
  );
}

export default function Home() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  return (
    <div className="w-full min-h-screen bg-slate-50 dark:bg-[#0b0f19] text-slate-900 dark:text-gray-100 transition-colors selection:bg-indigo-500 selection:text-white">
      {/* Navigation Header */}
      <header className="fixed top-0 inset-x-0 z-50 border-b border-slate-200 dark:border-surface-border bg-white/80 dark:bg-[#0b0f19]/80 backdrop-blur-md">
        <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-md shadow-indigo-500/25 group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-slate-900 dark:text-white text-sm tracking-tight">
              AI Career Copilot
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 dark:text-gray-400">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Capabilities
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#architecture" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Architecture
            </a>
            <a href="#benchmark" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              IR Benchmark
            </a>
          </div>

          <div className="flex items-center gap-3">
            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="p-2 rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="Toggle theme"
            >
              {resolvedTheme === "dark" ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>

            <Link
              href="/login"
              className="text-xs font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white px-3 py-1.5 transition-colors"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="text-xs font-semibold text-white px-4 py-2 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:brightness-105 transition-all"
            >
              Get Started Free
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="relative pt-36 pb-20 px-6 overflow-hidden">
        {/* Subtle Ambient Glow */}
        <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center">
          <div className="w-[800px] h-[400px] bg-indigo-500/10 dark:bg-indigo-600/15 blur-[120px] rounded-full" />
        </div>

        <div className="max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Autonomous Career Intelligence & Retrieval Platform</span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
            Your career. <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 bg-clip-text text-transparent">
              Powered by genuine intelligence.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
            Discover semantically matched engineering opportunities, analyze skill gaps against Tier-1 requirements, and make confident career decisions with autonomous LLM agents and grounded RAG.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link
              href="/signup"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all"
            >
              Get Started Free
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-slate-300 dark:border-gray-800 bg-white dark:bg-gray-900/60 text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white text-sm font-medium hover:border-slate-400 dark:hover:border-gray-700 transition-all shadow-sm"
            >
              Sign In to Workspace
            </Link>
          </div>

          <p className="text-xs text-slate-500 dark:text-gray-500 pt-1">
            Zero synthetic data • Explainable 5-signal matching • 100% reproducible benchmarks
          </p>
        </div>

        {/* Live Product Dashboard Preview (Linear / Stripe Style) */}
        <div className="mt-14 max-w-5xl mx-auto rounded-2xl glass-panel p-2 shadow-2xl border border-slate-200 dark:border-surface-border">
          <div className="rounded-xl bg-white dark:bg-surface-card border border-slate-200 dark:border-surface-border p-6 text-left space-y-6">
            {/* Mock Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 dark:border-surface-border pb-4 gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-400/80" />
                  <div className="w-3 h-3 rounded-full bg-amber-400/80" />
                  <div className="w-3 h-3 rounded-full bg-emerald-400/80" />
                </div>
                <span className="text-xs font-mono text-slate-400 dark:text-gray-500 ml-2">
                  app.careercopilot.ai/jobs
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                  BGE-small 384-d Vector Engine Active
                </span>
              </div>
            </div>

            {/* Split Preview Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Card 1: Live Job Match (Real API Component) */}
              <LiveJobCard />

              {/* Card 2: Autonomous Agent Preview */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-indigo-500" /> Agent Pipeline (Sample)
                  </span>
                  <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">Confirm-Gated</span>
                </div>
                <div className="space-y-1.5 text-xs font-mono">
                  <div className="p-2 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[11px] text-indigo-700 dark:text-indigo-300">
                    tool: rank_jobs_for_candidate
                  </div>
                  <div className="p-2 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[11px] text-indigo-700 dark:text-indigo-300">
                    tool: save_job (user-confirmed)
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 pt-1">
                  Mutating actions always pause for explicit user confirmation.
                </p>
              </div>

              {/* Card 3: Rubric Evaluation Preview */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-500" /> Rubric Evaluation
                  </span>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Multi-Axis</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-gray-400">Technical Accuracy</span>
                    <span className="font-semibold text-slate-900 dark:text-white">Verified</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-gray-400">Trade-Off Analysis</span>
                    <span className="font-semibold text-slate-900 dark:text-white">Scored</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-gray-400">STAR / Big-O Clarity</span>
                    <span className="font-semibold text-slate-900 dark:text-white">Evaluated</span>
                  </div>
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium pt-1">
                  Grounded feedback tailored to your interview track
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="features" className="py-20 px-6 border-t border-slate-200 dark:border-surface-border">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              Core Capabilities
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Engineered for Placement Excellence
            </h2>
            <p className="text-sm text-slate-600 dark:text-gray-400 max-w-xl mx-auto">
              Every feature is backed by real models, canonical taxonomies, and reproducible evaluation pipelines.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Search,
                title: "Dense Semantic Job Search",
                desc: "Embedding-based retrieval running BAAI/bge-small-en-v1.5 across curated engineering opportunities with SQLite vector indexing.",
              },
              {
                icon: TrendingUp,
                title: "Explainable 5-Signal Ranking",
                desc: "Mathematically sound scoring combining semantic similarity, required skills, preferred skills, experience duration, and seniority parity.",
              },
              {
                icon: Cpu,
                title: "Autonomous 12-Tool Agent",
                desc: "Iterative goal decomposition with cycle detection and loop guardrails, executing specialized career tools autonomously.",
              },
              {
                icon: FileText,
                title: "Grounded Resume RAG",
                desc: "Structure-aware chunking with persistent vector storage, inline source citations, and token-overlap groundedness certification.",
              },
              {
                icon: Award,
                title: "Rubric Mock Interviews",
                desc: "Multi-dimensional scoring evaluating distributed system designs, trade-off reasoning, and Big-O efficiency against real industry rubrics.",
              },
              {
                icon: Layers,
                title: "Kanban Pipeline Tracker",
                desc: "Integrated application management with real status updates, interview dates, custom notes, and persistence in MongoDB.",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-6 rounded-2xl glass-card space-y-3 border border-slate-200 dark:border-gray-800">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">{feat.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-20 px-6 bg-slate-100/50 dark:bg-gray-900/30 border-t border-slate-200 dark:border-surface-border">
        <div className="max-w-5xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              Workflow
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              How AI Career Copilot Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3 text-center md:text-left">
              <span className="text-3xl font-black text-indigo-600 dark:text-indigo-400">01</span>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Ingest & Canonicalize</h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                Upload your PDF, DOCX, or text resume. The parser normalizes terms across our 1,000+ skill taxonomy and indexes dense chunks.
              </p>
            </div>

            <div className="space-y-3 text-center md:text-left">
              <span className="text-3xl font-black text-indigo-600 dark:text-indigo-400">02</span>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Retrieve & Rank</h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                The hybrid ranker computes semantic match scores and skill gap breakdowns against active jobs, pinpointing missing requirements.
              </p>
            </div>

            <div className="space-y-3 text-center md:text-left">
              <span className="text-3xl font-black text-indigo-600 dark:text-indigo-400">03</span>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Act & Prepare</h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                Execute goal-driven tasks with the autonomous agent, track applications on the Kanban board, and practice mock technical interviews.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* IR Benchmark Banner */}
      <section id="benchmark" className="py-16 px-6 border-t border-slate-200 dark:border-surface-border">
        <div className="max-w-4xl mx-auto p-8 rounded-2xl glass-card border border-indigo-200 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-50/50 via-white to-slate-50 dark:from-indigo-950/20 dark:via-surface-card dark:to-gray-900 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                Reproducible Benchmark Suite
              </span>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                Measured Retrieval & Ranking Quality
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 mt-1 max-w-lg">
                View live retrieval MRR, nDCG@10, RAG faithfulness, and agent safety benchmarks generated directly from your workspace eval suite.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <Link
                href="/status"
                className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-gray-700 text-slate-700 dark:text-gray-200 font-semibold text-xs"
              >
                System Status
              </Link>
              <Link
                href="/signup"
                className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition-all"
              >
                Start Free Today
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
              <span className="text-xs text-slate-500 dark:text-gray-400">Retrieval Metric</span>
              <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">MRR &amp; nDCG@10</p>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
              <span className="text-xs text-slate-500 dark:text-gray-400">RAG Verification</span>
              <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">Claim-Level Judge</p>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
              <span className="text-xs text-slate-500 dark:text-gray-400">Agent Safety</span>
              <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">Confirm-Gated</p>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800">
              <span className="text-xs text-slate-500 dark:text-gray-400">Calibration</span>
              <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">Cohen&apos;s Kappa</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-surface-border py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-xs">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <span className="font-semibold text-slate-900 dark:text-white">AI Career Copilot</span>
            <span>• Production-Grade Job Intelligence</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <Link href="/dashboard" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Dashboard
            </Link>
            <Link href="/jobs" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Jobs
            </Link>
            <Link href="/copilot" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              AI Copilot
            </Link>
            <Link href="/status" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              System Status
            </Link>
            <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Privacy &amp; Data
            </Link>
          </div>

          <p>© {new Date().getFullYear()} AI Career Copilot. Open Source MIT License.</p>
        </div>
      </footer>
    </div>
  );
}
