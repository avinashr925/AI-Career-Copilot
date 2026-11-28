"""
Stage 1: Query Understanding.
Uses LLM structured output (with automatic repair-retry) to extract search
filters, falling back to deterministic rules when no LLM is configured.
"""
import re
from typing import List, Optional
from pydantic import BaseModel, Field

from app.services.llm_client import llm_client
from app.services.taxonomy import taxonomy_service


class ParsedQueryFilters(BaseModel):
    semantic_query: str
    location: Optional[str] = None
    seniority: Optional[str] = Field(None, pattern="^(internship|entry|mid|senior|staff)$")
    workplace_type: Optional[str] = Field(None, pattern="^(remote|hybrid|on-site)$")
    salary_min: Optional[int] = None
    is_internship: Optional[bool] = None
    skills: List[str] = Field(default_factory=list)
    method: str = "rules"


def extract_query_filters_rules(query: str) -> ParsedQueryFilters:
    q_lower = (query or "").lower()

    workplace = None
    if "remote" in q_lower:
        workplace = "remote"
    elif "hybrid" in q_lower:
        workplace = "hybrid"
    elif "on-site" in q_lower or "onsite" in q_lower:
        workplace = "on-site"

    seniority = None
    is_intern = None
    if any(w in q_lower for w in ("intern", "internship")):
        seniority = "internship"
        is_intern = True
    elif any(w in q_lower for w in ("staff", "principal")):
        seniority = "staff"
    elif any(w in q_lower for w in ("senior", "sr.")):
        seniority = "senior"
    elif any(w in q_lower for w in ("entry", "junior", "new grad")):
        seniority = "entry"

    location = None
    for city in ("bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "delhi", "india", "san francisco", "new york", "london", "berlin"):
        if city in q_lower:
            location = city.title()
            break

    salary_min = None
    m = re.search(r"\$\s*(\d{2,3})k", q_lower)
    if m:
        salary_min = int(m.group(1)) * 1000

    skills = [s.canonical_name for s in taxonomy_service.extract_and_normalize_from_text(query)]

    return ParsedQueryFilters(
        semantic_query=query.strip(),
        location=location,
        seniority=seniority,
        workplace_type=workplace,
        salary_min=salary_min,
        is_internship=is_intern,
        skills=skills,
        method="rules",
    )


async def parse_query(query: str) -> ParsedQueryFilters:
    if not query or not query.strip():
        return ParsedQueryFilters(semantic_query="", method="rules")

    if llm_client.is_configured():
        try:
            parsed = await llm_client.complete_structured(
                messages=[{"role": "user", "content": f"Extract job search filters from: {query}"}],
                response_model=ParsedQueryFilters,
                system_prompt="Extract structured job search filters. Leave unknown fields null.",
            )
            parsed.method = "llm"
            if not parsed.semantic_query:
                parsed.semantic_query = query.strip()
            return parsed
        except Exception:
            pass

    return extract_query_filters_rules(query)
