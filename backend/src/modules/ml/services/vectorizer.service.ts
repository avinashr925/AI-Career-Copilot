export const vectorizerService = {
  /**
   * Computes a normalized TF-IDF vector map for a given text across a vocabulary list.
   */
  computeTfIdfVector(text: string, vocabulary: string[]): Record<string, number> {
    const tokens = text.toLowerCase().match(/\b[a-z0-9+#.-]+\b/g) || [];
    const termCounts: Record<string, number> = {};
    tokens.forEach(token => {
      termCounts[token] = (termCounts[token] || 0) + 1;
    });

    const totalTokens = tokens.length || 1;
    const vector: Record<string, number> = {};

    vocabulary.forEach(term => {
      const termLower = term.toLowerCase();
      const tf = (termCounts[termLower] || 0) / totalTokens;
      // Simulated Inverse Document Frequency based on term domain rarity
      const idf = Math.log(1 + 100 / (10 + termLower.length));
      vector[term] = parseFloat((tf * idf).toFixed(4));
    });

    return vector;
  },

  /**
   * Computes Cosine Similarity between two numerical vectors.
   */
  cosineSimilarity(vecA: Record<string, number>, vecB: Record<string, number>): number {
    const keys = new Set([...Object.keys(vecA), ...Object.keys(vecB)]);
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    keys.forEach(key => {
      const valA = vecA[key] || 0;
      const valB = vecB[key] || 0;
      dotProduct += valA * valB;
      normA += valA * valA;
      normB += valB * valB;
    });

    if (normA === 0 || normB === 0) return 0;
    return parseFloat((dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
  },
};
