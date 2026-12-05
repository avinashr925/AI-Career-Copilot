from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone

class CandidateContact(BaseModel):
    name: str = Field(..., description="Full candidate name")
    email: Optional[str] = Field(None, description="Candidate contact email")
    phone: Optional[str] = Field(None, description="Candidate contact phone number")
    location: Optional[str] = Field(None, description="City, State / Country or Remote")
    linkedin: Optional[str] = Field(None, description="LinkedIn profile URL")
    github: Optional[str] = Field(None, description="GitHub profile URL")
    portfolio: Optional[str] = Field(None, description="Personal website or portfolio URL")

class CandidateSkill(BaseModel):
    raw_name: str = Field(..., description="Skill string as stated in resume")
    canonical_name: str = Field(..., description="Normalized canonical skill name")
    category: str = Field("General", description="Skill category e.g. Languages, Frameworks, Cloud, Databases")
    confidence: float = Field(1.0, ge=0.0, le=1.0, description="Extraction confidence score")
    evidence: Optional[str] = Field(None, description="Context snippet where skill was demonstrated")

class CandidateExperience(BaseModel):
    title: str = Field(..., description="Job title / role")
    company: str = Field(..., description="Company or organization name")
    location: Optional[str] = Field(None, description="Job location")
    start_date: Optional[str] = Field(None, description="Start date (e.g. 2022-01 or Jan 2022)")
    end_date: Optional[str] = Field(None, description="End date or 'Present'")
    is_current: bool = Field(False, description="Whether this is the current job")
    responsibilities: List[str] = Field(default_factory=list, description="Key duties and achievements")
    technologies_used: List[str] = Field(default_factory=list, description="Technologies referenced in this role")
    quantified_impact: List[str] = Field(default_factory=list, description="Bullet points demonstrating quantified metrics")

class CandidateEducation(BaseModel):
    degree: str = Field(..., description="Degree type and title e.g. B.S. in Computer Science")
    institution: str = Field(..., description="University, College, or School")
    graduation_year: Optional[str] = Field(None, description="Graduation year or expected graduation")
    gpa: Optional[str] = Field(None, description="GPA if explicitly provided (never invented)")
    honors: Optional[str] = Field(None, description="Academic honors or distinctions")

class CandidateProject(BaseModel):
    name: str = Field(..., description="Project title")
    description: str = Field(..., description="Description of project functionality and architecture")
    technologies: List[str] = Field(default_factory=list, description="Technologies and libraries used")
    url: Optional[str] = Field(None, description="Project demo or repository URL")
    highlights: List[str] = Field(default_factory=list, description="Key achievements or metrics")

class CandidateProfile(BaseModel):
    candidate_id: Optional[str] = Field(None, description="Unique candidate ID or user ID")
    contact: CandidateContact
    summary: str = Field("", description="Professional career summary extracted or synthesized from resume")
    skills: List[CandidateSkill] = Field(default_factory=list, description="Extracted & normalized technical skills")
    experience: List[CandidateExperience] = Field(default_factory=list, description="Work and internship history")
    education: List[CandidateEducation] = Field(default_factory=list, description="Academic history")
    projects: List[CandidateProject] = Field(default_factory=list, description="Technical projects")
    certifications: List[str] = Field(default_factory=list, description="Formal professional certifications")
    preferred_roles: List[str] = Field(default_factory=list, description="Target career roles e.g. Backend Engineer")
    preferred_locations: List[str] = Field(default_factory=list, description="Target job locations")
    experience_level: str = Field("entry", description="internship | entry | mid | senior | staff")
    years_of_experience: float = Field(0.0, ge=0.0, description="Calculated years of experience from dated roles")
    parsed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CandidateExtractionResult(BaseModel):
    profile: CandidateProfile
    is_scanned: bool = Field(False, description="Flag indicating if document is an image-based/scanned PDF")
    ocr_required: bool = Field(False, description="Flag indicating OCR is required for text extraction")
    warnings: List[str] = Field(default_factory=list, description="Parsing notices, missing sections, or unverified claims")
    raw_text_length: int = Field(0, description="Character count of extracted raw text")
    raw_text: str = Field("", description="Extracted raw text from document")
