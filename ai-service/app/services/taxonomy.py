import re
from typing import Dict, List, Optional, Set, Tuple
from app.models.candidate import CandidateSkill

# Standardized Canonical Skill Taxonomy
TAXONOMY_CATEGORIES = {
    "Programming Languages": [
        "Python", "JavaScript", "TypeScript", "Go", "Rust", "Java", "C++", "C#",
        "Ruby", "PHP", "Swift", "Kotlin", "SQL", "Bash", "Shell", "Scala", "R", "C"
    ],
    "Frameworks & Web": [
        "React", "Next.js", "Node.js", "Express.js", "FastAPI", "Django", "Flask",
        "Vue.js", "Angular", "Spring Boot", "ASP.NET Core", "Ruby on Rails", "NestJS",
        "Tailwind CSS", "Redux", "Zustand", "GraphQL", "REST APIs", "gRPC", "WebSockets"
    ],
    "Databases & Storage": [
        "PostgreSQL", "MongoDB", "Redis", "MySQL", "DynamoDB", "Cassandra",
        "Elasticsearch", "SQLite", "Neo4j", "Snowflake", "BigQuery", "Firebase"
    ],
    "Cloud & DevOps": [
        "Docker", "Kubernetes", "AWS", "Google Cloud Platform (GCP)", "Microsoft Azure",
        "Terraform", "CI/CD", "GitHub Actions", "Linux", "Helm", "Ansible",
        "Kafka", "RabbitMQ", "Prometheus", "Grafana", "Nginx"
    ],
    "AI, ML & Data": [
        "PyTorch", "TensorFlow", "Scikit-Learn", "LLMs", "LangChain", "LlamaIndex",
        "RAG", "FAISS", "Vector Search", "ChromaDB", "Embeddings", "Pandas",
        "NumPy", "Apache Spark", "HuggingFace", "Transformers", "NLP", "Computer Vision"
    ],
    "Architecture & Systems": [
        "Distributed Systems", "Microservices", "System Design", "Event-Driven Architecture",
        "Database Indexing", "Caching Strategies", "Load Balancing", "API Design", "High Availability"
    ]
}

# Synonyms and aliases mapping to canonical name
SKILL_ALIASES: Dict[str, str] = {
    # Languages
    "js": "JavaScript",
    "javascript": "JavaScript",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "py": "Python",
    "python": "Python",
    "python3": "Python",
    "golang": "Go",
    "go": "Go",
    "rust": "Rust",
    "cpp": "C++",
    "c++": "C++",
    "c#": "C#",
    "csharp": "C#",
    "c-sharp": "C#",
    "bash": "Bash",
    "shell": "Shell",
    "sql": "SQL",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "psql": "PostgreSQL",
    
    # Frameworks
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "express": "Express.js",
    "expressjs": "Express.js",
    "express.js": "Express.js",
    "react": "React",
    "reactjs": "React",
    "react.js": "React",
    "next": "Next.js",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "vue": "Vue.js",
    "vuejs": "Vue.js",
    "vue.js": "Vue.js",
    "angular": "Angular",
    "angularjs": "Angular",
    "fastapi": "FastAPI",
    "fast-api": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "spring": "Spring Boot",
    "springboot": "Spring Boot",
    "spring boot": "Spring Boot",
    "nestjs": "NestJS",
    "nest.js": "NestJS",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "rest": "REST APIs",
    "restful": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "restful api": "REST APIs",
    "graphql": "GraphQL",
    "grpc": "gRPC",
    
    # Databases
    "mongo": "MongoDB",
    "mongodb": "MongoDB",
    "redis": "Redis",
    "mysql": "MySQL",
    "dynamodb": "DynamoDB",
    "dynamo": "DynamoDB",
    "elastic": "Elasticsearch",
    "elasticsearch": "Elasticsearch",
    "sqlite": "SQLite",
    "sqlite3": "SQLite",
    "snowflake": "Snowflake",
    "bigquery": "BigQuery",
    
    # Cloud & DevOps
    "docker": "Docker",
    "k8s": "Kubernetes",
    "kubernetes": "Kubernetes",
    "aws": "AWS",
    "amazon web services": "AWS",
    "gcp": "Google Cloud Platform (GCP)",
    "google cloud": "Google Cloud Platform (GCP)",
    "azure": "Microsoft Azure",
    "terraform": "Terraform",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "github actions": "GitHub Actions",
    "gh actions": "GitHub Actions",
    "kafka": "Kafka",
    "apache kafka": "Kafka",
    "rabbitmq": "RabbitMQ",
    "linux": "Linux",
    "nginx": "Nginx",
    
    # AI & ML
    "pytorch": "PyTorch",
    "torch": "PyTorch",
    "tensorflow": "TensorFlow",
    "tf": "TensorFlow",
    "scikit-learn": "Scikit-Learn",
    "sklearn": "Scikit-Learn",
    "scikitlearn": "Scikit-Learn",
    "llm": "LLMs",
    "llms": "LLMs",
    "large language models": "LLMs",
    "rag": "RAG",
    "retrieval augmented generation": "RAG",
    "retrieval-augmented generation": "RAG",
    "vector search": "Vector Search",
    "vector db": "Vector Search",
    "vector database": "Vector Search",
    "faiss": "FAISS",
    "chromadb": "ChromaDB",
    "chroma": "ChromaDB",
    "langchain": "LangChain",
    "llamaindex": "LlamaIndex",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "embeddings": "Embeddings",
    "embedding": "Embeddings",
    "transformers": "Transformers",
    "huggingface": "HuggingFace",
    
    # Systems
    "distributed systems": "Distributed Systems",
    "microservices": "Microservices",
    "system design": "System Design",
    "event-driven": "Event-Driven Architecture",
    "event driven": "Event-Driven Architecture"
}

# Build reverse lookup for category
CANONICAL_TO_CATEGORY: Dict[str, str] = {}
for category, skills in TAXONOMY_CATEGORIES.items():
    for skill in skills:
        CANONICAL_TO_CATEGORY[skill] = category

class SkillTaxonomyService:
    def __init__(self):
        self.aliases = SKILL_ALIASES
        self.canonical_to_category = CANONICAL_TO_CATEGORY
        
        # Pre-compile exact word boundary regex patterns for faster matching
        self._compiled_patterns = []
        for alias, canonical in sorted(self.aliases.items(), key=lambda x: len(x[0]), reverse=True):
            escaped = re.escape(alias)
            # Support c++, c# with boundary check
            if alias in ["c++", "c#", ".net"]:
                pattern = re.compile(rf"(?:^|\s|[,;/|])({escaped})(?:\s|[,;/|]|$)", re.IGNORECASE)
            else:
                pattern = re.compile(rf"\b{escaped}\b", re.IGNORECASE)
            self._compiled_patterns.append((pattern, alias, canonical))

    def get_canonical_name(self, raw_skill: str) -> str:
        clean = raw_skill.strip().lower()
        return self.aliases.get(clean, raw_skill.strip())

    def get_category(self, canonical_name: str) -> str:
        return self.canonical_to_category.get(canonical_name, "General Technical")

    def normalize_single_skill(self, raw_skill: str) -> CandidateSkill:
        canonical = self.get_canonical_name(raw_skill)
        category = self.get_category(canonical)
        return CandidateSkill(
            raw_name=raw_skill.strip(),
            canonical_name=canonical,
            category=category,
            confidence=1.0 if raw_skill.strip().lower() in self.aliases else 0.8
        )

    def extract_and_normalize_from_text(self, text: str) -> List[CandidateSkill]:
        """
        Scans text for skills using normalized canonical taxonomy.
        Extracts both original token representation and canonical representation.
        """
        found_canonical: Set[str] = set()
        results: List[CandidateSkill] = []
        
        for pattern, alias, canonical in self._compiled_patterns:
            if canonical in found_canonical:
                continue
            match = pattern.search(text)
            if match:
                found_canonical.add(canonical)
                # Find snippet context for evidence
                start = max(0, match.start() - 30)
                end = min(len(text), match.end() + 30)
                snippet = text[start:end].replace("\n", " ").strip()
                
                results.append(
                    CandidateSkill(
                        raw_name=match.group(0).strip(" ,;/|"),
                        canonical_name=canonical,
                        category=self.get_category(canonical),
                        confidence=0.95,
                        evidence=f"...{snippet}..."
                    )
                )

        return results

taxonomy_service = SkillTaxonomyService()
