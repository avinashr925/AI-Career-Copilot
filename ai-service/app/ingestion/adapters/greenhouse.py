from datetime import datetime
from typing import List, Optional
from urllib.parse import quote
import httpx

from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting, fetch_json_with_retry


class GreenhouseAdapter(JobSourceAdapter):
    source_name = "greenhouse"

    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> List[RawJobPosting]:
        if not board_token:
            return []
        url = f"https://boards-api.greenhouse.io/v1/boards/{quote(board_token, safe='')}/jobs?content=true"
        data = await fetch_json_with_retry(client, url)
        if not data or not isinstance(data, dict):
            return []

        postings: List[RawJobPosting] = []
        for item in data.get("jobs", []):
            ext_id = str(item.get("id", ""))
            if not ext_id:
                continue
            loc = (item.get("location") or {}).get("name") or "Remote"
            updated_raw = item.get("updated_at")
            posted_at = None
            if updated_raw:
                try:
                    posted_at = datetime.fromisoformat(updated_raw.replace("Z", "+00:00"))
                except ValueError:
                    posted_at = None

            postings.append(
                RawJobPosting(
                    source=self.source_name,
                    external_id=f"{board_token}:{ext_id}",
                    company_name=company_name or board_token,
                    title=item.get("title") or "Software Engineer",
                    location=loc,
                    description_html=item.get("content") or "",
                    apply_url=item.get("absolute_url") or "",
                    posted_at=posted_at,
                    raw_metadata={
                        "board_token": board_token,
                        "departments": [d.get("name") for d in item.get("departments", []) if isinstance(d, dict)],
                    },
                )
            )
        return postings
