"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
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
} from "lucide-react";

const CATEGORIES = [
  { id: "backend", label: "Backend Architecture" },
  { id: "system_design_hld", label: "High Level System Design" },
  { id: "dsa", label: "Data Structures & Algorithms" },
  { id: "behavioral", label: "Behavioral & STAR Method" },
  { id: "ml", label: "AI / ML Pipelines" },
];

export default function InterviewPage() {
  const [selectedCategory, setSelectedCategory] = useState("backend");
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
      setAnswerInput("");
    },
  });

  const currentQuestion = activeSession?.questions?.[activeQuestionIdx];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          Mock Interview Preparation Workspace
          <Award className="w-5 h-5 text-indigo-400" />
        </h1>
        <p className="text-sm text-gray-400">Interactive Technical & Behavioral Mock Sessions with instant AI scoring evaluation</p>
      </div>

      {/* Category Tabs & Start Button */}
      <div className="p-6 rounded-2xl glass-card space-y-4">
        <h2 className="text-sm font-semibold text-gray-300">Select Interview Specialty Domain:</h2>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                selectedCategory === cat.id
                  ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                  : "bg-gray-900 border border-gray-800 text-gray-400 hover:text-white"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => startMutation.mutate(selectedCategory)}
          disabled={startMutation.isPending}
          className="py-3 px-6 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-sm shadow-xl shadow-indigo-600/30 transition-all flex items-center gap-2"
        >
          <Play className="w-4 h-4 fill-white" /> Start Interactive Mock Session
        </button>
      </div>

      {/* Active Session Workspace */}
      {activeSession && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Question & Answer Editor (2 Cols) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 rounded-2xl glass-card space-y-4 border border-indigo-500/30">
              <div className="flex items-center justify-between text-xs text-gray-400 border-b border-gray-800 pb-3">
                <span className="font-bold text-indigo-400">
                  Question {activeQuestionIdx + 1} of {activeSession.questions.length}
                </span>
                <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300">Status: {activeSession.status}</span>
              </div>

              <h3 className="font-bold text-lg text-white leading-snug">
                {currentQuestion?.questionText}
              </h3>

              {/* Text / Code Editor Area */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-400">Your Technical Response / System Design Architecture:</label>
                <textarea
                  rows={8}
                  placeholder="Type your structured solution here (include Time & Space complexity Big-O, metrics, or STAR steps)..."
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  className="w-full p-4 rounded-xl bg-gray-950 border border-gray-800 text-sm text-gray-100 focus:outline-none focus:border-indigo-500 font-mono leading-relaxed"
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
                  className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" /> Submit for AI Evaluation
                </button>

                {activeQuestionIdx < activeSession.questions.length - 1 && (
                  <button
                    onClick={() => {
                      setActiveQuestionIdx((prev) => prev + 1);
                      setAnswerInput("");
                    }}
                    className="py-2 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-200 transition-colors flex items-center gap-1"
                  >
                    Next Question <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* AI Evaluation Panel (1 Col) */}
          <div className="space-y-4">
            <div className="p-6 rounded-2xl glass-card space-y-4">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                AI Evaluation Feedback
              </h3>

              {currentQuestion?.score !== undefined ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-800 text-center">
                    <span className="text-xs text-gray-400">Score Rating</span>
                    <p className="text-3xl font-extrabold text-indigo-300 mt-0.5">{currentQuestion.score}%</p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Technical Accuracy</span>
                      <span className="font-bold text-emerald-400">{currentQuestion.feedback.technicalAccuracy}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Communication Clarity</span>
                      <span className="font-bold text-indigo-400">{currentQuestion.feedback.communicationClarity}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Solution Efficiency</span>
                      <span className="font-bold text-amber-400">{currentQuestion.feedback.solutionEfficiency}%</span>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-gray-300">
                    <p className="font-semibold text-emerald-400">Key Strengths:</p>
                    <ul className="list-disc list-inside space-y-1 text-gray-400">
                      {currentQuestion.feedback.strengths.map((s: string, idx: number) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-gray-500">
                  Submit an answer to receive live AI evaluation feedback and detailed Big-O metric scoring.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
