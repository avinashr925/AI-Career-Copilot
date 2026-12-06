from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone

class SalaryInfo(BaseModel):
    min_amount: Optional[float] = None
    max_amount: Optional[float] = None
    currency: str = "USD"
    period: str = "yearly"  # yearly, monthly, hourly

class JobModel(BaseModel):
    job_id: str = Field(..., description="Unique job identifier")
    source: str = Field("open_feed", description="Source feed or provider e.g. Arbeitnow, RemoteOK, Adzuna, Direct")
    company: str = Field(..., description="Hiring company name")
    title: str = Field(..., description="Job role title")
    description: str = Field(..., description="Full job description text")
    required_skills: List[str] = Field(default_factory=list, description="Must-have required technical skills")
    preferred_skills: List[str] = Field(default_factory=list, description="Nice-to-have or preferred skills")
    responsibilities: List[str] = Field(default_factory=list, description="Key duties and deliverables")
    qualifications: List[str] = Field(default_factory=list, description="Candidate qualifications and education requirements")
    experience_level: str = Field("entry", description="internship | entry | mid | senior | staff")
    employment_type: str = Field("full-time", description="full-time | part-time | contract | internship")
    is_internship: bool = Field(False, description="Whether role is explicitly an internship / co-op")
    location: str = Field("Remote", description="Job location or City/State/Country")
    workplace_type: str = Field("remote", description="remote | hybrid | on-site")
    salary: Optional[SalaryInfo] = None
    application_url: str = Field("", description="URL to apply directly on company website")
    posted_date: Optional[str] = None
    expiration_date: Optional[str] = None
    status: str = Field("active", description="active | stale | closed | unknown")
    first_seen_at: Optional[datetime] = None
    last_seen_at: Optional[datetime] = None
    last_verified_at: Optional[datetime] = None
    content_hash: Optional[str] = None
    last_updated: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    source_metadata: Dict[str, Any] = Field(default_factory=dict)

class RankingSignalBreakdown(BaseModel):
    semantic_similarity: float = Field(..., ge=0.0, le=1.0, description="Dense cosine similarity (0.0 to 1.0)")
    required_skill_coverage: float = Field(..., ge=0.0, le=1.0, description="Fraction of required skills covered")
    preferred_skill_coverage: float = Field(..., ge=0.0, le=1.0, description="Fraction of preferred skills covered")
    experience_compatibility: float = Field(..., ge=0.0, le=1.0, description="Seniority / years compatibility score")
    role_relevance: float = Field(..., ge=0.0, le=1.0, description="Title and domain alignment score")
    location_compatibility: float = Field(..., ge=0.0, le=1.0, description="Location / remote compatibility score")
    freshness_boost: float = Field(0.0, ge=0.0, le=0.1, description="Recency boost factor")

class JobMatchResult(BaseModel):
    job_id: str
    match_score: float = Field(..., ge=0.0, le=100.0, description="Overall explainable weighted score 0 - 100")
    signals: RankingSignalBreakdown
    matched_skills: List[str]
    missing_required_skills: List[str]
    missing_preferred_skills: List[str]
    explanation: str
    evidence_snippets: List[str] = Field(default_factory=list)
    suggested_improvements: List[str] = Field(default_factory=list)
    job: JobModel

class JobSearchQuery(BaseModel):
    query: Optional[str] = Field(None, description="Natural language search query")
    candidate_id: Optional[str] = None
    candidate_profile: Optional[Dict[str, Any]] = None
    skills: List[str] = Field(default_factory=list)
    location: Optional[str] = None
    workplace_type: Optional[str] = None  # remote, hybrid, on-site
    is_internship: Optional[bool] = None
    experience_level: Optional[str] = None
    min_salary: Optional[float] = None
    limit: int = Field(20, ge=1, le=100)
    offset: int = Field(0, ge=0)
