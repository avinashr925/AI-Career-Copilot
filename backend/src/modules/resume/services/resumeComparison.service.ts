import { Resume, IResume } from "../models/Resume.model";
import { NotFoundError } from "@utils/AppError";

export interface ComparisonResult {
  versionA: { id: string; version: number; title: string };
  versionB: { id: string; version: number; title: string };
  skillsDiff: {
    added: string[];
    removed: string[];
    retained: string[];
  };
  metricsDiff: {
    skillsCountDelta: number;
    wordCountDelta: number;
  };
}

export const resumeComparisonService = {
  async compareVersions(userId: string, versionAId: string, versionBId: string): Promise<ComparisonResult> {
    const [resumeA, resumeB] = await Promise.all([
      Resume.findOne({ _id: versionAId, userId }),
      Resume.findOne({ _id: versionBId, userId }),
    ]);

    if (!resumeA || !resumeB) {
      throw new NotFoundError("One or both resume versions were not found");
    }

    const skillsA = new Set(resumeA.parsedSections.skills || []);
    const skillsB = new Set(resumeB.parsedSections.skills || []);

    const added = Array.from(skillsB).filter(s => !skillsA.has(s));
    const removed = Array.from(skillsA).filter(s => !skillsB.has(s));
    const retained = Array.from(skillsB).filter(s => skillsA.has(s));

    const wordCountA = (resumeA.rawText || "").split(/\s+/).length;
    const wordCountB = (resumeB.rawText || "").split(/\s+/).length;

    return {
      versionA: { id: resumeA._id.toString(), version: resumeA.version, title: resumeA.title },
      versionB: { id: resumeB._id.toString(), version: resumeB.version, title: resumeB.title },
      skillsDiff: {
        added,
        removed,
        retained,
      },
      metricsDiff: {
        skillsCountDelta: skillsB.size - skillsA.size,
        wordCountDelta: wordCountB - wordCountA,
      },
    };
  },
};
