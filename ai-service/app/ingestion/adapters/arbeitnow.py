from datetime import datetime, timezone
from typing import List, Optional
import httpx

from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting, fetch_json_with_retry


class ArbeitnowAdapter(JobSourceAdapter):
    source_name = "arbeitnow"

    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
        max_pages: int = 5,
    ) -> List[RawJobPosting]:
        postings: List[RawJobPosting] = []
        for page in range(1, max_pages + 1):
            url = f"https://www.arbeitnow.com/api/job-board-api?page={page}"
            data = await fetch_json_with_retry(client, url)
            if not data or not isinstance(data, dict):
                break
            items = data.get("data", [])
            if not items:
                break
            for item in items:
                slug = str(item.get("slug", ""))
                if not slug:
                    continue
                created_at = item.get("created_at")
                posted_at = None
                if isinstance(created_at, (int, float)):
                    posted_at = datetime.fromtimestamp(created_at, tz=timezone.utc)

                postings.append(
                    RawJobPosting(
                        source=self.source_name,
                        external_id=slug,
                        company_name=item.get("company_name") or "Tech Company",
                        title=item.get("title") or "Software Engineer",
                        location=item.get("location") or "Remote",
                        description_html=item.get("description") or "",
                        apply_url=item.get("url") or "",
                        posted_at=posted_at,
                        raw_workplace="remote" if item.get("remote") else None,
                        raw_metadata={"tags": item.get("tags", [])},
                    )
                )
        return postings
