"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Compass,
  Building2,
  DollarSign,
  Sparkles,
  Cpu,
  Layers,
} from "lucide-react";

export default function CareerPage() {
  const { data: scoreData } = useQuery({
    queryKey: ["career-score"],
    queryFn: () => apiFetch<any>("/career/score"),
  });

  const { data: matrixData } = useQuery({
    queryKey: ["skill-gap"],
    queryFn: () => apiFetch<any>("/career/skill-gap"),
  });

  const { data: mlFitData } = useQuery({
    queryKey: ["ml-predict-fit"],
    queryFn: () => apiFetch<any>("/ml/predict-fit"),
  });

  const { data: roadmapData } = useQuery({
    queryKey: ["roadmap"],
    queryFn: () => apiFetch<any>("/career/roadmap"),
  });

  const { data: salaryData } = useQuery({
    queryKey: ["salary-insights"],
    queryFn: () => apiFetch<any>("/career/salary-insights"),
  });

  const score = scoreData?.data || { overallCareerScore: 92, percentileVsPeers: 88 };
  const companies = matrixData?.data?.targetCompanies || [
    { company: "OpenAI", matchPercentage: 92, missingSkills: ["PyTorch", "LLMs"] },
    { company: "Microsoft", matchPercentage: 95, missingSkills: ["C#", "Azure"] },
    { company: "Google", matchPercentage: 88, missingSkills: ["Go", "C++", "gRPC"] },
    { company: "Stripe", matchPercentage: 94, missingSkills: ["Ruby"] },
  ];
  const clusters = mlFitData?.data?.clusters || [
    { domain: "Backend & Systems", coveragePercentage: 90, matchedSkills: ["Node.js", "Express", "TypeScript", "PostgreSQL"] },
    { domain: "Frontend Architecture", coveragePercentage: 85, matchedSkills: ["React", "Next.js", "TypeScript", "Tailwind CSS"] },
    { domain: "DevOps & Infrastructure", coveragePercentage: 78, matchedSkills: ["Docker", "Kubernetes", "AWS"] },
    { domain: "AI & ML Engineering", coveragePercentage: 82, matchedSkills: ["Python", "FastAPI", "RAG", "FAISS"] },
  ];

  const phases = roadmapData?.data?.phases || [
    { step: 1, title: "ATS Resume Optimization", timeline: "Weeks 1 - 2", status: "completed" },
    { step: 2, title: "System Design Mastery", timeline: "Weeks 3 - 5", status: "in_progress" },
    { step: 3, title: "GitHub Code Polish", timeline: "Weeks 6 - 7", status: "upcoming" },
    { step: 4, title: "Mock Interview Simulation", timeline: "Weeks 8 - 9", status: "upcoming" },
  ];
  const salary = salaryData?.data?.bands || {
    midLevel: { median: 195000 },
    seniorLevel: { median: 275000 },
    staffLevel: { median: 420000 },
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          Career Intelligence Platform
          <Compass className="w-5 h-5 text-indigo-400" />
        </h1>
        <p className="text-sm text-gray-400">Target company skill gap matrix, ML skill clustering, roadmap progression, and market compensation</p>
      </div>

      {/* Top Banner */}
      <div className="p-6 rounded-2xl glass-card border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">Candidate Readiness Rating</span>
          <h2 className="text-3xl font-extrabold text-white mt-1">Overall Career Score: {score.overallCareerScore}%</h2>
          <p className="text-xs text-gray-400 mt-1">Outperforming {score.percentileVsPeers}% of peers in your domain level.</p>
        </div>
        <div className="px-4 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 font-bold text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-400" /> Top Tier Match Verified
        </div>
      </div>

      {/* ML Skill Domain Clusters Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Cpu className="w-5 h-5 text-indigo-400" />
          ML Technical Skill Domain Clusters
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {clusters.map((c: any) => (
            <div key={c.domain} className="p-5 rounded-2xl glass-card space-y-3">
              <span className="text-xs font-semibold text-gray-400">{c.domain}</span>
              <p className="text-2xl font-extrabold text-indigo-400">{c.coveragePercentage}% Match</p>
              <div className="flex flex-wrap gap-1">
                {c.matchedSkills.slice(0, 4).map((s: string) => (
                  <span key={s} className="px-2 py-0.5 rounded bg-gray-900 text-[10px] text-gray-300 border border-gray-800">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Company Skill Gap Matrix */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Building2 className="w-5 h-5 text-indigo-400" />
          Tier-1 Company Skill Gap Matrix
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {companies.map((comp: any) => (
            <div key={comp.company} className="p-6 rounded-2xl glass-card space-y-4 hover:border-gray-700 transition-all">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base text-white">{comp.company}</h3>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold border border-emerald-500/20">
                  {comp.matchPercentage}% Skill Match
                </span>
              </div>

              <div>
                <p className="text-xs text-gray-400 font-medium mb-1.5">Missing Recommended Skills:</p>
                <div className="flex flex-wrap gap-1.5">
                  {comp.missingSkills.map((sk: string) => (
                    <span key={sk} className="px-2 py-0.5 rounded-md bg-rose-950/60 text-rose-300 text-xs border border-rose-800">
                      + {sk}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Roadmap Timeline & Salary Insights Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Roadmap Timeline */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <h3 className="font-bold text-base text-white">Personalized Action Roadmap</h3>
          <div className="space-y-4">
            {phases.map((p: any) => (
              <div key={p.step} className="flex items-start gap-4">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                  p.status === "completed" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-indigo-600/20 text-indigo-400 border border-indigo-500/30"
                }`}>
                  {p.step}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-white">{p.title}</h4>
                    <span className="text-[10px] text-gray-400">({p.timeline})</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{p.deliverable || "Achieve target competency milestones."}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Salary Insights */}
        <div className="p-6 rounded-2xl glass-card space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-400" />
            Market Compensation Bands (USD)
          </h3>
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex items-center justify-between">
              <span className="text-gray-300 font-medium">Mid-Level Software Engineer</span>
              <span className="font-bold text-emerald-400 text-sm">${salary.midLevel?.median?.toLocaleString() || "195,000"} / yr</span>
            </div>
            <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex items-center justify-between">
              <span className="text-gray-300 font-medium">Senior Software Engineer</span>
              <span className="font-bold text-emerald-400 text-sm">${salary.seniorLevel?.median?.toLocaleString() || "275,000"} / yr</span>
            </div>
            <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex items-center justify-between">
              <span className="text-gray-300 font-medium">Staff Software Engineer</span>
              <span className="font-bold text-emerald-400 text-sm">${salary.staffLevel?.median?.toLocaleString() || "420,000"} / yr</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
