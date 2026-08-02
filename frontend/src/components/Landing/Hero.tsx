"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles, Github, Linkedin } from "lucide-react";

export function Hero() {
  return (
    <section className="relative pt-40 pb-24 px-6 overflow-hidden">
      {/* Ambient glow background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-indigo-600/20 blur-[120px] rounded-full" />
      </div>

      <div className="max-w-5xl mx-auto text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium mb-6"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI-powered career intelligence, built for Tier-1 placements</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="text-4xl sm:text-5xl md:text-6xl font-bold text-white tracking-tight leading-[1.1]"
        >
          Your career, run by an
          <br />
          <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-indigo-300 bg-clip-text text-transparent">
            AI copilot that never sleeps
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-6 text-base sm:text-lg text-gray-400 max-w-2xl mx-auto"
        >
          Resume intelligence, ATS optimization, mock interviews, and a
          job tracker that thinks ahead — one platform that turns your
          skills into offers.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <Link
            href="/signup"
            className="group inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white text-sm font-semibold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:brightness-110 transition-all"
          >
            Start for free
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="/login"
            className="px-6 py-3 rounded-xl border border-surface-border text-gray-300 text-sm font-medium hover:text-white hover:border-gray-600 transition-all"
          >
            Log in
          </Link>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="mt-6 text-[11px] text-gray-500"
        >
          No credit card required · Free tier available
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-16 mx-auto max-w-4xl rounded-2xl glass-panel p-3 shadow-2xl"
        >
          <div className="rounded-xl bg-surface-card border border-surface-border p-6 sm:p-8 text-left">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-3 h-3 rounded-full bg-red-500/60" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
              <div className="w-3 h-3 rounded-full bg-green-500/60" />
              <span className="ml-3 text-[11px] text-gray-500">
                app.careercopilot.ai/dashboard
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: "ATS Score", value: "87%" },
                { label: "Career Score", value: "742" },
                { label: "Profile Completion", value: "94%" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-gray-900/60 border border-surface-border p-4"
                >
                  <p className="text-[11px] text-gray-500 mb-1">{stat.label}</p>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <div className="mt-14 flex items-center justify-center gap-8 opacity-60">
          <Github className="w-5 h-5 text-gray-500" />
          <Linkedin className="w-5 h-5 text-gray-500" />
        </div>
      </div>
    </section>
  );
}
