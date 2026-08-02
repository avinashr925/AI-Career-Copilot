# Production RAG Platform Documentation

## Overview

The Retrieval-Augmented Generation (RAG) system enables intelligent, contextual Q&A over candidate career documents, resumes, and interview strategies.

## Key Features

1. **Section-Aware Recursive Chunking (`chunker.service.ts`)**:
   - Parses document text into overlapping character chunks (400 characters, 50-char overlap) while identifying section header boundaries.
2. **Vector Index Store (`vectorStore.service.ts`)**:
   - Indexes text chunks into vector space using TF-IDF term weighting over domain vocabulary terms.
3. **Contextual Retrieval & Synthesis (`ragEngine.service.ts`)**:
   - Performs similarity search to retrieve top-k matching chunks.
   - Synthesizes responses using candidate profile parameters and appends inline source attribution tags (`[Source: Resume Document]`).
4. **Persistent Conversational Memory (`RagChat.model.ts`)**:
   - Stores chat history in MongoDB per user session.
