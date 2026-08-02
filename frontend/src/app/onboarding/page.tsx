"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/store/useStore";
import { apiFetch } from "@/lib/api";
import {
  Sparkles,
  Loader2,
  AlertCircle,
  UploadCloud,
  FileText,
  User,
  GraduationCap,
  Building,
  Wrench,
  Link2,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
} from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, fetchUser } = useStore();

  const [step, setStep] = useState(user?.onboarding?.currentStep || 0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Resume state
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  // Step 2 Form: Role Targets & Goals
  const [targetRole, setTargetRole] = useState(user?.onboarding?.targetRole || "Backend Engineer");
  const [experienceLevel, setExperienceLevel] = useState(user?.onboarding?.experienceLevel || "student");
  const [careerGoals, setCareerGoals] = useState(user?.onboarding?.careerGoals || "");
  const [preferredRoles, setPreferredRoles] = useState<string[]>(user?.onboarding?.preferredRoles || []);
  const [prefRoleInput, setPrefRoleInput] = useState("");
  const [shortTermGoal, setShortTermGoal] = useState(user?.onboarding?.shortTermGoal || "");
  const [longTermGoal, setLongTermGoal] = useState(user?.onboarding?.longTermGoal || "");

  // Step 3 Form: Academics & Socials
  const [college, setCollege] = useState(user?.onboarding?.college || "");
  const [degree, setDegree] = useState(user?.onboarding?.degree || "");
  const [graduationYear, setGraduationYear] = useState(user?.onboarding?.graduationYear || new Date().getFullYear());
  const [currentSemester, setCurrentSemester] = useState(user?.onboarding?.currentSemester || 1);
  const [cgpa, setCgpa] = useState(user?.onboarding?.cgpa || 8.5);

  const [targetCompanies, setTargetCompanies] = useState<string[]>(user?.onboarding?.targetCompanies || []);
  const [companyInput, setCompanyInput] = useState("");
  const [githubUsername, setGithubUsername] = useState(user?.onboarding?.githubUsername || "");
  const [linkedinUrl, setLinkedinUrl] = useState(user?.onboarding?.linkedinUrl || "");
  const [portfolioUrl, setPortfolioUrl] = useState(user?.onboarding?.portfolioUrl || "");
  const [leetcodeUsername, setLeetcodeUsername] = useState(user?.onboarding?.leetcodeUsername || "");
  const [codeforcesUsername, setCodeforcesUsername] = useState(user?.onboarding?.codeforcesUsername || "");
  const [hackerrankUsername, setHackerrankUsername] = useState(user?.onboarding?.hackerrankUsername || "");

  // Step 4 Form: Skills & Preferences
  const [learningPreferences, setLearningPreferences] = useState<string[]>(user?.onboarding?.learningPreferences || ["video"]);
  const [skills, setSkills] = useState<string[]>(user?.onboarding?.skills || []);
  const [skillInput, setSkillInput] = useState("");
  const [programmingLanguages, setProgrammingLanguages] = useState<string[]>(user?.onboarding?.programmingLanguages || []);
  const [langInput, setLangInput] = useState("");
  const [interests, setInterests] = useState<string[]>(user?.onboarding?.interests || []);
  const [interestInput, setInterestInput] = useState("");

  const handleResumeUpload = async () => {
    if (!resumeFile) {
      setError("Please choose a resume file to upload");
      return;
    }
    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("resume", resumeFile);

      const token = localStorage.getItem("accessToken");
      const res = await fetch("http://localhost:4000/api/v1/profile/onboarding/resume", {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData?.error?.message || "Resume upload failed");
      }

      await fetchUser();
      setStep(1);
    } catch (err: any) {
      setError(err.message || "Resume upload failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRoleStep = async () => {
    setError("");
    setLoading(true);

    try {
      await apiFetch("/profile/onboarding/role", {
        method: "PATCH",
        body: JSON.stringify({
          targetRole,
          experienceLevel,
          careerGoals,
          preferredRoles,
          shortTermGoal,
          longTermGoal,
        }),
      });

      await fetchUser();
      setStep(2);
    } catch (err: any) {
      setError(err.message || "Failed to save goals");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCompaniesStep = async () => {
    setError("");
    setLoading(true);

    try {
      await apiFetch("/profile/onboarding/companies", {
        method: "PATCH",
        body: JSON.stringify({
          targetCompanies,
          githubUsername,
          linkedinUrl,
          portfolioUrl,
          leetcodeUsername,
          codeforcesUsername,
          hackerrankUsername,
          college,
          degree,
          graduationYear: Number(graduationYear),
          currentSemester: Number(currentSemester),
          cgpa: Number(cgpa),
        }),
      });

      await fetchUser();
      setStep(3);
    } catch (err: any) {
      setError(err.message || "Failed to save profile details");
    } finally {
      setLoading(false);
    }
  };

  const handleSavePreferencesStep = async () => {
    setError("");
    setLoading(true);

    try {
      await apiFetch("/profile/onboarding/preferences", {
        method: "PATCH",
        body: JSON.stringify({
          learningPreferences,
          skills,
          programmingLanguages,
          interests,
        }),
      });

      await fetchUser();
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Failed to complete onboarding");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-2xl p-8 rounded-2xl glass-card border border-gray-800 space-y-6">
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white flex items-center justify-center gap-2">
          Setup Your Career Profile
          <Sparkles className="w-5 h-5 text-indigo-400" />
        </h2>
        <p className="text-xs text-gray-400">
          Step {step + 1} of 4: Populate your metrics to calibrate AI models
        </p>

        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden mt-4">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 transition-all duration-300"
            style={{ width: `${((step + 1) / 4) * 100}%` }}
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Resume Upload */}
      {step === 0 && (
        <div className="space-y-6">
          <div className="p-8 rounded-2xl border-2 border-dashed border-gray-800 hover:border-indigo-500/50 transition-all text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Upload primary resume</h3>
              <p className="text-[11px] text-gray-500 mt-1">PDF or DOCX up to 5MB. Fully parsed for ATS matching.</p>
            </div>
            <div className="max-w-xs mx-auto">
              <input
                type="file"
                accept=".pdf,.docx"
                id="onboardingResumeInput"
                className="hidden"
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
              />
              <label
                htmlFor="onboardingResumeInput"
                className="block w-full py-2 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-200 cursor-pointer border border-gray-700 transition-colors"
              >
                {resumeFile ? resumeFile.name : "Select Resume File"}
              </label>
            </div>
          </div>

          <button
            onClick={handleResumeUpload}
            disabled={loading || !resumeFile}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Upload & Parse Resume</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step 2: Role Targets & Goals */}
      {step === 1 && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-indigo-400 flex items-center gap-2">
            <User className="w-4 h-4" /> Target Role & Career Direction
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400">Target Role Title</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                placeholder="e.g. Frontend Engineer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400">Experience Level</label>
              <select
                className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                <option value="student">Student</option>
                <option value="fresher">Fresher / Graduate</option>
                <option value="professional">Professional</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Preferred Alternative Roles (Press enter to add)</label>
            <div className="flex gap-2">
              <input
                type="text"
                className="flex-1 bg-gray-900 border border-surface-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                placeholder="e.g. Full Stack Engineer"
                value={prefRoleInput}
                onChange={(e) => setPrefRoleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (prefRoleInput.trim() && !preferredRoles.includes(prefRoleInput.trim())) {
                      setPreferredRoles([...preferredRoles, prefRoleInput.trim()]);
                      setPrefRoleInput("");
                    }
                  }
                }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {preferredRoles.map((r) => (
                <span key={r} className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-800 text-[10px] text-indigo-300 flex items-center gap-1">
                  {r}
                  <button type="button" onClick={() => setPreferredRoles(preferredRoles.filter((item) => item !== r))}>&times;</button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Short Term Career Goal (1-2 Years)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
              placeholder="e.g. Secure SDE internship at a fast-growing startup"
              value={shortTermGoal}
              onChange={(e) => setShortTermGoal(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Long Term Career Goal (5+ Years)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
              placeholder="e.g. Staff Engineer or Technical Architect"
              value={longTermGoal}
              onChange={(e) => setLongTermGoal(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Overall Career Vision</label>
            <textarea
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none h-20 resize-none"
              placeholder="Describe your career goals..."
              value={careerGoals}
              onChange={(e) => setCareerGoals(e.target.value)}
            />
          </div>

          <div className="flex justify-between gap-4 pt-2">
            <button
              onClick={() => setStep(0)}
              className="py-2.5 px-5 rounded-xl bg-gray-800 text-xs font-semibold text-gray-300 flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleSaveRoleStep}
              disabled={loading}
              className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1.5"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Academics & Social Links */}
      {step === 2 && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
            <GraduationCap className="w-4 h-4" /> Education & Links
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400">University / College</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                placeholder="e.g. Stanford University"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400">Degree & Specialization</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                placeholder="e.g. B.S. in Computer Science"
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400">Graduation Year</label>
              <input
                type="number"
                className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-gray-400">Current Semester</label>
                <label className="text-xs font-semibold text-gray-400">CGPA / GPA</label>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  className="w-1/2 bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  value={currentSemester}
                  onChange={(e) => setCurrentSemester(Number(e.target.value))}
                />
                <input
                  type="number"
                  step="0.01"
                  className="w-1/2 bg-gray-900 border border-surface-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  value={cgpa}
                  onChange={(e) => setCgpa(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Target Companies (Press enter to add)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none"
              placeholder="e.g. Google"
              value={companyInput}
              onChange={(e) => setCompanyInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (companyInput.trim() && !targetCompanies.includes(companyInput.trim())) {
                    setTargetCompanies([...targetCompanies, companyInput.trim()]);
                    setCompanyInput("");
                  }
                }
              }}
            />
            <div className="flex flex-wrap gap-1.5 mt-1">
              {targetCompanies.map((c) => (
                <span key={c} className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800 text-[10px] text-emerald-300 flex items-center gap-1">
                  {c}
                  <button type="button" onClick={() => setTargetCompanies(targetCompanies.filter((item) => item !== c))}>&times;</button>
                </span>
              ))}
            </div>
          </div>

          <h4 className="text-xs font-bold text-gray-400 pt-2 flex items-center gap-2">
            <Link2 className="w-4 h-4" /> Professional Social Handles & Portals
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">GitHub Username</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="username"
                value={githubUsername}
                onChange={(e) => setGithubUsername(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">LinkedIn URL</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="https://linkedin.com/..."
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">Portfolio URL</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="https://mywebsite.com"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">LeetCode Username</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="leetcode_id"
                value={leetcodeUsername}
                onChange={(e) => setLeetcodeUsername(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">Codeforces Username</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="codeforces_handle"
                value={codeforcesUsername}
                onChange={(e) => setCodeforcesUsername(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 uppercase font-semibold">HackerRank Username</label>
              <input
                type="text"
                className="w-full bg-gray-900 border border-surface-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                placeholder="hackerrank_username"
                value={hackerrankUsername}
                onChange={(e) => setHackerrankUsername(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-between gap-4 pt-2">
            <button
              onClick={() => setStep(1)}
              className="py-2.5 px-5 rounded-xl bg-gray-800 text-xs font-semibold text-gray-300 flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleSaveCompaniesStep}
              disabled={loading}
              className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1.5"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Skills & Preferences */}
      {step === 3 && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-purple-400 flex items-center gap-2">
            <Wrench className="w-4 h-4" /> Skills, Languages & Preferences
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Technical Skills (Press enter to add)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none"
              placeholder="e.g. React, MongoDB, System Design"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (skillInput.trim() && !skills.includes(skillInput.trim())) {
                    setSkills([...skills, skillInput.trim()]);
                    setSkillInput("");
                  }
                }
              }}
            />
            <div className="flex flex-wrap gap-1.5 mt-1">
              {skills.map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-purple-950 border border-purple-800 text-[10px] text-purple-300 flex items-center gap-1">
                  {s}
                  <button type="button" onClick={() => setSkills(skills.filter((item) => item !== s))}>&times;</button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Programming Languages (Press enter to add)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none"
              placeholder="e.g. TypeScript, Python, C++"
              value={langInput}
              onChange={(e) => setLangInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (langInput.trim() && !programmingLanguages.includes(langInput.trim())) {
                    setProgrammingLanguages([...programmingLanguages, langInput.trim()]);
                    setLangInput("");
                  }
                }
              }}
            />
            <div className="flex flex-wrap gap-1.5 mt-1">
              {programmingLanguages.map((l) => (
                <span key={l} className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-800 text-[10px] text-indigo-300 flex items-center gap-1">
                  {l}
                  <button type="button" onClick={() => setProgrammingLanguages(programmingLanguages.filter((item) => item !== l))}>&times;</button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400">Interests & Domains (Press enter to add)</label>
            <input
              type="text"
              className="w-full bg-gray-900 border border-surface-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none"
              placeholder="e.g. FinTech, Artificial Intelligence"
              value={interestInput}
              onChange={(e) => setInterestInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (interestInput.trim() && !interests.includes(interestInput.trim())) {
                    setInterests([...interests, interestInput.trim()]);
                    setInterestInput("");
                  }
                }
              }}
            />
            <div className="flex flex-wrap gap-1.5 mt-1">
              {interests.map((i) => (
                <span key={i} className="px-2 py-0.5 rounded bg-amber-950 border border-amber-800 text-[10px] text-amber-300 flex items-center gap-1">
                  {i}
                  <button type="button" onClick={() => setInterests(interests.filter((item) => item !== i))}>&times;</button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-gray-400">Learning Preference Mediums</label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { key: "video", label: "Video Lectures" },
                { key: "reading", label: "Documentation & Books" },
                { key: "hands_on", label: "Hands-on coding / Sandboxes" },
                { key: "mentorship", label: "1-on-1 Mentorship" },
                { key: "bootcamp", label: "Coding Bootcamps" },
              ].map((p) => {
                const selected = learningPreferences.includes(p.key);
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      if (selected) {
                        setLearningPreferences(learningPreferences.filter((item) => item !== p.key));
                      } else {
                        setLearningPreferences([...learningPreferences, p.key]);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left font-medium transition-all flex items-center gap-2 ${
                      selected
                        ? "bg-indigo-600/10 border-indigo-500 text-indigo-300 shadow-sm"
                        : "bg-gray-900 border-surface-border text-gray-400 hover:text-white"
                    }`}
                  >
                    <CheckCircle className={`w-4 h-4 ${selected ? "text-indigo-400 opacity-100" : "opacity-20"}`} />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between gap-4 pt-2">
            <button
              onClick={() => setStep(2)}
              className="py-2.5 px-5 rounded-xl bg-gray-800 text-xs font-semibold text-gray-300 flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleSavePreferencesStep}
              disabled={loading}
              className="py-2.5 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-indigo-600/30"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Complete Setup</span>
              <CheckCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
