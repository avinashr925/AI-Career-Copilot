"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  Briefcase,
  Plus,
  Trash2,
  Calendar,
  DollarSign,
  MapPin,
  ExternalLink,
  Clock,
  X,
  Loader2,
  Sparkles,
  ChevronRight,
} from "lucide-react";

interface JobApplication {
  _id: string;
  company: string;
  role: string;
  salary?: string;
  location?: string;
  status: "wishlist" | "applied" | "interview" | "rejected" | "offer" | "accepted" | "archived";
  applicationUrl?: string;
  interviewDate?: string;
  notes?: string;
  timeline: Array<{
    status: string;
    date: string;
    notes?: string;
  }>;
  createdAt: string;
}

const COLUMNS: Array<{ key: JobApplication["status"]; label: string; color: string }> = [
  { key: "wishlist", label: "Wishlist", color: "border-t-gray-500 bg-gray-500/5 text-gray-400" },
  { key: "applied", label: "Applied", color: "border-t-blue-500 bg-blue-500/5 text-blue-400" },
  { key: "interview", label: "Interviewing", color: "border-t-amber-500 bg-amber-500/5 text-amber-400" },
  { key: "offer", label: "Offer Received", color: "border-t-emerald-500 bg-emerald-500/5 text-emerald-400" },
  { key: "rejected", label: "Rejected", color: "border-t-red-500 bg-red-500/5 text-red-400" },
  { key: "accepted", label: "Accepted", color: "border-t-indigo-500 bg-indigo-500/5 text-indigo-400" },
  { key: "archived", label: "Archived", color: "border-t-purple-500 bg-purple-500/5 text-purple-400" },
];

export default function JobsPage() {
  const queryClient = useQueryClient();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobApplication | null>(null);

  // Form state
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [salary, setSalary] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState<JobApplication["status"]>("wishlist");
  const [applicationUrl, setApplicationUrl] = useState("");
  const [interviewDate, setInterviewDate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["jobs"],
    queryFn: () => apiFetch<{ success: boolean; data: { jobs: JobApplication[] } }>("/jobs"),
  });

  const jobs = data?.data?.jobs || [];

  const createMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/jobs", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      setIsAddModalOpen(false);
      resetForm();
    },
    onError: (err: any) => setError(err.message || "Failed to add application"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiFetch(`/jobs/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (resData: any) => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      // Update selected job modal if open
      if (selectedJob && selectedJob._id === resData.data.job._id) {
        setSelectedJob(resData.data.job);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      setSelectedJob(null);
    },
  });

  const resetForm = () => {
    setCompany("");
    setRole("");
    setSalary("");
    setLocation("");
    setStatus("wishlist");
    setApplicationUrl("");
    setInterviewDate("");
    setNotes("");
    setError("");
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) return;

    createMutation.mutate({
      company,
      role,
      salary: salary || undefined,
      location: location || undefined,
      status,
      applicationUrl: applicationUrl || undefined,
      interviewDate: interviewDate ? new Date(interviewDate).toISOString() : undefined,
      notes: notes || undefined,
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            Job Application Tracker
            <Briefcase className="w-5 h-5 text-indigo-400" />
          </h1>
          <p className="text-sm text-gray-400">Track and manage your recruiting pipelines, interview timelines & job status history</p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Log Application
        </button>
      </div>

      {/* Kanban Board Layout */}
      {isLoading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMNS.map((col) => (
            <div key={col.key} className="w-72 shrink-0 h-96 rounded-2xl glass-card animate-pulse" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="p-12 rounded-2xl glass-card border border-gray-800 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400">
            <Briefcase className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">No applications tracked yet</h3>
            <p className="text-xs text-gray-500 mt-1">Get started by adding your first target job application.</p>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white"
          >
            Log Application
          </button>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 items-start">
          {COLUMNS.map((col) => {
            const columnJobs = jobs.filter((j) => j.status === col.key);
            return (
              <div key={col.key} className={`w-72 shrink-0 rounded-2xl glass-card border-t-2 ${col.color} p-4 space-y-3`}>
                <div className="flex items-center justify-between border-b border-gray-800/40 pb-2">
                  <span className="text-xs font-bold text-white">{col.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-950 border border-surface-border text-[10px] text-gray-400 font-semibold">
                    {columnJobs.length}
                  </span>
                </div>

                <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
                  {columnJobs.map((job) => (
                    <div
                      key={job._id}
                      onClick={() => setSelectedJob(job)}
                      className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 hover:border-gray-700 transition-all cursor-pointer space-y-2 group"
                    >
                      <h4 className="font-bold text-white text-xs group-hover:text-indigo-400 transition-colors truncate">
                        {job.role}
                      </h4>
                      <p className="text-[11px] text-gray-400 font-medium truncate">{job.company}</p>

                      <div className="flex items-center justify-between text-[10px] text-gray-500 pt-1">
                        {job.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" /> {job.location}
                          </span>
                        )}
                        {job.interviewDate && (
                          <span className="flex items-center gap-1 text-amber-400">
                            <Calendar className="w-3 h-3" /> Interview Set
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Job Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-400" /> Log Job Application
              </h3>
              <button
                onClick={() => {
                  setIsAddModalOpen(false);
                  resetForm();
                }}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Company Name *</label>
                  <input
                    type="text"
                    required
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700 focus:outline-none focus:border-indigo-500"
                    placeholder="e.g. Stripe"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Job Role / Title *</label>
                  <input
                    type="text"
                    required
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700 focus:outline-none"
                    placeholder="e.g. Software Engineer"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Salary Package</label>
                  <input
                    type="text"
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700"
                    placeholder="e.g. $140,000 / year"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Job Location</label>
                  <input
                    type="text"
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700"
                    placeholder="e.g. San Francisco, CA (Remote)"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Current Pipeline Status</label>
                  <select
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white focus:outline-none"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                  >
                    {COLUMNS.map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Interview Date</label>
                  <input
                    type="datetime-local"
                    className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white focus:outline-none"
                    value={interviewDate}
                    onChange={(e) => setInterviewDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400">Application Post Link</label>
                <input
                  type="url"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700"
                  placeholder="https://..."
                  value={applicationUrl}
                  onChange={(e) => setApplicationUrl(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400">Additional Notes / Interview Logs</label>
                <textarea
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white placeholder-gray-700 h-16 resize-none"
                  placeholder="Paste details about the application process here..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white shadow-lg flex items-center justify-center gap-1.5"
              >
                {createMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Log Application</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* View Job Details Modal */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-white">{selectedJob.role}</h3>
                <p className="text-xs text-gray-400">{selectedJob.company}</p>
              </div>
              <button onClick={() => setSelectedJob(null)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-gray-950 border border-gray-800/80 rounded-xl space-y-0.5">
                  <span className="text-gray-500 font-semibold">Salary Package</span>
                  <p className="font-bold text-white flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5 text-gray-500" /> {selectedJob.salary || "Not Specified"}
                  </p>
                </div>
                <div className="p-3 bg-gray-950 border border-gray-800/80 rounded-xl space-y-0.5">
                  <span className="text-gray-500 font-semibold">Job Location</span>
                  <p className="font-bold text-white flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-gray-500" /> {selectedJob.location || "Not Specified"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Update Status</label>
                  <select
                    className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white focus:outline-none"
                    value={selectedJob.status}
                    onChange={(e) =>
                      updateMutation.mutate({
                        id: selectedJob._id,
                        body: { status: e.target.value },
                      })
                    }
                  >
                    {COLUMNS.map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Interview Date</label>
                  <input
                    type="datetime-local"
                    className="w-full bg-gray-950 border border-gray-800 rounded-xl px-3 py-2 text-white focus:outline-none"
                    value={
                      selectedJob.interviewDate
                        ? new Date(selectedJob.interviewDate).toISOString().slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      updateMutation.mutate({
                        id: selectedJob._id,
                        body: { interviewDate: e.target.value ? new Date(e.target.value).toISOString() : "" },
                      })
                    }
                  />
                </div>
              </div>

              {selectedJob.applicationUrl && (
                <div className="space-y-1">
                  <span className="text-gray-500 font-semibold">Job Post URL</span>
                  <a
                    href={selectedJob.applicationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-400 hover:underline flex items-center gap-1.5 mt-0.5"
                  >
                    Open original post <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Status Timeline History logs */}
              <div className="space-y-3 border-t border-gray-800/80 pt-4">
                <h4 className="font-bold text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-400" /> Pipeline Timeline History
                </h4>
                <div className="space-y-2 border-l border-gray-800 ml-2.5 pl-4">
                  {selectedJob.timeline.map((entry, idx) => (
                    <div key={idx} className="relative space-y-0.5">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-indigo-500 border-2 border-gray-900" />
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white capitalize text-[11px]">
                          {entry.status}
                        </span>
                        <span className="text-[10px] text-gray-500">
                          {new Date(entry.date).toLocaleString()}
                        </span>
                      </div>
                      {entry.notes && <p className="text-[11px] text-gray-400">{entry.notes}</p>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between border-t border-gray-800 pt-4 mt-2">
                <button
                  onClick={() => {
                    if (confirm("Are you sure you want to delete this job application?")) {
                      deleteMutation.mutate(selectedJob._id);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> Delete Application
                </button>
                <button
                  onClick={() => setSelectedJob(null)}
                  className="px-5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
                >
                  Close View
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
