import { IResume } from "@modules/resume/models/Resume.model";

const ACTION_VERBS = [
  "architected", "engineered", "built", "spearheaded", "optimized", "scaled",
  "delivered", "implemented", "refactored", "automated", "reduced", "increased",
  "designed", "launched", "championed", "mentored", "orchestrated", "deployed",
];

const TARGET_ROLE_KEYWORDS: Record<string, string[]> = {
  "Backend Engineer": ["Node.js", "Express", "TypeScript", "PostgreSQL", "Redis", "Docker", "REST API", "GraphQL", "Microservices", "Kafka", "AWS"],
  "Frontend Engineer": ["React", "Next.js", "TypeScript", "Tailwind CSS", "JavaScript", "HTML5", "CSS3", "Redux", "Zustand", "Webpack", "Jest"],
  "Full Stack Engineer": ["React", "Node.js", "TypeScript", "PostgreSQL", "MongoDB", "Express", "Next.js", "Docker", "REST API", "Tailwind CSS", "AWS"],
  "ML Engineer": ["Python", "PyTorch", "TensorFlow", "FastAPI", "Docker", "Scikit-Learn", "LLMs", "RAG", "FAISS", "CUDA", "Pandas"],
  "Software Engineer": ["TypeScript", "Python", "Java", "PostgreSQL", "Git", "Docker", "REST API", "Data Structures", "Algorithms", "Testing", "CI/CD"],
  "Software Engineer Intern": ["Python", "Java", "C++", "Git", "Data Structures", "Algorithms", "SQL", "REST API", "Linux", "Testing"],
};

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const analysisEngineService = {
  analyzeResume(resume: IResume, targetRole = "Backend Engineer") {
    const rawText = resume.rawText || "";
    const sections = resume.parsedSections;

    const targetKeywords = TARGET_ROLE_KEYWORDS[targetRole] || TARGET_ROLE_KEYWORDS["Software Engineer"];
    const matched: string[] = [];
    const missing: string[] = [];
    const keywordDensity: Array<{ keyword: string; count: number }> = [];

    targetKeywords.forEach((kw) => {
      const regex = new RegExp(`(?<!\\w)${escapeRegex(kw)}(?!\\w)`, "gi");
      const count = (rawText.match(regex) || []).length;
      if (count > 0 || (sections.skills || []).some((s) => s.toLowerCase() === kw.toLowerCase())) {
        matched.push(kw);
        keywordDensity.push({ keyword: kw, count: Math.max(count, 1) });
      } else {
        missing.push(kw);
      }
    });

    const keywordScore = Math.round((matched.length / Math.max(1, targetKeywords.length)) * 100);

    let formatScore = 100;
    if ((sections.skills || []).length === 0) formatScore -= 25;
    if ((sections.experience || []).length === 0 && (sections.projects || []).length === 0) formatScore -= 30;
    if ((sections.education || []).length === 0) formatScore -= 15;
    if (!sections.summary) formatScore -= 10;
    formatScore = Math.max(20, Math.min(100, formatScore));

    let totalBullets = 0;
    let quantifiedBullets = 0;
    let strongVerbsCount = 0;
    let passiveCount = 0;

    (sections.experience || []).forEach((exp) => {
      (exp.description || []).forEach((bullet) => {
        totalBullets++;
        if (/\d+%|\$\d+|\b\d+[kKmMbB]?\b|\bms\b|latency|throughput|users/i.test(bullet)) {
          quantifiedBullets++;
        }
        ACTION_VERBS.forEach((verb) => {
          if (new RegExp(`\\b${verb}\\b`, "i").test(bullet)) {
            strongVerbsCount++;
          }
        });
        if (/\b(was|were|been|being)\s+\w+ed\b/i.test(bullet)) {
          passiveCount++;
        }
      });
    });

    const quantifiedRatio = totalBullets > 0 ? Math.round((quantifiedBullets / totalBullets) * 100) : 0;
    const impactScore = totalBullets === 0
      ? 0
      : Math.round(Math.min(100, Math.max(0, quantifiedRatio * 0.7 + strongVerbsCount * 4)));

    const words = rawText.trim() ? rawText.trim().split(/\s+/) : [];
    const wordCount = words.length;
    const readabilityScore = wordCount === 0 ? 0 : wordCount >= 250 && wordCount <= 950 ? 95 : wordCount < 100 ? 45 : 75;

    let completenessScore = 100;
    if (!sections.contactInfo?.email) completenessScore -= 25;
    if (!sections.contactInfo?.phone) completenessScore -= 15;
    if (!sections.contactInfo?.linkedin) completenessScore -= 10;
    if (!sections.contactInfo?.github) completenessScore -= 10;
    completenessScore = Math.max(0, completenessScore);

    const leadershipKeywords = ["mentored", "led", "spearheaded", "directed", "managed", "founded", "coordinated", "championed"];
    const detectedLeadership: string[] = [];
    (sections.experience || []).forEach((exp) => {
      (exp.description || []).forEach((bullet) => {
        leadershipKeywords.forEach((kw) => {
          if (new RegExp(`\\b${kw}\\b`, "i").test(bullet) && !detectedLeadership.includes(bullet)) {
            detectedLeadership.push(bullet.slice(0, 80) + (bullet.length > 80 ? "..." : ""));
          }
        });
      });
    });

    const atsScore = Math.round(
      keywordScore * 0.35 +
      impactScore * 0.30 +
      formatScore * 0.15 +
      readabilityScore * 0.10 +
      completenessScore * 0.10
    );

    const tierLabel = atsScore >= 80 ? "strong" : atsScore >= 55 ? "moderate" : "early-stage";
    const recruiterSummary = `Internal compatibility diagnostic for ${targetRole} indicates ${tierLabel} alignment (${atsScore}/100). Matched ${matched.length}/${targetKeywords.length} reference skills; ${quantifiedRatio}% of ${totalBullets} parsed experience bullets include measurable outcomes.`;
    const scoringMethodology =
      "Internal diagnostic score (not an external employer ATS score): 35% role keyword coverage + 30% quantified impact & action verbs + 15% section structure + 10% text readability + 10% contact completeness.";

    const suggestions: Array<{ type: "critical" | "warning" | "tip"; category: string; title: string; description: string }> = [];

    if (resume.status === "ocr_required" || resume.isScanned) {
      suggestions.push({
        type: "critical",
        category: "Parsing",
        title: "Scanned PDF Detected (OCR Required)",
        description: "This PDF has no extractable text layer. Upload a text-based PDF/DOCX or run OCR so parsers and ATS systems can read your content.",
      });
    }

    if (missing.length > 0) {
      suggestions.push({
        type: "critical",
        category: "Keywords",
        title: "Missing Role Reference Keywords",
        description: `Missing reference skills for ${targetRole}: ${missing.slice(0, 5).join(", ")}. Add only skills you have genuinely practiced in projects or experience.`,
      });
    }

    if (totalBullets === 0) {
      suggestions.push({
        type: "warning",
        category: "Experience",
        title: "No Experience Bullets Parsed",
        description: "Add structured experience or project bullet points describing what you built and the measurable impact.",
      });
    } else if (quantifiedRatio < 40) {
      suggestions.push({
        type: "warning",
        category: "Impact",
        title: "Add Quantified Outcomes",
        description: `Only ${quantifiedRatio}% of parsed bullets include measurable numbers (e.g., %, latency ms, throughput, user count).`,
      });
    }

    if (!sections.contactInfo?.linkedin || !sections.contactInfo?.github) {
      suggestions.push({
        type: "tip",
        category: "Contact Info",
        title: "Add Developer & Profile Links",
        description: "Include your GitHub and LinkedIn URLs so reviewers can inspect your code and background.",
      });
    }

    return {
      targetRole,
      atsScore,
      scoreBreakdown: {
        formatScore,
        keywordScore,
        impactScore,
        readabilityScore,
        completenessScore,
      },
      keywordAnalysis: {
        matched,
        missing,
        keywordDensity,
      },
      recruiterImpact: {
        quantifiedBulletRatio: quantifiedRatio,
        strongVerbsCount,
        passiveVoiceCount: passiveCount,
        leadershipSignals: detectedLeadership.slice(0, 3),
      },
      extractedEntities: {
        skillsCount: (sections.skills || []).length,
        experienceYearsEstimated: (sections.experience || []).length,
        educationDegree: sections.education?.[0]?.degree || "Not specified",
        certificationsCount: (sections.certifications || []).length,
      },
      recruiterSummary,
      scoringMethodology,
      suggestions,
    };
  },
};
