import io
import pytest
from pypdf import PdfWriter
from app.services.parser import parser_service

def test_extract_text_from_plain_text():
    sample = b"Senior Python and Backend Engineer with 5 years experience in FastAPI and PostgreSQL."
    text, is_scanned, ocr_required, warnings = parser_service.parse_document(
        sample, filename="resume.txt", mime_type="text/plain"
    )
    assert "FastAPI" in text
    assert not is_scanned
    assert not ocr_required

def test_scanned_pdf_detection():
    # Valid PDF with 1 page containing no extractable text layer (representing scanned image PDF)
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    stream = io.BytesIO()
    writer.write(stream)
    scanned_pdf_bytes = stream.getvalue()

    text, is_scanned, ocr_required, warnings = parser_service.extract_text_from_pdf(scanned_pdf_bytes)
    assert is_scanned is True
    assert ocr_required is True
    assert any("Optical Character Recognition" in w for w in warnings)
    # Never injects fake fallback data
    assert "candidate@careercopilot.ai" not in text

def test_malformed_pdf_error_handling():
    malformed_pdf = b"%PDF-1.4 corrupted stream without trailer or startxref"
    text, is_scanned, ocr_required, warnings = parser_service.extract_text_from_pdf(malformed_pdf)
    assert is_scanned is False
    assert ocr_required is False
    assert any("Malformed" in w for w in warnings)
