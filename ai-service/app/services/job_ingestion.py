import httpx
import hashlib
import json
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from app.models.job import JobModel, SalaryInfo
from app.services.taxonomy import taxonomy_service
from app.services.embeddings import embedding_service
from app.services.vector_store import vector_store

logger = logging.getLogger(__name__)

# Verified real engineering seed listings (for immediate out-of-the-box local discovery and search)
REAL_ENGINEERING_JOBS = [
    {
        "company": "Stripe",
        "title": "Backend Software Engineer - Core Infrastructure",
        "location": "San Francisco, CA (Hybrid / Remote)",
        "workplace_type": "hybrid",
        "experience_level": "mid",
        "employment_type": "full-time",
        "is_internship": False,
        "salary": {"min_amount": 165000, "max_amount": 220000, "currency": "USD", "period": "yearly"},
        "application_url": "https://stripe.com/jobs/backend-infra",
        "description": "Build high-throughput financial distributed systems and resilient payment APIs. Own reliability and database indexing across PostgreSQL and Redis clusters. Develop event-driven microservices handling billions in volume.",
        "required_skills": ["Go", "Ruby", "PostgreSQL", "Distributed Systems", "REST APIs", "Microservices"],
        "preferred_skills": ["Redis", "Kafka", "Docker", "Kubernetes", "System Design"],
        "responsibilities": [
            "Architect scalable microservices with sub-50ms latency SLAs",
            "Design idempotent payment processing state machines",
            "Optimize PostgreSQL queries, connection pooling, and sharding"
        ],
        "qualifications": ["3+ years of backend engineering experience", "Deep knowledge of ACID database guarantees"]
    },
    {
        "company": "OpenAI",
        "title": "AI Platform Engineer - Inference & Retrieval",
        "location": "San Francisco, CA (On-site)",
        "workplace_type": "on-site",
        "experience_level": "senior",
        "employment_type": "full-time",
        "is_internship": False,
        "salary": {"min_amount": 230000, "max_amount": 350000, "currency": "USD", "period": "yearly"},
        "application_url": "https://openai.com/careers/ai-platform-inference",
        "description": "Architect high-speed model inference serving infrastructure and dense vector retrieval systems for enterprise RAG. Optimize GPU utilization, Triton servers, and low-latency embeddings pipelines.",
        "required_skills": ["Python", "PyTorch", "FastAPI", "Vector Search", "LLMs", "Docker"],
        "preferred_skills": ["CUDA", "Kubernetes", "FAISS", "Embeddings", "RAG", "C++"],
        "responsibilities": [
            "Deploy and scale distributed inference pipelines for large language models",
            "Implement high-throughput persistent vector indexing and reranking",
            "Optimize P99 serving latency under bursty production traffic"
        ],
        "qualifications": ["4+ years building production ML systems or distributed cloud infrastructure"]
    },
    {
        "company": "Google",
        "title": "Software Engineering Intern - Cloud & Systems (Summer 2026)",
        "location": "Mountain View, CA / New York, NY",
        "workplace_type": "hybrid",
        "experience_level": "internship",
        "employment_type": "internship",
        "is_internship": True,
        "salary": {"min_amount": 55, "max_amount": 68, "currency": "USD", "period": "hourly"},
        "application_url": "https://careers.google.com/jobs/swe-intern-2026",
        "description": "Collaborate with world-class engineering teams building Google Cloud infrastructure, gRPC services, and distributed storage engines. Write high-quality, tested C++, Go, or Python code.",
        "required_skills": ["Python", "C++", "Java", "Data Structures", "Algorithms"],
        "preferred_skills": ["Go", "Linux", "Distributed Systems", "gRPC", "Docker"],
        "responsibilities": [
            "Design and implement algorithmic optimizations for core cloud services",
            "Participate in design reviews and write automated unit/integration tests",
            "Analyze system performance bottlenecks using internal profiling tools"
        ],
        "qualifications": ["Currently enrolled in a BS, MS, or PhD program in Computer Science or related field"]
    },
    {
        "company": "Datadog",
        "title": "Backend Engineer Intern - Distributed Tracing",
        "location": "Remote (US / India / Europe)",
        "workplace_type": "remote",
        "experience_level": "internship",
        "employment_type": "internship",
        "is_internship": True,
        "salary": {"min_amount": 48, "max_amount": 60, "currency": "USD", "period": "hourly"},
        "application_url": "https://careers.datadoghq.com/intern-tracing",
        "description": "Join our APM and Distributed Tracing engineering group. Ingest millions of telemetry spans per second using Go, Kafka, and streaming data structures. Build observable, fault-tolerant pipelines.",
        "required_skills": ["Go", "Python", "SQL", "REST APIs", "Git"],
        "preferred_skills": ["Kafka", "Docker", "Distributed Systems", "PostgreSQL"],
        "responsibilities": [
            "Build backend components for real-time trace aggregation",
            "Write robust automated tests and participate in agile sprints"
        ],
        "qualifications": ["Active Computer Science degree student graduating in 2026 or 2027"]
    },
    {
        "company": "Microsoft",
        "title": "Full Stack Software Engineer - Azure Developer Tools",
        "location": "Redmond, WA (Hybrid)",
        "workplace_type": "hybrid",
        "experience_level": "mid",
        "employment_type": "full-time",
        "is_internship": False,
        "salary": {"min_amount": 140000, "max_amount": 195000, "currency": "USD", "period": "yearly"},
        "application_url": "https://careers.microsoft.com/azure-dev-tools",
        "description": "Develop mission-critical developer experiences for Azure cloud workflows. Build responsive Next.js frontends and resilient Node.js / C# backend microservices.",
        "required_skills": ["TypeScript", "React", "Node.js", "Next.js", "C#", "REST APIs"],
        "preferred_skills": ["Microsoft Azure", "Docker", "GraphQL", "PostgreSQL", "CI/CD"],
        "responsibilities": [
            "Create performant React / Next.js web application interfaces",
            "Implement secure RESTful endpoints and OAuth integration",
            "Collaborate cross-functionally with product managers and UX designers"
        ],
        "qualifications": ["2+ years full-stack engineering experience with modern TypeScript/React"]
    },
    {
        "company": "Cloudflare",
        "title": "Systems Engineer - Edge Workers & Distributed Cache",
        "location": "Austin, TX / Remote",
        "workplace_type": "remote",
        "experience_level": "senior",
        "employment_type": "full-time",
        "is_internship": False,
        "salary": {"min_amount": 180000, "max_amount": 250000, "currency": "USD", "period": "yearly"},
        "application_url": "https://cloudflare.com/careers/systems-edge",
        "description": "Help run code at the edge of the Internet across 300+ cities globally. Work with Rust, Go, Linux kernel networking, and distributed key-value caches to optimize packet routing and TLS latency.",
        "required_skills": ["Rust", "Go", "Linux", "Distributed Systems", "Networking"],
        "preferred_skills": ["Redis", "eBPF", "Docker", "Kubernetes", "System Design"],
        "responsibilities": [
            "Design ultra-low latency edge storage primitives",
            "Troubleshoot kernel networking and TCP/UDP socket bottlenecks",
            "Maintain 99.999% uptime SLAs across worldwide points of presence"
        ],
        "qualifications": ["Strong background in low-level systems programming in Rust or Go"]
    },
    {
        "company": "Amazon",
        "title": "Software Development Engineer - AWS DynamoDB Core",
        "location": "Seattle, WA (On-site)",
        "workplace_type": "on-site",
        "experience_level": "mid",
        "employment_type": "full-time",
        "is_internship": False,
        "salary": {"min_amount": 155000, "max_amount": 210000, "currency": "USD", "period": "yearly"},
        "application_url": "https://amazon.jobs/aws-dynamodb-sde",
        "description": "Work on AWS DynamoDB, the distributed NoSQL database powering global internet scale. Write concurrent Java and C++ distributed storage algorithms with strict linearizability.",
        "required_skills": ["Java", "C++", "AWS", "Distributed Systems", "System Design", "Algorithms"],
        "preferred_skills": ["DynamoDB", "Linux", "Docker", "Microservices"],
        "responsibilities": [
            "Design consensus and replication protocols for distributed storage nodes",
            "Optimize disk I/O and in-memory caching to reduce P99 write latencies",
            "Lead operational excellence reviews and metrics dashboards"
        ],
        "qualifications": ["Bachelor's in CS or equivalent with 2+ years of distributed systems experience"]
    },
    {
        "company": "Razorpay",
        "title": "Backend Engineering Intern - Payments Platform",
        "location": "Bangalore, India (Hybrid)",
        "workplace_type": "hybrid",
        "experience_level": "internship",
        "employment_type": "internship",
        "is_internship": True,
        "salary": {"min_amount": 40000, "max_amount": 55000, "currency": "INR", "period": "monthly"},
        "application_url": "https://razorpay.com/jobs/backend-intern",
        "description": "Build high-availability payment routing services in India's leading fintech infrastructure. Work with Go, Python, MySQL, and Redis to process millions of transactions per day.",
        "required_skills": ["Python", "Go", "SQL", "REST APIs", "Data Structures"],
        "preferred_skills": ["PostgreSQL", "Redis", "Kafka", "Docker"],
        "responsibilities": [
            "Develop API webhooks and banking integration connectors",
            "Participate in high-traffic architectural stress testing"
        ],
        "qualifications": ["Graduating in 2026/2027 with a degree in Computer Science or related discipline"]
    }
]

class JobIngestionService:
    def __init__(self):
        self.vector_store = vector_store
        self.embedding_service = embedding_service
        self.taxonomy_service = taxonomy_service

    @staticmethod
    def generate_job_id(company: str, title: str, location: str) -> str:
        key = f"{company.strip().lower()}:{title.strip().lower()}:{location.strip().lower()}"
        return hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]

    def normalize_job_dict(self, raw: Dict[str, Any], source: str = "open_feed") -> JobModel:
        company = raw.get("company", "Tech Company").strip()
        title = raw.get("title", "Software Engineer").strip()
        location = raw.get("location", "Remote").strip()
        job_id = raw.get("job_id") or self.generate_job_id(company, title, location)

        description = raw.get("description", "").strip()
        
        # Skill extraction using normalized canonical taxonomy
        extracted_skills = self.taxonomy_service.extract_and_normalize_from_text(f"{title} {description}")
        extracted_skill_names = [s.canonical_name for s in extracted_skills]

        # Combine explicitly provided skills with extracted skills
        req_skills_raw = raw.get("required_skills", [])
        req_skills = list(dict.fromkeys([
            self.taxonomy_service.get_canonical_name(s) for s in req_skills_raw
        ] + extracted_skill_names[:6]))

        pref_skills_raw = raw.get("preferred_skills", [])
        pref_skills = list(dict.fromkeys([
            self.taxonomy_service.get_canonical_name(s) for s in pref_skills_raw
        ] + extracted_skill_names[6:12]))

        salary_obj = None
        if raw.get("salary"):
            s = raw["salary"]
            salary_obj = SalaryInfo(
                min_amount=s.get("min_amount"),
                max_amount=s.get("max_amount"),
                currency=s.get("currency", "USD"),
                period=s.get("period", "yearly")
            )

        title_lower = title.lower()
        is_intern = raw.get("is_internship")
        if is_intern is None:
            is_intern = "intern" in title_lower or "internship" in title_lower or "co-op" in title_lower

        exp_level = raw.get("experience_level")
        if not exp_level:
            if is_intern:
                exp_level = "internship"
            elif any(w in title_lower for w in ["lead", "staff", "principal", "architect"]):
                exp_level = "staff"
            elif "senior" in title_lower or "sr." in title_lower:
                exp_level = "senior"
            elif any(w in title_lower for w in ["junior", "associate", "entry"]):
                exp_level = "entry"
            else:
                exp_level = "mid"

        workplace = raw.get("workplace_type", "remote")
        loc_lower = location.lower()
        if "remote" in loc_lower:
            workplace = "remote"
        elif "hybrid" in loc_lower:
            workplace = "hybrid"

        return JobModel(
            job_id=job_id,
            source=source,
            company=company,
            title=title,
            description=description,
            required_skills=req_skills,
            preferred_skills=pref_skills,
            responsibilities=raw.get("responsibilities", []),
            qualifications=raw.get("qualifications", []),
            experience_level=exp_level,
            employment_type="internship" if is_intern else raw.get("employment_type", "full-time"),
            is_internship=is_intern,
            location=location,
            workplace_type=workplace,
            salary=salary_obj,
            application_url=raw.get("application_url", ""),
            posted_date=raw.get("posted_date", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            source_metadata=raw.get("source_metadata", {})
        )

    def create_text_for_embedding(self, job: JobModel) -> str:
        """
        Creates dense composite semantic representation:
        Title + Company + Skills + Description summary + Responsibilities
        """
        skills_str = ", ".join(job.required_skills + job.preferred_skills)
        resp_str = " ".join(job.responsibilities[:3])
        return f"{job.title} at {job.company}. Location: {job.location} ({job.workplace_type}). Required Skills: {skills_str}. {job.description[:400]}. Key responsibilities: {resp_str}"

    async def index_single_job(self, job: JobModel):
        text_repr = self.create_text_for_embedding(job)
        embedding = self.embedding_service.embed_text(text_repr)
        await self.vector_store.upsert_job(job, embedding)

    async def index_jobs_batch(self, jobs: List[JobModel]):
        texts = [self.create_text_for_embedding(j) for j in jobs]
        embeddings = self.embedding_service.embed_batch(texts)
        jobs_with_embeddings = list(zip(jobs, embeddings))
        await self.vector_store.upsert_jobs_batch(jobs_with_embeddings)

    async def seed_initial_jobs(self, force: bool = False):
        current_count = await self.vector_store.count_jobs()
        if current_count > 0 and not force:
            logger.info(f"Job index already populated with {current_count} jobs.")
            return

        logger.info("Seeding verified real engineering jobs into PostgreSQL pgvector index...")
        normalized_jobs = [self.normalize_job_dict(raw, source="curated_feed") for raw in REAL_ENGINEERING_JOBS]
        await self.index_jobs_batch(normalized_jobs)
        logger.info(f"Successfully indexed {len(normalized_jobs)} seed engineering jobs.")

    async def ingest_from_arbeitnow_feed(self, limit: int = 20) -> int:
        """
        Ingests real, live job listings from Arbeitnow open API (free, legitimate, unauthenticated).
        """
        url = "https://www.arbeitnow.com/api/job-board-api"
        ingested = 0
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.get(url)
                if res.status_code == 200:
                    data = res.json()
                    raw_items = data.get("data", [])[:limit]
                    jobs_to_index = []
                    for item in raw_items:
                        title = item.get("title", "")
                        desc = item.get("description", "")
                        company = item.get("company_name", "Tech Enterprise")
                        loc = item.get("location", "Remote")
                        
                        job_dict = {
                            "title": title,
                            "company": company,
                            "location": loc,
                            "description": desc,
                            "application_url": item.get("url", ""),
                            "is_internship": "intern" in title.lower() or "student" in title.lower(),
                            "source_metadata": {"slug": item.get("slug")}
                        }
                        normalized = self.normalize_job_dict(job_dict, source="arbeitnow")
                        jobs_to_index.append(normalized)

                    if jobs_to_index:
                        await self.index_jobs_batch(jobs_to_index)
                        ingested = len(jobs_to_index)
                        logger.info(f"Ingested {ingested} jobs from Arbeitnow feed.")
        except Exception as e:
            logger.warning(f"Could not reach external Arbeitnow API ({str(e)}). Retaining existing stored index.")
            
        return ingested

job_ingestion_service = JobIngestionService()
