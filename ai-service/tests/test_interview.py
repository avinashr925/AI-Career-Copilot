import pytest
from app.services.interview_eval import interview_eval_service
from app.models.interview import AnswerEvaluationRequest

def test_rate_limiter_evaluation():
    answer = """
    To design a distributed rate limiter operating at scale, I would implement the Token Bucket algorithm 
    backed by an in-memory distributed cache like Redis. To prevent race conditions between concurrent requests, 
    we must execute atomic operations using Redis Lua scripts. If tokens are exhausted, the API Gateway immediately 
    returns an HTTP 429 Too Many Requests response with a Retry-After header. The main trade-off is memory overhead 
    versus sub-millisecond latency. Time complexity is O(1) per check.
    """
    req = AnswerEvaluationRequest(
        question_id="hld_1",
        category="system_design_hld",
        question_text="Design a distributed rate limiter for an API Gateway.",
        user_answer=answer
    )
    eval_res = interview_eval_service.evaluate_interview_answer(req)
    assert eval_res.overall_score >= 80
    assert eval_res.technical_correctness >= 80
    assert any("Token Bucket" in c for c in eval_res.correct_concepts)
    assert any("Redis" in c for c in eval_res.correct_concepts)
    assert eval_res.is_verified_by_rubric is True

def test_shallow_poor_answer():
    poor_answer = "I would just use an if statement in python."
    req = AnswerEvaluationRequest(
        question_id="hld_1",
        category="system_design_hld",
        question_text="Design a distributed rate limiter for an API Gateway.",
        user_answer=poor_answer
    )
    eval_res = interview_eval_service.evaluate_interview_answer(req)
    assert eval_res.overall_score < 60
    assert len(eval_res.missing_concepts) > 2


@pytest.mark.asyncio
async def test_behavioral_hr_rubric_and_async_fallback():
    req = AnswerEvaluationRequest(
        question_id="beh_1",
        category="behavioral",
        question_text="Tell me about a time you resolved a production outage.",
        user_answer=(
            "In my previous role, our checkout API faced 500 errors during peak traffic. "
            "I took ownership of debugging Postgres connection pool exhaustion, added PgBouncer pooling, "
            "and decided to introduce circuit breakers. As a result, error rate dropped by 95% and latency improved 3x."
        ),
    )
    res = interview_eval_service.evaluate_interview_answer(req)
    assert res.overall_score >= 60
    assert not any("Big-O" in imp for imp in res.actionable_improvements)

    res_async = await interview_eval_service.evaluate_interview_answer_async(req)
    assert res_async.overall_score >= 0
