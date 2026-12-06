import io
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import List, Tuple

import docx
from pypdf import PdfReader
from pypdf.errors import PdfReadError


class DocumentParserService:
    @staticmethod
    def _clean_text(text: str) -> str:
        cleaned = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]", " ", text)
        cleaned = re.sub(r"[ \t]+", " ", cleaned)
        cleaned = re.sub(r" *\n *", "\n", cleaned)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        return cleaned.strip()

    @staticmethod
    def _extract_page_column_aware(page) -> str:
        """
        Extracts text from a PDF page, separating two-column layouts when text runs
        cluster into distinct left and right columns so lines do not interleave.
        """
        runs: List[Tuple[float, float, str]] = []
        try:
            page_width = float(page.mediabox.width or 612.0)

            def visitor(text: str, _cm, tm, _font_dict, _font_size):
                if not text or not text.strip():
                    return
                x = float(tm[4])
                y = float(tm[5])
                runs.append((x, y, text))

            page.extract_text(visitor_text=visitor)
        except Exception:
            return (page.extract_text() or "").strip()

        if not runs:
            return (page.extract_text() or "").strip()

        # Check if page has a genuine two-column split around the horizontal midpoint
        mid_x = page_width * 0.45
        left_runs = [r for r in runs if r[0] < mid_x - 15]
        right_runs = [r for r in runs if r[0] >= mid_x + 15]

        # Detect two-column layout: substantial text on both sides & distinct vertical ranges
        is_two_column = False
        if len(left_runs) >= 6 and len(right_runs) >= 6:
            left_ys = [round(r[1] / 6.0) for r in left_runs]
            right_ys = [round(r[1] / 6.0) for r in right_runs]
            overlap_ys = set(left_ys) & set(right_ys)
            # Multiple shared Y-bands with substantial characters on both sides indicates columns
            if len(overlap_ys) >= 3:
                is_two_column = True

        if not is_two_column:
            return (page.extract_text() or "").strip()

        def group_lines(col_runs: List[Tuple[float, float, str]]) -> str:
            # Sort top-to-bottom (descending Y), then left-to-right (ascending X)
            sorted_runs = sorted(col_runs, key=lambda r: (-round(r[1] / 4.0), r[0]))
            lines: List[str] = []
            cur_y: float | None = None
            cur_parts: List[str] = []
            for _x, y, txt in sorted_runs:
                if cur_y is None or abs(y - cur_y) <= 4.0:
                    cur_parts.append(txt.strip())
                    if cur_y is None:
                        cur_y = y
                else:
                    line = " ".join(p for p in cur_parts if p).strip()
                    if line:
                        lines.append(line)
                    cur_y = y
                    cur_parts = [txt.strip()]
            if cur_parts:
                line = " ".join(p for p in cur_parts if p).strip()
                if line:
                    lines.append(line)
            return "\n".join(lines)

        left_text = group_lines([r for r in runs if r[0] < mid_x])
        right_text = group_lines([r for r in runs if r[0] >= mid_x])
        return "\n\n".join(part for part in (left_text, right_text) if part).strip()

    @staticmethod
    def try_ocr_pdf(content_bytes: bytes) -> Tuple[str, List[str]]:
        """Optional local OCR fallback when pdftoppm + tesseract are installed."""
        pdftoppm = shutil.which("pdftoppm")
        tesseract = shutil.which("tesseract")
        if not pdftoppm or not tesseract:
            return "", []

        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp_path = Path(tmpdir)
                pdf_file = tmp_path / "input.pdf"
                pdf_file.write_bytes(content_bytes)
                img_prefix = tmp_path / "page"
                subprocess.run(
                    [pdftoppm, "-png", "-r", "200", str(pdf_file), str(img_prefix)],
                    check=True,
                    capture_output=True,
                    timeout=20,
                )
                page_texts: List[str] = []
                for img_path in sorted(tmp_path.glob("page-*.png")):
                    proc = subprocess.run(
                        [tesseract, str(img_path), "stdout", "--psm", "6"],
                        check=True,
                        capture_output=True,
                        text=True,
                        timeout=20,
                    )
                    if proc.stdout.strip():
                        page_texts.append(proc.stdout.strip())
                ocr_text = "\n\n".join(page_texts).strip()
                if ocr_text:
                    return ocr_text, ["Text extracted via local OCR fallback from scanned PDF."]
        except Exception:
            return "", []
        return "", []

    @staticmethod
    def extract_text_from_pdf(content_bytes: bytes) -> Tuple[str, bool, bool, List[str]]:
        """
        Extracts genuine text from a PDF document using pypdf (with column-aware visitor).
        Returns: (extracted_text, is_scanned, ocr_required, warnings)
        """
        warnings: List[str] = []
        is_scanned = False
        ocr_required = False

        try:
            stream = io.BytesIO(content_bytes)
            reader = PdfReader(stream)

            if reader.is_encrypted:
                try:
                    decrypted = reader.decrypt("")
                    if decrypted == 0:
                        return "", False, False, ["Document is password-encrypted and cannot be parsed."]
                except Exception:
                    return "", False, False, ["Encrypted PDF cannot be read without password."]

            num_pages = len(reader.pages)
            if num_pages == 0:
                is_scanned = True
                ocr_required = True
                warnings.append("PDF contains 0 readable pages. Optical Character Recognition (OCR) is required.")
                return "", is_scanned, ocr_required, warnings

            pages_text: List[str] = []
            for page in reader.pages:
                page_text = DocumentParserService._extract_page_column_aware(page)
                if page_text:
                    pages_text.append(page_text)

            full_text = "\n\n".join(pages_text).strip()
            words = re.findall(r"\b[A-Za-z0-9+#.-]{2,}\b", full_text)

            if len(words) < 15 or (len(full_text) / max(1, num_pages)) < 40:
                is_scanned = True
                ocr_text, ocr_warnings = DocumentParserService.try_ocr_pdf(content_bytes)
                ocr_words = re.findall(r"\b[A-Za-z0-9+#.-]{2,}\b", ocr_text)
                if len(ocr_words) >= 15:
                    return DocumentParserService._clean_text(ocr_text), True, False, ocr_warnings
                ocr_required = True
                warnings.append(
                    f"Scanned document detected ({num_pages} pages, {len(words)} readable words). "
                    "This PDF appears to be an image-only scan. Optical Character Recognition (OCR) is required to parse."
                )
                return full_text, is_scanned, ocr_required, warnings

            return DocumentParserService._clean_text(full_text), is_scanned, ocr_required, warnings

        except PdfReadError as e:
            return "", False, False, [f"Malformed or unreadable PDF structure: {str(e)}"]
        except Exception as e:
            return "", False, False, [f"Failed to parse PDF document: {str(e)}"]

    @staticmethod
    def extract_text_from_docx(content_bytes: bytes) -> Tuple[str, List[str]]:
        """Extracts genuine text from DOCX headers, paragraphs, and tables."""
        warnings: List[str] = []
        try:
            stream = io.BytesIO(content_bytes)
            doc = docx.Document(stream)

            blocks: List[str] = []
            for section in doc.sections:
                for hdr in (section.header, section.footer):
                    for p in hdr.paragraphs:
                        t = p.text.strip()
                        if t and t not in blocks:
                            blocks.append(t)

            for p in doc.paragraphs:
                t = p.text.strip()
                if t:
                    blocks.append(t)

            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_cells:
                        blocks.append(" | ".join(row_cells))

            full_text = "\n\n".join(blocks).strip()
            if not full_text:
                warnings.append("DOCX document appears to be empty or contains unsupported embedded elements.")

            return DocumentParserService._clean_text(full_text), warnings
        except Exception as e:
            return "", [f"Failed to parse DOCX document: {str(e)}"]

    @staticmethod
    def extract_text_from_txt(content_bytes: bytes) -> Tuple[str, List[str]]:
        warnings: List[str] = []
        try:
            text = content_bytes.decode("utf-8")
        except UnicodeDecodeError:
            try:
                text = content_bytes.decode("latin-1")
                warnings.append("Document decoded using Latin-1 fallback.")
            except Exception as e:
                return "", [f"Encoding error: {str(e)}"]

        return DocumentParserService._clean_text(text), warnings

    def parse_document(self, content_bytes: bytes, filename: str, mime_type: str) -> Tuple[str, bool, bool, List[str]]:
        filename_lower = filename.lower()

        if mime_type == "application/pdf" or filename_lower.endswith(".pdf"):
            return self.extract_text_from_pdf(content_bytes)
        if (
            mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            or filename_lower.endswith(".docx")
        ):
            text, warnings = self.extract_text_from_docx(content_bytes)
            return text, False, False, warnings
        if mime_type == "text/plain" or filename_lower.endswith(".txt"):
            text, warnings = self.extract_text_from_txt(content_bytes)
            return text, False, False, warnings
        return "", False, False, [f"Unsupported document format: {mime_type or filename}"]


parser_service = DocumentParserService()
