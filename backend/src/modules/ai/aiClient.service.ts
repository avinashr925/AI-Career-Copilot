import { env } from "@config/env";
import { logger } from "@utils/logger";

export interface AICandidateProfile {
  contact: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    location?: string | null;
    linkedin?: string | null;
    github?: string | null;
    portfolio?: string | null;
  };
  summary: string;
  skills: Array<{
    raw_name: string;
    canonical_name: string;
    category: string;
    confidence: number;
    evidence?: string;
  }>;
  categorized_skills?: Record<string, string[]>;
  experience: Array<{
    title: string;
    company: string;
    location?: string;
    start_date?: string;
    end_date?: string;
    is_current: boolean;
    is_internship?: boolean;
    responsibilities: string[];
    achievements?: string[];
    technologies_used: string[];
    quantified_impact: string[];
  }>;
  education: Array<{
    degree: string;
    institution: string;
    branch?: string;
    start_year?: string;
    graduation_year?: string;
    gpa?: string;
    relevant_coursework?: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    url?: string;
    contributions?: string[];
    highlights: string[];
    metrics?: string[];
  }>;
  certifications?: string[];
  awards?: string[];
  competitions?: string[];
  publications?: string[];
  preferred_roles: string[];
  experience_level?: string | null;
  years_of_experience: number;
}

export interface AIParsingResult {
  profile: AICandidateProfile;
  is_scanned: boolean;
  ocr_required: boolean;
  warnings: string[];
  raw_text_length: number;
  raw_text?: string;
  parsing_confidence?: number;
  section_confidences?: Record<string, number>;
  missing_fields?: string[];
  extraction_method?: string;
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

  /** Returns the service-to-service Authorization header. */
  authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${env.INTERNAL_API_SECRET}` };
  },

  /** Returns service auth + verified user identity & role headers. */
  userHeaders(userId: string, role: "user" | "admin" = "user"): Record<string, string> {
    return {
      ...this.authHeaders(),
      "X-User-Id": userId,
      "X-User-Role": role,
    };
  },

  adminHeaders(adminUserId = "system_admin"): Record<string, string> {
    return this.userHeaders(adminUserId, "admin");
  },

  async isHealthy(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  },

  async parseResumeFile(buffer: Buffer, filename: string, mimeType: string, userId?: string): Promise<AIParsingResult> {
    const formData = new FormData();
    const blob = new Blob([buffer], { type: mimeType });
    formData.append("file", blob, filename);

    const headers = userId ? this.userHeaders(userId) : this.authHeaders();
    const res = await fetch(`${this.baseUrl}/api/v1/resumes/parse`, {
      method: "POST",
      headers,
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

  async searchJobs(query: string, filters: any = {}, limit = 20, offset = 0, candidateProfile?: any, userId?: string): Promise<any> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(userId ? this.userHeaders(userId) : this.authHeaders()),
    };
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query,
        ...filters,
        candidate_id: userId,
        candidate_profile: candidateProfile,
        limit,
        offset,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      logger.warn({ msg: "AI job search failed", status: res.status });
      throw new Error(`Job search failed with status ${res.status}`);
    }
    return res.json();
  },

  async getJobById(jobId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Job lookup failed with status ${res.status}`);
    }
    return res.json();
  },

  async recordJobFeedback(userId: string, jobId: string, signal: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(userId) },
      body: JSON.stringify({ candidate_id: userId, job_id: jobId, signal }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Job feedback failed with status ${res.status}`);
    }
    return res.json();
  },

  async triggerJobIngestion(source: "curated" | "arbeitnow" = "curated", adminUserId = "system_admin"): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/ingest?source=${encodeURIComponent(source)}`, {
      method: "POST",
      headers: { ...this.adminHeaders(adminUserId) },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`Job ingestion failed with status ${res.status}`);
    }
    return res.json();
  },

  async recommendJobs(candidateProfile: any, limit = 10, userId?: string): Promise<AIJobMatchResult[]> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(userId ? this.userHeaders(userId) : this.authHeaders()),
    };
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/recommend?limit=${limit}`, {
      method: "POST",
      headers,
      body: JSON.stringify(candidateProfile),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`Recommendation failed with status ${res.status}`);
    }
    return (await res.json()) as AIJobMatchResult[];
  },

  async chatWithAgent(
    message: string,
    candidateProfile: any,
    history: any[],
    candidateId: string,
    sessionId?: string
  ): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({
        message,
        candidate_id: candidateId,
        session_id: sessionId || undefined,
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

  async streamAgentChat(
    message: string,
    candidateProfile: any,
    history: any[],
    candidateId: string,
    sessionId?: string
  ): Promise<globalThis.Response> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({
        message,
        candidate_id: candidateId,
        session_id: sessionId || undefined,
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

  async getAgentStatus(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/status`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Agent status check failed (${res.status})`);
    return res.json();
  },

  async listAgentSessions(candidateId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/sessions`, {
      headers: { ...this.userHeaders(candidateId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to list agent sessions (${res.status})`);
    return res.json();
  },

  async createAgentSession(candidateId: string, title?: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({ title: title || "New Conversation" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to create agent session (${res.status})`);
    return res.json();
  },

  async getAgentSession(candidateId: string, sessionId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { ...this.userHeaders(candidateId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `Failed to load agent session (${res.status})`);
    }
    return res.json();
  },

  async deleteAgentSession(candidateId: string, sessionId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
      headers: { ...this.userHeaders(candidateId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `Failed to delete agent session (${res.status})`);
    }
    return res.json();
  },

  async confirmAgentAction(userId: string, confirmationToken: string, approve = true): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(userId) },
      body: JSON.stringify({ confirmation_token: confirmationToken, approve }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `Confirmation failed (${res.status})`);
    }
    return res.json();
  },

  async getAgentTools(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/tools`, {
      headers: { ...this.authHeaders() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Agent tools fetch failed (${res.status})`);
    return res.json();
  },

  async listMemories(candidateId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/memories/${encodeURIComponent(candidateId)}`, {
      headers: { ...this.userHeaders(candidateId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to list memories (${res.status})`);
    return res.json();
  },

  async deleteMemory(candidateId: string, memoryId: string): Promise<any> {
    const res = await fetch(
      `${this.baseUrl}/api/v1/agent/memories/${encodeURIComponent(candidateId)}/${encodeURIComponent(memoryId)}`,
      { method: "DELETE", headers: { ...this.userHeaders(candidateId) }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as any;
      throw new Error(errData?.detail || `Failed to delete memory (${res.status})`);
    }
    return res.json();
  },

  async indexResumeForRag(
    candidateId: string,
    documentId: string,
    text: string,
    sourceName: string,
    parsedProfile?: Record<string, any>
  ): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/index`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({
        candidate_id: candidateId,
        document_id: documentId,
        text,
        source_name: sourceName,
        parsed_profile: parsedProfile || undefined,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`RAG indexing failed with status ${res.status}`);
    }
    return res.json();
  },

  async queryRag(question: string, candidateId: string, topK = 4, documentId?: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({
        question,
        candidate_id: candidateId,
        document_id: documentId || undefined,
        top_k: topK,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`RAG query failed with status ${res.status}`);
    }
    return res.json();
  },

  async tailorResume(candidateId: string, jobId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/tailor`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({ candidate_id: candidateId, job_id: jobId }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error(`Resume tailoring failed (${res.status})`);
    return res.json();
  },

  async draftCoverNote(candidateId: string, jobId: string, tone = "concise"): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/rag/cover-note`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.userHeaders(candidateId) },
      body: JSON.stringify({ candidate_id: candidateId, job_id: jobId, tone }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error(`Cover note drafting failed (${res.status})`);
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
      signal: AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      throw new Error(`Interview evaluation failed with status ${res.status}`);
    }
    return res.json();
  },

  async runEvaluation(k = 3, adminUserId = "system_admin"): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/run?k=${k}`, {
      method: "POST",
      headers: { ...this.adminHeaders(adminUserId) },
      signal: AbortSignal.timeout(30000),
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

  async runEvalSuite(fast = true, adminUserId = "system_admin"): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/evaluation/suite/run?fast=${fast}`, {
      method: "POST",
      headers: { ...this.adminHeaders(adminUserId) },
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

  async triggerCrawl(source?: string, adminUserId = "system_admin"): Promise<any> {
    const qs = source ? `?source=${encodeURIComponent(source)}` : "";
    const res = await fetch(`${this.baseUrl}/api/v1/jobs/crawl/trigger${qs}`, {
      method: "POST",
      headers: { ...this.adminHeaders(adminUserId) },
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`Crawl trigger failed with status ${res.status}`);
    return res.json();
  },

  async deleteCandidateData(candidateId: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/resumes/candidate/${encodeURIComponent(candidateId)}`, {
      method: "DELETE",
      headers: { ...this.userHeaders(candidateId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to delete AI data (${res.status})`);
    return res.json();
  },

  async deleteCandidateDocument(candidateId: string, documentId: string): Promise<any> {
    const res = await fetch(
      `${this.baseUrl}/api/v1/resumes/candidate/${encodeURIComponent(candidateId)}/document/${encodeURIComponent(documentId)}`,
      {
        method: "DELETE",
        headers: { ...this.userHeaders(candidateId) },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) throw new Error(`Failed to delete document vectors (${res.status})`);
    return res.json();
  },

  async getDailyLlmCosts(limitDays = 30, adminUserId = "system_admin"): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/agent/costs/daily?limit_days=${limitDays}`, {
      headers: { ...this.adminHeaders(adminUserId) },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Failed to fetch daily LLM costs (${res.status})`);
    return res.json();
  },
};
