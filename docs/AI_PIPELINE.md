# AI & Natural Language Processing Pipeline

## 1. Dense Vector Embeddings Engine

The platform utilizes **`BAAI/bge-small-en-v1.5`** executed via ONNX Runtime through `fastembed`:

- **Dimensionality**: 384 dimensions.
- **Inference Latency**: ~4ms per query on CPU / Apple Silicon.
- **Context Length**: 512 tokens.
- **Normalization**: All output vectors are strictly $L_2$-normalized:
  $$\hat{\mathbf{v}} = \frac{\mathbf{v}}{\|\mathbf{v}\|_2}$$
  Ensuring cosine similarity reduces directly to dot product calculation:
  $$\text{CosineSim}(\mathbf{u}, \mathbf{v}) = \hat{\mathbf{u}} \cdot \hat{\mathbf{v}}$$

```python
# ai-service/app/services/embeddings.py
def embed_text(self, text: str) -> list[float]:
    embeddings = list(self.model.embed([text]))
    vec = embeddings[0]
    norm = np.linalg.norm(vec)
    if norm > 1e-12:
        vec = vec / norm
    return vec.tolist()
```

---

## 2. Document Parsing & Text Extraction Architecture

The document extraction service (`ai-service/app/services/parser.py`) is designed for high reliability and zero synthetic fallbacks:

```
[Raw File Upload (PDF, DOCX, TXT)]
           │
           ├──► [Format Classifier]
           │         ├── PDF  ──► pypdf.PdfReader
           │         ├── DOCX ──► docx.Document
           │         └── TXT  ──► UTF-8 / Latin-1 Decoders
           │
           ▼
[Text Stream Extraction & Density Analysis]
           │
           ├──► Extracted Characters == 0 AND Page Count > 0?
           │         ├── YES ──► Flag: is_scanned=True, ocr_required=True (Raise 422 warning)
           │         └── NO  ──► Proceed to Normalization
           ▼
[Section Splitter & Cleaner]
           ├── Normalized Whitespace & Unicode
           └── Extracted Raw Text Stream
```

### Key Engineering Features:
1. **Scanned PDF Detection**: Distinguishes between corrupt files and scanned images. If zero text is extracted from a multi-page document, the parser marks `ocr_required: true` and warns the candidate rather than hallucinating placeholder sections.
2. **Multi-Encoding Fallback**: Automatically tries UTF-8, Latin-1, and CP1252 for text documents.
3. **Structured DOCX Traversal**: Extracts both standard paragraphs and embedded table cells to capture resume formats using table-based column layouts.

---

## 3. Skill Taxonomy & Canonicalization Engine

The platform implements a comprehensive **1,000+ skill taxonomy** (`ai-service/app/services/taxonomy.py`) spanning 8 major domains:

1. **Backend & Systems**: Python, Go, Rust, C++, Java, Node.js, FastAPI, Django, Spring Boot, Express, NestJS, gRPC, REST, GraphQL, WebSockets, Kafka, RabbitMQ, Celery.
2. **Frontend & Mobile**: React, Next.js, Vue, Svelte, Angular, TypeScript, JavaScript, HTML5, CSS3, Tailwind CSS, React Native, Flutter, Swift, Kotlin, Redux, TanStack Query.
3. **Data & Databases**: PostgreSQL, MySQL, SQLite, MongoDB, Redis, Cassandra, Elasticsearch, DynamoDB, Neo4j, ClickHouse, BigQuery, Snowflake.
4. **DevOps & Cloud**: Docker, Kubernetes, AWS, GCP, Azure, Terraform, Ansible, CI/CD, GitHub Actions, Helm, Prometheus, Grafana, Nginx.
5. **AI / ML & LLMs**: PyTorch, TensorFlow, Scikit-Learn, HuggingFace, LangChain, LlamaIndex, OpenAI, FastEmbed, FAISS, Pinecone, ChromaDB, RAG, LoRA, Fine-tuning, Vector Embeddings.
6. **Architecture & Paradigms**: Microservices, Event-Driven Architecture, Domain-Driven Design (DDD), CQRS, Clean Architecture, Distributed Systems, High Availability, Fault Tolerance.
7. **Testing & QA**: PyTest, Jest, Mocha, Cypress, Playwright, Selenium, TDD, BDD, Locust, Postman.
8. **Management & Workflow**: Agile, Scrum, Kanban, JIRA, Git, CI/CD, Technical Leadership, Mentorship.

### Canonical Alias Normalization

Raw candidate resumes contain dozens of lexical variations. The taxonomy normalizes these to canonical identifiers:

| Raw Resume Variant | Canonical Normalized Skill | Category |
| :--- | :--- | :--- |
| `k8s`, `kube`, `k8` | `Kubernetes` | DevOps & Cloud |
| `ts`, `type script` | `TypeScript` | Frontend & Mobile |
| `js`, `es6`, `javascript` | `JavaScript` | Frontend & Mobile |
| `react.js`, `reactjs` | `React` | Frontend & Mobile |
| `nextjs`, `next.js` | `Next.js` | Frontend & Mobile |
| `postgres`, `pgsql` | `PostgreSQL` | Data & Databases |
| `mongo`, `mongodb` | `MongoDB` | Data & Databases |
| `golang` | `Go` | Backend & Systems |
| `fast api` | `FastAPI` | Backend & Systems |
| `amazon web services` | `AWS` | DevOps & Cloud |
| `google cloud`, `gcp` | `GCP` | DevOps & Cloud |
| `large language models` | `LLMs` | AI / ML & LLMs |

---

## 4. Structured Candidate Extraction

Extracted raw text is converted into a validated Pydantic model (`CandidateProfile`):

```python
class CandidateProfile(BaseModel):
    name: str = "Candidate"
    email: Optional[str] = None
    phone: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    summary: str = ""
    target_role: Optional[str] = None
    seniority_level: Optional[str] = None
    years_of_experience: float = 0.0
    skills: list[str] = Field(default_factory=list)
    skills_by_category: dict[str, list[str]] = Field(default_factory=dict)
    experience: list[WorkExperience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    leadership_signals: list[str] = Field(default_factory=list)
    quantified_impact_ratio: float = 0.0
    action_verb_count: int = 0
```

### Extraction Heuristics:
- **Years of Experience**: Computed through regex date span extraction (e.g. `2021 - Present`, `Jan 2019 - Dec 2022`) aggregating non-overlapping months.
- **Quantified Bullet Ratio**: Checks bullet points for measurable metrics (`%`, `ms`, `X`, `$`, `M`, `k`, `users`, `QPS`).
- **Leadership Signals**: Scans for proactive ownership terms (`architected`, `led`, `mentored`, `spearheaded`, `founded`, `scaled`).

---

## 5. RAG Pipeline & Groundedness Verification

The Retrieval-Augmented Generation service (`ai-service/app/services/rag.py`) guarantees accurate, citation-backed answers:

1. **Structure-Aware Chunking**: Chunks text into 400-character windows with an 80-character overlap, respecting sentence boundaries.
2. **Dense Vector Indexing**: Each chunk is embedded and stored in the persistent SQLite database with metadata (`chunk_id`, `source_id`, `start_char`, `end_char`).
3. **Top-K Vector Retrieval**: Fast cosine ranking retrieves the top relevant chunks for any candidate question.
4. **Citation Attribution**: Every statement in the generated answer references the specific chunk source ID and confidence score.
5. **Groundedness Verification**: Computes token overlap and entity co-occurrence between the synthesized answer and retrieved source chunks:
   $$\text{GroundednessScore} = \frac{|\text{Tokens}(\text{Answer}) \cap \text{Tokens}(\text{RetrievedChunks})|}{|\text{Tokens}(\text{Answer})|}$$
   If $\text{GroundednessScore} \ge 0.65$, the answer is certified as grounded (`is_grounded: true`).
