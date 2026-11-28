import { InterviewSession, IInterviewSession, InterviewCategory } from "../models/InterviewSession.model";
import { NotFoundError } from "@utils/AppError";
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
  frontend: ["virtual dom", "re-render", "memo", "useeffect", "lcp", "cls", "inp", "bundle size", "ssr", "hydration"],
  backend: ["acid", "transaction", "index", "connection pool", "grpc", "rest", "graphql", "pubsub", "middleware"],
  ml: ["embedding", "transformer", "attention", "faiss", "vector", "hallucination", "rag", "fine-tuning", "precision", "recall"],
};

export const interviewService = {
  async startSession(userId: string, category: InterviewCategory): Promise<IInterviewSession> {
    const questionsText = QUESTION_BANKS[category] || QUESTION_BANKS.backend;
    const questions = questionsText.map((q, idx) => ({
      questionId: `q_${idx + 1}`,
      questionText: q,
    }));

    const titles: Record<InterviewCategory, string> = {
      dsa: "Data Structures & Algorithms Mock Interview",
      system_design_hld: "High Level System Design Interview",
      system_design_lld: "Low Level Object-Oriented Design Interview",
      behavioral: "Behavioral & STAR Leadership Interview",
      frontend: "Frontend Architecture & Web Performance Interview",
      backend: "Backend Engineering & Microservices Interview",
      ml: "AI / ML Engineering & RAG Systems Interview",
    };

    return InterviewSession.create({
      userId,
      category,
      title: titles[category],
      status: "in_progress",
      questions,
    });
  },

  async evaluateAnswer(userId: string, sessionId: string, questionId: string, answerText: string) {
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) throw new NotFoundError("Interview session not found");

    const qItem = session.questions.find(q => q.questionId === questionId);
    if (!qItem) throw new NotFoundError("Question not found in this session");

    qItem.userAnswer = answerText;

    let itemScore = 75;
    let feedback = {
      technicalAccuracy: 75,
      communicationClarity: 80,
      solutionEfficiency: 75,
      starFrameworkScore: 75,
      strengths: ["Clear technical reasoning provided."],
      improvements: ["Elaborate on edge cases and complexity trade-offs."],
    };

    try {
      const aiEval = await aiClientService.evaluateInterviewAnswer(
        questionId,
        session.category,
        qItem.questionText,
        answerText
      );
      if (aiEval) {
        itemScore = aiEval.overall_score;
        feedback = {
          technicalAccuracy: aiEval.technical_correctness,
          communicationClarity: aiEval.communication_clarity,
          solutionEfficiency: aiEval.complexity_and_efficiency,
          starFrameworkScore: aiEval.tradeoff_analysis,
          strengths: aiEval.correct_concepts.length > 0 ? aiEval.correct_concepts : ["Addressed prompt requirements."],
          improvements: aiEval.actionable_improvements.length > 0 ? aiEval.actionable_improvements : ["Consider further runtime optimizations."],
        };
      }
    } catch (err) {
      logger.warn({ msg: "AI interview evaluation service call failed, using deterministic evaluation", err });
      const textLower = answerText.toLowerCase();
      const wordCount = answerText.trim().split(/\s+/).length;
      const keywords = CATEGORY_KEYWORDS[session.category] || CATEGORY_KEYWORDS.backend;
      const matched = keywords.filter(kw => textLower.includes(kw));
      const hasComplexity = /\bo\([1nlogk\^]+\)|\btime complexity/i.test(answerText);

      itemScore = Math.min(95, Math.max(45, Math.round((matched.length / Math.max(1, keywords.length)) * 50 + (hasComplexity ? 30 : 15) + (wordCount > 30 ? 15 : 5))));
      feedback = {
        technicalAccuracy: Math.min(95, Math.round((matched.length / Math.max(1, keywords.length)) * 60 + 35)),
        communicationClarity: wordCount >= 30 ? 88 : 65,
        solutionEfficiency: hasComplexity ? 85 : 60,
        starFrameworkScore: session.category === "behavioral" ? 80 : 70,
        strengths: matched.length > 0 ? [`Addressed domain technical concepts: ${matched.slice(0, 3).join(", ")}`] : ["Response submitted."],
        improvements: !hasComplexity ? ["State Big-O Time & Space complexity."] : ["Elaborate on failure modes."],
      };
    }

    qItem.score = itemScore;
    qItem.feedback = feedback;

    // Calculate overall session score when all questions answered
    const answeredCount = session.questions.filter(q => q.score !== undefined).length;
    if (answeredCount === session.questions.length) {
      session.status = "completed";
      const total = session.questions.reduce((sum, q) => sum + (q.score || 0), 0);
      session.overallScore = Math.round(total / session.questions.length);
      session.summaryFeedback = `Completed interview evaluation with an overall readiness score of ${session.overallScore}%. Key strength: technical vocabulary depth. Area for growth: include explicit Big-O trade-off analysis.`;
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
