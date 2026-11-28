"use client";

import { motion } from "framer-motion";
import { Database, Cpu, ShieldCheck } from "lucide-react";

const PILLARS = [
  {
    icon: Database,
    title: "pgvector + Hybrid RRF",
    detail: "HNSW cosine search over BGE-small 384-d embeddings fused with Postgres full-text ts_rank_cd and Cross-Encoder reranking.",
  },
  {
    icon: Cpu,
    title: "12-Tool Bounded Agent",
    detail: "Provider-agnostic LLM client with native tool calling, cycle detection, prompt-injection delimiters, and SSE streaming.",
  },
  {
    icon: ShieldCheck,
    title: "First-Class Evals",
    detail: "150 retrieval queries, 102 RAG cases, 52 agent tasks (with adversarial checks), and Cohen's kappa judge calibration.",
  },
];

export function Testimonials() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
            Engineering Architecture
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Built for verifiable AI engineering
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {PILLARS.map((item, i) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="glass-card rounded-2xl p-6 space-y-3"
              >
                <Icon className="w-5 h-5 text-indigo-400" />
                <h3 className="text-white text-sm font-bold">{item.title}</h3>
                <p className="text-gray-300 text-xs leading-relaxed">{item.detail}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
