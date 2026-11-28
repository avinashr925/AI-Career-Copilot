import { IResume } from "@modules/resume/models/Resume.model";

const ACTION_VERBS = [
  "architected", "engineered", "built", "spearheaded", "optimized", "scale",
  "delivered", "implemented", "refactored", "automated", "reduced", "increased",
  "designed", "launched", "championed", "mentored", "orchestrated", "deployed"
];

const TARGET_ROLE_KEYWORDS: Record<string, string[]> = {
  "Backend Engineer": ["Node.js", "Express", "TypeScript", "PostgreSQL", "Redis", "Docker", "REST API", "GraphQL", "Microservices", "Kafka", "AWS"],
  "Frontend Engineer": ["React", "Next.js", "TypeScript", "Tailwind CSS", "JavaScript", "HTML5", "CSS3", "Redux", "Zustand", "Webpack", "Jest"],
  "Full Stack Engineer": ["React", "Node.js", "TypeScript", "PostgreSQL", "MongoDB", "Express", "Next.js", "Docker", "REST API", "Tailwind CSS", "AWS"],
  "ML Engineer": ["Python", "PyTorch", "TensorFlow", "FastAPI", "Docker", "Scikit-Learn", "LLMs", "RAG", "FAISS", "CUDA", "Pandas"],
};

export const analysisEngineService = {
  analyzeResume(resume: IResume, targetRole = "Backend Engineer") {
    const rawText = resume.rawText || "";
    const sections = resume.parsedSections;

    // 1. Keyword Score & Extraction
    const targetKeywords = TARGET_ROLE_KEYWORDS[targetRole] || TARGET_ROLE_KEYWORDS["Full Stack Engineer"];
    const matched: string[] = [];
    const missing: string[] = [];
    const keywordDensity: Array<{ keyword: string; count: number }> = [];

    targetKeywords.forEach(kw => {
      const regex = new RegExp(`\\b${kw.replace("+", "\\+")}\\b`, "gi");
      const count = (rawText.match(regex) || []).length;
      if (count > 0 || sections.skills.some(s => s.toLowerCase() === kw.toLowerCase())) {
        matched.push(kw);
        keywordDensity.push({ keyword: kw, count: Math.max(count, 1) });
      } else {
        missing.push(kw);
      }
    });

    const keywordScore = Math.round((matched.length / targetKeywords.length) * 100);

    // 2. Format & Section Quality Score
    let formatScore = 85;
    if (sections.skills.length === 0) formatScore -= 20;
    if (sections.experience.length === 0) formatScore -= 30;
    if (sections.education.length === 0) formatScore -= 15;
    formatScore = Math.max(40, Math.min(100, formatScore));

    // 3. Recruiter Impact & Bullet Quantification
    let totalBullets = 0;
    let quantifiedBullets = 0;
    let strongVerbsCount = 0;
    let passiveCount = 0;

    sections.experience.forEach(exp => {
      exp.description.forEach(bullet => {
        totalBullets++;
        if (/\d+%|\$\d+|\b\d+\b|\bms\b|latency|throughput|users/i.test(bullet)) {
          quantifiedBullets++;
        }
        ACTION_VERBS.forEach(verb => {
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
    const impactScore = Math.round(Math.min(100, Math.max(0, (quantifiedRatio * 0.7) + (strongVerbsCount * 4))));

    // 4. Readability Score
    const wordCount = rawText.split(/\s+/).length;
    const readabilityScore = wordCount >= 300 && wordCount <= 900 ? 95 : wordCount < 100 ? 50 : 75;

    // 5. Completeness Score
    let completenessScore = 100;
    if (!sections.contactInfo.email) completenessScore -= 25;
    if (!sections.contactInfo.phone) completenessScore -= 15;
    if (!sections.contactInfo.linkedin) completenessScore -= 10;
    if (!sections.contactInfo.github) completenessScore -= 10;
    completenessScore = Math.max(0, completenessScore);

    // Dynamic leadership signals detection
    const leadershipKeywords = ["mentored", "led", "spearheaded", "directed", "managed", "founded", "coordinated", "championed"];
    const detectedLeadership: string[] = [];
    sections.experience.forEach(exp => {
      exp.description.forEach(bullet => {
        leadershipKeywords.forEach(kw => {
          if (new RegExp(`\\b${kw}\\b`, "i").test(bullet) && !detectedLeadership.includes(bullet)) {
            detectedLeadership.push(bullet.slice(0, 80) + (bullet.length > 80 ? "..." : ""));
          }
        });
      });
    });

    // Overall ATS Score (weighted average)
    const atsScore = Math.round(
      keywordScore * 0.35 +
      impactScore * 0.30 +
      formatScore * 0.15 +
      readabilityScore * 0.10 +
      completenessScore * 0.10
    );

    // 6. Recruiter Executive Synthesis Summary
    const recruiterSummary = `Candidate demonstrates strong technical alignment for ${targetRole} positions. Skill coverage matches ${matched.length}/${targetKeywords.length} core competencies. Bullet point impact ratio is ${quantifiedRatio}% quantified, with ${strongVerbsCount} high-impact leadership action verbs detected.`;

    // 7. Actionable Suggestions
    const suggestions: Array<{ type: "critical" | "warning" | "tip"; category: string; title: string; description: string }> = [];

    if (missing.length > 0) {
      suggestions.push({
        type: "critical",
        category: "Keywords",
        title: "Missing Key Technical Skills",
        description: `Your resume is missing essential keywords for ${targetRole}: ${missing.slice(0, 4).join(", ")}. Incorporate these into your experience section.`,
      });
    }

    if (quantifiedRatio < 40) {
      suggestions.push({
        type: "warning",
        category: "Impact",
        title: "Add Quantified Metric Results",
        description: `Only ${quantifiedRatio}% of your bullet points contain measurable outcomes (e.g. '%', '$', latency reduction). Quantify your achievements to impress recruiter screeners.`,
      });
    }

    if (!sections.contactInfo.linkedin || !sections.contactInfo.github) {
      suggestions.push({
        type: "tip",
        category: "Contact Info",
        title: "Include Social & Code Profiles",
        description: "Add your LinkedIn and GitHub URL to increase profile verification rates by up to 35%.",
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
        leadershipSignals: detectedLeadership.length > 0 ? detectedLeadership.slice(0, 3) : ["Standard individual contributor ownership"],
      },
      extractedEntities: {
        skillsCount: sections.skills.length,
        experienceYearsEstimated: Math.max(1, sections.experience.length * 2),
        educationDegree: sections.education[0]?.degree || "Bachelor of Science",
        certificationsCount: sections.certifications.length,
      },
      recruiterSummary,
      suggestions,
    };
  },
};
