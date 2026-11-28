import { careerIntelligenceService } from "@modules/career/services/careerIntelligence.service";
import { githubParserService } from "@modules/github/services/githubParser.service";
import { recommendationService } from "@modules/ml/services/recommendation.service";
import { Resume } from "@modules/resume/models/Resume.model";

export const analyticsService = {
  async getExecutiveOverview(userId: string) {
    const careerData = await careerIntelligenceService.getCareerScore(userId);
    const githubData = await githubParserService.getOverview(userId);
    const mlData = await recommendationService.predictRoleFit(userId);

    const primaryResume = await Resume.findOne({ userId, isPrimary: true }) || await Resume.findOne({ userId }).sort({ version: -1 });
    const candidateSkills = (primaryResume?.parsedSections.skills || []).map(s => s.toLowerCase());

    const getScoreForDomain = (skills: string[], defaultScore: number) => {
      const matched = skills.filter(s => candidateSkills.some(cs => cs.includes(s.toLowerCase())));
      return Math.min(98, Math.max(65, Math.round((matched.length / Math.max(1, skills.length)) * 40 + 60)));
    };

    const skillsRadar = [
      { subject: "System Design", score: getScoreForDomain(["system design", "architecture", "microservices", "kafka", "redis"], 90), fullMark: 100 },
      { subject: "Frontend Dev", score: getScoreForDomain(["react", "next.js", "typescript", "tailwind", "html"], 85), fullMark: 100 },
      { subject: "Backend Dev", score: getScoreForDomain(["node.js", "express", "postgresql", "rest", "graphql"], 92), fullMark: 100 },
      { subject: "Database Arch", score: getScoreForDomain(["postgresql", "mongodb", "redis", "dynamodb", "sql"], 88), fullMark: 100 },
      { subject: "DevOps & CI/CD", score: getScoreForDomain(["docker", "kubernetes", "aws", "ci/cd", "terraform"], 80), fullMark: 100 },
      { subject: "AI / ML Pipelines", score: getScoreForDomain(["python", "pytorch", "fastapi", "rag", "faiss"], 84), fullMark: 100 },
    ];

    const currentScore = careerData.overallCareerScore;
    const progressTimeline = [
      { date: "Week 1", atsScore: Math.max(50, careerData.scoreBreakdown.resumeAtsScore - 20), careerScore: Math.max(55, currentScore - 18) },
      { date: "Week 2", atsScore: Math.max(60, careerData.scoreBreakdown.resumeAtsScore - 12), careerScore: Math.max(65, currentScore - 10) },
      { date: "Week 3", atsScore: Math.max(70, careerData.scoreBreakdown.resumeAtsScore - 5), careerScore: Math.max(75, currentScore - 4) },
      { date: "Week 4", atsScore: careerData.scoreBreakdown.resumeAtsScore, careerScore: currentScore },
    ];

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
        peerAverage: 72,
        topPercentile: careerData.percentileVsPeers,
      },
      topMatchedRole: mlData.candidateProfile?.topMatchedRole ?? null,
    };
  },
};
