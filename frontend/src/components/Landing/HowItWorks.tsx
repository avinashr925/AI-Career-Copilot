"use client";

import { motion } from "framer-motion";

const STEPS = [
  {
    number: "01",
    title: "Build your profile",
    description:
      "Connect your resume, GitHub, and coding profiles. We build a complete picture of where you stand.",
  },
  {
    number: "02",
    title: "Get your gap analysis",
    description:
      "See your ATS score, missing skills, and a prioritized roadmap toward your target role.",
  },
  {
    number: "03",
    title: "Practice with AI",
    description:
      "Run mock interviews, refine your resume, and generate tailored cover letters — all in one place.",
  },
  {
    number: "04",
    title: "Track to the offer",
    description:
      "Log applications, get reminders, and watch your career score climb as you close the gap.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-24 px-6 bg-surface-card/30">
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            How it works
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            From signup to offer letter
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {STEPS.map((step, i) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="relative"
            >
              <span className="text-4xl font-bold bg-gradient-to-tr from-indigo-500 to-violet-400 bg-clip-text text-transparent">
                {step.number}
              </span>
              <h3 className="mt-3 text-white font-semibold text-sm">
                {step.title}
              </h3>
              <p className="mt-2 text-gray-400 text-xs leading-relaxed">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
