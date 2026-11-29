import { env } from "@config/env";
import { logger } from "@utils/logger";

export interface AICandidateProfile {
  contact: {
    name: string;
    email?: string;
    phone?: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
  };
  summary: string;
  skills: Array<{
    raw_name: string;
    canonical_name: string;
    category: string;
    confidence: number;
    evidence?: string;
  }>;
  experience: Array<{
    title: string;
    company: string;
    start_date?: string;
    end_date?: string;
    is_current: boolean;
    responsibilities: string[];
    technologies_used: string[];
    quantified_impact: string[];
  }>;
  education: Array<{
    degree: string;
    institution: string;
    graduation_year?: string;
    gpa?: string;
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    url?: string;
    highlights: string[];
  }>;
  certifications?: string[];
  preferred_roles: string[];
  experience_level: string;
  years_of_experience: number;
}

export interface AIParsingResult {
  profile: AICandidateProfile;
  is_scanned: boolean;
  ocr_required: boolean;
  warnings: string[];
  raw_text_length: number;
}

export interface AIJobMatchResult {
  job_id: string;
  match_score: number;
  signals: {
    semantic_similarity: number;
    required_skill_coverage: number;
    preferred_skill_coverage: number;
    experience_compatibility: number;
    role_relevance: number;
    location_compatibility: number;
    freshness_boost: number;
  };
  matched_skills: string[];
  missing_required_skills: string[];
  missing_preferred_skills: string[];
  explanation: string;
  evidence_snippets: string[];
  suggested_improvements: string[];
  job: any;
}

export const aiClientService = {
  baseUrl: env.AI_SERVICE_URL,

  /** Returns the Authorization header for all AI service calls. */
  authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${env.INTERNAL_API_SECRET}` };
  },

  async isHealthy(): Promise<boolean> {
    try {
      // /health is public — no auth needed
      const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  },

  async parseResumeFile(buffer: Buffer, filename: string, mimeType: string): Promise<AIParsingResult> {
    const formData = new FormData();
    const blob = new Blob([buffer], { type: mimeType });
    formData.append("file", blob, filename);

    const res = await fetch(`${this.baseUrl}/api/v1/resumes/parse`, {
      method: "POST",
      headers: { ...this.authHeaders() },
      body: formData,
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `AI service parsing failed with status ${res.status}`);
    }

    return (await res.json()) as AIParsingResult;
  },

  async extractFromText(text: string): Promise<AIParsingResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/resumes/extract-text`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `AI service extraction failed with status ${res.status}`);
    }

    return (await res.json()) as AIParsingResult;
  },

  async searchJobs(query: string, filters: any = {}, limit = 20): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        query,
        ...filters,
        limit,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`Job search failed with status ${res.status}`);
    }
    return res.json();
  },

  async recommendJobs(candidateProfile: any, limit = 10): Promise<AIJobMatchResult[]> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/recommend?limit=${limit}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify(candidateProfile),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`Recommendation failed with status ${res.status}`);
    }
    return (await res.json()) as AIJobMatchResult[];
  },

  async chatWithAgent(message: string, candidateProfile?: any, history: any[] = [], candidateId?: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        message,
        candidate_id: candidateId,
        candidate_profile: candidateProfile,
        conversation_history: history,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok) {
      throw new Error(`Agent chat failed with status ${res.status}`);
    }
    return res.json();
  },

  async streamAgentChat(message: string, candidateProfile?: any, history: any[] = [], candidateId?: string): Promise<globalThis.Response> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        message,
        candidate_id: candidateId,
        candidate_profile: candidateProfile,
        conversation_history: history,
        stream: true,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) {
      throw new Error(`Agent stream failed with status ${res.status}`);
    }
    return res;
  },

  async listMemories(candidateId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/memories/${encodeURIComponent(candidateId)}`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to list memories (${res.status})`);
    return res.json();
  },

  async deleteMemory(candidateId: string, memoryId: string): Promise<any> {
    const res = await fetch(
      `${this.baseUrl}/api/v1/agent/memories/${encodeURIComponent(candidateId)}/${encodeURIComponent(memoryId)}`,
      { method: "DELETE", headers: { ...this.authHeaders() }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) throw new Error(`Failed to delete memory (${res.status})`);
    return res.json();
  },

  async indexResumeForRag(candidateId: string, documentId: string, text: string, sourceName: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/index`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        candidate_id: candidateId,
        document_id: documentId,
        text,
        source_name: sourceName,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`RAG indexing failed with status ${res.status}`);
    }
    return res.json();
  },

  async queryRag(question: string, candidateId: string, topK = 4): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        question,
        candidate_id: candidateId,
        top_k: topK,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`RAG query failed with status ${res.status}`);
    }
    return res.json();
  },

  async evaluateInterviewAnswer(questionId: string, category: string, questionText: string, userAnswer: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/interview/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.authHeaders() },
      body: JSON.stringify({
        question_id: questionId,
        category,
        question_text: questionText,
        user_answer: userAnswer,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`Interview evaluation failed with status ${res.status}`);
    }
    return res.json();
  },

  async runEvaluation(k = 3): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/run?k=${k}`, {
      method: "POST",
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error("Evaluation experiment failed");
    return res.json();
  },

  async getLatestEvaluation(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/latest`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Latest evaluation failed (${res.status})`);
    return res.json();
  },

  async getEvalSuite(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/suite`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Eval suite fetch failed (${res.status})`);
    return res.json();
  },

  async runEvalSuite(fast = true): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/suite/run?fast=${fast}`, {
      method: "POST",
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`Eval suite run failed (${res.status})`);
    return res.json();
  },

  async getCrawlHealth(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/crawl/health`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Crawl health failed with status ${res.status}`);
    return res.json();
  },

  async triggerCrawl(source?: string): Promise<any> {
    const qs = source ? `?source=${encodeURIComponent(source)}` : "";
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/crawl/trigger${qs}`, {
      method: "POST",
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`Crawl trigger failed with status ${res.status}`);
    return res.json();
  },

  async deleteCandidateData(candidateId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/resumes/candidate/${encodeURIComponent(candidateId)}`, {
      method: "DELETE",
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to delete AI data (${res.status})`);
    return res.json();
  },

  async getDailyLlmCosts(limitDays = 30): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/costs/daily?limit_days=${limitDays}`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to fetch daily LLM costs (${res.status})`);
    return res.json();
  },
};
