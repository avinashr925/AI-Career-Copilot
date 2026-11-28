from datetime import datetime
from typing import List, Optional
import httpx

from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting, fetch_json_with_retry


class RemotiveAdapter(JobSourceAdapter):
    """
    Remotive public remote jobs API.
    Respects Remotive's <= 2 req/min policy by enforcing a 31s minimum interval.
    """
    source_name = "remotive"

    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> List[RawJobPosting]:
        url = "https://remotive.com/api/remote-jobs?category=software-dev&limit=200"
        data = await fetch_json_with_retry(client, url, min_interval=31.0)
        if not data or not isinstance(data, dict):
            return []

        postings: List[RawJobPosting] = []
        for item in data.get("jobs", []):
            ext_id = str(item.get("id", ""))
            if not ext_id:
                continue
            pub_raw = item.get("publication_date")
            posted_at = None
            if pub_raw:
                try:
                    posted_at = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
                except ValueError:
                    posted_at = None

            postings.append(
                RawJobPosting(
                    source=self.source_name,
                    external_id=ext_id,
                    company_name=item.get("company_name") or "Remote Company",
                    title=item.get("title") or "Software Engineer",
                    location=item.get("candidate_required_location") or "Remote",
                    description_html=item.get("description") or "",
                    apply_url=item.get("url") or "",
                    posted_at=posted_at,
                    raw_workplace="remote",
                    raw_employment=item.get("job_type"),
                    raw_metadata={"tags": item.get("tags", []), "salary": item.get("salary")},
                )
            )
        return postings
