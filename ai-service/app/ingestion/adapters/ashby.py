from datetime import datetime
from typing import List, Optional
from urllib.parse import quote
import httpx

from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting, fetch_json_with_retry


class AshbyAdapter(JobSourceAdapter):
    source_name = "ashby"

    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> List[RawJobPosting]:
        if not board_token:
            return []
        url = f"https://api.ashbyhq.com/posting-api/job-board/{quote(board_token, safe='')}?includeCompensation=true"
        data = await fetch_json_with_retry(client, url)
        if not data or not isinstance(data, dict):
            return []

        postings: List[RawJobPosting] = []
        for item in data.get("jobs", []):
            if item.get("isListed") is False:
                continue
            ext_id = str(item.get("id", ""))
            if not ext_id:
                continue
            loc = item.get("location") or ("Remote" if item.get("isRemote") else "On-site")
            pub_raw = item.get("publishedAt")
            posted_at = None
            if pub_raw:
                try:
                    posted_at = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
                except ValueError:
                    posted_at = None

            workplace = "remote" if item.get("isRemote") else (item.get("workplaceType") or "").lower() or None

            postings.append(
                RawJobPosting(
                    source=self.source_name,
                    external_id=f"{board_token}:{ext_id}",
                    company_name=company_name or board_token,
                    title=item.get("title") or "Software Engineer",
                    location=loc,
                    description_html=item.get("descriptionHtml") or item.get("descriptionPlain") or "",
                    apply_url=item.get("jobUrl") or item.get("applyUrl") or "",
                    posted_at=posted_at,
                    raw_workplace=workplace,
                    raw_employment=item.get("employmentType"),
                    raw_metadata={"board_token": board_token, "department": item.get("department")},
                )
            )
        return postings
