"use client";

import { motion } from "framer-motion";
import { Star } from "lucide-react";

// NOTE: Placeholder personas for launch. Swap these for real user
// testimonials (with consent) once you have them — do not present
// fabricated quotes as real users in production.
const TESTIMONIALS = [
  {
    name: "Ananya R.",
    role: "Final year CSE, placed at a product startup",
    quote:
      "The skill gap analysis told me exactly what to fix before I started interviewing. Cut months of guesswork.",
  },
  {
    name: "Rohit K.",
    role: "SDE intern applicant",
    quote:
      "Mock interviews with structured feedback made the real ones feel like practice runs.",
  },
  {
    name: "Priya S.",
    role: "Backend developer, career switcher",
    quote:
      "My resume score went from mediocre to interview-ready once I saw the keyword gaps against real JDs.",
  },
];

export function Testimonials() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            Testimonials
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Built for people chasing hard offers
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {TESTIMONIALS.map((t, i) => (
            <motion.div
              key={t.name}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="glass-card rounded-2xl p-6"
            >
              <div className="flex gap-0.5 mb-4">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star
                    key={idx}
                    className="w-3.5 h-3.5 fill-indigo-400 text-indigo-400"
                  />
                ))}
              </div>
              <p className="text-gray-300 text-sm leading-relaxed mb-5">
                &ldquo;{t.quote}&rdquo;
              </p>
              <div>
                <p className="text-white text-xs font-semibold">{t.name}</p>
                <p className="text-gray-500 text-[11px]">{t.role}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
