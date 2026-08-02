"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Is Career Copilot free to use?",
    a: "Yes. The Free plan covers resume ATS scoring, basic skill gap analysis, and job tracking for up to 10 applications. Pro unlocks unlimited mock interviews and AI-generated content.",
  },
  {
    q: "How does the ATS score work?",
    a: "We parse your resume, compare it against role-specific keyword sets and formatting rules used by real applicant tracking systems, and return a score with concrete fixes — not a black-box number.",
  },
  {
    q: "Can I use this alongside my college placement cell?",
    a: "Yes. Career Copilot works independently of your institution, and our Campus plan lets placement cells track cohort-wide readiness if they choose to adopt it.",
  },
  {
    q: "What data do you store about me?",
    a: "Your resume, profile details, coding profile links, and application history — all used only to power your own recommendations. You can edit or delete this data at any time from Account Settings.",
  },
  {
    q: "Do you support non-technical roles?",
    a: "The platform is optimized for tech roles (SDE, data, ML) today, with resume and interview modules that generalize to most analytical and product roles.",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-24 px-6">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            FAQ
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Frequently asked questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, i) => {
            const isOpen = openIndex === i;
            return (
              <div
                key={item.q}
                className="glass-card rounded-2xl overflow-hidden"
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  className="w-full flex items-center justify-between px-6 py-4 text-left"
                >
                  <span className="text-sm font-medium text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <p className="px-6 pb-4 text-xs text-gray-400 leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
