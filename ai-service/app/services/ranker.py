from typing import List, Dict, Any, Tuple, Optional
from app.models.job import JobModel, JobMatchResult, RankingSignalBreakdown
from app.models.candidate import CandidateProfile
from app.services.embeddings import embedding_service
from app.services.taxonomy import taxonomy_service

class HybridJobRankerService:
    # Tuned, transparent production weights summing to 1.0
    WEIGHTS = {
        "semantic_similarity": 0.35,
        "required_skill_coverage": 0.30,
        "preferred_skill_coverage": 0.10,
        "experience_compatibility": 0.10,
        "role_relevance": 0.10,
        "location_compatibility": 0.05
    }

    def compute_ranking(
        self,
        candidate: CandidateProfile,
        job: JobModel,
        candidate_vector: Optional[List[float]] = None,
        job_vector: Optional[List[float]] = None
    ) -> JobMatchResult:
        # 1. Semantic Similarity
        if candidate_vector is None:
            cand_text = f"{candidate.summary} {' '.join([s.canonical_name for s in candidate.skills])} {' '.join(candidate.preferred_roles)}"
            candidate_vector = embedding_service.embed_text(cand_text)

        if job_vector is None:
            job_text = f"{job.title} at {job.company}. {job.description[:300]} Required: {', '.join(job.required_skills)}"
            job_vector = embedding_service.embed_text(job_text)

        raw_cos_sim = embedding_service.cosine_similarity(candidate_vector, job_vector)
        # Rescale cosine similarity from [-1, 1] to [0, 1]
        semantic_sim = max(0.0, min(1.0, (raw_cos_sim + 1.0) / 2.0))

        # 2. Skill Coverage (Normalized Canonical Set Comparisons)
        cand_skill_names = {s.canonical_name.lower() for s in candidate.skills}
        req_skills_canon = list(dict.fromkeys([taxonomy_service.get_canonical_name(s) for s in job.required_skills]))
        pref_skills_canon = list(dict.fromkeys([taxonomy_service.get_canonical_name(s) for s in job.preferred_skills]))

        matched_req = []
        missing_req = []
        for req in req_skills_canon:
            if req.lower() in cand_skill_names:
                matched_req.append(req)
            else:
                missing_req.append(req)

        matched_pref = []
        missing_pref = []
        for pref in pref_skills_canon:
            if pref.lower() in cand_skill_names:
                matched_pref.append(pref)
            else:
                missing_pref.append(pref)

        matched_skills = list(dict.fromkeys(matched_req + matched_pref))
        req_coverage = min(1.0, len(matched_req) / max(1, len(req_skills_canon))) if req_skills_canon else 0.85
        pref_coverage = min(1.0, len(matched_pref) / max(1, len(pref_skills_canon))) if pref_skills_canon else 0.70

        # 3. Experience Compatibility
        exp_score = 0.5
        years = candidate.years_of_experience
        level = job.experience_level.lower()
        if candidate.experience_level is None and years == 0.0 and not candidate.experience:
            exp_score = 0.5
        elif job.is_internship:
            exp_score = 1.0 if years <= 2.0 else 0.85
        elif level == "entry":
            exp_score = 1.0 if years <= 3.0 else 0.80
        elif level == "mid":
            exp_score = 1.0 if 2.0 <= years <= 6.0 else 0.70 if years < 2.0 else 0.90
        elif level == "senior":
            exp_score = 1.0 if years >= 5.0 else max(0.4, years / 5.0)
        elif level == "staff":
            exp_score = 1.0 if years >= 8.0 else max(0.3, years / 8.0)

        # 4. Role Title Relevance
        role_score = 0.6
        cand_roles_lower = [r.lower() for r in candidate.preferred_roles]
        job_title_lower = job.title.lower()
        if any(cr in job_title_lower or job_title_lower in cr for cr in cand_roles_lower):
            role_score = 1.0
        elif any(token in job_title_lower for token in ["software", "engineer", "developer", "backend", "full stack"]):
            role_score = 0.8

        # 5. Location Compatibility
        loc_score = 0.7
        cand_locs = [l.lower() for l in candidate.preferred_locations]
        if job.workplace_type == "remote":
            loc_score = 1.0
        elif any(cl in job.location.lower() for cl in cand_locs):
            loc_score = 1.0

        # Weighted Score Computation (Pure, Unclamped Mathematics)
        raw_weighted_score = (
            self.WEIGHTS["semantic_similarity"] * semantic_sim +
            self.WEIGHTS["required_skill_coverage"] * req_coverage +
            self.WEIGHTS["preferred_skill_coverage"] * pref_coverage +
            self.WEIGHTS["experience_compatibility"] * exp_score +
            self.WEIGHTS["role_relevance"] * role_score +
            self.WEIGHTS["location_compatibility"] * loc_score
        )
        final_match_score = round(max(0.0, min(100.0, raw_weighted_score * 100)), 1)

        # Evidence gathering from candidate experiences
        evidence_snippets = []
        for exp in candidate.experience:
            overlap = [t for t in exp.technologies_used if t in matched_skills]
            if overlap:
                evidence_snippets.append(
                    f"Demonstrated {', '.join(overlap)} at {exp.company} as {exp.title}."
                )

        # Actionable improvements
        improvements = []
        if missing_req:
            improvements.append(
                f"Prioritize building or highlighting core required skills: {', '.join(missing_req[:3])}."
            )
        if exp_score < 0.7:
            improvements.append(
                f"Highlight senior-level responsibilities or quantifiable metric throughput for {job.experience_level} role expectations."
            )

        # Detailed Transparent Explanation
        explanation = (
            f"Candidate matches {len(matched_req)}/{len(req_skills_canon)} required skills with a {round(semantic_sim * 100, 1)}% "
            f"dense semantic relevance score. Experience level ({candidate.experience_level or 'unspecified'}) is {round(exp_score * 100)}% compatible "
            f"with the target {job.experience_level} role at {job.company}."
        )

        signals = RankingSignalBreakdown(
            semantic_similarity=round(semantic_sim, 4),
            required_skill_coverage=round(req_coverage, 4),
            preferred_skill_coverage=round(pref_coverage, 4),
            experience_compatibility=round(exp_score, 4),
            role_relevance=round(role_score, 4),
            location_compatibility=round(loc_score, 4),
            freshness_boost=0.0
        )

        return JobMatchResult(
            job_id=job.job_id,
            match_score=final_match_score,
            signals=signals,
            matched_skills=matched_skills,
            missing_required_skills=missing_req,
            missing_preferred_skills=missing_pref,
            explanation=explanation,
            evidence_snippets=evidence_snippets[:3],
            suggested_improvements=improvements,
            job=job
        )

    def rank_jobs_for_candidate(
        self,
        candidate: CandidateProfile,
        jobs: List[JobModel],
        limit: int = 20
    ) -> List[JobMatchResult]:
        if not jobs:
            return []
        cand_text = f"{candidate.summary} {' '.join([s.canonical_name for s in candidate.skills])} {' '.join(candidate.preferred_roles)}"
        cand_vec = embedding_service.embed_text(cand_text)
        job_texts = [
            f"{job.title} at {job.company}. {job.description[:300]} Required: {', '.join(job.required_skills)}"
            for job in jobs
        ]
        job_vecs = embedding_service.embed_batch(job_texts)

        results = [
            self.compute_ranking(candidate, job, candidate_vector=cand_vec, job_vector=j_vec)
            for job, j_vec in zip(jobs, job_vecs)
        ]
        results.sort(key=lambda r: r.match_score, reverse=True)
        return results[:limit]

ranker_service = HybridJobRankerService()
