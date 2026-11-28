import re
from typing import Dict, List, Any, Optional
from app.models.interview import (
    InterviewQuestion,
    QuestionRubric,
    RubricConcept,
    AnswerEvaluationRequest,
    AnswerEvaluationResponse
)

# Question-specific rubrics bank with deep technical rubrics
QUESTION_RUBRICS: Dict[str, QuestionRubric] = {
    # System design HLD rate limiter
    "hld_rate_limiter": QuestionRubric(
        key_concepts=[
            RubricConcept(concept="Token Bucket or Leaky Bucket algorithm", weight=1.5, required=True, explanation="Standard scalable algorithms for rate limiting"),
            RubricConcept(concept="Redis In-Memory Key-Value Storage", weight=1.2, required=True, explanation="Distributed state shared across gateway nodes"),
            RubricConcept(concept="Race conditions & Atomic transactions (Redis Lua scripting)", weight=1.5, required=True, explanation="Preventing multi-threaded double decrement anomalies"),
            RubricConcept(concept="Sliding Window Log or Counter", weight=1.0, required=False, explanation="Alternative accurate rate limit algorithms"),
            RubricConcept(concept="Handling 429 Too Many Requests & Retry-After headers", weight=1.0, required=True, explanation="Standard HTTP client contract")
        ],
        optimal_approach="Use Redis with Lua scripts implementing Token Bucket algorithm. Gateway nodes check Redis atomically. Returns HTTP 429 on overflow.",
        time_complexity="O(1) lookup and atomic decrement per request",
        space_complexity="O(U) where U is number of active client identifiers",
        common_pitfalls=["In-memory local rate limiting without shared distributed cache", "Ignoring race conditions during check-then-set"]
    ),
    # DSA LRU Cache
    "dsa_lru_cache": QuestionRubric(
        key_concepts=[
            RubricConcept(concept="Hash Map + Doubly Linked List", weight=2.0, required=True, explanation="Enables O(1) key lookup and O(1) node repositioning"),
            RubricConcept(concept="O(1) get operation", weight=1.0, required=True, explanation="Hash table lookup then move node to head"),
            RubricConcept(concept="O(1) put operation", weight=1.0, required=True, explanation="Insert or update, evict from tail if capacity exceeded"),
            RubricConcept(concept="Dummy Head and Dummy Tail pointers", weight=1.0, required=False, explanation="Simplifies edge-case null pointer checks"),
            RubricConcept(concept="Thread-safety / Synchronization considerations", weight=0.8, required=False, explanation="ReadWriteLock or concurrent primitives")
        ],
        optimal_approach="Maintain a Doubly Linked List of nodes and a Hash Map mapping keys to node pointers. Move accessed items to head; evict from tail on capacity breach.",
        time_complexity="O(1) for both get(key) and put(key, value)",
        space_complexity="O(Capacity) memory overhead",
        common_pitfalls=["Using a regular array or singly linked list resulting in O(N) removals", "Failing to update eviction order on 'get' reads"]
    ),
    # Backend database isolation
    "backend_isolation_levels": QuestionRubric(
        key_concepts=[
            RubricConcept(concept="Read Uncommitted, Read Committed, Repeatable Read, Serializable", weight=1.5, required=True, explanation="Standard ANSI SQL isolation levels"),
            RubricConcept(concept="Dirty Reads vs Non-Repeatable Reads vs Phantom Reads", weight=1.5, required=True, explanation="Specific concurrency anomalies addressed at each level"),
            RubricConcept(concept="MVCC (Multi-Version Concurrency Control)", weight=1.2, required=True, explanation="PostgreSQL/MySQL engine implementation for non-blocking reads"),
            RubricConcept(concept="Two-Phase Locking (2PL) or SSI (Serializable Snapshot Isolation)", weight=1.0, required=False, explanation="Strict serialization algorithms")
        ],
        optimal_approach="Explain ACID isolation spectrum: Read Committed prevents dirty reads; Repeatable Read prevents non-repeatable reads; Serializable prevents phantom reads using MVCC and SSI.",
        time_complexity="Trade-off between write throughput and abort rates under contention",
        space_complexity="MVCC undo log / row version storage overhead",
        common_pitfalls=["Confusing non-repeatable reads (updated rows) with phantom reads (new inserted rows)"]
    ),
    # Default fallback rubric
    "general_technical": QuestionRubric(
        key_concepts=[
            RubricConcept(concept="Architectural decomposition & component modularity", weight=1.0, required=True, explanation="Clear separation of concerns"),
            RubricConcept(concept="Edge case analysis & error handling", weight=1.0, required=True, explanation="Fault tolerance under failures"),
            RubricConcept(concept="Performance trade-off evaluation (latency vs throughput vs cost)", weight=1.0, required=True, explanation="Engineering decision justification"),
            RubricConcept(concept="Concrete Big-O complexity or metric justification", weight=1.0, required=True, explanation="Demonstrating quantified reasoning")
        ],
        optimal_approach="State assumptions, describe high-level design, discuss data model and APIs, analyze edge cases and scale trade-offs.",
        common_pitfalls=["Vague claims without identifying bottlenecks or failure modes"]
    )
}

class InterviewEvaluationService:
    def _select_rubric(self, question_text: str, category: str) -> QuestionRubric:
        q_lower = question_text.lower()
        if "rate limit" in q_lower or "token bucket" in q_lower:
            return QUESTION_RUBRICS["hld_rate_limiter"]
        elif "lru" in q_lower or "cache" in q_lower:
            return QUESTION_RUBRICS["dsa_lru_cache"]
        elif "isolation" in q_lower or "phantom" in q_lower or "acid" in q_lower:
            return QUESTION_RUBRICS["backend_isolation_levels"]
        else:
            return QUESTION_RUBRICS["general_technical"]

    def evaluate_interview_answer(self, request: AnswerEvaluationRequest) -> AnswerEvaluationResponse:
        rubric = self._select_rubric(request.question_text, request.category)
        answer_lower = request.user_answer.lower()
        words = re.findall(r"\b[a-zA-Z0-9_+#.-]+\b", request.user_answer)
        word_count = len(words)

        # 1. Rubric Concepts Evaluation
        correct_concepts: List[str] = []
        missing_concepts: List[str] = []
        concept_score_total = 0.0
        concept_weight_total = 0.0

        for item in rubric.key_concepts:
            concept_weight_total += item.weight
            # Check concept keywords
            keywords = [w.lower() for w in re.findall(r"\b[a-zA-Z0-9_+#.-]{3,}\b", item.concept)]
            # Needs at least 50% keyword presence to consider mentioned
            matches = [k for k in keywords if k in answer_lower]
            if len(matches) >= max(1, len(keywords) // 2):
                correct_concepts.append(item.concept)
                concept_score_total += item.weight
            else:
                missing_concepts.append(item.concept)

        concept_ratio = concept_score_total / max(1.0, concept_weight_total)

        # 2. Check for Incorrect or Dubious Claims
        dubious_claims: List[str] = []
        if "o(n^2)" in answer_lower and ("optimal" in answer_lower or "best" in answer_lower):
            dubious_claims.append("Claimed O(N^2) complexity is optimal for this problem.")
        if "sql" in answer_lower and "no transactions" in answer_lower:
            dubious_claims.append("Claimed relational databases do not support ACID transactions.")
        if word_count < 20:
            dubious_claims.append("Answer is too brief to demonstrate technical depth or trade-off evaluation.")

        # 3. Complexity & Efficiency Evaluation
        has_complexity = bool(re.search(r"\bo\([1nlogk\^]+\)|\btime complexity|\bspace complexity", answer_lower))
        complexity_score = 90 if has_complexity else 55

        # 4. Technical Correctness (0 - 100)
        tech_correctness = int(min(100, max(30, (concept_ratio * 70) + (25 if not dubious_claims else 5))))

        # 5. Conceptual Depth (0 - 100)
        depth_score = int(min(100, max(25, (concept_ratio * 60) + min(35, word_count // 3))))

        # 6. Trade-off Analysis (0 - 100)
        has_tradeoffs = any(w in answer_lower for w in ["tradeoff", "trade-off", "latency", "bottleneck", "alternatively", "pros", "cons", "overhead"])
        tradeoff_score = 88 if has_tradeoffs else 50

        # 7. Communication Clarity (0 - 100)
        clarity_score = 92 if 40 <= word_count <= 250 else 65 if word_count < 25 else 78

        # Overall Score
        overall = int(round(
            tech_correctness * 0.40 +
            depth_score * 0.25 +
            complexity_score * 0.15 +
            tradeoff_score * 0.10 +
            clarity_score * 0.10
        ))

        # Actionable improvements
        improvements = []
        if missing_concepts:
            improvements.append(f"Incorporate missing core architectural principles: {missing_concepts[0]}.")
        if not has_complexity:
            improvements.append("Explicitly state Big-O Time and Space complexities (e.g. O(1) lookup, O(N) auxiliary space).")
        if not has_tradeoffs:
            improvements.append("Discuss architectural trade-offs (e.g. memory footprint vs latency guarantees).")

        detailed_critique = (
            f"Evaluated against official technical rubric for '{request.category.upper()}'. "
            f"You successfully demonstrated {len(correct_concepts)}/{len(rubric.key_concepts)} core concepts. "
            f"{'Complexity analysis was clearly articulated.' if has_complexity else 'Missing Big-O runtime analysis.'} "
        )

        return AnswerEvaluationResponse(
            overall_score=overall,
            technical_correctness=tech_correctness,
            conceptual_depth=depth_score,
            tradeoff_analysis=tradeoff_score,
            complexity_and_efficiency=complexity_score,
            communication_clarity=clarity_score,
            correct_concepts=correct_concepts,
            missing_concepts=missing_concepts,
            incorrect_or_dubious_claims=dubious_claims,
            detailed_critique=detailed_critique,
            suggested_structure=rubric.optimal_approach,
            actionable_improvements=improvements,
            is_verified_by_rubric=True
        )

interview_eval_service = InterviewEvaluationService()
