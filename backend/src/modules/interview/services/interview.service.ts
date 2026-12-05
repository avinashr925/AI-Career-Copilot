import { InterviewSession, IInterviewSession, InterviewCategory } from "../models/InterviewSession.model";
import { BadRequestError, NotFoundError } from "@utils/AppError";
import { aiClientService } from "@modules/ai/aiClient.service";
import { logger } from "@utils/logger";

const QUESTION_BANKS: Record<InterviewCategory, string[]> = {
  dsa: [
    "Design a data structure that supports insert, delete, getRandom in O(1) time.",
    "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    "Implement an LRU (Least Recently Used) cache with O(1) get and put operations.",
  ],
  system_design_hld: [
    "Design a distributed rate limiter for an API Gateway operating at 1,000,000 requests per second.",
    "Design a real-time collaborative document editor like Google Docs or Notion.",
    "Design a global URL Shortener service (like bit.ly) with high availability and low read latency.",
  ],
  system_design_lld: [
    "Design an object-oriented Parking Lot System with multiple vehicle types and dynamic pricing.",
    "Design an In-Memory Key-Value Store with TTL expiration and transaction support.",
  ],
  behavioral: [
    "Tell me about a time you had a technical disagreement with a senior engineer and how you resolved it.",
    "Describe a complex project that missed a critical deadline. What went wrong and what did you learn?",
  ],
  hr: [
    "Walk me through your career goals over the next 2 years and why this role aligns with your preparation.",
    "Describe a team conflict or high-pressure situation you navigated and what outcome you delivered.",
  ],
  frontend: [
    "Explain how the React Virtual DOM diffing algorithm works and how React 18 Concurrent Rendering optimizes UI updates.",
    "How would you optimize Web Vitals (LCP, CLS, INP) for a heavy data-rich dashboard?",
  ],
  backend: [
    "How do database isolation levels (Read Committed, Repeatable Read, Serializable) prevent anomalies like Phantom Reads?",
    "Compare REST vs GraphQL vs gRPC for internal microservice communication.",
  ],
  ml: [
    "Explain the architecture of Transformer models and the Attention mechanism (Self-Attention vs Cross-Attention).",
    "How do you mitigate hallucination and optimize latency in a Production Retrieval-Augmented Generation (RAG) pipeline?",
  ],
};

const CATEGORY_KEYWORDS: Record<InterviewCategory, string[]> = {
  dsa: ["o(1)", "o(n)", "hashmap", "array", "pointer", "time complexity", "space complexity", "tree", "graph", "stack", "queue"],
  system_design_hld: ["redis", "kafka", "load balancer", "sharding", "replication", "cache", "throughput", "latency", "rate limit", "consistency"],
  system_design_lld: ["interface", "inheritance", "polymorphism", "encapsulation", "factory", "singleton", "observer", "strategy"],
  behavioral: ["situation", "task", "action", "result", "metric", "team", "conflict", "impact", "learned", "leadership"],
  hr: ["situation", "task", "action", "result", "goal", "team", "growth", "ownership", "impact", "communication"],
  frontend: ["virtual dom", "re-render", "memo", "useeffect", "lcp", "cls", "inp", "bundle size", "ssr", "hydration"],
  backend: ["acid", "transaction", "index", "connection pool", "grpc", "rest", "graphql", "pubsub", "middleware"],
  ml: ["embedding", "transformer", "attention", "faiss", "vector", "hallucination", "rag", "fine-tuning", "precision", "recall"],
};

const TITLES: Record<InterviewCategory, string> = {
  dsa: "Data Structures & Algorithms Mock Interview",
  system_design_hld: "High Level System Design Interview",
  system_design_lld: "Low Level Object-Oriented Design Interview",
  behavioral: "Behavioral & STAR Leadership Interview",
  hr: "HR & Career Fit Interview",
  frontend: "Frontend Architecture & Web Performance Interview",
  backend: "Backend Engineering & Microservices Interview",
  ml: "AI / ML Engineering & RAG Systems Interview",
};

export const interviewService = {
  async startSession(userId: string, category: InterviewCategory): Promise<IInterviewSession> {
    if (!Object.prototype.hasOwnProperty.call(QUESTION_BANKS, category)) {
      throw new BadRequestError(`Unsupported interview category '${category}'`, "INVALID_CATEGORY");
    }

    const questionsText = QUESTION_BANKS[category];
    const questions = questionsText.map((q, idx) => ({
      questionId: `q_${idx + 1}`,
      questionText: q,
    }));

    return InterviewSession.create({
      userId,
      category,
      title: TITLES[category],
      status: "in_progress",
      questions,
    });
  },

  async evaluateAnswer(userId: string, sessionId: string, questionId: string, answerText: string) {
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) throw new NotFoundError("Interview session not found");

    const qItem = session.questions.find((q) => q.questionId === questionId);
    if (!qItem) throw new NotFoundError("Question not found in this session");

    qItem.userAnswer = answerText;

    let itemScore = 0;
    let feedback: {
      technicalAccuracy: number;
      communicationClarity: number;
      solutionEfficiency: number;
      starFrameworkScore: number;
      strengths: string[];
      improvements: string[];
    };

    try {
      const aiEval = await aiClientService.evaluateInterviewAnswer(
        questionId,
        session.category,
        qItem.questionText,
        answerText
      );
      if (!aiEval) throw new Error("Empty evaluation payload");
      itemScore = aiEval.overall_score;
      feedback = {
        technicalAccuracy: aiEval.technical_correctness,
        communicationClarity: aiEval.communication_clarity,
        solutionEfficiency: aiEval.complexity_and_efficiency,
        starFrameworkScore: aiEval.tradeoff_analysis,
        strengths: aiEval.correct_concepts.length > 0 ? aiEval.correct_concepts : ["Addressed prompt requirements."],
        improvements: aiEval.actionable_improvements.length > 0 ? aiEval.actionable_improvements : ["Consider deeper trade-offs and edge cases."],
      };
    } catch (err) {
      logger.warn({ msg: "AI interview evaluation service call failed; using deterministic rubric fallback", err });
      const textLower = answerText.toLowerCase();
      const wordCount = answerText.trim().split(/\s+/).filter(Boolean).length;
      const keywords = CATEGORY_KEYWORDS[session.category] || CATEGORY_KEYWORDS.backend;
      const matched = keywords.filter((kw) => textLower.includes(kw));
      const isBehavioral = session.category === "behavioral" || session.category === "hr";
      const hasComplexity = !isBehavioral && /\bo\([1nlogk\^]+\)|\btime complexity|\bspace complexity/i.test(answerText);

      if (wordCount < 8) {
        itemScore = 15;
        feedback = {
          technicalAccuracy: 15,
          communicationClarity: 20,
          solutionEfficiency: 15,
          starFrameworkScore: 15,
          strengths: [],
          improvements: [
            "Response is too brief to evaluate; provide a full structured explanation with concrete details.",
          ],
        };
      } else {
        const kwRatio = matched.length / Math.max(1, keywords.length);
        const tech = Math.min(92, Math.round(kwRatio * 65 + 25));
        const clarity = wordCount >= 40 ? 82 : wordCount >= 20 ? 68 : 50;
        const eff = isBehavioral ? clarity : hasComplexity ? 85 : 50;
        itemScore = Math.round(tech * 0.45 + clarity * 0.25 + eff * 0.30);
        feedback = {
          technicalAccuracy: tech,
          communicationClarity: clarity,
          solutionEfficiency: eff,
          starFrameworkScore: isBehavioral ? Math.min(90, Math.round(kwRatio * 60 + 30)) : eff,
          strengths: matched.length > 0 ? [`Covered relevant concepts: ${matched.slice(0, 4).join(", ")}`] : ["Submitted structured response."],
          improvements: isBehavioral
            ? ["Use explicit Situation, Task, Action, and measurable Result (STAR) structure."]
            : !hasComplexity
              ? ["Include explicit time/space complexity and scalability trade-offs."]
              : ["Discuss failure modes, edge cases, and monitoring."],
        };
      }
    }

    qItem.score = itemScore;
    qItem.feedback = feedback;

    const answeredCount = session.questions.filter((q) => q.score !== undefined).length;
    if (answeredCount === session.questions.length) {
      session.status = "completed";
      const total = session.questions.reduce((sum, q) => sum + (q.score || 0), 0);
      session.overallScore = Math.round(total / session.questions.length);
      const isBehavioral = session.category === "behavioral" || session.category === "hr";
      session.summaryFeedback = isBehavioral
        ? `Completed ${session.title} with an overall score of ${session.overallScore}%. Focus on clear STAR framing and measurable outcomes.`
        : `Completed ${session.title} with an overall score of ${session.overallScore}%. Review per-question strengths, complexity trade-offs, and missed concepts.`;
    }

    await session.save();
    return session;
  },

  async getUserSessions(userId: string): Promise<IInterviewSession[]> {
    return InterviewSession.find({ userId }).sort({ createdAt: -1 });
  },

  async getSessionById(userId: string, sessionId: string): Promise<IInterviewSession> {
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) throw new NotFoundError("Interview session not found");
    return session;
  },
};
