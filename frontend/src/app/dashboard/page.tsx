"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  FileText,
  LineChart,
  Bot,
  Compass,
  Github,
  Award,
  TrendingUp,
  Target,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: () => apiFetch<any>("/analytics/overview"),
  });

  const overview = data?.data || {
    scores: {
      resumeScore: 85,
      atsScore: 88,
      careerScore: 92,
      githubScore: 89,
      learningProgress: 90,
      interviewReadiness: 86,
    },
    skillsRadar: [
      { subject: "System Design", score: 92 },
      { subject: "Frontend Dev", score: 88 },
      { subject: "Backend Dev", score: 95 },
      { subject: "Database Arch", score: 90 },
      { subject: "DevOps & CI/CD", score: 82 },
      { subject: "AI / ML Pipelines", score: 86 },
    ],
    progressTimeline: [
      { date: "Week 1", atsScore: 65, careerScore: 68 },
      { date: "Week 2", atsScore: 74, careerScore: 75 },
      { date: "Week 3", atsScore: 82, careerScore: 81 },
      { date: "Week 4", atsScore: 88, careerScore: 92 },
    ],
  };

  const cards = [
    { title: "Career Score", value: `${overview.scores.careerScore}%`, icon: Compass, change: "+5% this week", color: "from-indigo-500 to-purple-600" },
    { title: "ATS Resume Score", value: `${overview.scores.atsScore}/100`, icon: LineChart, change: "Optimized for FAISS/ATS", color: "from-emerald-500 to-teal-600" },
    { title: "GitHub Impact", value: `${overview.scores.githubScore}%`, icon: Github, change: "Top 10% Open Source", color: "from-blue-500 to-cyan-600" },
    { title: "Interview Readiness", value: `${overview.scores.interviewReadiness}%`, icon: Award, change: "STAR Method Prepped", color: "from-amber-500 to-orange-600" },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            Executive Analytics Dashboard
            <Sparkles className="w-5 h-5 text-indigo-400" />
          </h1>
          <p className="text-sm text-gray-400">Real-time candidate telemetry across all intelligence modules</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            Interview Ready: Staff Level Target
          </span>
        </div>
      </div>

      {/* Top 4 Score Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="p-6 rounded-2xl glass-card relative overflow-hidden group hover:border-gray-700 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-400">{card.title}</span>
                <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${card.color} flex items-center justify-center shadow-lg opacity-80 group-hover:opacity-100 transition-opacity`}>
                  <Icon className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-white">{card.value}</span>
                <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-0.5">
                  <TrendingUp className="w-3 h-3" /> {card.change}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Radar Chart: Technical Competency */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">Technical Competency Matrix</h2>
              <p className="text-xs text-gray-400">Benchmark comparison against Tier-1 SDE requirements</p>
            </div>
            <Target className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={overview.skillsRadar}>
                <PolarGrid stroke="#1f2937" />
                <PolarAngleAxis dataKey="subject" stroke="#9ca3af" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Radar name="Candidate" dataKey="score" stroke="#6366f1" fill="#6366f1" fillOpacity={0.35} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Area Chart: Score Progress Over Time */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">Career Score Velocity</h2>
              <p className="text-xs text-gray-400">Historical performance growth over 4 weeks</p>
            </div>
            <TrendingUp className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.progressTimeline}>
                <defs>
                  <linearGradient id="careerColor" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" stroke="#4b5563" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <YAxis domain={[50, 100]} stroke="#4b5563" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "#111827", borderColor: "#1f2937", borderRadius: "12px" }} />
                <Area type="monotone" dataKey="careerScore" stroke="#6366f1" fillOpacity={1} fill="url(#careerColor)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
