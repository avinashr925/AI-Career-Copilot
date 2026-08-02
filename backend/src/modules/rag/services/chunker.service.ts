export interface TextChunk {
  id: string;
  text: string;
  metadata: {
    source: string;
    section?: string;
    chunkIndex: number;
    charCount: number;
  };
}

export const chunkerService = {
  splitText(text: string, chunkSize = 400, overlap = 50, source = "Resume"): TextChunk[] {
    const cleanText = text.replace(/\r\n/g, "\n").trim();
    if (!cleanText) return [];

    // Split by logical section headers or paragraphs if possible
    const sections = cleanText.split(/\n(?=[A-Z\s]{4,}:|\n)/);
    const chunks: TextChunk[] = [];
    let index = 0;

    for (const section of sections) {
      const sectionLines = section.split("\n");
      const potentialHeader = sectionLines[0]?.trim() || "General";
      const sectionName = potentialHeader.length < 30 ? potentialHeader : "General";

      let start = 0;
      const sectionText = section.replace(/\s+/g, " ").trim();

      while (start < sectionText.length) {
        const end = Math.min(start + chunkSize, sectionText.length);
        const chunkText = sectionText.slice(start, end);

        chunks.push({
          id: `chunk_${index}`,
          text: chunkText,
          metadata: {
            source,
            section: sectionName,
            chunkIndex: index,
            charCount: chunkText.length,
          },
        });
        index++;
        start += chunkSize - overlap;
      }
    }

    return chunks;
  },
};
