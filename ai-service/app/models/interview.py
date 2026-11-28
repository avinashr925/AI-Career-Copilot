from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class RubricConcept(BaseModel):
    concept: str
    weight: float = 1.0
    required: bool = True
    explanation: str

class QuestionRubric(BaseModel):
    key_concepts: List[RubricConcept]
    optimal_approach: str
    time_complexity: Optional[str] = None
    space_complexity: Optional[str] = None
    common_pitfalls: List[str] = Field(default_factory=list)

class InterviewQuestion(BaseModel):
    question_id: str
    category: str  # backend, system_design_hld, system_design_lld, dsa, behavioral, ml
    difficulty: str  # easy, medium, hard
    title: str
    question_text: str
    rubric: QuestionRubric

class AnswerEvaluationRequest(BaseModel):
    question_id: str
    category: str
    question_text: str
    user_answer: str

class AnswerEvaluationResponse(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    technical_correctness: int = Field(..., ge=0, le=100)
    conceptual_depth: int = Field(..., ge=0, le=100)
    tradeoff_analysis: int = Field(..., ge=0, le=100)
    complexity_and_efficiency: int = Field(..., ge=0, le=100)
    communication_clarity: int = Field(..., ge=0, le=100)
    
    correct_concepts: List[str]
    missing_concepts: List[str]
    incorrect_or_dubious_claims: List[str]
    
    detailed_critique: str
    suggested_structure: str
    actionable_improvements: List[str]
    is_verified_by_rubric: bool = True
