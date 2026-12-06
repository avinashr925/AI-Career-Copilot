# Resume Parsing & Canonical Profile Design

## 1. Document Extraction Pipeline (`ai-service/app/services/parser.py`)
Supported upload formats (validated by file signature in `backend/src/modules/profile/upload/fileSignature.ts` and capped at 5 MB):
- **PDF**: Extracted via `pypdf` using a custom coordinate visitor (`_extract_pdf_page_layout_aware`) that separates two-column layouts (`x < mid_x` vs `x >= mid_x`) when horizontal text clusters clearly across a vertical split, preventing left/right columns from interleaving across lines.
- **Scanned PDF Detection & OCR**: If a PDF has pages with very low extracted character yield and image XObjects present, `parser_service` flags `is_scanned=True`. If `pdftoppm` and `tesseract` are installed in the runtime environment, an optional OCR pass runs; otherwise `ocr_required=True` and `status="ocr_required"` are returned clearly instead of fake fallback text.
- **DOCX**: Extracted via `python-docx` across section headers, footers, paragraphs, and table cells in document order.
- **TXT / Plain Text**: Decoded via UTF-8/Latin-1 safely.

## 2. Structured Extraction & Anti-Fabrication (`ai-service/app/services/candidate_extractor.py`)
- Strict `_match_section_header()` recognizes resume section titles on standalone or colon-prefixed lines.
- **Zero Fabrication Guarantee**: Does not invent default names (`"Candidate"`), generic professional summaries, or fallback role titles when absent from the document (`contact.name` and `experience_level` default to `None` when genuinely unknown).
- **Taxonomy & Categorization**: `ai-service/app/services/taxonomy.py` normalizes canonical skills across 6 categories (`Programming Languages`, `Frameworks & Libraries`, `Databases & Storage`, `Cloud & DevOps`, `AI / ML & Data`, `Developer Tools`). Safe boundary matching prevents false positives on short tokens such as `Go` inside English words.
- **Experience & Multi-Degree Education**:
  - `normalize_date_str()` handles `MM/YYYY`, `Month YYYY`, `'22 - '24`, and seasonal formats (`Summer 2019`).
  - `compute_experience_years()` merges overlapping `(start_month, end_month)` intervals so overlapping jobs or internships are not double-counted (mirrored in Node.js via `backend/src/utils/experienceDuration.ts`).
  - `parse_education_blocks()` preserves multiple degrees (e.g., B.Tech + M.S.), branches, GPAs, graduation years, and coursework.
- **Async LLM Augmentation with Verification**: `extract_candidate_profile_async()` merges deterministic extraction with structured LLM extraction when an API key is available, verifying that any LLM-added skills actually appear in the source text to block hallucinated skills.
- **Confidence & Review Workflow**: Outputs `parsing_confidence`, per-section confidences, `missing_fields`, and `extraction_method`. In `frontend/src/app/resumes/page.tsx`, users can review parsed sections, edit fields manually, and save them back (`PATCH /api/v1/resumes/:id/sections`), which synchronizes canonical skills/education to `User.onboarding` and re-indexes RAG chunks.
