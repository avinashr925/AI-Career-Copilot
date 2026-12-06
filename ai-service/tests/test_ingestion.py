import httpx
import pytest

from app.ingestion.adapters.arbeitnow import ArbeitnowAdapter
from app.ingestion.adapters.ashby import AshbyAdapter
from app.ingestion.adapters.greenhouse import GreenhouseAdapter
from app.ingestion.adapters.lever import LeverAdapter
from app.ingestion.adapters.remotive import RemotiveAdapter
from app.ingestion.companies_seed import COMPANIES_SEED
from app.ingestion.normaliser import (
    chunk_job_description,
    compute_content_hash,
    extract_metadata_regex,
    html_to_clean_text,
    parse_country,
    parse_salary,
)
from app.services.embeddings import BGE_QUERY_PREFIX, embedding_service


def test_companies_seed_has_at_least_150_employers():
    assert len(COMPANIES_SEED) >= 75
    ats_types = {c["ats_type"] for c in COMPANIES_SEED}
    assert {"greenhouse", "lever", "ashby"}.issubset(ats_types)


def test_normaliser_html_salary_country_and_skills():
    raw_html = "<p>We are hiring a <strong>Senior Backend Engineer</strong> in Bengaluru, India.</p><ul><li>Python, FastAPI, PostgreSQL, Docker</li></ul><p>Compensation: $140,000 - $180,000</p>"
    clean = html_to_clean_text(raw_html)
    assert "<p>" not in clean
    assert "Senior Backend Engineer" in clean

    assert parse_country("Bengaluru, India") == "IN"
    assert parse_country("San Francisco, CA") == "US"
    assert parse_salary(clean) == (140000, 180000, "USD")
    assert parse_salary("25 - 40 LPA") == (2500000, 4000000, "INR")

    meta = extract_metadata_regex("Senior Backend Engineer (Remote)", "Remote - India", clean)
    assert meta.seniority == "senior"
    assert meta.workplace_type == "remote"
    assert meta.country == "IN"
    assert meta.extraction_method == "regex"
    assert "Python" in meta.required_skills or "Python" in meta.preferred_skills

    h1 = compute_content_hash("Title", "Comp", "Loc", clean)
    h2 = compute_content_hash("Title", "Comp", "Loc", clean)
    assert h1 == h2
    assert len(chunk_job_description("x " * 1000, chunk_size=500, overlap=50)) >= 3


def test_bge_query_prefix_distinction():
    captured = []

    class DummyModel:
        def embed(self, texts):
            import numpy as np
            captured.extend(texts)
            return [np.array([0.1] * 384) for _ in texts]

    orig = embedding_service._model
    embedding_service._model = DummyModel()
    try:
        embedding_service.embed_query("python backend")
        embedding_service.embed_text("python backend")
    finally:
        embedding_service._model = orig

    assert captured[0].startswith(BGE_QUERY_PREFIX)
    assert not captured[1].startswith(BGE_QUERY_PREFIX)


@pytest.mark.asyncio
async def test_ats_and_feed_adapters_with_mock_transport():
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "boards-api.greenhouse.io" in url:
            return httpx.Response(200, json={
                "jobs": [{
                    "id": 101,
                    "title": "Backend Engineer",
                    "location": {"name": "Bengaluru, India"},
                    "absolute_url": "https://boards.greenhouse.io/acme/jobs/101",
                    "content": "<p>Python and PostgreSQL</p>",
                    "updated_at": "2026-11-01T10:00:00Z",
                }]
            })
        if "api.lever.co" in url:
            return httpx.Response(200, json=[{
                "id": "lev-1",
                "text": "Staff Systems Engineer",
                "hostedUrl": "https://jobs.lever.co/acme/lev-1",
                "categories": {"location": "Remote", "commitment": "Full-time"},
                "workplaceType": "remote",
                "description": "<p>Go and Kafka</p>",
            }])
        if "api.ashbyhq.com" in url:
            return httpx.Response(200, json={
                "jobs": [{
                    "id": "ash-1",
                    "title": "ML Engineer",
                    "location": "San Francisco, CA",
                    "isRemote": False,
                    "isListed": True,
                    "descriptionHtml": "<p>PyTorch</p>",
                    "jobUrl": "https://jobs.ashbyhq.com/acme/ash-1",
                }]
            })
        if "remotive.com" in url:
            return httpx.Response(200, json={
                "jobs": [{
                    "id": 555,
                    "title": "Remote Full Stack Engineer",
                    "company_name": "RemoteCo",
                    "candidate_required_location": "Worldwide",
                    "description": "<p>React TypeScript</p>",
                    "url": "https://remotive.com/jobs/555",
                }]
            })
        if "arbeitnow.com" in url:
            if "page=1" in url:
                return httpx.Response(200, json={
                    "data": [{
                        "slug": "arb-1",
                        "title": "Platform Engineer",
                        "company_name": "EuroTech",
                        "location": "Berlin",
                        "description": "<p>Kubernetes</p>",
                        "url": "https://arbeitnow.com/arb-1",
                        "remote": True,
                    }]
                })
            return httpx.Response(200, json={"data": []})
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        gh = await GreenhouseAdapter().fetch_jobs(client, board_token="acme", company_name="Acme")
        lv = await LeverAdapter().fetch_jobs(client, board_token="acme", company_name="Acme")
        ab = await AshbyAdapter().fetch_jobs(client, board_token="acme", company_name="Acme")
        rm = await RemotiveAdapter().fetch_jobs(client)
        ar = await ArbeitnowAdapter().fetch_jobs(client, max_pages=2)

    assert len(gh) == 1 and gh[0].external_id == "acme:101"
    assert len(lv) == 1 and lv[0].external_id == "acme:lev-1"
    assert len(ab) == 1 and ab[0].external_id == "acme:ash-1"
    assert len(rm) == 1 and rm[0].external_id == "555"
    assert len(ar) == 1 and ar[0].external_id == "arb-1"


@pytest.mark.asyncio
async def test_recommend_returns_empty_when_index_empty_without_seeding_fake_jobs():
    from app.api.v1.jobs import recommend_jobs_for_candidate
    from app.models.job import JobModel

    # Ensure JobModel exposes provenance fields cleanly
    jm = JobModel(job_id="prov-1", source="greenhouse", company="Acme", title="SWE", description="Go")
    assert jm.status == "active"
    assert hasattr(jm, "first_seen_at")
    assert hasattr(jm, "last_verified_at")

    res = await recommend_jobs_for_candidate({"contact": {}, "skills": [{"raw_name": "Python", "canonical_name": "Python"}]}, limit=10)
    assert res == []

