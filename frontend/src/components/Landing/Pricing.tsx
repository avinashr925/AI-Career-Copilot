"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Check } from "lucide-react";

const PLANS = [
  {
    name: "Free",
    price: "₹0",
    period: "forever",
    description: "Get started with the essentials.",
    features: [
      "Resume upload & ATS score",
      "Basic skill gap analysis",
      "Job tracker (up to 10 applications)",
      "1 mock interview / month",
    ],
    cta: "Start for free",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "₹499",
    period: "/ month",
    description: "For active job seekers.",
    features: [
      "Everything in Free",
      "Unlimited mock interviews",
      "AI resume rewrites & cover letters",
      "Unlimited job tracking",
      "Weekly AI career reports",
      "Priority interview scheduling reminders",
    ],
    cta: "Start Pro trial",
    highlighted: true,
  },
  {
    name: "Campus",
    price: "Custom",
    period: "per institution",
    description: "For colleges and placement cells.",
    features: [
      "Everything in Pro",
      "Admin dashboard & cohort analytics",
      "Bulk student onboarding",
      "Dedicated placement reporting",
    ],
    cta: "Contact sales",
    highlighted: false,
  },
];

export function Pricing() {
  return (
    <section id="pricing" className="py-24 px-6 bg-surface-card/30">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            Pricing
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Simple pricing, no surprises
          </h2>
          <p className="mt-4 text-gray-400 text-sm">
            Start free. Upgrade only when you need more firepower.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan, i) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className={`rounded-2xl p-8 flex flex-col ${
                plan.highlighted
                  ? "bg-gradient-to-b from-indigo-600/20 to-violet-600/5 border border-indigo-500/40 shadow-lg shadow-indigo-500/10"
                  : "glass-card"
              }`}
            >
              {plan.highlighted && (
                <span className="self-start mb-4 text-[10px] font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/15 px-2.5 py-1 rounded-full">
                  Most popular
                </span>
              )}
              <h3 className="text-white font-semibold">{plan.name}</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold text-white">
                  {plan.price}
                </span>
                <span className="text-gray-500 text-xs">{plan.period}</span>
              </div>
              <p className="mt-2 text-gray-400 text-xs">{plan.description}</p>

              <ul className="mt-6 space-y-3 flex-1">
                {plan.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2.5 text-xs text-gray-300"
                  >
                    <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Link
                href="/signup"
                className={`mt-8 text-center text-xs font-semibold py-3 rounded-xl transition-all ${
                  plan.highlighted
                    ? "bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-500/25 hover:brightness-110"
                    : "border border-surface-border text-gray-200 hover:border-gray-600"
                }`}
              >
                {plan.cta}
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
