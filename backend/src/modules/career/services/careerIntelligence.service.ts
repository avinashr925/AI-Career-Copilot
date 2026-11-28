import { User } from "@modules/auth/models/User.model";
import { ResumeAnalysis } from "@modules/analysis/models/ResumeAnalysis.model";
import { Resume } from "@modules/resume/models/Resume.model";
import { InterviewSession } from "@modules/interview/models/InterviewSession.model";

const COMPANY_REQUIRED_SKILLS: Record<string, string[]> = {
  OpenAI: ["Python", "PyTorch", "LLMs", "RAG", "Distributed Systems", "FastAPI", "Docker", "FAISS"],
  Microsoft: ["TypeScript", "C#", "Azure", "React", "PostgreSQL", "Microservices", "Docker", "System Design"],
  Google: ["Go", "C++", "System Design", "Distributed Systems", "Kubernetes", "gRPC", "Algorithms", "Java"],
  Stripe: ["Ruby", "TypeScript", "PostgreSQL", "API Design", "Distributed Transactions", "React", "Redis"],
  Amazon: ["Java", "AWS", "DynamoDB", "System Design", "Distributed Systems", "Microservices", "Docker"],
  Meta: ["Python", "React", "GraphQL", "C++", "System Design", "Distributed Systems", "Hack"],
};

export const careerIntelligenceService = {
  async getCareerScore(userId: string) {
    const user = await User.findById(userId);
    const primaryResume = await Resume.findOne({ userId, isPrimary: true }) || await Resume.findOne({ userId }).sort({ version: -1 });
    
    let atsScore = 70;
    let candidateSkills: string[] = [];
    if (primaryResume) {
      candidateSkills = primaryResume.parsedSections.skills || [];
      const analysis = await ResumeAnalysis.findOne({ resumeId: primaryResume._id });
      if (analysis) {
        atsScore = analysis.atsScore;
      } else {
        atsScore = Math.min(95, Math.max(60, candidateSkills.length * 6 + 40));
      }
    }

    const skillScore = Math.min(100, Math.max(50, candidateSkills.length * 7 + (user?.onboarding.learningPreferences.length || 1) * 5));
    const githubScore = user?.onboarding.githubUsername ? 88 : 60;

    const completedSessions = await InterviewSession.find({ userId, status: "completed" });
    let interviewReadinessScore = 75;
    if (completedSessions.length > 0) {
      const avgScore = completedSessions.reduce((sum, s) => sum + (s.overallScore || 70), 0) / completedSessions.length;
      interviewReadinessScore = Math.round(avgScore);
    } else {
      const inProgress = await InterviewSession.countDocuments({ userId });
      if (inProgress > 0) interviewReadinessScore = 80;
    }

    const overallCareerScore = Math.round(
      atsScore * 0.35 +
      skillScore * 0.25 +
      githubScore * 0.20 +
      interviewReadinessScore * 0.20
    );

    const percentileVsPeers = Math.min(99, Math.max(50, Math.round(overallCareerScore * 0.95 + 5)));

    return {
      overallCareerScore,
      targetRole: user?.onboarding.targetRole || "Software Engineer",
      experienceLevel: user?.onboarding.experienceLevel || "professional",
      scoreBreakdown: {
        resumeAtsScore: atsScore,
        skillCoverageScore: skillScore,
        githubImpactScore: githubScore,
        interviewReadinessScore,
      },
      percentileVsPeers,
    };
  },

  async getSkillGapMatrix(userId: string) {
    const user = await User.findById(userId);
    const primaryResume = await Resume.findOne({ userId, isPrimary: true }) || await Resume.findOne({ userId }).sort({ version: -1 });
    const candidateSkills = (primaryResume?.parsedSections.skills || []).map(s => s.toLowerCase());

    const targetCompanyNames = user?.onboarding.targetCompanies && user.onboarding.targetCompanies.length > 0
      ? user.onboarding.targetCompanies
      : ["OpenAI", "Microsoft", "Google", "Stripe"];

    const targetCompanies = targetCompanyNames.map(compName => {
      const required = COMPANY_REQUIRED_SKILLS[compName] || ["TypeScript", "Node.js", "System Design", "PostgreSQL", "Docker", "REST API"];
      const matchedSkills = required.filter(s => candidateSkills.includes(s.toLowerCase()));
      const missingSkills = required.filter(s => !candidateSkills.includes(s.toLowerCase()));
      const matchPercentage = Math.round((matchedSkills.length / required.length) * 100);

      return {
        company: compName,
        matchPercentage: Math.min(100, Math.max(0, matchPercentage)),
        requiredSkills: required,
        matchedSkills,
        missingSkills,
      };
    });

    return { targetCompanies };
  },

  async getCareerRoadmap(userId: string) {
    const user = await User.findById(userId);
    const resumeCount = await Resume.countDocuments({ userId });
    const interviewCount = await InterviewSession.countDocuments({ userId });

    const step1Status = resumeCount > 0 ? "completed" : "in_progress";
    const step2Status = interviewCount > 0 ? "completed" : resumeCount > 0 ? "in_progress" : "upcoming";
    const step3Status = user?.onboarding.githubUsername ? "completed" : "upcoming";
    const step4Status = interviewCount >= 3 ? "completed" : interviewCount > 0 ? "in_progress" : "upcoming";

    return {
      phases: [
        {
          step: 1,
          title: "ATS Resume & Skills Optimization",
          timeline: "Weeks 1 - 2",
          status: step1Status,
          deliverable: "Quantify experience bullet points with latency, throughput, and business metrics.",
        },
        {
          step: 2,
          title: "System Design & Architecture Mastery",
          timeline: "Weeks 3 - 5",
          status: step2Status,
          deliverable: "Master rate limiters, message queues (Kafka/BullMQ), and vector retrieval pipelines.",
        },
        {
          step: 3,
          title: "GitHub Portfolio & Open Source Polish",
          timeline: "Weeks 6 - 7",
          status: step3Status,
          deliverable: "Add clean architecture docs, CI/CD badges, and automated test coverage.",
        },
        {
          step: 4,
          title: "Interactive AI Mock Interview Simulation",
          timeline: "Weeks 8 - 9",
          status: step4Status,
          deliverable: "Complete DSA, STAR behavioral, and system design interviews with live AI evaluation.",
        },
      ],
    };
  },

  getSalaryInsights(role = "Backend Engineer") {
    const rLower = role.toLowerCase();
    let multiplier = 1.0;
    if (rLower.includes("ml") || rLower.includes("ai") || rLower.includes("staff") || rLower.includes("principal")) {
      multiplier = 1.25;
    } else if (rLower.includes("frontend") || rLower.includes("full stack")) {
      multiplier = 0.95;
    }

    return {
      role,
      currency: "USD",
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
