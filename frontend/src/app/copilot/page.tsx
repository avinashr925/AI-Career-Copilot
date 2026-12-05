"use client";

import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, getAccessToken, getApiBaseUrl, getCsrfToken } from "@/lib/api";
import {
  Bot,
  Send,
  User,
  Sparkles,
  FileText,
  Trash2,
  Cpu,
  CheckCircle2,
  Terminal,
  Plus,
  ChevronDown,
  ChevronRight,
  Square,
  ShieldCheck,
} from "lucide-react";

interface ToolExecution {
  tool: string;
  args?: Record<string, any>;
  preview?: string;
  latency_ms?: number;
}

interface ConfirmAction {
  confirmation_token?: string;
  action: string;
  job_id: string;
  title?: string;
  company?: string;
  status?: string;
  message: string;
  confirmed?: boolean;
  cancelled?: boolean;
}

interface Message {
  id: string;
  sender: "user" | "copilot";
  text: string;
  mode?: "rag" | "agent";
  sources?: Array<{
    sourceName?: string;
    source_name?: string;
    section?: string;
    snippet: string;
  }>;
  groundedness_score?: number;
  tools_called?: ToolExecution[];
  confirm_action?: ConfirmAction;
}

export default function CopilotPage() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"agent" | "rag">("agent");
  const [input, setInput] = useState("");
  const [localMessages, setLocalMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const hydratedHistoryRef = useRef(false);

  const { data: historyData } = useQuery({
    queryKey: ["rag-history"],
    queryFn: () => apiFetch<any>("/rag/history"),
  });

  useEffect(() => {
    if (hydratedHistoryRef.current) return;
    const serverMessages = historyData?.data?.messages;
    if (Array.isArray(serverMessages)) {
      hydratedHistoryRef.current = true;
      if (serverMessages.length > 0 && localMessages.length === 0) {
        setLocalMessages(
          serverMessages.map((m: any) => ({
            id: m.id,
            sender: m.sender,
            text: m.text,
            mode: "rag",
            sources: m.sources || [],
          }))
        );
      }
    }
  }, [historyData, localMessages.length]);

  const ragMutation = useMutation({
    mutationFn: (question: string) =>
      apiFetch<any>("/rag/query", {
        method: "POST",
        body: JSON.stringify({ question }),
      }),
    onSuccess: (data) => {
      const resp = data.data;
      setLocalMessages((prev) => [
        ...prev,
        {
          id: `rag-${Date.now()}`,
          sender: "copilot",
          text: resp.answer,
          mode: "rag",
          sources: resp.citations || resp.sources || [],
          groundedness_score: resp.groundedness_score,
        },
      ]);
      queryClient.invalidateQueries({ queryKey: ["rag-history"] });
    },
    onError: (err: any) => {
      setLocalMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "copilot",
          text: `Error: ${err.message || "Unable to query RAG service."}`,
          mode: "rag",
        },
      ]);
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: () => apiFetch<any>("/rag/history", { method: "DELETE" }),
    onSuccess: () => {
      setLocalMessages([]);
      queryClient.invalidateQueries({ queryKey: ["rag-history"] });
    },
  });

  const streamAgentMessage = async (userText: string) => {
    const msgId = `agent-${Date.now()}`;
    setLocalMessages((prev) => [
      ...prev,
      { id: msgId, sender: "copilot", text: "", mode: "agent", tools_called: [] },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      const token = getAccessToken();
      const csrf = getCsrfToken();
      const res = await fetch(`${getApiBaseUrl()}/agent/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({
          message: userText,
          conversation_history: localMessages.map((m) => ({
            role: m.sender === "user" ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Agent stream failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const eventMatch = frame.match(/^event: (.+)$/m);
          const dataMatch = frame.match(/^data: (.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const evType = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (evType === "token") {
            setLocalMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, text: m.text + (payload.text || "") } : m))
            );
          } else if (evType === "tool_end") {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === msgId
                  ? {
                      ...m,
                      tools_called: [
                        ...(m.tools_called || []),
                        {
                          tool: payload.name,
                          args: payload.args,
                          preview: payload.preview,
                          latency_ms: payload.latency_ms,
                        },
                      ],
                    }
                  : m
              )
            );
          } else if (evType === "citation") {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === msgId ? { ...m, sources: [...(m.sources || []), payload] } : m
              )
            );
          } else if (evType === "confirm_required") {
            setLocalMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, confirm_action: payload } : m))
            );
          } else if (evType === "error") {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === msgId ? { ...m, text: payload.message || "Agent error." } : m
              )
            );
          }
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setLocalMessages((prev) =>
          prev.map((m) =>
            m.id === msgId ? { ...m, text: `Error: ${err.message || "Stream interrupted."}` } : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleConfirmAction = async (msgId: string, action: ConfirmAction, approve: boolean) => {
    if (!action.confirmation_token) {
      setLocalMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, confirm_action: { ...action, cancelled: true }, text: `${m.text}\n\nConfirmation token missing; please re-request action.` }
            : m
        )
      );
      return;
    }

    setConfirmingId(msgId);
    try {
      const res = await apiFetch<{ success: boolean; data?: any }>("/agent/confirm", {
        method: "POST",
        body: JSON.stringify({
          confirmation_token: action.confirmation_token,
          approve,
        }),
      });
      setLocalMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.confirm_action
            ? {
                ...m,
                confirm_action: {
                  ...m.confirm_action,
                  confirmed: approve,
                  cancelled: !approve,
                },
                text: approve
                  ? `${m.text}\n\nAction confirmed and saved to your Application Tracker.`
                  : `${m.text}\n\nAction cancelled at your request.`,
              }
            : m
        )
      );
      if (approve && res.success) {
        queryClient.invalidateQueries({ queryKey: ["jobs-tracker"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard-applications"] });
      }
    } catch (err: any) {
      setLocalMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, text: `${m.text}\n\nConfirmation error: ${err?.message || "Failed"}` } : m
        )
      );
    } finally {
      setConfirmingId(null);
    }
  };

  const isPending = isStreaming || ragMutation.isPending;

  const handleSend = () => {
    if (!input.trim() || isPending) return;
    const userText = input.trim();
    setInput("");

    setLocalMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, sender: "user", text: userText, mode },
    ]);

    if (mode === "agent") {
      streamAgentMessage(userText);
    } else {
      ragMutation.mutate(userText);
    }
  };

  return (
    <div className="h-[calc(100vh-7.5rem)] flex flex-col md:flex-row gap-5 animate-in fade-in duration-300 max-w-7xl mx-auto">
      {/* Left Sidebar */}
      <div className="hidden md:flex flex-col w-64 rounded-2xl glass-card border border-slate-200 dark:border-surface-border p-3.5 space-y-3 shrink-0">
        <button
          onClick={() => setLocalMessages([])}
          className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all"
        >
          <Plus className="w-3.5 h-3.5" /> New Conversation
        </button>

        <div className="text-[11px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wider px-2 pt-2">
          Session
        </div>

        <div className="flex-1 overflow-y-auto px-2 text-xs text-slate-500 dark:text-gray-400">
          {localMessages.length === 0 ? (
            <p className="py-4">No messages in this session yet.</p>
          ) : (
            <p className="py-2">{localMessages.length} message(s) in current session.</p>
          )}
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-gray-800 text-[11px] text-slate-400 flex items-center justify-between px-1">
          <span>SSE Streaming</span>
          <span className="text-emerald-500">12 Tools</span>
        </div>
      </div>

      {/* Main Chat Workspace */}
      <div className="flex-1 flex flex-col rounded-2xl glass-card border border-slate-200 dark:border-surface-border p-4 md:p-6 space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-surface-border pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              AI Career Copilot
              <Sparkles className="w-4 h-4 text-indigo-500" />
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Streaming LLM agent with tool-call timeline, citations &amp; memory
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex rounded-xl bg-slate-100 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 p-1">
              <button
                onClick={() => setMode("agent")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  mode === "agent"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" /> Agent
              </button>
              <button
                onClick={() => setMode("rag")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  mode === "rag"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Resume RAG
              </button>
            </div>

            <button
              onClick={() => clearHistoryMutation.mutate()}
              disabled={clearHistoryMutation.isPending}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-gray-900 hover:bg-slate-200 dark:hover:bg-gray-800 border border-slate-200 dark:border-gray-800 text-xs text-slate-600 dark:text-gray-400 hover:text-rose-500 transition-colors flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {localMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2">
              <Bot className="w-10 h-10 text-indigo-500/70" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Start a conversation</h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md">
                Ask about matching jobs, skill gaps, cover notes, or query your uploaded resume.
              </p>
            </div>
          ) : (
            localMessages.map((msg) => {
              const isExpanded = !!expandedTools[msg.id];
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.sender === "copilot" && (
                    <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-indigo-600/30">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div className={`max-w-2xl space-y-2 ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                    {/* Collapsible Tool-Call Timeline */}
                    {msg.tools_called && msg.tools_called.length > 0 && (
                      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-2.5 space-y-1.5">
                        <button
                          onClick={() => setExpandedTools((p) => ({ ...p, [msg.id]: !p[msg.id] }))}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                        >
                          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          <Terminal className="w-3 h-3" />
                          <span>{msg.tools_called.length} tool call(s)</span>
                        </button>
                        {isExpanded && (
                          <div className="space-y-1 pt-1 border-t border-indigo-200/60 dark:border-indigo-800/40">
                            {msg.tools_called.map((tool, idx) => (
                              <div key={idx} className="text-[10px] font-mono text-slate-700 dark:text-gray-300 space-y-0.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{tool.tool}</span>
                                  {tool.latency_ms !== undefined && <span className="text-slate-400">{tool.latency_ms}ms</span>}
                                </div>
                                {tool.preview && <p className="text-slate-500 dark:text-gray-400 truncate">{tool.preview}</p>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                        msg.sender === "user"
                          ? "bg-indigo-600 text-white rounded-br-none"
                          : "bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-slate-800 dark:text-gray-200 rounded-bl-none shadow-sm"
                      }`}
                    >
                      {msg.text || (isStreaming ? "Thinking..." : "")}
                    </div>

                    {/* Confirm Card for Mutating Actions */}
                    {msg.confirm_action && !msg.confirm_action.confirmed && !msg.confirm_action.cancelled && (
                      <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>{msg.confirm_action.message}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={confirmingId === msg.id}
                            onClick={() => handleConfirmAction(msg.id, msg.confirm_action!, false)}
                            className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId === msg.id}
                            onClick={() => handleConfirmAction(msg.id, msg.confirm_action!, true)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                          >
                            {confirmingId === msg.id ? "Applying..." : "Confirm & Save"}
                          </button>
                        </div>
                      </div>
                    )}

                    {msg.groundedness_score !== undefined && msg.groundedness_score > 0 && (
                      <div className="flex items-center gap-2 pt-0.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full flex items-center gap-1 font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                          <CheckCircle2 className="w-3 h-3" />
                          Grounded: {Math.round(msg.groundedness_score * 100)}%
                        </span>
                      </div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.sources.map((src, i) => {
                          const name = src.sourceName || src.source_name || src.section || "Resume Chunk";
                          return (
                            <div
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-[11px] text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5"
                              title={src.snippet}
                            >
                              <FileText className="w-3 h-3 text-indigo-500" />
                              <span className="truncate max-w-[180px]">{name}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {msg.sender === "user" && (
                    <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-gray-800 flex items-center justify-center text-slate-700 dark:text-gray-300 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Input Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-gray-800/80">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 p-2 rounded-2xl focus-within:border-indigo-500 transition-colors">
            <input
              type="text"
              placeholder={
                mode === "agent"
                  ? "Ask the agent to search, rank, compare, or draft cover notes..."
                  : "Ask questions about your indexed resume..."
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              disabled={isPending}
              className="flex-1 bg-transparent border-none text-slate-900 dark:text-white px-3 focus:outline-none text-xs sm:text-sm placeholder-slate-400 dark:placeholder-gray-500"
            />
            {isStreaming ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-md transition-all shrink-0"
                title="Stop streaming"
              >
                <Square className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!input.trim() || isPending}
                className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-md transition-all shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
