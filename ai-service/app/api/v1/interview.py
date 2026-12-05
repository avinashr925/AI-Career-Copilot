from fastapi import APIRouter, HTTPException, status
from app.models.interview import AnswerEvaluationRequest, AnswerEvaluationResponse
from app.services.interview_eval import interview_eval_service

router = APIRouter(prefix="/interview", tags=["Interview"])

@router.post("/evaluate", response_model=AnswerEvaluationResponse)
async def evaluate_interview_answer(request: AnswerEvaluationRequest):
    """
    Evaluates mock interview technical answer using question-specific rubrics.
    Measures technical accuracy, depth, trade-offs, and Big-O efficiency.
    """
    if not request.user_answer.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Answer text cannot be empty.")

    return await interview_eval_service.evaluate_interview_answer_async(request)
