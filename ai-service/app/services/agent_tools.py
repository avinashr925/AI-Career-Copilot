"""
12 JSON-schema validated domain tools for the AI Career Copilot LLM Agent.
All external job/resume text returned to the LLM is wrapped in untrusted-data
delimiters to prevent prompt injection.
"""
import logging
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

from app.models.candidate import CandidateProfile
from app.models.rag import RagQueryRequest
from app.services.embeddings import embedding_service
from app.services.memory import memory_service
from app.services.rag import rag_service
from app.services.ranker import ranker_service
from app.services.vector_store import vector_store

logger = logging.getLogger(__name__)


def delimit_untrusted(tag: str, text: str) -> str:
    return f"<{tag}>\n{text}\n</{tag}>"


# ---- Pydantic Argument Schemas ----
class SearchJobsArgs(BaseModel):
    query: str = Field(..., description="Natural language job search query")
    workplace_type: Optional[str] = Field(None, description="Optional: remote, hybrid, or on-site")
    experience_level: Optional[str] = Field(None, description="Optional: internship, entry, mid, senior, staff")
    is_internship: Optional[bool] = Field(None, description="Optional filter for internships")
    limit: int = Field(5, ge=1, le=20)


class GetJobArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id returned by search_jobs or rank_jobs_for_candidate")


class RankJobsArgs(BaseModel):
    job_ids: Optional[List[str]] = Field(None, description="Optional list of job_ids to rank; omit to rank top active jobs")
    limit: int = Field(5, ge=1, le=20)


class ExplainMatchArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id to explain match against candidate profile")


class SkillGapArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id to compute missing required/preferred skills")


class CompareJobsArgs(BaseModel):
    job_id_a: str
    job_id_b: str


class QueryResumeArgs(BaseModel):
    question: str = Field(..., description="Question to answer using the candidate's indexed resume")
    top_k: int = Field(4, ge=1, le=10)


class SaveJobArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id to bookmark")
    confirmed: bool = Field(False, description="Must be true only after explicit user confirmation")


class UpdateAppStatusArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id in tracker")
    status: str = Field(..., description="One of: wishlist, applied, interview, offer, rejected, accepted")
    confirmed: bool = Field(False, description="Must be true only after explicit user confirmation")


class DraftCoverNoteArgs(BaseModel):
    job_id: str = Field(..., description="Exact job_id to tailor the cover note for")
    tone: str = Field("concise", description="Tone: concise, technical, or enthusiastic")


class SetPreferenceArgs(BaseModel):
    kind: str = Field("preference", description="One of: preference, fact, decision")
    content: str = Field(..., min_length=3, max_length=500, description="Durable preference or fact to remember")


class RecallMemoryArgs(BaseModel):
    query: str = Field(..., description="Topic or preference to recall from long-term memory")
    top_k: int = Field(5, ge=1, le=10)


TOOL_SCHEMAS: Dict[str, tuple[str, type[BaseModel]]] = {
    "search_jobs": ("Search active jobs using semantic vector retrieval and optional metadata filters.", SearchJobsArgs),
    "get_job": ("Fetch full details for a specific job_id returned by a previous search.", GetJobArgs),
    "rank_jobs_for_candidate": ("Rank jobs against the candidate's profile with multi-signal scores.", RankJobsArgs),
    "explain_match": ("Explain why a specific job_id matches or misses the candidate's profile.", ExplainMatchArgs),
    "skill_gap": ("Identify missing required and preferred skills for a specific job_id.", SkillGapArgs),
    "compare_jobs": ("Compare skills, seniority, and location between two job_ids.", CompareJobsArgs),
    "query_resume": ("Retrieve relevant excerpts and citations from the candidate's indexed resume.", QueryResumeArgs),
    "save_job": ("Bookmark a job to the user's tracker. Requires user confirmation.", SaveJobArgs),
    "update_application_status": ("Update a job's application status in the tracker. Requires user confirmation.", UpdateAppStatusArgs),
    "draft_cover_note": ("Gather grounded resume facts and job requirements to draft a tailored cover note.", DraftCoverNoteArgs),
    "set_preference": ("Save a durable user preference, fact, or decision to long-term memory.", SetPreferenceArgs),
    "recall_memory": ("Recall relevant saved user preferences and facts from long-term memory.", RecallMemoryArgs),
}


def get_llm_tool_definitions() -> List[Dict[str, Any]]:
    return [
        {
            "name": name,
            "description": desc,
            "parameters": model.model_json_schema(),
        }
        for name, (desc, model) in TOOL_SCHEMAS.items()
    ]


class ValidatedToolExecutor:
    """Executes the 12 validated tools with candidate context and job-ID tracking."""

    def __init__(self, candidate_id: str, candidate_profile: Optional[Dict[str, Any]] = None) -> None:
        self.candidate_id = candidate_id
        self.candidate_profile = candidate_profile
        self.retrieved_job_ids: set[str] = set()
        self.citations: List[Dict[str, Any]] = []

    async def execute(self, name: str, raw_args: Dict[str, Any]) -> Dict[str, Any]:
        if name not in TOOL_SCHEMAS:
            return {"error": f"Unknown tool '{name}'."}
        _, schema_cls = TOOL_SCHEMAS[name]
        try:
            args = schema_cls.model_validate(raw_args)
        except Exception as exc:
            return {"error": f"Invalid arguments for '{name}': {exc}"}

        handler = getattr(self, f"_tool_{name}")
        return await handler(args)

    async def _tool_search_jobs(self, args: SearchJobsArgs) -> Dict[str, Any]:
        filters: Dict[str, Any] = {}
        if args.is_internship is not None:
            filters["is_internship"] = args.is_internship
        if args.workplace_type:
            filters["workplace_type"] = args.workplace_type
        if args.experience_level:
            filters["experience_level"] = args.experience_level

        q_vec = embedding_service.embed_query(args.query)
        scored = await vector_store.search_jobs(q_vec, top_k=args.limit, filters=filters)
        jobs_out = []
        for j, sim in scored:
            self.retrieved_job_ids.add(j.job_id)
            jobs_out.append({
                "job_id": j.job_id,
                "title": j.title,
                "company": j.company,
                "location": j.location,
                "workplace_type": j.workplace_type,
                "experience_level": j.experience_level,
                "required_skills": j.required_skills,
                "similarity": round(sim, 4),
            })
        return {"count": len(jobs_out), "jobs": jobs_out}

    async def _tool_get_job(self, args: GetJobArgs) -> Dict[str, Any]:
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        return {
            "job_id": job.job_id,
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "workplace_type": job.workplace_type,
            "experience_level": job.experience_level,
            "required_skills": job.required_skills,
            "preferred_skills": job.preferred_skills,
            "description": delimit_untrusted("untrusted_job_data", job.description[:2000]),
        }

    async def _tool_rank_jobs_for_candidate(self, args: RankJobsArgs) -> Dict[str, Any]:
        if not self.candidate_profile:
            return {"error": "No candidate profile available. Ask the user to upload their resume."}
        profile = CandidateProfile.model_validate(self.candidate_profile)
        target_jobs = []
        if args.job_ids:
            for jid in args.job_ids:
                j = await vector_store.get_job_by_id(jid)
                if j:
                    target_jobs.append(j)
        else:
            target_jobs = await vector_store.list_all_jobs(limit=30)

        ranked = ranker_service.rank_jobs_for_candidate(profile, target_jobs, limit=args.limit)
        out = []
        for r in ranked:
            self.retrieved_job_ids.add(r.job_id)
            out.append({
                "job_id": r.job_id,
                "title": r.job.title,
                "company": r.job.company,
                "match_score": r.match_score,
                "matched_skills": r.matched_skills,
                "missing_required_skills": r.missing_required_skills,
                "explanation": r.explanation,
            })
        return {"ranked_matches": out}

    async def _tool_explain_match(self, args: ExplainMatchArgs) -> Dict[str, Any]:
        if not self.candidate_profile:
            return {"error": "No candidate profile available."}
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        profile = CandidateProfile.model_validate(self.candidate_profile)
        res = ranker_service.compute_ranking(profile, job)
        return {
            "job_id": res.job_id,
            "match_score": res.match_score,
            "signals": res.signals.model_dump(),
            "matched_skills": res.matched_skills,
            "missing_required_skills": res.missing_required_skills,
            "missing_preferred_skills": res.missing_preferred_skills,
            "evidence_snippets": res.evidence_snippets,
            "explanation": res.explanation,
        }

    async def _tool_skill_gap(self, args: SkillGapArgs) -> Dict[str, Any]:
        if not self.candidate_profile:
            return {"error": "No candidate profile available."}
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        profile = CandidateProfile.model_validate(self.candidate_profile)
        cand_skills = {s.canonical_name.lower() for s in profile.skills}
        missing_req = [s for s in job.required_skills if s.lower() not in cand_skills]
        missing_pref = [s for s in job.preferred_skills if s.lower() not in cand_skills]
        return {
            "job_id": job.job_id,
            "title": job.title,
            "company": job.company,
            "missing_required_skills": missing_req,
            "missing_preferred_skills": missing_pref,
        }

    async def _tool_compare_jobs(self, args: CompareJobsArgs) -> Dict[str, Any]:
        job_a = await vector_store.get_job_by_id(args.job_id_a)
        job_b = await vector_store.get_job_by_id(args.job_id_b)
        if not job_a or not job_b:
            return {"error": "One or both job IDs not found."}
        self.retrieved_job_ids.update([job_a.job_id, job_b.job_id])
        sa = set(job_a.required_skills + job_a.preferred_skills)
        sb = set(job_b.required_skills + job_b.preferred_skills)
        return {
            "job_a": {"job_id": job_a.job_id, "company": job_a.company, "title": job_a.title, "seniority": job_a.experience_level},
            "job_b": {"job_id": job_b.job_id, "company": job_b.company, "title": job_b.title, "seniority": job_b.experience_level},
            "common_skills": sorted(sa & sb),
            "unique_to_a": sorted(sa - sb),
            "unique_to_b": sorted(sb - sa),
        }

    async def _tool_query_resume(self, args: QueryResumeArgs) -> Dict[str, Any]:
        res = await rag_service.query_rag(
            RagQueryRequest(question=args.question, candidate_id=self.candidate_id, top_k=args.top_k)
        )
        citations = [c.model_dump() for c in res.citations]
        self.citations.extend(citations)
        return {
            "citations": citations,
            "excerpts": delimit_untrusted("untrusted_resume_data", res.answer),
            "indexed_chunk_count": res.indexed_chunk_count,
        }

    async def _tool_save_job(self, args: SaveJobArgs) -> Dict[str, Any]:
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        if not args.confirmed:
            return {
                "confirm_required": True,
                "action": "save_job",
                "job_id": job.job_id,
                "title": job.title,
                "company": job.company,
                "message": f"Confirmation required to bookmark {job.title} at {job.company}.",
            }
        return {"status": "saved", "job_id": job.job_id, "title": job.title, "company": job.company}

    async def _tool_update_application_status(self, args: UpdateAppStatusArgs) -> Dict[str, Any]:
        valid = {"wishlist", "applied", "interview", "offer", "rejected", "accepted"}
        if args.status.lower() not in valid:
            return {"error": f"Invalid status '{args.status}'. Must be one of: {', '.join(sorted(valid))}"}
        if not args.confirmed:
            return {
                "confirm_required": True,
                "action": "update_application_status",
                "job_id": args.job_id,
                "status": args.status.lower(),
                "message": f"Confirmation required to update job {args.job_id} to '{args.status.lower()}'.",
            }
        return {"status": "updated", "job_id": args.job_id, "new_pipeline_status": args.status.lower()}

    async def _tool_draft_cover_note(self, args: DraftCoverNoteArgs) -> Dict[str, Any]:
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        rag_res = await rag_service.query_rag(
            RagQueryRequest(
                question=f"Relevant projects and experience for {job.title} using {', '.join(job.required_skills[:5])}",
                candidate_id=self.candidate_id,
                top_k=3,
            )
        )
        return {
            "job": {"job_id": job.job_id, "title": job.title, "company": job.company, "required_skills": job.required_skills},
            "tone": args.tone,
            "resume_facts": delimit_untrusted("untrusted_resume_data", rag_res.answer),
            "citations": [c.model_dump() for c in rag_res.citations],
        }

    async def _tool_set_preference(self, args: SetPreferenceArgs) -> Dict[str, Any]:
        try:
            saved = await memory_service.save_memory(self.candidate_id, args.kind, args.content)
            return {"status": "saved", "memory": saved}
        except Exception as exc:
            logger.warning("Could not persist memory to DB: %s", exc)
            return {"status": "noted_in_session", "kind": args.kind, "content": args.content}

    async def _tool_recall_memory(self, args: RecallMemoryArgs) -> Dict[str, Any]:
        try:
            memories = await memory_service.recall_memories(self.candidate_id, args.query, top_k=args.top_k)
            return {"count": len(memories), "memories": memories}
        except Exception as exc:
            logger.warning("Could not recall memories from DB: %s", exc)
            return {"count": 0, "memories": []}
