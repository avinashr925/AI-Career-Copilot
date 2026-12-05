import { careerIntelligenceService } from "@modules/career/services/careerIntelligence.service";
import { githubParserService } from "@modules/github/services/githubParser.service";
import { recommendationService } from "@modules/ml/services/recommendation.service";
import { Resume } from "@modules/resume/models/Resume.model";
import { ResumeAnalysis } from "@modules/analysis/models/ResumeAnalysis.model";
import { InterviewSession } from "@modules/interview/models/InterviewSession.model";

export const analyticsService = {
  async getExecutiveOverview(userId: string) {
    const [careerData, githubData, mlData, primaryResume, analyses, interviews] = await Promise.all([
      careerIntelligenceService.getCareerScore(userId),
      githubParserService.getOverview(userId),
      recommendationService.predictRoleFit(userId),
      Resume.findOne({ userId, isPrimary: true }).lean().then((r) => r || Resume.findOne({ userId }).sort({ version: -1 }).lean()),
      ResumeAnalysis.find({ userId }).sort({ updatedAt: 1 }).limit(10).lean(),
      InterviewSession.find({ userId, status: "completed" }).sort({ updatedAt: 1 }).limit(10).lean(),
    ]);

    const candidateSkills = (primaryResume?.parsedSections?.skills || []).map((s) => s.toLowerCase());

    const getScoreForDomain = (skills: string[]) => {
      if (candidateSkills.length === 0) return 0;
      const matched = skills.filter((s) => candidateSkills.some((cs) => cs.includes(s.toLowerCase())));
      return Math.round((matched.length / Math.max(1, skills.length)) * 100);
    };

    const skillsRadar = [
      { subject: "System Design", score: getScoreForDomain(["system design", "architecture", "microservices", "kafka", "redis"]), fullMark: 100 },
      { subject: "Frontend Dev", score: getScoreForDomain(["react", "next.js", "typescript", "tailwind", "html"]), fullMark: 100 },
      { subject: "Backend Dev", score: getScoreForDomain(["node.js", "express", "postgresql", "rest", "graphql"]), fullMark: 100 },
      { subject: "Database Arch", score: getScoreForDomain(["postgresql", "mongodb", "redis", "dynamodb", "sql"]), fullMark: 100 },
      { subject: "DevOps & CI/CD", score: getScoreForDomain(["docker", "kubernetes", "aws", "ci/cd", "terraform"]), fullMark: 100 },
      { subject: "AI / ML Pipelines", score: getScoreForDomain(["python", "pytorch", "fastapi", "rag", "faiss"]), fullMark: 100 },
    ];

    // Real persisted progress timeline from actual analyses and completed interviews (never fabricated)
    const progressTimeline: Array<{ date: string; atsScore: number; interviewScore: number | null }> = [];
    for (const a of analyses) {
      progressTimeline.push({
        date: new Date(a.updatedAt).toISOString().slice(0, 10),
        atsScore: a.atsScore,
        interviewScore: null,
      });
    }
    for (const iv of interviews) {
      progressTimeline.push({
        date: new Date(iv.updatedAt).toISOString().slice(0, 10),
        atsScore: careerData.scoreBreakdown.resumeAtsScore,
        interviewScore: iv.overallScore ?? null,
      });
    }
    progressTimeline.sort((a, b) => a.date.localeCompare(b.date));

    return {
      scores: {
        resumeScore: careerData.scoreBreakdown.resumeAtsScore,
        atsScore: careerData.scoreBreakdown.resumeAtsScore,
        careerScore: careerData.overallCareerScore,
        githubScore: githubData.overallImpactScore,
        learningProgress: careerData.scoreBreakdown.skillCoverageScore,
        interviewReadiness: careerData.scoreBreakdown.interviewReadinessScore,
      },
      skillsRadar,
      progressTimeline,
      benchmarkComparison: {
        userScore: careerData.overallCareerScore,
        peerAverage: null,
        topPercentile: null,
      },
      topMatchedRole: mlData.candidateProfile?.topMatchedRole ?? null,
    };
  },
};
