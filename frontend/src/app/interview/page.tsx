"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Award,
  Play,
  CheckCircle2,
  Sparkles,
  Clock,
  ArrowRight,
  AlertTriangle,
  Lightbulb,
  History,
  AlertCircle,
} from "lucide-react";

const CATEGORIES = [
  { id: "system_design_hld", label: "High-Level System Design" },
  { id: "system_design_lld", label: "Low-Level Object Design" },
  { id: "backend", label: "Backend & Concurrency" },
  { id: "frontend", label: "Frontend & Web Performance" },
  { id: "dsa", label: "DSA & Algorithms" },
  { id: "behavioral", label: "Behavioral & STAR" },
  { id: "hr", label: "HR & Culture Fit" },
  { id: "ml", label: "MLOps & RAG Systems" },
];

export default function InterviewPage() {
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState("system_design_hld");
  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [answerInput, setAnswerInput] = useState("");
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [evalError, setEvalError] = useState<string | null>(null);

  const { data: sessionsData } = useQuery({
    queryKey: ["interview-sessions"],
    queryFn: () => apiFetch<any>("/interview/sessions"),
  });
  const pastSessions = sessionsData?.data?.sessions || [];

  useEffect(() => {
    if (!activeSession || activeSession.status === "completed") return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeSession, activeQuestionIdx]);

  const startMutation = useMutation({
    mutationFn: (category: string) =>
      apiFetch<any>("/interview/start", {
        method: "POST",
        body: JSON.stringify({ category }),
      }),
    onSuccess: (data) => {
      setEvalError(null);
      setActiveSession(data.data.session);
      setActiveQuestionIdx(0);
      setAnswerInput("");
      setElapsedSeconds(0);
      queryClient.invalidateQueries({ queryKey: ["interview-sessions"] });
    },
    onError: (err: any) => {
      setEvalError(err?.message || "Failed to start interview session.");
    },
  });

  const submitAnswerMutation = useMutation({
    mutationFn: ({ sessionId, questionId, answerText }: any) =>
      apiFetch<any>(`/interview/${sessionId}/answer`, {
        method: "POST",
        body: JSON.stringify({ questionId, answerText }),
        timeoutMs: 30000,
      }),
    onSuccess: (data) => {
      setEvalError(null);
      setActiveSession(data.data.session);
      queryClient.invalidateQueries({ queryKey: ["interview-sessions"] });
    },
    onError: (err: any) => {
      setEvalError(err?.message || "Failed to evaluate interview response.");
    },
  });

  const currentQuestion = activeSession?.questions?.[activeQuestionIdx];
  const feedback = currentQuestion?.feedback;
  const conceptsPresent = feedback?.strengths || currentQuestion?.concepts_present || [];
  const conceptsMissing = feedback?.improvements || currentQuestion?.concepts_missing || [];
  const formatTimer = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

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
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 font-mono flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-500" /> {formatTimer(elapsedSeconds)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 font-medium">
                    Status: {activeSession.status}
                  </span>
                </div>
              </div>

              {evalError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-red-950/30 border border-rose-200 dark:border-red-800 text-rose-700 dark:text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{evalError}</span>
                </div>
              )}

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
                    type="button"
                    onClick={() => {
                      const nextIdx = activeQuestionIdx + 1;
                      setActiveQuestionIdx(nextIdx);
                      setAnswerInput(activeSession.questions[nextIdx]?.userAnswer || "");
                      setElapsedSeconds(0);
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
                  {feedback && (
                    <div className="space-y-2.5 text-xs">
                      <div className="text-[10px] font-semibold text-slate-400 dark:text-gray-400 uppercase tracking-wider">
                        Evaluation Rubric
                      </div>
                      {[
                        { label: "Technical Accuracy", val: feedback.technicalAccuracy, bar: "bg-indigo-500", text: "text-indigo-600 dark:text-indigo-400" },
                        { label: "Trade-Offs / STAR", val: feedback.starFrameworkScore, bar: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
                        { label: "Efficiency & Depth", val: feedback.solutionEfficiency, bar: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
                        { label: "Communication Clarity", val: feedback.communicationClarity, bar: "bg-violet-500", text: "text-violet-600 dark:text-violet-400" },
                      ].map((metric) => (
                        <div key={metric.label}>
                          <div className="flex justify-between mb-1">
                            <span className="text-slate-600 dark:text-gray-300">{metric.label}</span>
                            <span className={`font-bold ${metric.text}`}>{metric.val ?? 0}%</span>
                          </div>
                          <div className="h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${metric.bar} rounded-full`}
                              style={{ width: `${metric.val ?? 0}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Concepts Present Chips */}
                  {conceptsPresent.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Strengths &amp; Core Concepts:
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
                    <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200 dark:border-gray-800">
                      <p className="font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                        <Lightbulb className="w-3.5 h-3.5" /> Actionable Improvements:
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-gray-300 text-[11px]">
                        {conceptsMissing.map((c: string, idx: number) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400">
                  Submit your answer to trigger rubric scoring and actionable feedback.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Past Interview Sessions History */}
      <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-500" />
          Recent Interview Sessions ({pastSessions.length})
        </h2>
        {pastSessions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">No interview sessions recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pastSessions.slice(0, 6).map((sess: any) => (
              <button
                key={sess._id}
                type="button"
                onClick={() => {
                  setActiveSession(sess);
                  setActiveQuestionIdx(0);
                  setAnswerInput(sess.questions?.[0]?.userAnswer || "");
                  setElapsedSeconds(0);
                }}
                className="p-4 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 hover:border-indigo-400 text-left space-y-1 transition-all"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white truncate">{sess.title || sess.category}</span>
                  {sess.overallScore !== undefined && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 font-bold text-[10px]">
                      {sess.overallScore}%
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  {sess.status} • {new Date(sess.createdAt).toLocaleDateString()}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
