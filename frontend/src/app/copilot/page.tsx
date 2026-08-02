"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Bot,
  Send,
  User,
  Sparkles,
  FileText,
  Trash2,
} from "lucide-react";

interface Message {
  id: string;
  sender: "user" | "copilot";
  text: string;
  sources?: Array<{
    sourceName: string;
    relevanceScore: number;
    snippet: string;
  }>;
}

export default function CopilotPage() {
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");

  const { data: historyData } = useQuery({
    queryKey: ["rag-history"],
    queryFn: () => apiFetch<any>("/rag/history"),
  });

  const messages: Message[] = historyData?.data?.messages || [
    {
      id: "1",
      sender: "copilot",
      text: "Hello Avinash! I am your Production RAG AI Career Copilot. I have indexed your resume and profile documents. Ask me anything about your technical career alignment, resume bullet optimizations, or Big Tech interview strategies!\n\n[Source: Career Copilot Base]",
    },
  ];

  const queryMutation = useMutation({
    mutationFn: (question: string) =>
      apiFetch<any>("/rag/query", {
        method: "POST",
        body: JSON.stringify({ question }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rag-history"] });
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: () => apiFetch("/rag/history", { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rag-history"] });
    },
  });

  const handleSend = () => {
    if (!input.trim()) return;
    const userMsg = input.trim();
    setInput("");
    queryMutation.mutate(userMsg);
  };

  return (
    <div className="h-[calc(100vh-7rem)] flex flex-col space-y-4 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-surface-border pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            Production RAG AI Copilot
            <Bot className="w-6 h-6 text-indigo-400" />
          </h1>
          <p className="text-sm text-gray-400">Contextual vector search & LangChain RAG pipeline with persistent memory & inline source attribution</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => clearHistoryMutation.mutate()}
            className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-xs text-gray-400 hover:text-red-400 transition-colors flex items-center gap-1.5"
            title="Clear Chat Memory"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Memory
          </button>
          <div className="flex items-center gap-2 text-xs text-indigo-300 bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-500/20">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> Vector Index Active (400-char chunks)
          </div>
        </div>
      </div>

      {/* Chat Messages Window */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-2">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-4 ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.sender === "copilot" && (
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-indigo-600/30">
                <Bot className="w-5 h-5" />
              </div>
            )}
            <div className={`max-w-2xl space-y-2 ${msg.sender === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                  msg.sender === "user"
                    ? "bg-indigo-600 text-white rounded-br-none"
                    : "glass-card text-gray-200 rounded-bl-none border border-gray-800"
                }`}
              >
                {msg.text}
              </div>

              {/* Source Attribution Chips */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {msg.sources.map((src, i) => (
                    <div
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-gray-900 border border-gray-800 text-[11px] text-indigo-300 flex items-center gap-1.5"
                    >
                      <FileText className="w-3 h-3 text-indigo-400" />
                      <span>{src.sourceName}</span>
                      <span className="text-emerald-400 font-semibold">{src.relevanceScore}% match</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {msg.sender === "user" && (
              <div className="w-9 h-9 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-300 shrink-0">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Quick Suggestions & Input Bar */}
      <div className="space-y-3 pt-2">
        <div className="flex gap-2 overflow-x-auto pb-1 text-xs">
          {[
            "How does my resume match Google Staff SDE roles?",
            "What technical skills am I missing for OpenAI?",
            "Give me 3 STAR behavioral interview tips.",
          ].map((prompt) => (
            <button
              key={prompt}
              onClick={() => {
                setInput(prompt);
              }}
              className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-gray-400 hover:text-gray-200 transition-colors whitespace-nowrap"
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 bg-gray-900/90 border border-surface-border p-2 rounded-2xl focus-within:border-indigo-500 transition-colors">
          <input
            type="text"
            placeholder="Ask AI Copilot about your resume, career roadmap, or system design prep..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            className="flex-1 bg-transparent border-none text-white px-3 focus:outline-none text-sm placeholder-gray-500"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || queryMutation.isPending}
            className="p-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-lg shadow-indigo-600/30 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
