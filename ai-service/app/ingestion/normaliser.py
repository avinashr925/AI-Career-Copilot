"""
Job normalisation pipeline:
- HTML -> clean text (BeautifulSoup + html.unescape)
- Seniority / employment_type / workplace_type extraction
- Location & country parsing (including India cities)
- Salary parsing (min, max, currency)
- Skill extraction via canonical taxonomy
- Strict Pydantic validation with extraction_method recorded ('llm' | 'regex')
"""
import hashlib
import html
import re
from typing import List, Optional, Tuple
from bs4 import BeautifulSoup
from pydantic import BaseModel, Field

from app.services.taxonomy import taxonomy_service

INDIA_CITIES = (
    "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "gurugram",
    "gurgaon", "noida", "chennai", "delhi", "kolkata", "ahmedabad", "india",
)


class NormalisedJobMetadata(BaseModel):
    seniority: str = Field("mid", pattern="^(internship|entry|mid|senior|staff)$")
    employment_type: str = Field("full-time", pattern="^(full-time|part-time|contract|internship)$")
    workplace_type: str = Field("on-site", pattern="^(remote|hybrid|on-site)$")
    country: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: Optional[str] = None
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)
    extraction_method: str = Field("regex", pattern="^(llm|regex)$")


def html_to_clean_text(raw_html: str) -> str:
    """Strip HTML tags, unescape entities, and normalize whitespace."""
    if not raw_html:
        return ""
    unescaped = html.unescape(raw_html)
    soup = BeautifulSoup(unescaped, "html.parser")
    for tag in soup(["script", "style"]):
        tag.decompose()
    text = soup.get_text(separator="\n")
    lines = [line.strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def compute_content_hash(title: str, company: str, location: str, description_text: str) -> str:
    payload = f"{title.strip()}|{company.strip()}|{location.strip()}|{description_text.strip()}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def parse_country(location: str) -> Optional[str]:
    loc_lower = (location or "").lower()
    if any(city in loc_lower for city in INDIA_CITIES):
        return "IN"
    if any(tok in loc_lower for tok in ("united states", "usa", ", us", "san francisco", "new york", "seattle", "austin", "boston", "ca", "ny")):
        return "US"
    if any(tok in loc_lower for tok in ("united kingdom", "london", "uk")):
        return "UK"
    if any(tok in loc_lower for tok in ("germany", "berlin", "munich", "hamburg")):
        return "DE"
    if any(tok in loc_lower for tok in ("canada", "toronto", "vancouver")):
        return "CA"
    if "remote" in loc_lower:
        return "REMOTE"
    return None


def parse_salary(text: str) -> Tuple[Optional[int], Optional[int], Optional[str]]:
    """Extract numeric salary range and currency from text."""
    if not text:
        return None, None, None
    # USD e.g. $150,000 - $210,000 or $150k - $210k
    m = re.search(r"\$\s*(\d{2,3}(?:,\d{3})*|\d{2,3}k)\s*[-–to]+\s*\$?\s*(\d{2,3}(?:,\d{3})*|\d{2,3}k)", text, re.I)
    if m:
        def _to_int(val: str) -> int:
            v = val.lower().replace(",", "")
            return int(v[:-1]) * 1000 if v.endswith("k") else int(v)
        return _to_int(m.group(1)), _to_int(m.group(2)), "USD"
    # INR LPA e.g. 25 - 40 LPA
    m_inr = re.search(r"(\d{1,3})\s*[-–to]+\s*(\d{1,3})\s*LPA", text, re.I)
    if m_inr:
        return int(m_inr.group(1)) * 100000, int(m_inr.group(2)) * 100000, "INR"
    return None, None, None


def extract_metadata_regex(
    title: str,
    location: str,
    description_text: str,
    raw_workplace: Optional[str] = None,
    raw_employment: Optional[str] = None,
) -> NormalisedJobMetadata:
    title_lower = (title or "").lower()
    loc_lower = (location or "").lower()
    combined = f"{title_lower} {loc_lower} {description_text[:1500].lower()}"

    # Employment & Seniority
    if any(w in title_lower for w in ("intern", "internship", "co-op", "student")):
        seniority = "internship"
        employment_type = "internship"
    elif any(w in title_lower for w in ("staff", "principal", "distinguished")):
        seniority = "staff"
        employment_type = "full-time"
    elif any(w in title_lower for w in ("senior", "sr.", "sr ", "lead")):
        seniority = "senior"
        employment_type = "full-time"
    elif any(w in title_lower for w in ("junior", "jr.", "entry", "new grad", "associate", "i ")):
        seniority = "entry"
        employment_type = "full-time"
    else:
        seniority = "mid"
        employment_type = "full-time"

    if raw_employment:
        re_lower = raw_employment.lower()
        if "contract" in re_lower:
            employment_type = "contract"
        elif "part" in re_lower:
            employment_type = "part-time"
        elif "intern" in re_lower:
            employment_type = "internship"

    # Workplace type
    workplace_type = "on-site"
    if raw_workplace and raw_workplace.lower() in ("remote", "hybrid", "on-site"):
        workplace_type = raw_workplace.lower()
    elif "remote" in loc_lower or "remote" in title_lower:
        workplace_type = "remote"
    elif "hybrid" in loc_lower or "hybrid" in combined:
        workplace_type = "hybrid"

    salary_min, salary_max, salary_currency = parse_salary(description_text)
    extracted = taxonomy_service.extract_and_normalize_from_text(f"{title}\n{description_text}")
    skill_names = list(dict.fromkeys(s.canonical_name for s in extracted))
    req_skills = skill_names[:8]
    pref_skills = skill_names[8:14]

    return NormalisedJobMetadata(
        seniority=seniority,
        employment_type=employment_type,
        workplace_type=workplace_type,
        country=parse_country(location),
        salary_min=salary_min,
        salary_max=salary_max,
        salary_currency=salary_currency,
        required_skills=req_skills,
        preferred_skills=pref_skills,
        extraction_method="regex",
    )


def chunk_job_description(text: str, chunk_size: int = 1200, overlap: int = 150) -> List[str]:
    """Chunk long job descriptions into overlapping passages for pgvector indexing."""
    clean = (text or "").strip()
    if not clean:
        return ["empty"]
    if len(clean) <= chunk_size:
        return [clean]
    chunks: List[str] = []
    start = 0
    while start < len(clean):
        end = start + chunk_size
        chunks.append(clean[start:end])
        if end >= len(clean):
            break
        start = end - overlap
    return chunks
