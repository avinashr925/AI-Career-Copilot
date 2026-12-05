import { ResumeAnalysis, IResumeAnalysis } from "./models/ResumeAnalysis.model";
import { resumeService } from "@modules/resume/resume.service";
import { analysisEngineService } from "./services/analysisEngine.service";

export const analysisService = {
  async runAnalysis(userId: string, resumeId: string, targetRole?: string): Promise<IResumeAnalysis> {
    const resume = await resumeService.getResumeById(userId, resumeId);
    const roleToAnalyze = targetRole || "Backend Engineer";

    const analysisData = analysisEngineService.analyzeResume(resume, roleToAnalyze);

    let analysis = await ResumeAnalysis.findOne({ resumeId, userId });
    if (analysis) {
      Object.assign(analysis, analysisData);
      await analysis.save();
    } else {
      analysis = await ResumeAnalysis.create({
        resumeId,
        userId,
        ...analysisData,
      });
    }

    return analysis;
  },

  async getAnalysisByResumeId(userId: string, resumeId: string, targetRole?: string): Promise<IResumeAnalysis> {
    const existing = await ResumeAnalysis.findOne({ resumeId, userId });
    if (existing && (!targetRole || existing.targetRole === targetRole)) {
      return existing;
    }
    return this.runAnalysis(userId, resumeId, targetRole);
  },

  async generateReportSummary(userId: string, resumeId: string) {
    const analysis = await this.getAnalysisByResumeId(userId, resumeId);
    return {
      reportId: analysis._id.toString(),
      generatedAt: analysis.updatedAt?.toISOString() || new Date().toISOString(),
      atsScore: analysis.atsScore,
      targetRole: analysis.targetRole,
      scoringMethodology: analysis.scoringMethodology,
      breakdown: analysis.scoreBreakdown,
      topSuggestions: analysis.suggestions.slice(0, 5),
    };
  },
};
