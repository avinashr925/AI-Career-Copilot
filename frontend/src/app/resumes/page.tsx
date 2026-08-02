"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  Trash2,
  Star,
  Eye,
  Clock,
  Layers,
  ArrowRightLeft,
  TrendingUp,
  X,
  Sparkles,
} from "lucide-react";

export default function ResumesPage() {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [inspectResume, setInspectResume] = useState<any | null>(null);
  const [compareVersions, setCompareVersions] = useState<{ a?: string; b?: string }>({});
  const [comparisonModalResult, setComparisonModalResult] = useState<any | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["user-resumes"],
    queryFn: () => apiFetch<any>("/resumes"),
  });

  const { data: analyticsData } = useQuery({
    queryKey: ["resume-analytics"],
    queryFn: () => apiFetch<any>("/resumes/analytics"),
  });

  const resumes = data?.data?.resumes || [];
  const analytics = analyticsData?.data || { totalVersions: resumes.length, latestVersion: resumes.length };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("resume", selectedFile);

      const token = localStorage.getItem("accessToken");
      const res = await fetch("http://localhost:4000/api/v1/resumes/upload", {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
        queryClient.invalidateQueries({ queryKey: ["resume-analytics"] });
        setSelectedFile(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsUploading(false);
    }
  };

  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}/primary`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["user-resumes"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["resume-analytics"] });
    },
  });

  const compareMutation = useMutation({
    mutationFn: (body: { versionAId: string; versionBId: string }) =>
      apiFetch<any>("/resumes/compare", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (resData) => {
      setComparisonModalResult(resData.data.comparison);
    },
  });

  const handleCompareClick = (resumeId: string) => {
    if (!compareVersions.a) {
      setCompareVersions({ a: resumeId });
    } else if (!compareVersions.b && compareVersions.a !== resumeId) {
      const newVersions = { a: compareVersions.a, b: resumeId };
      setCompareVersions(newVersions);
      compareMutation.mutate({ versionAId: newVersions.a, versionBId: newVersions.b });
    } else {
      setCompareVersions({ a: resumeId });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          Resume Intelligence Platform
          <FileText className="w-5 h-5 text-indigo-400" />
        </h1>
        <p className="text-sm text-gray-400">Production resume upload pipeline, OCR parsing, side-by-side version comparison & analytics</p>
      </div>

      {/* Analytics Summary Banner */}
      <div className="p-6 rounded-2xl glass-card border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-lg">
            v{analytics.latestVersion || 1}
          </div>
          <div>
            <h2 className="font-bold text-base text-white">Active Resume Iteration Cycle</h2>
            <p className="text-xs text-gray-400 mt-0.5">Total Uploaded Versions: <span className="text-indigo-400 font-semibold">{analytics.totalVersions}</span></p>
          </div>
        </div>

        {resumes.length >= 2 && (
          <div className="text-xs text-indigo-300 bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-500/20 flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400" /> Select 2 versions below to compare differences
          </div>
        )}
      </div>

      {/* Upload Dropzone */}
      <div className="p-8 rounded-2xl glass-card border-2 border-dashed border-gray-800 hover:border-indigo-500/50 transition-all text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400">
          <UploadCloud className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-base font-bold text-white">Upload New Resume Version</h3>
          <p className="text-xs text-gray-400 mt-1">Supports PDF & DOCX up to 5MB. Automatic OCR fallback parsing & versioning.</p>
        </div>

        <div className="max-w-xs mx-auto flex items-center gap-3">
          <input
            type="file"
            accept=".pdf,.docx"
            id="fileInput"
            className="hidden"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          />
          <label
            htmlFor="fileInput"
            className="flex-1 py-2.5 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-200 cursor-pointer border border-gray-700 transition-colors"
          >
            {selectedFile ? selectedFile.name : "Choose File"}
          </label>
          <button
            onClick={handleUpload}
            disabled={!selectedFile || isUploading}
            className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-1.5"
          >
            {isUploading ? "Parsing..." : "Upload & Parse"}
          </button>
        </div>
      </div>

      {/* Resume History List */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-indigo-400" />
          Resume Versions ({resumes.length})
        </h2>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-20 rounded-2xl glass-card animate-pulse" />
            ))}
          </div>
        ) : resumes.length === 0 ? (
          <div className="p-8 rounded-2xl glass-card text-center text-sm text-gray-400">
            No resume versions uploaded yet. Upload your first resume above!
          </div>
        ) : (
          <div className="space-y-3">
            {resumes.map((resume: any) => {
              const isSelectedForCompare = compareVersions.a === resume._id || compareVersions.b === resume._id;
              return (
                <div
                  key={resume._id}
                  className={`p-5 rounded-2xl glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                    isSelectedForCompare ? "border-indigo-500 bg-indigo-950/20" : "hover:border-gray-700"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center font-bold text-indigo-400 text-sm">
                      v{resume.version}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white text-sm">{resume.title}</h3>
                        {resume.isPrimary && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-semibold border border-amber-500/30 flex items-center gap-1">
                            <Star className="w-3 h-3 fill-amber-300 text-amber-300" /> Primary Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-1 flex items-center gap-3">
                        <span>{resume.fileMeta.originalName}</span>
                        <span>•</span>
                        <span>{(resume.fileMeta.size / 1024).toFixed(1)} KB</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {new Date(resume.createdAt).toLocaleDateString()}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCompareClick(resume._id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1 ${
                        isSelectedForCompare
                          ? "bg-indigo-600 text-white border-indigo-500"
                          : "bg-gray-800 hover:bg-gray-700 text-gray-300 border-gray-700"
                      }`}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Compare
                    </button>

                    <button
                      onClick={() => setInspectResume(resume)}
                      className="p-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
                      title="Inspect Parsed Sections"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {!resume.isPrimary && (
                      <button
                        onClick={() => setPrimaryMutation.mutate(resume._id)}
                        className="px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                      >
                        <Star className="w-3.5 h-3.5" /> Set Primary
                      </button>
                    )}

                    <button
                      onClick={() => deleteMutation.mutate(resume._id)}
                      className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-colors"
                      title="Delete Version"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Comparison Result Modal */}
      {comparisonModalResult && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-indigo-400" />
                Side-by-Side Version Comparison
              </h3>
              <button onClick={() => setComparisonModalResult(null)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 flex justify-between">
                <div>
                  <p className="font-bold text-indigo-400">{comparisonModalResult.versionA.title}</p>
                  <p className="text-gray-500">Base Version v{comparisonModalResult.versionA.version}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-400">{comparisonModalResult.versionB.title}</p>
                  <p className="text-gray-500">Compared Version v{comparisonModalResult.versionB.version}</p>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-emerald-400 mb-1.5">Added Skills in v{comparisonModalResult.versionB.version}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {comparisonModalResult.skillsDiff.added.length > 0 ? (
                    comparisonModalResult.skillsDiff.added.map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-800">
                        + {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-gray-500">No new skills added</span>
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-300 mb-1.5">Retained Skills ({comparisonModalResult.skillsDiff.retained.length})</h4>
                <p className="text-gray-400 leading-relaxed">{comparisonModalResult.skillsDiff.retained.join(", ") || "None"}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Sections Modal */}
      {inspectResume && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <h3 className="font-bold text-lg text-white">Parsed Resume Structure ({inspectResume.title})</h3>
              <button onClick={() => setInspectResume(null)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4 text-xs text-gray-300">
              <div>
                <h4 className="font-semibold text-indigo-400 mb-1">Contact Info</h4>
                <p>Name: {inspectResume.parsedSections?.contactInfo?.name || "N/A"}</p>
                <p>Email: {inspectResume.parsedSections?.contactInfo?.email || "N/A"}</p>
              </div>
              <div>
                <h4 className="font-semibold text-indigo-400 mb-1">Extracted Skills ({inspectResume.parsedSections?.skills?.length})</h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {inspectResume.parsedSections?.skills?.map((s: string) => (
                    <span key={s} className="px-2 py-1 bg-indigo-950 border border-indigo-800 rounded-md text-indigo-300">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
