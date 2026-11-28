"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Award,
  Play,
  CheckCircle2,
  Code,
  Sparkles,
  MessageSquare,
  Clock,
  ArrowRight,
  AlertTriangle,
  Lightbulb,
  Cpu,
} from "lucide-react";

const CATEGORIES = [
  { id: "system_design_hld", label: "High-Level Distributed System Design" },
  { id: "backend", label: "Backend Architecture & Concurrency" },
  { id: "dsa", label: "Data Structures, Big-O & Algorithms" },
  { id: "behavioral", label: "Behavioral & STAR Leadership" },
  { id: "ml", label: "MLOps & RAG Pipeline Architecture" },
];

export default function InterviewPage() {
  const [selectedCategory, setSelectedCategory] = useState("system_design_hld");
  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [answerInput, setAnswerInput] = useState("");
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);

  const startMutation = useMutation({
    mutationFn: (category: string) =>
      apiFetch<any>("/interview/start", {
        method: "POST",
        body: JSON.stringify({ category }),
      }),
    onSuccess: (data) => {
      setActiveSession(data.data.session);
      setActiveQuestionIdx(0);
      setAnswerInput("");
    },
  });

  const submitAnswerMutation = useMutation({
    mutationFn: ({ sessionId, questionId, answerText }: any) =>
      apiFetch<any>(`/interview/${sessionId}/answer`, {
        method: "POST",
        body: JSON.stringify({ questionId, answerText }),
      }),
    onSuccess: (data) => {
      setActiveSession(data.data.session);
    },
  });

  const currentQuestion = activeSession?.questions?.[activeQuestionIdx];
  const rubricScores = currentQuestion?.rubric_scores;
  const conceptsPresent = currentQuestion?.concepts_present || currentQuestion?.feedback?.strengths || [];
  const conceptsMissing = currentQuestion?.concepts_missing || currentQuestion?.feedback?.improvements || [];
  const tradeOffs = currentQuestion?.trade_offs_detected || [];
  const recommendations = currentQuestion?.actionable_recommendations || [];

  return (
    <div className="space-y-8 max-w-7xl mx-auto animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          Mock Interview Preparation Workspace
          <Award className="w-5 h-5 text-indigo-500" />
        </h1>
        <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
          Rubric-based technical evaluation, distributed systems trade-offs, and Big-O efficiency scoring
        </p>
      </div>

      {/* Category Tabs & Start Button */}
      <div className="p-6 rounded-2xl glass-card space-y-4 border border-slate-200 dark:border-surface-border">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-gray-300">Select Interview Specialty Domain:</h2>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                selectedCategory === cat.id
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => startMutation.mutate(selectedCategory)}
          disabled={startMutation.isPending}
          className="py-3 px-6 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all flex items-center gap-2"
        >
          <Play className="w-4 h-4 fill-white" /> Start Interactive Mock Session
        </button>
      </div>

      {/* Active Session Workspace */}
      {activeSession && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Question & Answer Editor (2 Cols) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 rounded-2xl glass-card space-y-4 border border-indigo-200 dark:border-indigo-900/50">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-gray-400 border-b border-slate-200 dark:border-gray-800 pb-3">
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  Question {activeQuestionIdx + 1} of {activeSession.questions.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 font-medium">
                  Status: {activeSession.status}
                </span>
              </div>

              <h3 className="font-bold text-lg text-slate-900 dark:text-white leading-snug">
                {currentQuestion?.questionText}
              </h3>

              {/* Text / Code Editor Area */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-gray-400">
                  Your Technical Response / System Design Architecture:
                </label>
                <textarea
                  rows={9}
                  placeholder="Type your structured solution here (include architectural components, caching strategy, database isolation, trade-offs, and Time/Space complexity)..."
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  className="w-full p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 text-xs sm:text-sm text-slate-900 dark:text-gray-100 focus:outline-none focus:border-indigo-500 font-mono leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={() =>
                    submitAnswerMutation.mutate({
                      sessionId: activeSession._id,
                      questionId: currentQuestion?.questionId,
                      answerText: answerInput,
                    })
                  }
                  disabled={!answerInput.trim() || submitAnswerMutation.isPending}
                  className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-emerald-600/30 transition-all flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />{" "}
                  {submitAnswerMutation.isPending ? "Evaluating Rubric..." : "Submit for AI Evaluation"}
                </button>

                {activeQuestionIdx < activeSession.questions.length - 1 && (
                  <button
                    onClick={() => {
                      setActiveQuestionIdx((prev) => prev + 1);
                      setAnswerInput("");
                    }}
                    className="py-2 px-4 rounded-xl bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-xs font-semibold text-slate-700 dark:text-gray-200 transition-colors flex items-center gap-1"
                  >
                    Next Question <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* AI Rubric Evaluation Panel (1 Col) */}
          <div className="space-y-4">
            <div className="p-6 rounded-2xl glass-card space-y-4 border border-slate-200 dark:border-surface-border">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-500" />
                Rubric Evaluation Report
              </h3>

              {currentQuestion?.score !== undefined ? (
                <div className="space-y-4">
                  {/* Overall Score Banner */}
                  <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-center">
                    <span className="text-xs text-slate-500 dark:text-gray-400 font-medium">Overall Technical Score</span>
                    <p className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-300 mt-0.5">{currentQuestion.score}%</p>
                  </div>

                  {/* Rubric Criteria Breakdown */}
                  {rubricScores && (
                    <div className="space-y-2.5 text-xs">
                      <div className="text-[10px] font-semibold text-slate-400 dark:text-gray-400 uppercase tracking-wider">
                        Evaluation Rubric
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600 dark:text-gray-300">Concept Coverage</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{rubricScores.concept_coverage}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${rubricScores.concept_coverage}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600 dark:text-gray-300">Trade-Off Analysis</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">{rubricScores.tradeoff_analysis}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${rubricScores.tradeoff_analysis}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600 dark:text-gray-300">Complexity & Big-O</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">{rubricScores.complexity_clarity}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${rubricScores.complexity_clarity}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600 dark:text-gray-300">System Architecture Depth</span>
                          <span className="font-bold text-violet-600 dark:text-violet-400">{rubricScores.system_depth}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-violet-500 rounded-full"
                            style={{ width: `${rubricScores.system_depth}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Concepts Present Chips */}
                  {conceptsPresent.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Identified Core Concepts:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {conceptsPresent.map((c: string, idx: number) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] border border-emerald-200 dark:border-emerald-800"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Concepts Missing Chips */}
                  {conceptsMissing.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Missing or Unaddressed Topics:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {conceptsMissing.map((c: string, idx: number) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] border border-rose-200 dark:border-rose-800"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trade-offs Detected */}
                  {tradeOffs.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <Cpu className="w-3.5 h-3.5" /> Detected Trade-Offs:
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-gray-300 text-[11px]">
                        {tradeOffs.map((t: string, idx: number) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Actionable Recommendations */}
                  {recommendations.length > 0 && (
                    <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200 dark:border-gray-800">
                      <p className="font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                        <Lightbulb className="w-3.5 h-3.5" /> Actionable Next Steps:
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-gray-400 text-[11px]">
                        {recommendations.map((r: string, idx: number) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400">
                  Submit your technical answer to trigger live rubric scoring, component validation, and Big-O efficiency analysis.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
