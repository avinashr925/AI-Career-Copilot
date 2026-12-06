import { User } from "@modules/auth/models/User.model";
import { ResumeAnalysis } from "@modules/analysis/models/ResumeAnalysis.model";
import { Resume } from "@modules/resume/models/Resume.model";
import { InterviewSession } from "@modules/interview/models/InterviewSession.model";
import { CareerRoadmapProgress } from "../models/CareerRoadmap.model";
import { aiClientService } from "@modules/ai/aiClient.service";
import { githubParserService } from "@modules/github/services/githubParser.service";

const COMPANY_REQUIRED_SKILLS: Record<string, string[]> = {
  OpenAI: ["Python", "PyTorch", "LLMs", "RAG", "Distributed Systems", "FastAPI", "Docker", "FAISS"],
  Microsoft: ["TypeScript", "C#", "Azure", "React", "PostgreSQL", "Microservices", "Docker", "System Design"],
  Google: ["Go", "C++", "System Design", "Distributed Systems", "Kubernetes", "gRPC", "Algorithms", "Java"],
  Stripe: ["Ruby", "TypeScript", "PostgreSQL", "API Design", "Distributed Transactions", "React", "Redis"],
  Amazon: ["Java", "AWS", "DynamoDB", "System Design", "Distributed Systems", "Microservices", "Docker"],
  Meta: ["Python", "React", "GraphQL", "C++", "System Design", "Distributed Systems"],
};

const ROLE_SKILL_REQUIREMENTS: Record<string, { mandatory: string[]; preferred: string[]; resources: Record<string, string> }> = {
  "Software Engineer Intern": {
    mandatory: ["Data Structures & Algorithms", "SQL", "Git", "REST API", "Operating Systems", "Computer Networks"],
    preferred: ["System Design", "Docker", "TypeScript", "Python", "Unit Testing"],
    resources: {
      "Data Structures & Algorithms": "NeetCode 150 + timed medium problem drills",
      "Operating Systems": "OSTEP (Operating Systems: Three Easy Pieces) chapters on concurrency & scheduling",
      "Computer Networks": "TCP/UDP, HTTP/TLS, DNS, and load balancing labs",
      "SQL": "PostgreSQL indexing, joins, and query plans on Mode / PGExercises",
      "System Design": "ByteByteGo / Designing Data-Intensive Applications fundamentals",
    },
  },
  "Backend Engineer": {
    mandatory: ["TypeScript", "Node.js", "PostgreSQL", "Redis", "Docker", "REST API", "System Design"],
    preferred: ["Kafka", "Kubernetes", "GraphQL", "gRPC", "AWS"],
    resources: {
      "PostgreSQL": "Transactions, isolation levels, B-tree/GIN indexing, EXPLAIN ANALYZE",
      "Redis": "Caching patterns, rate limiting with Lua/atomic ops, TTL eviction",
      "Docker": "Multi-stage builds, non-root containers, healthchecks, Compose networks",
      "System Design": "Rate limiters, queues, idempotency keys, circuit breakers",
    },
  },
  "Frontend Engineer": {
    mandatory: ["TypeScript", "React", "Next.js", "Tailwind CSS", "Testing", "Web Accessibility"],
    preferred: ["Zustand", "React Query", "Playwright", "Web Vitals", "GraphQL"],
    resources: {
      "React": "Server/Client Components, hooks lifecycle, rendering optimization",
      "Web Accessibility": "WCAG AA contrast, keyboard traps, ARIA roles & dialog focus",
      "Playwright": "End-to-end assertions, network interception, trace debugging",
    },
  },
  "Full Stack Engineer": {
    mandatory: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Docker", "REST API"],
    preferred: ["Redis", "AWS", "CI/CD", "Playwright", "Tailwind CSS"],
    resources: {
      "Next.js": "App Router, API proxy patterns, SSR/CSR boundaries",
      "PostgreSQL": "Relational schema modeling, migrations, connection pooling",
    },
  },
  "ML Engineer": {
    mandatory: ["Python", "PyTorch", "FastAPI", "RAG", "Vector DB", "Docker", "Evaluation"],
    preferred: ["CUDA", "LangChain", "Kubernetes", "SQL", "Observability"],
    resources: {
      "RAG": "Chunking strategies, hybrid dense+BM25 RRF retrieval, groundedness verification",
      "Evaluation": "Precision@K, Recall@K, NDCG@K, MRR, and regression suites",
    },
  },
};

function resolveRoleConfig(role?: string) {
  if (!role) return { roleName: "Backend Engineer", ...ROLE_SKILL_REQUIREMENTS["Backend Engineer"] };
  const exact = ROLE_SKILL_REQUIREMENTS[role];
  if (exact) return { roleName: role, ...exact };
  const lower = role.toLowerCase();
  if (lower.includes("intern")) return { roleName: role, ...ROLE_SKILL_REQUIREMENTS["Software Engineer Intern"] };
  if (lower.includes("ml") || lower.includes("ai")) return { roleName: role, ...ROLE_SKILL_REQUIREMENTS["ML Engineer"] };
  if (lower.includes("front")) return { roleName: role, ...ROLE_SKILL_REQUIREMENTS["Frontend Engineer"] };
  if (lower.includes("full")) return { roleName: role, ...ROLE_SKILL_REQUIREMENTS["Full Stack Engineer"] };
  return { roleName: role, ...ROLE_SKILL_REQUIREMENTS["Backend Engineer"] };
}

async function getVerifiedCandidateSkills(userId: string) {
  const [user, primaryResume] = await Promise.all([
    User.findById(userId).lean(),
    (await Resume.findOne({ userId, isPrimary: true }).lean()) ||
      (await Resume.findOne({ userId }).sort({ version: -1 }).lean()),
  ]);

  const verifiedSkills = Array.from(
    new Set([
      ...(primaryResume?.parsedSections?.skills || []),
      ...(user?.onboarding?.skills || []),
      ...(user?.onboarding?.programmingLanguages || []),
    ])
  );

  return { user, primaryResume, verifiedSkills };
}

export const careerIntelligenceService = {
  async getCareerScore(userId: string, requestedRole?: string) {
    const { user, primaryResume, verifiedSkills } = await getVerifiedCandidateSkills(userId);
    const targetRole = requestedRole || user?.onboarding?.targetRole || "Backend Engineer";

    let atsScore = 0;
    if (primaryResume) {
      const analysis = await ResumeAnalysis.findOne({ resumeId: primaryResume._id, userId }).lean();
      if (analysis) {
        atsScore = analysis.atsScore;
      } else {
        atsScore = Math.min(90, verifiedSkills.length * 6);
      }
    }

    const roleCfg = resolveRoleConfig(targetRole);
    const lowerSkills = new Set(verifiedSkills.map((s) => s.toLowerCase()));
    const mandatoryMatched = roleCfg.mandatory.filter((req) => lowerSkills.has(req.toLowerCase())).length;
    const skillScore = Math.round((mandatoryMatched / Math.max(1, roleCfg.mandatory.length)) * 100);

    let githubScore = 0;
    const ghHandle = user?.onboarding?.githubUsername?.trim();
    if (ghHandle && process.env.NODE_ENV !== "test") {
      try {
        const gh = await githubParserService.syncAndAnalyzeProfile(ghHandle);
        if (gh.connectionStatus === "connected") {
          githubScore = gh.recruiterImpactScore;
        }
      } catch {
        githubScore = 0;
      }
    }

    const completedSessions = await InterviewSession.find({ userId, status: "completed" }).lean();
    let interviewReadinessScore = 0;
    if (completedSessions.length > 0) {
      const avgScore = completedSessions.reduce((sum, s) => sum + (s.overallScore || 0), 0) / completedSessions.length;
      interviewReadinessScore = Math.round(avgScore);
    }

    const overallCareerScore = Math.round(
      atsScore * 0.35 +
      skillScore * 0.30 +
      interviewReadinessScore * 0.25 +
      githubScore * 0.10
    );

    return {
      overallCareerScore,
      targetRole,
      experienceLevel: user?.onboarding?.experienceLevel || "student",
      hasResume: Boolean(primaryResume),
      completedInterviewsCount: completedSessions.length,
      scoreBreakdown: {
        resumeAtsScore: atsScore,
        skillCoverageScore: skillScore,
        githubImpactScore: githubScore,
        interviewReadinessScore,
      },
      percentileVsPeers: null,
    };
  },

  async getSkillGapMatrix(userId: string, requestedRole?: string) {
    const { user, verifiedSkills } = await getVerifiedCandidateSkills(userId);
    const targetRole = requestedRole || user?.onboarding?.targetRole || "Backend Engineer";
    const lowerSkills = new Set(verifiedSkills.map((s) => s.toLowerCase()));
    const roleCfg = resolveRoleConfig(targetRole);

    // Augment with live job requirements from AI service when reachable
    let liveMandatory: string[] = [...roleCfg.mandatory];
    let livePreferred: string[] = [...roleCfg.preferred];
    let dataSource: "live_jobs_and_taxonomy" | "curated_role_benchmark" = "curated_role_benchmark";

    try {
      const searchRes = await aiClientService.searchJobs(targetRole, {}, 10);
      const jobs = Array.isArray(searchRes?.jobs) ? searchRes.jobs : [];
      if (jobs.length > 0) {
        dataSource = "live_jobs_and_taxonomy";
        const freq: Record<string, number> = {};
        for (const item of jobs) {
          const j = item.job || item;
          for (const sk of j.required_skills || []) {
            freq[sk] = (freq[sk] || 0) + 1;
          }
        }
        const topLive = Object.entries(freq)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([name]) => name);
        if (topLive.length > 0) {
          liveMandatory = Array.from(new Set([...topLive, ...roleCfg.mandatory])).slice(0, 10);
        }
      }
    } catch {
      // AI service offline — use curated benchmark honestly
    }

    const missingMandatorySkills = liveMandatory.filter((s) => !lowerSkills.has(s.toLowerCase()));
    const missingPreferredSkills = livePreferred.filter((s) => !lowerSkills.has(s.toLowerCase()));
    const existingSkills = verifiedSkills;

    const learningPriorities = [
      ...missingMandatorySkills.map((skill, i) => ({
        skill,
        priority: "high" as const,
        rank: i + 1,
        resource: roleCfg.resources[skill] || `Structured hands-on practice and documentation for ${skill}`,
      })),
      ...missingPreferredSkills.slice(0, 4).map((skill, i) => ({
        skill,
        priority: "medium" as const,
        rank: missingMandatorySkills.length + i + 1,
        resource: roleCfg.resources[skill] || `Build a small portfolio project incorporating ${skill}`,
      })),
    ];

    const targetCompanyNames =
      user?.onboarding?.targetCompanies && user.onboarding.targetCompanies.length > 0
        ? user.onboarding.targetCompanies
        : ["OpenAI", "Microsoft", "Google", "Stripe"];

    const targetCompanies = targetCompanyNames.map((compName) => {
      const required =
        COMPANY_REQUIRED_SKILLS[compName] ||
        ["TypeScript", "Node.js", "System Design", "PostgreSQL", "Docker", "REST API"];
      const matchedSkills = required.filter((s) => lowerSkills.has(s.toLowerCase()));
      const missingSkills = required.filter((s) => !lowerSkills.has(s.toLowerCase()));
      const matchPercentage = Math.round((matchedSkills.length / Math.max(1, required.length)) * 100);

      return {
        company: compName,
        matchPercentage: Math.min(100, Math.max(0, matchPercentage)),
        requiredSkills: required,
        matchedSkills,
        missingSkills,
      };
    });

    return {
      targetRole,
      dataSource,
      existingSkills,
      matchedSkills: existingSkills,
      missingMandatorySkills,
      missingSkills: missingMandatorySkills,
      missingPreferredSkills,
      learningPriorities,
      targetCompanies,
    };
  },

  async getCareerRoadmap(userId: string, requestedRole?: string) {
    const gapData = await this.getSkillGapMatrix(userId, requestedRole);
    const targetRole = gapData.targetRole;

    const progressDoc = await CareerRoadmapProgress.findOne({ userId, targetRole }).lean();
    const completedSet = new Set(progressDoc?.completedMilestones || []);

    const focusSkills = gapData.missingMandatorySkills.length > 0
      ? gapData.missingMandatorySkills
      : gapData.missingPreferredSkills;

    const skill1 = focusSkills[0] || "Core Data Structures & Problem Solving";
    const skill2 = focusSkills[1] || "Database Modeling & Query Optimization";
    const skill3 = focusSkills[2] || "Backend API & System Design";
    const skill4 = focusSkills[3] || "Testing, Deployment & Portfolio Polish";

    const weeklySchedule = [
      {
        milestoneId: "week_1_2_foundation",
        step: 1,
        title: `Core Foundations: ${skill1}`,
        timeline: "Weeks 1 - 2",
        objective: `Close high-priority gap in ${skill1} using verified target role requirements for ${targetRole}.`,
        practiceTasks: [
          `Complete 3 focused study blocks on ${skill1}`,
          "Document key patterns and trade-offs in notes",
        ],
        projectDeliverable: `Implement a focused mini-module demonstrating ${skill1} with automated unit tests.`,
        completed: completedSet.has("week_1_2_foundation"),
        status: completedSet.has("week_1_2_foundation") ? "completed" : "in_progress",
        deliverable: `Implement a focused mini-module demonstrating ${skill1} with automated unit tests.`,
      },
      {
        milestoneId: "week_3_4_data",
        step: 2,
        title: `Applied Depth: ${skill2}`,
        timeline: "Weeks 3 - 4",
        objective: `Build production fluency in ${skill2} and verify with benchmarked exercises.`,
        practiceTasks: [
          `Practice real-world debugging and optimization in ${skill2}`,
          "Quantify latency/correctness improvements in your resume bullets",
        ],
        projectDeliverable: `Integrate ${skill2} into a full feature with error handling and tests.`,
        completed: completedSet.has("week_3_4_data"),
        status: completedSet.has("week_3_4_data") ? "completed" : "upcoming",
        deliverable: `Integrate ${skill2} into a full feature with error handling and tests.`,
      },
      {
        milestoneId: "week_5_6_systems",
        step: 3,
        title: `Architecture & Projects: ${skill3}`,
        timeline: "Weeks 5 - 6",
        objective: `Combine ${skill3} with your existing skills (${gapData.existingSkills.slice(0, 3).join(", ") || "core stack"}) in a shippable project.`,
        practiceTasks: [
          `Write a short architecture README covering ${skill3}`,
          "Run peer/AI resume review on the project bullet points",
        ],
        projectDeliverable: `Ship a documented GitHub repository showcasing ${skill3}.`,
        completed: completedSet.has("week_5_6_systems"),
        status: completedSet.has("week_5_6_systems") ? "completed" : "upcoming",
        deliverable: `Ship a documented GitHub repository showcasing ${skill3}.`,
      },
      {
        milestoneId: "week_7_8_interview",
        step: 4,
        title: `Interview Readiness & Applications: ${skill4}`,
        timeline: "Weeks 7 - 8",
        objective: `Validate ${targetRole} readiness through timed mock interviews and tailored applications.`,
        practiceTasks: [
          "Complete at least 2 timed technical + 1 behavioral mock interview",
          `Review ${skill4} edge cases and tailor resume for target roles`,
        ],
        projectDeliverable: `Achieve consistent mock interview feedback scores and submit tracked applications.`,
        completed: completedSet.has("week_7_8_interview"),
        status: completedSet.has("week_7_8_interview") ? "completed" : "upcoming",
        deliverable: `Achieve consistent mock interview feedback scores and submit tracked applications.`,
      },
    ];

    const completedCount = weeklySchedule.filter((w) => w.completed).length;

    return {
      targetRole,
      completionPercentage: Math.round((completedCount / weeklySchedule.length) * 100),
      completedMilestones: Array.from(completedSet),
      phases: weeklySchedule,
    };
  },

  async toggleRoadmapMilestone(userId: string, targetRole: string, milestoneId: string, completed: boolean) {
    let doc = await CareerRoadmapProgress.findOne({ userId, targetRole });
    if (!doc) {
      doc = await CareerRoadmapProgress.create({ userId, targetRole, completedMilestones: [] });
    }
    const set = new Set(doc.completedMilestones);
    if (completed) {
      set.add(milestoneId);
    } else {
      set.delete(milestoneId);
    }
    doc.completedMilestones = Array.from(set);
    await doc.save();
    return this.getCareerRoadmap(userId, targetRole);
  },

  getSalaryInsights(role = "Backend Engineer") {
    const rLower = role.toLowerCase();
    let multiplier = 1.0;
    if (rLower.includes("intern")) {
      multiplier = 0.65;
    } else if (rLower.includes("ml") || rLower.includes("ai") || rLower.includes("staff") || rLower.includes("principal")) {
      multiplier = 1.25;
    } else if (rLower.includes("frontend") || rLower.includes("full stack")) {
      multiplier = 0.95;
    }

    return {
      role,
      currency: "USD",
      note: "Reference market bands (US tech benchmarks; actual compensation varies by geography and company).",
      bands: {
        entryLevel: { min: Math.round(110000 * multiplier), median: Math.round(135000 * multiplier), max: Math.round(165000 * multiplier) },
        midLevel: { min: Math.round(160000 * multiplier), median: Math.round(195000 * multiplier), max: Math.round(240000 * multiplier) },
        seniorLevel: { min: Math.round(220000 * multiplier), median: Math.round(275000 * multiplier), max: Math.round(350000 * multiplier) },
        staffLevel: { min: Math.round(320000 * multiplier), median: Math.round(420000 * multiplier), max: Math.round(580000 * multiplier) },
      },
      topMarkets: ["San Francisco, CA", "Seattle, WA", "New York, NY", "Remote US"],
    };
  },
};
