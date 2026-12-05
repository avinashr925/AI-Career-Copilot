from datetime import datetime, timezone
from typing import List, Optional
from urllib.parse import quote
import httpx

from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting, fetch_json_with_retry


class LeverAdapter(JobSourceAdapter):
    source_name = "lever"

    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> List[RawJobPosting]:
        if not board_token:
            return []
        url = f"https://api.lever.co/v0/postings/{quote(board_token, safe='')}?mode=json"
        data = await fetch_json_with_retry(client, url)
        if not data or not isinstance(data, list):
            return []

        postings: List[RawJobPosting] = []
        for item in data:
            ext_id = str(item.get("id", ""))
            if not ext_id:
                continue
            cats = item.get("categories") or {}
            loc = cats.get("location") or "Remote"
            created_ms = item.get("createdAt")
            posted_at = None
            if isinstance(created_ms, (int, float)):
                posted_at = datetime.fromtimestamp(created_ms / 1000.0, tz=timezone.utc)

            lists_html = "".join(
                f"<h3>{blk.get('text', '')}</h3>{blk.get('content', '')}"
                for blk in (item.get("lists") or [])
                if isinstance(blk, dict)
            )
            desc_html = f"{item.get('description', '')}\n{lists_html}\n{item.get('additional', '')}"

            postings.append(
                RawJobPosting(
                    source=self.source_name,
                    external_id=f"{board_token}:{ext_id}",
                    company_name=company_name or board_token,
                    title=item.get("text") or "Software Engineer",
                    location=loc,
                    description_html=desc_html,
                    apply_url=item.get("hostedUrl") or item.get("applyUrl") or "",
                    posted_at=posted_at,
                    raw_workplace=item.get("workplaceType"),
                    raw_employment=cats.get("commitment"),
                    raw_metadata={"board_token": board_token, "team": cats.get("team")},
                )
            )
        return postings
