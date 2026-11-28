"""
Base adapter interface, shared RawJobPosting schema, per-host rate limiter,
and exponential backoff + jitter HTTP fetcher.
"""
import asyncio
import logging
import random
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)


@dataclass
class RawJobPosting:
    source: str
    external_id: str
    company_name: str
    title: str
    location: str
    description_html: str
    apply_url: str
    posted_at: Optional[datetime] = None
    raw_workplace: Optional[str] = None
    raw_employment: Optional[str] = None
    raw_metadata: Dict[str, Any] = field(default_factory=dict)


class PerHostRateLimiter:
    """Simple async token-spacing rate limiter keyed by hostname."""

    def __init__(self, min_interval_sec: float = 0.5):
        self.min_interval_sec = min_interval_sec
        self._locks: Dict[str, asyncio.Lock] = {}
        self._last_call: Dict[str, float] = {}

    async def wait(self, url: str, min_interval_override: Optional[float] = None) -> None:
        host = urlparse(url).netloc
        if host not in self._locks:
            self._locks[host] = asyncio.Lock()
        interval = min_interval_override if min_interval_override is not None else self.min_interval_sec
        async with self._locks[host]:
            now = time.monotonic()
            last = self._last_call.get(host, 0.0)
            elapsed = now - last
            if elapsed < interval:
                await asyncio.sleep(interval - elapsed)
            self._last_call[host] = time.monotonic()


rate_limiter = PerHostRateLimiter(min_interval_sec=0.35)


async def fetch_json_with_retry(
    client: httpx.AsyncClient,
    url: str,
    *,
    max_retries: int = 3,
    base_delay: float = 1.0,
    min_interval: Optional[float] = None,
) -> Any:
    """Fetch JSON with per-host rate limiting, timeouts, and exponential backoff + jitter."""
    last_exc: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        await rate_limiter.wait(url, min_interval_override=min_interval)
        try:
            resp = await client.get(url, timeout=15.0)
            if resp.status_code == 404:
                return None
            if resp.status_code == 429 or resp.status_code >= 500:
                retry_after = resp.headers.get("Retry-After")
                delay = float(retry_after) if retry_after and retry_after.isdigit() else base_delay * (2**attempt)
                delay += random.uniform(0.1, 0.6)
                logger.warning("HTTP %s from %s (attempt %d), retrying in %.2fs", resp.status_code, url, attempt + 1, delay)
                await asyncio.sleep(delay)
                continue
            resp.raise_for_status()
            return resp.json()
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_exc = exc
            if attempt < max_retries:
                delay = base_delay * (2**attempt) + random.uniform(0.1, 0.6)
                logger.warning("Network error for %s (%s), retrying in %.2fs", url, exc, delay)
                await asyncio.sleep(delay)
            else:
                raise
    if last_exc:
        raise last_exc
    return None


class JobSourceAdapter(ABC):
    source_name: str

    @abstractmethod
    async def fetch_jobs(
        self,
        client: httpx.AsyncClient,
        board_token: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> List[RawJobPosting]:
        """Fetch raw job postings from the external source."""
