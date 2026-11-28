import io
import re
from typing import Tuple, List, Optional
from pypdf import PdfReader
from pypdf.errors import PdfReadError
import docx
from app.models.candidate import CandidateExtractionResult, CandidateProfile, CandidateContact

class DocumentParserService:
    @staticmethod
    def extract_text_from_pdf(content_bytes: bytes) -> Tuple[str, bool, bool, List[str]]:
        """
        Extracts genuine text from a PDF document using pypdf.
        Returns: (extracted_text, is_scanned, ocr_required, warnings)
        """
        warnings = []
        is_scanned = False
        ocr_required = False
        
        try:
            stream = io.BytesIO(content_bytes)
            reader = PdfReader(stream)
            
            if reader.is_encrypted:
                try:
                    # Attempt empty password decryption
                    decrypted = reader.decrypt("")
                    if decrypted == 0:
                        return "", False, False, ["Document is password-encrypted and cannot be parsed."]
                except Exception:
                    return "", False, False, ["Encrypted PDF cannot be read without password."]

            pages_text = []
            num_pages = len(reader.pages)
            
            if num_pages == 0:
                is_scanned = True
                ocr_required = True
                warnings.append("PDF contains 0 readable text pages. OCR or valid document structure required.")
                return "", is_scanned, ocr_required, warnings

            for idx, page in enumerate(reader.pages):
                page_text = page.extract_text() or ""
                pages_text.append(page_text.strip())

            full_text = "\n\n".join(pages_text).strip()
            
            # Scanned document detection:
            # If word count across all pages is under 15 words, or average chars per page < 40
            words = re.findall(r"\b[A-Za-z0-9+#.-]{2,}\b", full_text)
            if len(words) < 15 or (len(full_text) / max(1, num_pages)) < 40:
                is_scanned = True
                ocr_required = True
                warnings.append(
                    f"Scanned document detected ({num_pages} pages, {len(words)} readable words). "
                    "This PDF appears to be an image-only scan. Optical Character Recognition (OCR) is required to parse."
                )
                return full_text, is_scanned, ocr_required, warnings

            # Clean up whitespace and non-printable control characters
            cleaned_text = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]", " ", full_text)
            cleaned_text = re.sub(r"[ \t]+", " ", cleaned_text)
            cleaned_text = re.sub(r"\n{3,}", "\n\n", cleaned_text)

            return cleaned_text, is_scanned, ocr_required, warnings

        except PdfReadError as e:
            return "", False, False, [f"Malformed or unreadable PDF structure: {str(e)}"]
        except Exception as e:
            return "", False, False, [f"Failed to parse PDF document: {str(e)}"]

    @staticmethod
    def extract_text_from_docx(content_bytes: bytes) -> Tuple[str, List[str]]:
        """
        Extracts genuine text from a Microsoft Word .docx archive.
        """
        warnings = []
        try:
            stream = io.BytesIO(content_bytes)
            doc = docx.Document(stream)
            
            paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
            
            # Also extract text from any tables in the resume (common in formatted CVs)
            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_cells:
                        paragraphs.append(" | ".join(row_cells))

            full_text = "\n\n".join(paragraphs).strip()
            
            if not full_text:
                warnings.append("DOCX document appears to be empty or contains unsupported embedded elements.")

            return full_text, warnings
        except Exception as e:
            return "", [f"Failed to parse DOCX document: {str(e)}"]

    @staticmethod
    def extract_text_from_txt(content_bytes: bytes) -> Tuple[str, List[str]]:
        warnings = []
        try:
            text = content_bytes.decode("utf-8")
        except UnicodeDecodeError:
            try:
                text = content_bytes.decode("latin-1")
                warnings.append("Document decoded using Latin-1 fallback.")
            except Exception as e:
                return "", [f"Encoding error: {str(e)}"]
        
        return text.strip(), warnings

    def parse_document(self, content_bytes: bytes, filename: str, mime_type: str) -> Tuple[str, bool, bool, List[str]]:
        filename_lower = filename.lower()
        
        if mime_type == "application/pdf" or filename_lower.endswith(".pdf"):
            return self.extract_text_from_pdf(content_bytes)
        elif (
            mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document" 
            or filename_lower.endswith(".docx")
        ):
            text, warnings = self.extract_text_from_docx(content_bytes)
            return text, False, False, warnings
        elif mime_type == "text/plain" or filename_lower.endswith(".txt"):
            text, warnings = self.extract_text_from_txt(content_bytes)
            return text, False, False, warnings
        else:
            return "", False, False, [f"Unsupported document format: {mime_type or filename}"]

parser_service = DocumentParserService()
