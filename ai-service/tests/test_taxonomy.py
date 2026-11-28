import pytest
from app.services.taxonomy import taxonomy_service

def test_canonical_normalization():
    assert taxonomy_service.get_canonical_name("js") == "JavaScript"
    assert taxonomy_service.get_canonical_name("postgres") == "PostgreSQL"
    assert taxonomy_service.get_canonical_name("node") == "Node.js"
    assert taxonomy_service.get_canonical_name("k8s") == "Kubernetes"
    assert taxonomy_service.get_canonical_name("fastapi") == "FastAPI"
    assert taxonomy_service.get_canonical_name("py") == "Python"

def test_extraction_from_resume_text():
    text = """
    Software Engineer with expertise in JS, Node, Postgres, and Docker.
    Built enterprise RAG copilot pipelines using LangChain and PyTorch.
    """
    skills = taxonomy_service.extract_and_normalize_from_text(text)
    canon_names = [s.canonical_name for s in skills]
    assert "JavaScript" in canon_names
    assert "Node.js" in canon_names
    assert "PostgreSQL" in canon_names
    assert "Docker" in canon_names
    assert "RAG" in canon_names
    assert "PyTorch" in canon_names
