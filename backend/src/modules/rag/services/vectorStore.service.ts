import { TextChunk } from "./chunker.service";
import { vectorizerService } from "@modules/ml/services/vectorizer.service";

interface IndexedChunk extends TextChunk {
  vector: Record<string, number>;
}

const GLOBAL_VOCAB = [
  "javascript", "typescript", "react", "next.js", "node.js", "express", "mongodb",
  "postgresql", "system", "design", "architecture", "microservices", "docker",
  "kubernetes", "aws", "resume", "experience", "education", "leadership", "scale"
];

const indexStore = new Map<string, IndexedChunk[]>();

export const vectorStoreService = {
  indexUserDocuments(userId: string, chunks: TextChunk[]) {
    const indexed: IndexedChunk[] = chunks.map(chunk => ({
      ...chunk,
      vector: vectorizerService.computeTfIdfVector(chunk.text, GLOBAL_VOCAB),
    }));
    indexStore.set(userId, indexed);
  },

  similaritySearch(userId: string, query: string, topK = 3): Array<{ chunk: TextChunk; score: number }> {
    const userChunks = indexStore.get(userId) || [];
    const queryVector = vectorizerService.computeTfIdfVector(query, GLOBAL_VOCAB);

    const scored = userChunks.map((chunk: IndexedChunk) => {
      const score = vectorizerService.cosineSimilarity(queryVector, chunk.vector);
      return { chunk, score };
    });

    scored.sort((a: { score: number }, b: { score: number }) => b.score - a.score);
    return scored.slice(0, topK);
  },
};
