import { vectorizerService } from "./vectorizer.service";
import { resumeService } from "@modules/resume/resume.service";
import { aiClientService } from "@modules/ai/aiClient.service";
import { NotFoundError } from "@utils/AppError";
import { logger } from "@utils/logger";

interface RoleBenchmark {
  roleTitle: string;
  companyTier: string;
  skills: string[];
  description: string;
}

const ROLE_BENCHMARKS: RoleBenchmark[] = [
  {
    roleTitle: "Staff Backend Engineer",
    companyTier: "Tier 1 (Google / Meta / OpenAI)",
    skills: ["TypeScript", "Node.js", "Go", "PostgreSQL", "Redis", "Distributed Systems", "System Design", "Kubernetes", "Kafka"],
    description: "Architect scale infrastructure, microservices, and distributed streaming pipelines.",
  },
  {
    roleTitle: "Senior Frontend Engineer",
    companyTier: "Tier 1 (Stripe / Vercel / Apple)",
    skills: ["React", "Next.js", "TypeScript", "Tailwind CSS", "GraphQL", "Performance", "Jest", "Web Vitals"],
    description: "Build high-performance web applications, interactive design systems, and micro-frontends.",
  },
  {
    roleTitle: "AI / ML Platform Engineer",
    companyTier: "Tier 1 (OpenAI / Anthropic / NVIDIA)",
    skills: ["Python", "PyTorch", "FastAPI", "Docker", "LLMs", "RAG", "FAISS", "CUDA", "Kubernetes"],
    description: "Deploy large language model pipelines, vector retrieval engines, and high-performance inference.",
  },
  {
    roleTitle: "Senior Full Stack Engineer",
    companyTier: "Tier 1 (Microsoft / Stripe / Meta)",
    skills: ["React", "Node.js", "TypeScript", "PostgreSQL", "AWS", "REST API", "Docker", "Tailwind CSS"],
    description: "End-to-end feature ownership across web frontends, REST APIs, and database persistence.",
  },
];

const DOMAIN_CLUSTERS: Record<string, string[]> = {
  "Backend & Systems": ["Node.js", "Express", "TypeScript", "Go", "Java", "PostgreSQL", "Redis", "MongoDB", "Kafka", "REST API", "GraphQL", "Microservices", "System Design"],
  "Frontend Architecture": ["React", "Next.js", "Vue", "Angular", "JavaScript", "Tailwind CSS", "Redux", "Zustand", "Webpack", "Jest", "HTML5", "CSS3"],
  "DevOps & Infrastructure": ["Docker", "Kubernetes", "AWS", "GCP", "Azure", "CI/CD", "Terraform"],
  "AI & ML Engineering": ["Python", "PyTorch", "TensorFlow", "FastAPI", "Scikit-Learn", "LLMs", "LangChain", "RAG", "FAISS", "Vector DB"],
};

const vectorCache = new Map<string, { timestamp: number; result: any }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export const recommendationService = {
  invalidateUserCache(userId: string) {
    vectorCache.delete(`role_fit_${userId}`);
  },

  async predictRoleFit(userId: string) {
    const cacheKey = `role_fit_${userId}`;
    const cached = vectorCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.result;
    }

    let resume = null;
    try {
      resume = await resumeService.getPrimaryResume(userId);
    } catch (err) {
      if (!(err instanceof NotFoundError)) {
        throw err;
      }
    }

    if (!resume) {
      return {
        hasResume: false,
        message: "Upload your resume to see personalized role fit predictions.",
        candidateProfile: null,
        matchResults: [],
        clusters: [],
      };
    }

    const candidateSkills: string[] = resume.parsedSections?.skills || [];
    const candidateText = `${resume.rawText || ""} ${resume.parsedSections?.summary || ""} ${candidateSkills.join(" ")}`.trim();

    const allVocab = Array.from(new Set(ROLE_BENCHMARKS.flatMap(r => r.skills)));
    const candidateVector = vectorizerService.computeTfIdfVector(candidateText, allVocab);

    const matchResults = ROLE_BENCHMARKS.map(bench => {
      const benchText = bench.skills.join(" ") + " " + bench.description;
      const benchVector = vectorizerService.computeTfIdfVector(benchText, allVocab);
      const similarityScore = vectorizerService.cosineSimilarity(candidateVector, benchVector);
      const fitScore = Math.round(Math.min(100, Math.max(0, similarityScore * 100)));

      return {
        roleTitle: bench.roleTitle,
        companyTier: bench.companyTier,
        fitScore,
        matchingSkills: bench.skills.filter(s => candidateSkills.some(cs => cs.toLowerCase() === s.toLowerCase())),
        missingSkills: bench.skills.filter(s => !candidateSkills.some(cs => cs.toLowerCase() === s.toLowerCase())),
      };
    }).sort((a, b) => b.fitScore - a.fitScore);

    const clusters = Object.entries(DOMAIN_CLUSTERS).map(([domain, domainSkills]) => {
      const matched = candidateSkills.filter(cs => domainSkills.some(ds => ds.toLowerCase() === cs.toLowerCase()));
      const rawCoverage = (matched.length / Math.max(1, domainSkills.length)) * 100;
      const coveragePercentage = Math.min(100, Math.round(rawCoverage));
      return {
        domain,
        coveragePercentage,
        matchedSkillsCount: matched.length,
        totalDomainSkills: domainSkills.length,
        matchedSkills: matched,
      };
    });

    const result = {
      hasResume: true,
      candidateProfile: {
        primarySkillCount: candidateSkills.length,
        topMatchedRole: matchResults[0]?.roleTitle ?? null,
        topFitScore: matchResults[0]?.fitScore ?? 0,
      },
      matchResults,
      clusters,
    };

    vectorCache.set(cacheKey, { timestamp: Date.now(), result });
    return result;
  },

  async getEvaluationMetrics() {
    try {
      const evalReport = await aiClientService.getLatestEvaluation();
      if (!evalReport?.models_comparison?.hybrid_retrieval_production) {
        throw new Error("AI service evaluation returned an unexpected payload.");
      }
      const hybrid = evalReport.models_comparison.hybrid_retrieval_production;
      return {
        modelName: "Dense Semantic + Skill Hybrid Ranker v2.0",
        evaluationTimestamp: new Date().toISOString(),
        precisionAtK: hybrid.precision_at_3,
        recallAtK: hybrid.recall_at_3,
        mrr: hybrid.mrr,
        ndcgAtK: hybrid.ndcg_at_3,
        benchmarkDatasetSize: evalReport.dataset_info.num_benchmark_queries,
        modelsComparison: evalReport.models_comparison,
      };
    } catch (err) {
      logger.error({ msg: "AI microservice evaluation call failed", err });
      throw err;
    }
  },
};
