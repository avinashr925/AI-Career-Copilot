import pytest
from app.services.embeddings import embedding_service

def test_embedding_dimension_and_type():
    vec = embedding_service.embed_text("Software Engineer with Python and FastAPI")
    assert isinstance(vec, list)
    assert len(vec) == 384
    assert all(isinstance(x, float) for x in vec)

def test_cosine_similarity():
    vec_a = embedding_service.embed_text("Distributed systems engineer working with Go and Kubernetes")
    vec_b = embedding_service.embed_text("Backend microservices infrastructure in Golang and K8s")
    vec_c = embedding_service.embed_text("Pastry chef baking sourdough bread and croissants")

    sim_ab = embedding_service.cosine_similarity(vec_a, vec_b)
    sim_ac = embedding_service.cosine_similarity(vec_a, vec_c)

    assert sim_ab > sim_ac
    assert 0.0 <= sim_ab <= 1.0
