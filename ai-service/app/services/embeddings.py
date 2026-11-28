import numpy as np
from typing import List, Union
from fastembed import TextEmbedding
from app.config import settings
import logging

logger = logging.getLogger(__name__)

BGE_QUERY_PREFIX = "Represent this sentence for searching relevant passages: "


class EmbeddingService:
    def __init__(self):
        self.model_name = settings.EMBEDDING_MODEL_NAME
        self._model = None

    @property
    def model(self) -> TextEmbedding:
        if self._model is None:
            logger.info(f"Loading dense embedding model: {self.model_name}")
            self._model = TextEmbedding(model_name=self.model_name)
        return self._model

    def embed_text(self, text: str) -> List[float]:
        """
        Generates a 384-dimensional dense semantic vector for a passage/document.
        """
        clean_text = text.strip() if text else "empty"
        embeddings_gen = self.model.embed([clean_text])
        embedding_arr = list(embeddings_gen)[0]
        return embedding_arr.tolist()

    def embed_query(self, query: str) -> List[float]:
        """
        Generates a 384-dimensional dense vector for a search query using the
        required BGE instruction prefix (queries only, never passages).
        """
        clean_query = query.strip() if query else "empty"
        prefixed = f"{BGE_QUERY_PREFIX}{clean_query}"
        embeddings_gen = self.model.embed([prefixed])
        embedding_arr = list(embeddings_gen)[0]
        return embedding_arr.tolist()

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        """
        Generates dense semantic embeddings for a batch of texts.
        """
        if not texts:
            return []
        clean_texts = [t.strip() if t and t.strip() else "empty" for t in texts]
        embeddings_gen = self.model.embed(clean_texts)
        return [arr.tolist() for arr in embeddings_gen]

    @staticmethod
    def cosine_similarity(vec_a: Union[List[float], np.ndarray], vec_b: Union[List[float], np.ndarray]) -> float:
        """
        Computes exact cosine similarity between two dense vectors:
        sim = (A . B) / (||A|| * ||B||)
        Bounded between -1.0 and 1.0.
        """
        a = np.array(vec_a, dtype=np.float32)
        b = np.array(vec_b, dtype=np.float32)
        
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        
        if norm_a == 0.0 or norm_b == 0.0:
            return 0.0
            
        dot = np.dot(a, b)
        sim = float(dot / (norm_a * norm_b))
        return max(-1.0, min(1.0, sim))

embedding_service = EmbeddingService()
