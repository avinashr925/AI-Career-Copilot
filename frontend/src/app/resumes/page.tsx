"use client";

import { useState, useRef } from "react";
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
  Sparkles,
  AlertTriangle,
  Download,
  GraduationCap,
  Briefcase,
  Wrench,
  Code,
  Check,
  X,
  FileCheck,
} from "lucide-react";

export default function ResumesPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [inspectResume, setInspectResume] = useState<any | null>(null);

  // Fetch all user resumes
  const { data, isLoading } = useQuery({
    queryKey: ["user-resumes"],
    queryFn: () => apiFetch<any>("/resumes"),
  });
  const resumes = data?.data?.resumes || [];

  // Drag and drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file: File) => {
    setUploadError(null);
    setUploadSuccess(null);
    const validTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/msword",
      "text/plain",
    ];

    if (!validTypes.includes(file.type) && !file.name.match(/\.(pdf|docx|txt)$/i)) {
      setUploadError("Invalid file type. Please upload a PDF, DOCX, or TXT resume.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError("File exceeds 5MB size limit.");
      return;
    }

    setSelectedFile(file);
  };

  // Upload handler
  const handleUpload = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const formData = new FormData();
      formData.append("resume", selectedFile);

      const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

      const res = await fetch(`${baseUrl}/resumes/upload`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      const resJson = await res.json();

      if (!res.ok) {
        throw new Error(resJson?.error?.message || "Resume upload and extraction failed");
      }

      setUploadSuccess(`Successfully parsed and indexed "${selectedFile.name}"!`);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["primary-resume"] });
    } catch (err: any) {
      setUploadError(err.message || "Failed to process resume document.");
    } finally {
      setIsUploading(false);
    }
  };

  // Set as primary mutation
  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}/primary`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["primary-resume"] });
    },
  });

  // Delete resume mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["primary-resume"] });
      if (inspectResume) setInspectResume(null);
    },
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-surface-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            My Resume Workspace
            <FileText className="w-5 h-5 text-indigo-500" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-1">
            Manage your professional resumes, extract structured skills, and configure vector indexing
          </p>
        </div>
      </div>

      {/* Drag-and-Drop Upload Card */}
      <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-4">
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all ${
            dragActive
              ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20"
              : "border-slate-300 dark:border-gray-800 hover:border-indigo-400 dark:hover:border-gray-700 bg-slate-50/50 dark:bg-gray-900/30"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleFileChange}
            className="hidden"
            id="resume-upload-input"
          />

          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>

          {selectedFile ? (
            <div className="space-y-3">
              <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-500" />
                {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={handleUpload}
                  disabled={isUploading}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isUploading ? "Extracting & Indexing..." : "Process & Index Resume"}
                </button>
                <button
                  onClick={() => setSelectedFile(null)}
                  disabled={isUploading}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-400 text-xs font-medium hover:text-slate-900 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="resume-upload-input"
                className="cursor-pointer font-bold text-sm text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Click to upload
              </label>{" "}
              <span className="text-sm text-slate-600 dark:text-gray-400">or drag and drop your file here</span>
              <p className="text-xs text-slate-400 dark:text-gray-500">
                Supports PDF, DOCX, and TXT documents up to 5MB
              </p>
            </div>
          )}
        </div>

        {/* Feedback alerts */}
        {uploadError && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{uploadSuccess}</span>
          </div>
        )}

        {/* Pipeline Stepper Indicator */}
        <div className="pt-2 border-t border-slate-100 dark:border-gray-800/80">
          <div className="text-[11px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wider mb-2">
            Automated Ingestion Pipeline:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center gap-2 text-slate-700 dark:text-gray-300">
              <Check className="w-3.5 h-3.5 text-indigo-500" /> 1. Text Parsing
            </div>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center gap-2 text-slate-700 dark:text-gray-300">
              <Check className="w-3.5 h-3.5 text-indigo-500" /> 2. 1k+ Skill Mapping
            </div>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center gap-2 text-slate-700 dark:text-gray-300">
              <Check className="w-3.5 h-3.5 text-indigo-500" /> 3. Structure Extract
            </div>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 flex items-center gap-2 text-slate-700 dark:text-gray-300">
              <Check className="w-3.5 h-3.5 text-indigo-500" /> 4. BGE Vector Index
            </div>
          </div>
        </div>
      </div>

      {/* Uploaded Versions List & Inspection Split */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-indigo-500" />
          Uploaded Versions ({resumes.length})
        </h2>

        {resumes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {resumes.map((resItem: any) => (
              <div
                key={resItem._id}
                className={`p-5 rounded-2xl glass-card space-y-4 border transition-all ${
                  resItem.isPrimary
                    ? "border-indigo-500/80 shadow-md ring-1 ring-indigo-500/20"
                    : "border-slate-200 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {resItem.fileName}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-gray-500">
                        Version {resItem.version} • {new Date(resItem.uploadedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {resItem.isPrimary && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0">
                      <Star className="w-3 h-3 fill-indigo-600 dark:fill-indigo-300" /> Primary
                    </span>
                  )}
                </div>

                {/* Extracted stats snippet */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 text-[11px] space-y-1">
                  <div className="flex justify-between text-slate-600 dark:text-gray-400">
                    <span>Parsed Sections:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {resItem.sections?.length || 4} detected
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-gray-400">
                    <span>Vector Status:</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Indexed (384-d)
                    </span>
                  </div>
                </div>

                {/* Actions Bar */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-gray-800/80">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setInspectResume(resItem)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-xs font-semibold text-slate-700 dark:text-gray-300 transition-colors flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                    {!resItem.isPrimary && (
                      <button
                        onClick={() => setPrimaryMutation.mutate(resItem._id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs font-semibold text-slate-600 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      >
                        Set Primary
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => deleteMutation.mutate(resItem._id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
                    title="Delete resume"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-10 rounded-2xl glass-card text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">No Resumes Uploaded Yet</h3>
            <p className="text-xs text-slate-500 dark:text-gray-400 max-w-sm mx-auto">
              Upload your first resume using the dropzone above to extract your skills, compute ATS scores, and unlock personalized recommendations.
            </p>
          </div>
        )}
      </div>

      {/* Inspect Resume Modal */}
      {inspectResume && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-500" />
                  {inspectResume.fileName}
                </h3>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">
                  Version {inspectResume.version} • Indexed with BGE-small embeddings
                </p>
              </div>
              <button
                onClick={() => setInspectResume(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Extracted Sections Preview */}
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-2">
                <span className="font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                  Extracted Raw Text & Sections ({inspectResume.sections?.length || 0})
                </span>
                <div className="max-h-60 overflow-y-auto font-mono text-[11px] text-slate-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed pr-2">
                  {inspectResume.extractedText || "Resume text extracted and indexed into vector database."}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setInspectResume(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
