"use client";

import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch, getAccessToken, getApiBaseUrl } from "@/lib/api";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  Trash2,
  Star,
  Eye,
  Layers,
  Sparkles,
  AlertTriangle,
  Download,
  GitCompare,
  Edit3,
  Briefcase,
  Check,
  X,
  FileCheck,
  Loader2,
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

  // Section Editor modal state
  const [editResume, setEditResume] = useState<any | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editLinkedin, setEditLinkedin] = useState("");
  const [editGithub, setEditGithub] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editSkillsText, setEditSkillsText] = useState("");
  const [editCertsText, setEditCertsText] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Version Compare panel state
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [compareResult, setCompareResult] = useState<any | null>(null);
  const [comparing, setComparing] = useState(false);

  // Job Tailoring modal state
  const [tailorResumeItem, setTailorResumeItem] = useState<any | null>(null);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [tailoring, setTailoring] = useState(false);
  const [tailorResult, setTailorResult] = useState<any | null>(null);

  // Fetch all user resumes
  const { data, isLoading } = useQuery({
    queryKey: ["user-resumes"],
    queryFn: () => apiFetch<any>("/resumes"),
  });
  const resumes = data?.data?.resumes || [];

  // Fetch real discovered jobs for job-specific resume tailoring
  const { data: jobsData } = useQuery({
    queryKey: ["tailor-jobs-list"],
    queryFn: () => apiFetch<any>("/jobs/discovery?limit=25"),
    enabled: Boolean(tailorResumeItem),
  });
  const discoverJobs = jobsData?.data?.jobs || [];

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

      const resJson = await apiFetch<any>("/resumes/upload", {
        method: "POST",
        body: formData,
        timeoutMs: 30000,
      });

      const created = resJson?.data?.resume;
      if (created?.status === "ocr_required") {
        setUploadSuccess(`Uploaded "${selectedFile.name}", but it appears scanned/image-only (OCR required). Upload a text-based PDF/DOCX for automated parsing.`);
      } else {
        setUploadSuccess(`Successfully parsed and indexed "${selectedFile.name}"!`);
      }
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

  const handleDownload = async (resItem: any) => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${getApiBaseUrl()}/resumes/${resItem._id}/download`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = resItem.fileMeta?.originalName || `resume-v${resItem.version}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setUploadError(err.message || "Failed to download resume");
    }
  };

  const openSectionEditor = (resItem: any) => {
    const c = resItem.parsedSections?.contactInfo || {};
    setEditResume(resItem);
    setEditName(c.name || "");
    setEditEmail(c.email || "");
    setEditPhone(c.phone || "");
    setEditLocation(c.location || "");
    setEditLinkedin(c.linkedin || "");
    setEditGithub(c.github || "");
    setEditSummary(resItem.parsedSections?.summary || "");
    setEditSkillsText((resItem.parsedSections?.skills || []).join(", "));
    setEditCertsText((resItem.parsedSections?.certifications || []).join(", "));
  };

  const handleSaveSections = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editResume) return;
    setEditSaving(true);
    setUploadError(null);
    try {
      const skillsArray = editSkillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const certsArray = editCertsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch(`/resumes/${editResume._id}/sections`, {
        method: "PATCH",
        body: JSON.stringify({
          contactInfo: {
            ...(editName.trim() ? { name: editName.trim() } : {}),
            ...(editEmail.trim() ? { email: editEmail.trim() } : {}),
            ...(editPhone.trim() ? { phone: editPhone.trim() } : {}),
            ...(editLocation.trim() ? { location: editLocation.trim() } : {}),
            ...(editLinkedin.trim() ? { linkedin: editLinkedin.trim() } : {}),
            ...(editGithub.trim() ? { github: editGithub.trim() } : {}),
          },
          summary: editSummary,
          skills: skillsArray,
          certifications: certsArray,
        }),
      });
      setEditResume(null);
      setUploadSuccess("Resume sections updated and re-indexed.");
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["primary-resume"] });
    } catch (err: any) {
      setUploadError(err.message || "Failed to save resume sections");
    } finally {
      setEditSaving(false);
    }
  };

  const handleCompare = async () => {
    if (!compareA || !compareB || compareA === compareB) return;
    setComparing(true);
    setUploadError(null);
    try {
      const res = await apiFetch<any>("/resumes/compare", {
        method: "POST",
        body: JSON.stringify({ versionAId: compareA, versionBId: compareB }),
      });
      setCompareResult(res?.data?.comparison || null);
    } catch (err: any) {
      setUploadError(err.message || "Version comparison failed");
    } finally {
      setComparing(false);
    }
  };

  const handleRunTailor = async () => {
    if (!tailorResumeItem || !selectedJobId) return;
    setTailoring(true);
    setTailorResult(null);
    setUploadError(null);
    try {
      const res = await apiFetch<any>(`/resumes/${tailorResumeItem._id}/tailor`, {
        method: "POST",
        body: JSON.stringify({ jobId: selectedJobId }),
        timeoutMs: 45000,
      });
      setTailorResult(res?.data || null);
    } catch (err: any) {
      setUploadError(err.message || "Resume tailoring failed");
    } finally {
      setTailoring(false);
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

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 rounded-2xl glass-card animate-pulse bg-slate-100/50 dark:bg-gray-900/40" />
            ))}
          </div>
        ) : resumes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {resumes.map((resItem: any) => {
              const displayName = resItem.fileMeta?.originalName || resItem.fileName || "Resume";
              const uploadedAt = resItem.fileMeta?.uploadedAt || resItem.createdAt;
              const sections = resItem.parsedSections || {};
              const populatedCount = ["skills", "experience", "education", "projects", "certifications"].filter(
                (k) => Array.isArray(sections[k]) && sections[k].length > 0
              ).length + (sections.summary ? 1 : 0);

              return (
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
                          {displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-gray-400">
                          v{resItem.version} • {uploadedAt ? new Date(uploadedAt).toLocaleDateString() : "Recently"}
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
                        {populatedCount} populated • {sections.skills?.length || 0} skills
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-gray-400">
                      <span>Status:</span>
                      <span
                        className={`font-semibold ${
                          resItem.status === "ocr_required"
                            ? "text-amber-600 dark:text-amber-400"
                            : resItem.status === "failed"
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {resItem.status === "ocr_required" ? "OCR Required (Scanned)" : resItem.status || "parsed"}
                      </span>
                    </div>
                    {typeof resItem.parsingConfidence === "number" && resItem.parsingConfidence > 0 && (
                      <div className="flex justify-between text-slate-600 dark:text-gray-400">
                        <span>Parsing Confidence:</span>
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {Math.round(resItem.parsingConfidence * 100)}%
                        </span>
                      </div>
                    )}
                    {Array.isArray(resItem.missingFields) && resItem.missingFields.length > 0 && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 truncate" title={resItem.missingFields.join(", ")}>
                        Missing: {resItem.missingFields.slice(0, 3).join(", ")}
                        {resItem.missingFields.length > 3 ? ` +${resItem.missingFields.length - 3}` : ""}
                      </div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-gray-800/80">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectResume(resItem)}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-[11px] font-semibold text-slate-700 dark:text-gray-300 transition-colors flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" /> Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => openSectionEditor(resItem)}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-[11px] font-semibold text-slate-700 dark:text-gray-300 transition-colors flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTailorResumeItem(resItem);
                          setTailorResult(null);
                        }}
                        className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 transition-colors flex items-center gap-1"
                      >
                        <Briefcase className="w-3 h-3" /> Tailor
                      </button>
                      {!resItem.isPrimary && (
                        <button
                          type="button"
                          onClick={() => setPrimaryMutation.mutate(resItem._id)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-gray-700 text-[11px] font-semibold text-slate-600 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        >
                          Set Primary
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownload(resItem)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 transition-colors"
                        aria-label={`Download ${displayName}`}
                        title="Download resume"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete "${displayName}" permanently?`)) {
                            deleteMutation.mutate(resItem._id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
                        aria-label={`Delete ${displayName}`}
                        title="Delete resume"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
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

      {/* Compare Versions Panel (when 2+ versions exist) */}
      {resumes.length >= 2 && (
        <div className="p-6 rounded-2xl glass-card border border-slate-200 dark:border-surface-border space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-indigo-500" />
                Compare Resume Versions
              </h3>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Inspect added/removed skills and word-count changes between versions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                aria-label="Baseline resume version"
                className="bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white"
              >
                <option value="">Select Version A</option>
                {resumes.map((r: any) => (
                  <option key={r._id} value={r._id}>
                    v{r.version} — {r.fileMeta?.originalName || r.fileName}
                  </option>
                ))}
              </select>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                aria-label="Target resume version"
                className="bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white"
              >
                <option value="">Select Version B</option>
                {resumes.map((r: any) => (
                  <option key={r._id} value={r._id}>
                    v{r.version} — {r.fileMeta?.originalName || r.fileName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCompare}
                disabled={comparing || !compareA || !compareB || compareA === compareB}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold"
              >
                {comparing ? "Comparing..." : "Compare"}
              </button>
            </div>
          </div>

          {compareResult && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-gray-800 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 space-y-1">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  Skills Added in B ({compareResult.skillsDiff?.added?.length || 0})
                </p>
                <div className="flex flex-wrap gap-1">
                  {(compareResult.skillsDiff?.added || []).map((s: string) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-gray-900 border border-emerald-200 dark:border-emerald-800">
                      + {s}
                    </span>
                  ))}
                  {(compareResult.skillsDiff?.added || []).length === 0 && <span className="text-slate-500">None</span>}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40 space-y-1">
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  Skills Removed from A ({compareResult.skillsDiff?.removed?.length || 0})
                </p>
                <div className="flex flex-wrap gap-1">
                  {(compareResult.skillsDiff?.removed || []).map((s: string) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-gray-900 border border-rose-200 dark:border-rose-800">
                      - {s}
                    </span>
                  ))}
                  {(compareResult.skillsDiff?.removed || []).length === 0 && <span className="text-slate-500">None</span>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inspect Resume Modal */}
      {inspectResume && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Inspect resume details"
        >
          <div className="w-full max-w-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-500" />
                  {inspectResume.fileMeta?.originalName || inspectResume.fileName || "Resume Preview"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                  Version {inspectResume.version} • Status: {inspectResume.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectResume(null)}
                aria-label="Close resume preview"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectResume.warnings?.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs space-y-1">
                {inspectResume.warnings.map((w: string, i: number) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            )}

            {/* Extracted Sections Preview */}
            <div className="space-y-4 text-xs">
              {(typeof inspectResume.parsingConfidence === "number" || inspectResume.missingFields?.length > 0) && (
                <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-1">
                  <div className="flex items-center justify-between font-semibold text-indigo-800 dark:text-indigo-300">
                    <span>Parsing Summary</span>
                    {typeof inspectResume.parsingConfidence === "number" && (
                      <span>Confidence: {Math.round(inspectResume.parsingConfidence * 100)}%</span>
                    )}
                  </div>
                  {inspectResume.missingFields?.length > 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Missing fields (not fabricated): {inspectResume.missingFields.join(", ")}
                    </p>
                  )}
                </div>
              )}

              {inspectResume.parsedSections?.contactInfo && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-1">
                  <span className="font-bold text-slate-700 dark:text-gray-300">Contact</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-slate-600 dark:text-gray-400">
                    <span>Name: {inspectResume.parsedSections.contactInfo.name || "Not detected"}</span>
                    <span>Email: {inspectResume.parsedSections.contactInfo.email || "Not detected"}</span>
                    <span>Phone: {inspectResume.parsedSections.contactInfo.phone || "Not detected"}</span>
                    <span>Location: {inspectResume.parsedSections.contactInfo.location || "Not detected"}</span>
                  </div>
                </div>
              )}

              {inspectResume.parsedSections?.skills?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-slate-700 dark:text-gray-300">Extracted Skills</span>
                  <div className="flex flex-wrap gap-1.5">
                    {inspectResume.parsedSections.skills.map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {inspectResume.parsedSections?.education?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-slate-700 dark:text-gray-300">Education</span>
                  <div className="space-y-1.5">
                    {inspectResume.parsedSections.education.map((ed: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800">
                        <p className="font-semibold text-slate-900 dark:text-white">{ed.degree || "Degree"} {ed.branch ? `(${ed.branch})` : ""}</p>
                        <p className="text-[11px] text-slate-500 dark:text-gray-400">
                          {[ed.institution, ed.graduationYear || ed.year, ed.gpa ? `GPA: ${ed.gpa}` : null].filter(Boolean).join(" • ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {inspectResume.parsedSections?.experience?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-slate-700 dark:text-gray-300">Experience</span>
                  <div className="space-y-1.5">
                    {inspectResume.parsedSections.experience.map((ex: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800">
                        <p className="font-semibold text-slate-900 dark:text-white">{ex.title} {ex.company ? `@ ${ex.company}` : ""}</p>
                        <p className="text-[11px] text-slate-500 dark:text-gray-400">
                          {[ex.startDate, ex.endDate].filter(Boolean).join(" – ") || "Dates unspecified"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-2">
                <span className="font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                  Extracted Raw Text
                </span>
                <div className="max-h-60 overflow-y-auto font-mono text-[11px] text-slate-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed pr-2">
                  {inspectResume.rawText || inspectResume.extractedText || "No extractable text layer found in this document."}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectResume(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Parsed Sections Modal */}
      {editResume && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit parsed resume sections"
        >
          <form
            onSubmit={handleSaveSections}
            className="w-full max-w-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-3">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Edit Parsed Sections ({editResume.fileMeta?.originalName || "Resume"})
              </h3>
              <button type="button" onClick={() => setEditResume(null)} aria-label="Close section editor">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="edit-resume-name" className="font-semibold text-slate-700 dark:text-gray-300">Full Name</label>
                <input id="edit-resume-name" type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-resume-email" className="font-semibold text-slate-700 dark:text-gray-300">Email</label>
                <input id="edit-resume-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-resume-phone" className="font-semibold text-slate-700 dark:text-gray-300">Phone</label>
                <input id="edit-resume-phone" type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-resume-location" className="font-semibold text-slate-700 dark:text-gray-300">Location</label>
                <input id="edit-resume-location" type="text" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-resume-linkedin" className="font-semibold text-slate-700 dark:text-gray-300">LinkedIn URL</label>
                <input id="edit-resume-linkedin" type="text" value={editLinkedin} onChange={(e) => setEditLinkedin(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-resume-github" className="font-semibold text-slate-700 dark:text-gray-300">GitHub URL</label>
                <input id="edit-resume-github" type="text" value={editGithub} onChange={(e) => setEditGithub(e.target.value)} className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white" />
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="edit-resume-summary" className="font-semibold text-slate-700 dark:text-gray-300">
                Professional Summary
              </label>
              <textarea
                id="edit-resume-summary"
                rows={3}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl p-3 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="edit-resume-skills" className="font-semibold text-slate-700 dark:text-gray-300">
                Verified Skills (comma-separated)
              </label>
              <textarea
                id="edit-resume-skills"
                rows={3}
                value={editSkillsText}
                onChange={(e) => setEditSkillsText(e.target.value)}
                className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl p-3 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="edit-resume-certs" className="font-semibold text-slate-700 dark:text-gray-300">
                Certifications (comma-separated)
              </label>
              <input
                id="edit-resume-certs"
                type="text"
                value={editCertsText}
                onChange={(e) => setEditCertsText(e.target.value)}
                className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditResume(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-gray-700 text-xs font-semibold text-slate-600 dark:text-gray-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Sections
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tailor Resume for Job Modal */}
      {tailorResumeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tailor resume for specific job"
        >
          <div className="w-full max-w-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-3">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-indigo-500" />
                Tailor Resume for Target Role
              </h3>
              <button type="button" onClick={() => setTailorResumeItem(null)} aria-label="Close tailoring modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 text-xs">
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                aria-label="Select target job for tailoring"
                className="flex-1 bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="">Choose a live job posting...</option>
                {discoverJobs.map((j: any) => (
                  <option key={j.job_id || j.id} value={j.job_id || j.id}>
                    {j.title} — {j.company} ({j.location || "Remote"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRunTailor}
                disabled={tailoring || !selectedJobId}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5"
              >
                {tailoring && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Generate Tailoring Guidance
              </button>
            </div>

            {tailorResult && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-3 text-xs">
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  Suggestions strictly preserve your verified resume history without fabricating new experience.
                </p>
                {tailorResult.tailoring_advice && (
                  <div>
                    <p className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">Tailoring Guidance</p>
                    <MarkdownRenderer content={tailorResult.tailoring_advice} />
                  </div>
                )}
                {Array.isArray(tailorResult.suggestions) && tailorResult.suggestions.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-gray-300">
                    {tailorResult.suggestions.map((s: string, idx: number) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                )}
                {tailorResult.message && !tailorResult.tailoring_advice && (
                  <p className="text-amber-600 dark:text-amber-400">{tailorResult.message}</p>
                )}
                {Array.isArray(tailorResult.citations) && tailorResult.citations.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-gray-800 space-y-1">
                    <p className="font-semibold text-slate-700 dark:text-gray-300">Cited Resume Evidence</p>
                    <div className="flex flex-wrap gap-1.5">
                      {tailorResult.citations.map((c: any, idx: number) => (
                        <span
                          key={idx}
                          title={c.snippet}
                          className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300"
                        >
                          [{idx + 1}] {c.section || c.source_name || "Resume"}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
