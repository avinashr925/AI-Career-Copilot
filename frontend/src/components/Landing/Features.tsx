"use client";

import { motion } from "framer-motion";
import {
  FileText,
  Target,
  MessagesSquare,
  Briefcase,
  Github,
  BarChart3,
} from "lucide-react";

const FEATURES = [
  {
    icon: FileText,
    title: "Resume Intelligence",
    description:
      "Upload once and get ATS scoring, keyword gap analysis, and AI-generated bullet rewrites tailored to each role.",
  },
  {
    icon: Target,
    title: "Skill Gap Analysis",
    description:
      "See exactly which skills separate you from your target role, with a roadmap ranked by impact.",
  },
  {
    icon: MessagesSquare,
    title: "Mock Interviews",
    description:
      "Practice behavioral, technical, and company-specific interviews with an AI that gives structured feedback.",
  },
  {
    icon: Briefcase,
    title: "Job Tracker",
    description:
      "Track every application from wishlist to offer, with reminders for OAs, interviews, and follow-ups.",
  },
  {
    icon: Github,
    title: "GitHub & Coding Profiles",
    description:
      "Sync GitHub, LeetCode, and Codeforces activity into one signal that shows real, verifiable progress.",
  },
  {
    icon: BarChart3,
    title: "Career Analytics",
    description:
      "A live career score built from your resume, skills, activity, and application outcomes — not vanity metrics.",
  },
];

export function Features() {
  return (
    <section id="features" className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            Features
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Everything you need to land the offer
          </h2>
          <p className="mt-4 text-gray-400 text-sm">
            One platform replacing a dozen disconnected tools and spreadsheets.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
              className="glass-card rounded-2xl p-6 hover:border-indigo-500/30 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-4">
                <feature.icon className="w-5 h-5 text-indigo-400" />
              </div>
              <h3 className="text-white font-semibold text-sm mb-2">
                {feature.title}
              </h3>
              <p className="text-gray-400 text-xs leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
