"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useStore } from "@/store/useStore";
import { apiFetch } from "@/lib/api";
import {
  User,
  GraduationCap,
  Briefcase,
  Wrench,
  Link2,
  FileText,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Upload,
} from "lucide-react";

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { user, fetchUser } = useStore();

  const [activeTab, setActiveTab] = useState<"academics" | "career" | "skills" | "socials" | "resume">("academics");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Form states
  const [name, setName] = useState(user?.name || "");
  const [college, setCollege] = useState(user?.onboarding?.college || "");
  const [degree, setDegree] = useState(user?.onboarding?.degree || "");
  const [branch, setBranch] = useState(user?.onboarding?.branch || "");
  const [graduationYear, setGraduationYear] = useState(user?.onboarding?.graduationYear || new Date().getFullYear());
  const [currentSemester, setCurrentSemester] = useState(user?.onboarding?.currentSemester || 1);
  const [cgpa, setCgpa] = useState(user?.onboarding?.cgpa || 8.5);

  const [targetRole, setTargetRole] = useState(user?.onboarding?.targetRole || "");
  const [experienceLevel, setExperienceLevel] = useState(user?.onboarding?.experienceLevel || "student");
  const [workModePreference, setWorkModePreference] = useState(user?.onboarding?.workModePreference || "any");
  const [jobTypePreference, setJobTypePreference] = useState(user?.onboarding?.jobTypePreference || "both");
  const [preferredLocations, setPreferredLocations] = useState<string[]>(user?.onboarding?.preferredLocations || []);
  const [locationInput, setLocationInput] = useState("");
  const [careerGoals, setCareerGoals] = useState(user?.onboarding?.careerGoals || "");
  const [shortTermGoal, setShortTermGoal] = useState(user?.onboarding?.shortTermGoal || "");
  const [longTermGoal, setLongTermGoal] = useState(user?.onboarding?.longTermGoal || "");
  
  const [targetCompanies, setTargetCompanies] = useState<string[]>(user?.onboarding?.targetCompanies || []);
  const [companyInput, setCompanyInput] = useState("");

  const [preferredRoles, setPreferredRoles] = useState<string[]>(user?.onboarding?.preferredRoles || []);
  const [roleInput, setRoleInput] = useState("");

  const [skills, setSkills] = useState<string[]>(user?.onboarding?.skills || []);
  const [skillInput, setSkillInput] = useState("");

  const [programmingLanguages, setProgrammingLanguages] = useState<string[]>(user?.onboarding?.programmingLanguages || []);
  const [langInput, setLangInput] = useState("");

  const [interests, setInterests] = useState<string[]>(user?.onboarding?.interests || []);
  const [interestInput, setInterestInput] = useState("");

  const [githubUsername, setGithubUsername] = useState(user?.onboarding?.githubUsername || "");
  const [linkedinUrl, setLinkedinUrl] = useState(user?.onboarding?.linkedinUrl || "");
  const [portfolioUrl, setPortfolioUrl] = useState(user?.onboarding?.portfolioUrl || "");
  const [leetcodeUsername, setLeetcodeUsername] = useState(user?.onboarding?.leetcodeUsername || "");
  const [codeforcesUsername, setCodeforcesUsername] = useState(user?.onboarding?.codeforcesUsername || "");
  const [hackerrankUsername, setHackerrankUsername] = useState(user?.onboarding?.hackerrankUsername || "");

  // Resume state
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await apiFetch("/profile/basic", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          college,
          degree,
          branch,
          graduationYear: Number(graduationYear),
          currentSemester: Number(currentSemester),
          cgpa: Number(cgpa),
          targetRole,
          experienceLevel,
          workModePreference,
          jobTypePreference,
          preferredLocations,
          careerGoals,
          shortTermGoal,
          longTermGoal,
          targetCompanies,
          preferredRoles,
          skills,
          programmingLanguages,
          interests,
          githubUsername,
          linkedinUrl,
          portfolioUrl,
          leetcodeUsername,
          codeforcesUsername,
          hackerrankUsername,
        }),
      });

      await fetchUser();
      setSuccess("Profile updated successfully!");
    } catch (err: any) {
      setError(err.message || "Failed to update profile settings");
    } finally {
      setLoading(false);
    }
  };

  const handleResumeReplace = async () => {
    if (!resumeFile) return;
    setError("");
    setSuccess("");
    setUploadingResume(true);

    try {
      const formData = new FormData();
      formData.append("resume", resumeFile);

      await apiFetch("/profile/onboarding/resume", {
        method: "POST",
        body: formData,
        timeoutMs: 30000,
      });

      await fetchUser();
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["primary-resume"] });
      setSuccess("Resume replaced successfully!");
      setResumeFile(null);
    } catch (err: any) {
      setError(err.message || "Failed to upload resume");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleResumeDelete = async () => {
    if (!confirm("Are you sure you want to delete your active resume?")) return;
    setError("");
    setSuccess("");

    try {
      await apiFetch("/profile/onboarding/resume", { method: "DELETE" });
      await fetchUser();
      setSuccess("Resume deleted successfully!");
    } catch (err: any) {
      setError(err.message || "Failed to delete resume");
    }
  };

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-300">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          Candidate Profile
          <User className="w-5 h-5 text-indigo-500" />
        </h1>
        <p className="text-sm text-slate-500 dark:text-gray-400">Configure your professional details, university metrics, coding profiles, and skills matrix</p>
      </div>

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-red-500/10 border border-rose-200 dark:border-red-500/20 text-rose-700 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 dark:border-gray-800 pb-px text-xs font-semibold">
        {[
          { key: "academics", label: "Academics", icon: GraduationCap },
          { key: "career", label: "Career Goals", icon: Briefcase },
          { key: "skills", label: "Skills & Languages", icon: Wrench },
          { key: "socials", label: "Coding Profiles", icon: Link2 },
          { key: "resume", label: "Resume Settings", icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key as any);
                setError("");
                setSuccess("");
              }}
              className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-all whitespace-nowrap ${
                active
                  ? "border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold"
                  : "border-transparent text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Forms */}
      <form onSubmit={handleUpdateProfile} className="space-y-6 text-xs">
        {/* Academics Tab */}
        {activeTab === "academics" && (
          <div className="p-6 rounded-2xl glass-card space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-500" /> Academic Credentials
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Display Name</label>
                <input
                  type="text"
                  required
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">University Name</label>
                <input
                  type="text"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Degree</label>
                <input
                  type="text"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Branch / Specialization</label>
                <input
                  type="text"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Graduation Year</label>
                <input
                  type="number"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(Number(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Current Semester</label>
                <input
                  type="number"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={currentSemester}
                  onChange={(e) => setCurrentSemester(Number(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">CGPA / GPA Score</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={cgpa}
                  onChange={(e) => setCgpa(Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        )}

        {/* Career Goals Tab */}
        {activeTab === "career" && (
          <div className="p-6 rounded-2xl glass-card space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-500" /> Career Alignment
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Target Role Title</label>
                <input
                  type="text"
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Experience Level Bracket</label>
                <select
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                >
                  <option value="student">Student</option>
                  <option value="fresher">Fresher</option>
                  <option value="professional">Professional</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Work Mode Preference</label>
                <select
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
                  value={workModePreference}
                  onChange={(e) => setWorkModePreference(e.target.value)}
                >
                  <option value="any">Any</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-gray-400">Opportunity Type</label>
                <select
                  className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
                  value={jobTypePreference}
                  onChange={(e) => setJobTypePreference(e.target.value)}
                >
                  <option value="both">Internships &amp; Full-time</option>
                  <option value="internship">Internship</option>
                  <option value="full-time">Full-time</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-600 dark:text-gray-400">Preferred Locations (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-surface-border rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (locationInput.trim() && !preferredLocations.includes(locationInput.trim())) {
                      setPreferredLocations([...preferredLocations, locationInput.trim()]);
                      setLocationInput("");
                    }
                  }
                }}
              />
              <div className="flex flex-wrap gap-1 mt-1">
                {preferredLocations.map((loc) => (
                  <span key={loc} className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 text-[10px] text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                    {loc}
                    <button type="button" onClick={() => setPreferredLocations(preferredLocations.filter((l) => l !== loc))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Alternative Preferred Roles (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (roleInput.trim() && !preferredRoles.includes(roleInput.trim())) {
                      setPreferredRoles([...preferredRoles, roleInput.trim()]);
                      setRoleInput("");
                    }
                  }
                }}
              />
              <div className="flex flex-wrap gap-1 mt-1">
                {preferredRoles.map((role) => (
                  <span key={role} className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-800 text-[10px] text-indigo-300 flex items-center gap-1">
                    {role}
                    <button type="button" onClick={() => setPreferredRoles(preferredRoles.filter((r) => r !== role))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Target Companies (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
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
              <div className="flex flex-wrap gap-1 mt-1">
                {targetCompanies.map((c) => (
                  <span key={c} className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800 text-[10px] text-emerald-300 flex items-center gap-1">
                    {c}
                    <button type="button" onClick={() => setTargetCompanies(targetCompanies.filter((item) => item !== c))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Short Term Career Goal (1-2 Years)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                value={shortTermGoal}
                onChange={(e) => setShortTermGoal(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Long Term Career Goal (5+ Years)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                value={longTermGoal}
                onChange={(e) => setLongTermGoal(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Overall Career Vision Statement</label>
              <textarea
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white h-20 resize-none"
                value={careerGoals}
                onChange={(e) => setCareerGoals(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Skills Tab */}
        {activeTab === "skills" && (
          <div className="p-6 rounded-2xl glass-card space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-indigo-400" /> Technical Capability Matrix
            </h3>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Technical Skills tags (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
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
              <div className="flex flex-wrap gap-1 mt-1">
                {skills.map((skill) => (
                  <span key={skill} className="px-2 py-0.5 rounded bg-purple-950 border border-purple-800 text-[10px] text-purple-300 flex items-center gap-1">
                    {skill}
                    <button type="button" onClick={() => setSkills(skills.filter((s) => s !== skill))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Programming Languages tags (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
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
              <div className="flex flex-wrap gap-1 mt-1">
                {programmingLanguages.map((l) => (
                  <span key={l} className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-800 text-[10px] text-indigo-300 flex items-center gap-1">
                    {l}
                    <button type="button" onClick={() => setProgrammingLanguages(programmingLanguages.filter((item) => item !== l))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-gray-400">Interests & Domain tags (Press enter to add)</label>
              <input
                type="text"
                className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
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
              <div className="flex flex-wrap gap-1 mt-1">
                {interests.map((i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-amber-950 border border-amber-800 text-[10px] text-amber-300 flex items-center gap-1">
                    {i}
                    <button type="button" onClick={() => setInterests(interests.filter((item) => item !== i))}>&times;</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Coding Profiles & Socials Tab */}
        {activeTab === "socials" && (
          <div className="p-6 rounded-2xl glass-card space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-indigo-400" /> Platform Connections
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">GitHub Username</label>
                <input
                  type="text"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={githubUsername}
                  onChange={(e) => setGithubUsername(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">LinkedIn Profile Link</label>
                <input
                  type="url"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">Portfolio Website URL</label>
                <input
                  type="url"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">LeetCode Username</label>
                <input
                  type="text"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={leetcodeUsername}
                  onChange={(e) => setLeetcodeUsername(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">Codeforces Username</label>
                <input
                  type="text"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={codeforcesUsername}
                  onChange={(e) => setCodeforcesUsername(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-400">HackerRank Username</label>
                <input
                  type="text"
                  className="w-full bg-gray-950 border border-surface-border rounded-xl px-3 py-2 text-white"
                  value={hackerrankUsername}
                  onChange={(e) => setHackerrankUsername(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* Submit profile changes */}
        {activeTab !== "resume" && (
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-white shadow-lg flex items-center justify-center gap-1.5"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save Profile Settings</span>
          </button>
        )}
      </form>

      {/* Resume Tab */}
      {activeTab === "resume" && (
        <div className="p-6 rounded-2xl glass-card space-y-6 text-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-500" /> Active Resume File
          </h3>

          {(user?.onboarding?.resumeFile || user?.onboarding?.resume) ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-indigo-500" />
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-xs">
                    {(user.onboarding.resumeFile || user.onboarding.resume).originalName}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5">
                    {((user.onboarding.resumeFile || user.onboarding.resume).size / 1024).toFixed(1)} KB • Uploaded{" "}
                    {new Date((user.onboarding.resumeFile || user.onboarding.resume).uploadedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResumeDelete}
                className="p-2 rounded-xl bg-rose-50 dark:bg-red-500/10 hover:bg-rose-100 dark:hover:bg-red-500/20 text-rose-600 dark:text-red-400 border border-rose-200 dark:border-red-500/20 transition-all"
                title="Delete Resume"
                aria-label="Delete active resume"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-gray-800 text-center text-slate-500 dark:text-gray-400">
              No active resume uploaded yet. Select a file below to upload.
            </div>
          )}

          <div className="p-6 rounded-xl bg-slate-50 dark:bg-gray-950 border border-slate-200 dark:border-gray-800 space-y-4">
            <h4 className="font-bold text-slate-900 dark:text-white">Replace or Upload New Resume</h4>
            <div className="flex items-center gap-3">
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                id="profileResumeReplace"
                className="hidden"
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
              />
              <label
                htmlFor="profileResumeReplace"
                className="flex-1 py-2 px-4 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 text-center font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
              >
                {resumeFile ? resumeFile.name : "Choose PDF / DOCX / TXT file"}
              </label>

              <button
                type="button"
                onClick={handleResumeReplace}
                disabled={uploadingResume || !resumeFile}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
              >
                {uploadingResume && <Loader2 className="w-4 h-4 animate-spin" />}
                <Upload className="w-4 h-4" /> Upload
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
