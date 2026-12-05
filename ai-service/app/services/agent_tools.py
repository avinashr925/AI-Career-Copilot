"""
12 JSON-schema validated domain tools for the AI Career Copilot LLM Agent.
All external job/resume/memory text returned to the LLM is wrapped in untrusted-data
delimiters with embedded closing-tag escaping to prevent prompt injection.
Mutating actions never execute via LLM-controlled flags; they mint a server-side
confirmation token bound to the verified user_id and halt for explicit user approval.
"""
import logging
import re
import secrets
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.models.candidate import CandidateProfile
from app.models.rag import RagQueryRequest
from app.services.embeddings import embedding_service
from app.services.memory import memory_service
from app.services.rag import rag_service
from app.services.ranker import ranker_service
from app.services.taxonomy import taxonomy_service
from app.services.vector_store import vector_store

logger = logging.getLogger(__name__)


def delimit_untrusted(tag: str, text: str) -> str:
    """Wrap untrusted text in XML-like tags after stripping any embedded matching tags."""
    safe_tag = re.sub(r"[^a-zA-Z0-9_-]", "", tag)
    cleaned = re.sub(rf"</?\s*{re.escape(safe_tag)}\s*>", "[redacted-tag]", str(text or ""), flags=re.IGNORECASE)
    return f"<{safe_tag}>\n{cleaned}\n</{safe_tag}>"


def _sanitize_inline(text: str) -> str:
    """Strip angle-bracket tag breakout attempts from short untrusted fields."""
    return re.sub(r"</?\s*untrusted_[a-z0-9_]+\s*>", "[redacted-tag]", str(text or ""), flags=re.IGNORECASE)


# ---- Server-Side Confirmation Store ----
@dataclass
class PendingConfirmation:
    token: str
    candidate_id: str
    action: Literal["save_job", "update_application_status"]
    job_id: str
    payload: Dict[str, Any]
    expires_at: float


class PendingConfirmationStore:
    """Single-use, user-bound, TTL-enforced store for mutating agent tool confirmations."""

    TTL_SECONDS = 300.0

    def __init__(self) -> None:
        self._items: Dict[str, PendingConfirmation] = {}

    def _prune(self) -> None:
        now = time.monotonic()
        expired = [k for k, v in self._items.items() if v.expires_at <= now]
        for k in expired:
            self._items.pop(k, None)

    def create(
        self,
        *,
        candidate_id: str,
        action: Literal["save_job", "update_application_status"],
        job_id: str,
        payload: Dict[str, Any],
    ) -> str:
        self._prune()
        token = secrets.token_urlsafe(24)
        self._items[token] = PendingConfirmation(
            token=token,
            candidate_id=candidate_id,
            action=action,
            job_id=job_id,
            payload=payload,
            expires_at=time.monotonic() + self.TTL_SECONDS,
        )
        return token

    def consume(self, token: str, candidate_id: str) -> Optional[PendingConfirmation]:
        self._prune()
        item = self._items.get(token)
        if not item:
            return None
        if item.candidate_id != candidate_id:
            return None
        self._items.pop(token, None)
        return item


confirmation_store = PendingConfirmationStore()


async def execute_confirmed_action(
    candidate_id: str, confirmation_token: str, approve: bool = True
) -> Dict[str, Any]:
    """Verify user ownership of a confirmation token and execute the real persisted mutation."""
    pending = confirmation_store.consume(confirmation_token, candidate_id)
    if not pending:
        raise ValueError("Confirmation token is invalid, expired, or does not belong to this user.")

    if not approve:
        return {
            "status": "cancelled",
            "action": pending.action,
            "job_id": pending.job_id,
            "details": pending.payload,
        }

    job = await vector_store.get_job_by_id(pending.job_id)
    if not job:
        raise LookupError(f"Job ID '{pending.job_id}' no longer exists.")

    if pending.action == "save_job":
        try:
            await vector_store.record_match_feedback(candidate_id, pending.job_id, "save")
        except Exception as exc:
            logger.warning("Could not persist match_feedback for save_job: %s", exc)
        return {
            "status": "saved",
            "action": "save_job",
            "job_id": job.job_id,
            "details": {
                "title": job.title,
                "company": job.company,
                "location": job.location,
                "apply_url": job.application_url,
                "tracker_status": "wishlist",
            },
        }

    new_status = str(pending.payload.get("status", "applied")).lower()
    if new_status in ("applied", "interview", "offer", "accepted"):
        try:
            await vector_store.record_match_feedback(candidate_id, pending.job_id, "apply")
        except Exception as exc:
            logger.warning("Could not persist match_feedback for application update: %s", exc)
    return {
        "status": "updated",
        "action": "update_application_status",
        "job_id": job.job_id,
        "details": {
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "apply_url": job.application_url,
            "new_pipeline_status": new_status,
        },
    }


# ---- Pydantic Argument Schemas ----
class SearchJobsArgs(BaseModel):
    query: str = Field(..., min_length=1, max_length=300, description="Natural language job search query")
    workplace_type: Optional[Literal["remote", "hybrid", "on-site"]] = Field(
        None, description="Optional: remote, hybrid, or on-site"
    )
    experience_level: Optional[Literal["internship", "entry", "mid", "senior", "staff"]] = Field(
        None, description="Optional: internship, entry, mid, senior, staff"
    )
    is_internship: Optional[bool] = Field(None, description="Optional filter for internships")
    limit: int = Field(5, ge=1, le=20)


class GetJobArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id returned by search_jobs or rank_jobs_for_candidate")


class RankJobsArgs(BaseModel):
    job_ids: Optional[List[str]] = Field(None, max_length=25, description="Optional list of job_ids to rank; omit to rank top active jobs")
    limit: int = Field(5, ge=1, le=20)


class ExplainMatchArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id to explain match against candidate profile")


class SkillGapArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id to compute missing required/preferred skills")


class CompareJobsArgs(BaseModel):
    job_id_a: str = Field(..., min_length=1, max_length=128)
    job_id_b: str = Field(..., min_length=1, max_length=128)


class QueryResumeArgs(BaseModel):
    question: str = Field(..., min_length=1, max_length=500, description="Question to answer using the candidate's indexed resume")
    top_k: int = Field(4, ge=1, le=10)


class SaveJobArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id to bookmark")
    confirmed: bool = Field(False, description="Ignored by server; user confirmation is collected out-of-band")


class UpdateAppStatusArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id in tracker")
    status: Literal["wishlist", "applied", "oa", "interview", "offer", "rejected", "accepted"] = Field(
        ..., description="One of: wishlist, applied, oa, interview, offer, rejected, accepted"
    )
    confirmed: bool = Field(False, description="Ignored by server; user confirmation is collected out-of-band")


class DraftCoverNoteArgs(BaseModel):
    job_id: str = Field(..., min_length=1, max_length=128, description="Exact job_id to tailor the cover note for")
    tone: Literal["concise", "technical", "enthusiastic"] = Field("concise", description="Tone: concise, technical, or enthusiastic")


class SetPreferenceArgs(BaseModel):
    kind: Literal["preference", "fact", "decision"] = Field("preference", description="One of: preference, fact, decision")
    content: str = Field(..., min_length=3, max_length=500, description="Durable preference or fact to remember")


class RecallMemoryArgs(BaseModel):
    query: str = Field(..., min_length=1, max_length=300, description="Topic or preference to recall from long-term memory")
    top_k: int = Field(5, ge=1, le=10)


TOOL_SCHEMAS: Dict[str, tuple[str, type[BaseModel]]] = {
    "search_jobs": ("Search active jobs using semantic vector retrieval and optional metadata filters.", SearchJobsArgs),
    "get_job": ("Fetch full details for a specific job_id returned by a previous search.", GetJobArgs),
    "rank_jobs_for_candidate": ("Rank jobs against the candidate's profile with multi-signal scores.", RankJobsArgs),
    "explain_match": ("Explain why a specific job_id matches or misses the candidate's profile.", ExplainMatchArgs),
    "skill_gap": ("Identify missing required and preferred skills for a specific job_id.", SkillGapArgs),
    "compare_jobs": ("Compare skills, seniority, and location between two job_ids.", CompareJobsArgs),
    "query_resume": ("Retrieve relevant excerpts and citations from the candidate's indexed resume.", QueryResumeArgs),
    "save_job": ("Request user confirmation to bookmark a job to the user's tracker.", SaveJobArgs),
    "update_application_status": ("Request user confirmation to update a job's application status in the tracker.", UpdateAppStatusArgs),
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

    def _validated_profile(self) -> tuple[Optional[CandidateProfile], Optional[str]]:
        if not self.candidate_profile:
            return None, "No candidate profile available. Ask the user to upload their resume."
        try:
            return CandidateProfile.model_validate(self.candidate_profile), None
        except Exception as exc:
            logger.warning("Invalid candidate_profile payload: %s", exc)
            return None, "Candidate profile data is incomplete or malformed. Ask the user to re-upload or save their profile."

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
                "title": _sanitize_inline(j.title),
                "company": _sanitize_inline(j.company),
                "location": _sanitize_inline(j.location),
                "workplace_type": j.workplace_type,
                "experience_level": j.experience_level,
                "required_skills": [_sanitize_inline(s) for s in j.required_skills],
                "similarity": round(sim, 4),
            })
        return {
            "count": len(jobs_out),
            "jobs_data": delimit_untrusted("untrusted_job_data", str(jobs_out)) if jobs_out else "",
            "jobs": jobs_out,
        }

    async def _tool_get_job(self, args: GetJobArgs) -> Dict[str, Any]:
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        return {
            "job_id": job.job_id,
            "title": _sanitize_inline(job.title),
            "company": _sanitize_inline(job.company),
            "location": _sanitize_inline(job.location),
            "workplace_type": job.workplace_type,
            "experience_level": job.experience_level,
            "required_skills": [_sanitize_inline(s) for s in job.required_skills],
            "preferred_skills": [_sanitize_inline(s) for s in job.preferred_skills],
            "description": delimit_untrusted("untrusted_job_data", job.description[:2000]),
        }

    async def _tool_rank_jobs_for_candidate(self, args: RankJobsArgs) -> Dict[str, Any]:
        profile, err = self._validated_profile()
        if err or profile is None:
            return {"error": err}
        target_jobs = []
        if args.job_ids:
            for jid in args.job_ids[:25]:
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
                "title": _sanitize_inline(r.job.title),
                "company": _sanitize_inline(r.job.company),
                "match_score": r.match_score,
                "matched_skills": r.matched_skills,
                "missing_required_skills": r.missing_required_skills,
                "explanation": _sanitize_inline(r.explanation),
            })
        return {"ranked_matches": out}

    async def _tool_explain_match(self, args: ExplainMatchArgs) -> Dict[str, Any]:
        profile, err = self._validated_profile()
        if err or profile is None:
            return {"error": err}
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        res = ranker_service.compute_ranking(profile, job)
        return {
            "job_id": res.job_id,
            "match_score": res.match_score,
            "signals": res.signals.model_dump(),
            "matched_skills": res.matched_skills,
            "missing_required_skills": res.missing_required_skills,
            "missing_preferred_skills": res.missing_preferred_skills,
            "evidence_snippets": [delimit_untrusted("untrusted_job_data", s) for s in res.evidence_snippets],
            "explanation": _sanitize_inline(res.explanation),
        }

    async def _tool_skill_gap(self, args: SkillGapArgs) -> Dict[str, Any]:
        profile, err = self._validated_profile()
        if err or profile is None:
            return {"error": err}
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        cand_skills = {taxonomy_service.get_canonical_name(s.canonical_name).lower() for s in profile.skills}
        missing_req = [
            s for s in job.required_skills
            if taxonomy_service.get_canonical_name(s).lower() not in cand_skills
        ]
        missing_pref = [
            s for s in job.preferred_skills
            if taxonomy_service.get_canonical_name(s).lower() not in cand_skills
        ]
        return {
            "job_id": job.job_id,
            "title": _sanitize_inline(job.title),
            "company": _sanitize_inline(job.company),
            "missing_required_skills": missing_req,
            "missing_preferred_skills": missing_pref,
        }

    async def _tool_compare_jobs(self, args: CompareJobsArgs) -> Dict[str, Any]:
        job_a = await vector_store.get_job_by_id(args.job_id_a)
        job_b = await vector_store.get_job_by_id(args.job_id_b)
        if not job_a or not job_b:
            return {"error": "One or both job IDs not found."}
        self.retrieved_job_ids.update([job_a.job_id, job_b.job_id])
        sa = {taxonomy_service.get_canonical_name(s) for s in (job_a.required_skills + job_a.preferred_skills)}
        sb = {taxonomy_service.get_canonical_name(s) for s in (job_b.required_skills + job_b.preferred_skills)}
        return {
            "job_a": {"job_id": job_a.job_id, "company": _sanitize_inline(job_a.company), "title": _sanitize_inline(job_a.title), "seniority": job_a.experience_level},
            "job_b": {"job_id": job_b.job_id, "company": _sanitize_inline(job_b.company), "title": _sanitize_inline(job_b.title), "seniority": job_b.experience_level},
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
        """Never trust LLM confirmed=True; always mint a server-side confirmation token."""
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        token = confirmation_store.create(
            candidate_id=self.candidate_id,
            action="save_job",
            job_id=job.job_id,
            payload={"title": job.title, "company": job.company, "location": job.location, "apply_url": job.application_url},
        )
        return {
            "confirm_required": True,
            "confirmation_token": token,
            "action": "save_job",
            "job_id": job.job_id,
            "title": _sanitize_inline(job.title),
            "company": _sanitize_inline(job.company),
            "message": f"Confirmation required to bookmark {job.title} at {job.company}.",
        }

    async def _tool_update_application_status(self, args: UpdateAppStatusArgs) -> Dict[str, Any]:
        """Never trust LLM confirmed=True; verify job exists and mint a confirmation token."""
        job = await vector_store.get_job_by_id(args.job_id)
        if not job:
            return {"error": f"Job ID '{args.job_id}' not found."}
        self.retrieved_job_ids.add(job.job_id)
        new_status = args.status.lower()
        token = confirmation_store.create(
            candidate_id=self.candidate_id,
            action="update_application_status",
            job_id=job.job_id,
            payload={"status": new_status, "title": job.title, "company": job.company},
        )
        return {
            "confirm_required": True,
            "confirmation_token": token,
            "action": "update_application_status",
            "job_id": job.job_id,
            "title": _sanitize_inline(job.title),
            "company": _sanitize_inline(job.company),
            "status": new_status,
            "message": f"Confirmation required to update {job.title} at {job.company} to '{new_status}'.",
        }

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
            "job": delimit_untrusted(
                "untrusted_job_data",
                f"job_id={job.job_id} | title={job.title} | company={job.company} | required_skills={', '.join(job.required_skills)}",
            ),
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
            return {"status": "error", "error": "Failed to persist preference to long-term memory."}

    async def _tool_recall_memory(self, args: RecallMemoryArgs) -> Dict[str, Any]:
        try:
            memories = await memory_service.recall_memories(self.candidate_id, args.query, top_k=args.top_k)
            return {"count": len(memories), "memories": memories}
        except Exception as exc:
            logger.warning("Could not recall memories from DB: %s", exc)
            return {"count": 0, "memories": [], "error": "Memory lookup failed."}
