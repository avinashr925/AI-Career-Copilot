import pytest
from app.services.ranker import ranker_service
from app.models.candidate import CandidateProfile, CandidateContact, CandidateSkill
from app.models.job import JobModel

def test_hybrid_ranking_signals():
    candidate = CandidateProfile(
        contact=CandidateContact(name="Test Candidate", email="test@candidate.com"),
        summary="Backend engineer specializing in Python, FastAPI, and PostgreSQL.",
        skills=[
            CandidateSkill(raw_name="Python", canonical_name="Python", category="Languages"),
            CandidateSkill(raw_name="FastAPI", canonical_name="FastAPI", category="Frameworks"),
            CandidateSkill(raw_name="PostgreSQL", canonical_name="PostgreSQL", category="Databases")
        ],
        preferred_roles=["Backend Engineer"],
        preferred_locations=["Remote"],
        experience_level="mid",
        years_of_experience=3.0
    )

    matching_job = JobModel(
        job_id="job_match_1",
        company="Tech Inc",
        title="Backend Software Engineer",
        description="Building RESTful services in Python and FastAPI with Postgres.",
        required_skills=["Python", "FastAPI"],
        preferred_skills=["PostgreSQL", "Docker"],
        location="Remote",
        workplace_type="remote",
        experience_level="mid"
    )

    unmatched_job = JobModel(
        job_id="job_unmatched_1",
        company="Mobile Studio",
        title="iOS Swift Developer",
        description="Native mobile application development in Swift and UIKit.",
        required_skills=["Swift", "iOS", "UIKit"],
        preferred_skills=["CoreData"],
        location="New York, NY",
        workplace_type="on-site",
        experience_level="senior"
    )

    res_match = ranker_service.compute_ranking(candidate, matching_job)
    res_unmatched = ranker_service.compute_ranking(candidate, unmatched_job)

    assert res_match.match_score > res_unmatched.match_score
    assert "Python" in res_match.matched_skills
    assert "FastAPI" in res_match.matched_skills
    assert 0.0 <= res_match.match_score <= 100.0
    assert res_match.signals.required_skill_coverage == 1.0
