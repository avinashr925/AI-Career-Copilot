import io
from pathlib import Path
from typing import List, Tuple

import docx
import pytest
from pypdf import PdfReader, PdfWriter

from app.services.candidate_extractor import candidate_extractor, compute_experience_years
from app.services.parser import parser_service

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures" / "resumes"


def _escape_pdf_text(s: str) -> str:
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_text_pdf(pages: List[List[Tuple[float, float, str]]]) -> bytes:
    """
    Build a standards-compliant multi-page / multi-column PDF 1.4 in pure Python
    using Helvetica Type1 font and explicit Tm (x, y) positioning.
    """
    objects: List[bytes] = []
    # Obj 1: Catalog, Obj 2: Pages, Obj 3: Font
    page_obj_nums: List[int] = []
    next_obj = 4
    page_entries: List[Tuple[int, int, bytes]] = []

    for page_lines in pages:
        content_lines = ["BT", "/F1 10 Tf"]
        for x, y, text in page_lines:
            safe = _escape_pdf_text(text)
            content_lines.append(f"1 0 0 1 {x:.1f} {y:.1f} Tm ({safe}) Tj")
        content_lines.append("ET")
        stream_bytes = "\n".join(content_lines).encode("latin-1", errors="replace")
        page_id = next_obj
        content_id = next_obj + 1
        next_obj += 2
        page_obj_nums.append(page_id)
        page_entries.append((page_id, content_id, stream_bytes))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_nums)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>\nendobj\n".encode())
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    for page_id, content_id, stream_bytes in page_entries:
        objects.append(
            f"{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n".encode()
        )
        objects.append(
            f"{content_id} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode()
            + stream_bytes
            + b"\nendstream\nendobj\n"
        )

    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(buf.tell())
        buf.write(obj)
    xref_pos = buf.tell()
    buf.write(f"xref\n0 {len(offsets)}\n".encode())
    buf.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.write(f"{off:010d} 00000 n \n".encode())
    buf.write(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode())
    return buf.getvalue()


def test_extract_text_from_plain_text():
    sample = b"Senior Python and Backend Engineer with 5 years experience in FastAPI and PostgreSQL."
    text, is_scanned, ocr_required, warnings = parser_service.parse_document(
        sample, filename="resume.txt", mime_type="text/plain"
    )
    assert "FastAPI" in text
    assert not is_scanned
    assert not ocr_required


def test_scanned_pdf_detection():
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    stream = io.BytesIO()
    writer.write(stream)
    scanned_pdf_bytes = stream.getvalue()

    text, is_scanned, ocr_required, warnings = parser_service.extract_text_from_pdf(scanned_pdf_bytes)
    assert is_scanned is True
    assert ocr_required is True
    assert any("Optical Character Recognition" in w for w in warnings)
    assert "candidate@careercopilot.ai" not in text


def test_malformed_pdf_error_handling():
    malformed_pdf = b"%PDF-1.4 corrupted stream without trailer or startxref"
    text, is_scanned, ocr_required, warnings = parser_service.extract_text_from_pdf(malformed_pdf)
    assert text == ""
    assert is_scanned is False
    assert ocr_required is False
    assert any("Malformed" in w for w in warnings)


def test_candidate_extractor_does_not_fabricate_missing_fields():
    res = candidate_extractor.extract_candidate_profile("Jane Doe\njane@gmail.com\nSkills: Python")
    profile = res.profile
    assert profile.contact.name == "Jane Doe"
    assert profile.contact.email == "jane@gmail.com"
    assert profile.contact.portfolio is None
    assert profile.summary == ""
    assert profile.education == []
    assert profile.experience == []
    assert profile.experience_level is None
    assert profile.years_of_experience == 0.0
    assert "education" in res.missing_fields
    assert "experience" in res.missing_fields


def test_standard_one_page_pdf_resume():
    pdf_bytes = build_text_pdf([[
        (50, 740, "Alex Mercer"),
        (50, 725, "alex.mercer@example.dev | +1-415-555-0199 | San Francisco, CA"),
        (50, 710, "https://github.com/alexmercer | https://linkedin.com/in/alexmercer"),
        (50, 685, "SUMMARY"),
        (50, 670, "Backend engineer specializing in distributed APIs and PostgreSQL."),
        (50, 645, "EXPERIENCE"),
        (50, 630, "Backend Engineer | Acme Cloud | Jan 2022 - Present"),
        (50, 615, "- Built FastAPI microservices reducing P99 latency by 42% across 50k users."),
        (50, 600, "- Migrated vector search workloads to PostgreSQL pgvector and Redis."),
        (50, 575, "EDUCATION"),
        (50, 560, "B.S. in Computer Science | State University | 2018 - 2022 | GPA: 3.85/4.0"),
        (50, 545, "Relevant Coursework: Distributed Systems, Databases, Algorithms"),
        (50, 520, "SKILLS"),
        (50, 505, "Python, TypeScript, FastAPI, PostgreSQL, Redis, Docker, Git, AWS"),
    ]])
    text, is_scanned, ocr_required, _ = parser_service.parse_document(
        pdf_bytes, "alex_resume.pdf", "application/pdf"
    )
    assert not is_scanned and not ocr_required
    res = candidate_extractor.extract_candidate_profile(text)
    p = res.profile
    assert p.contact.name == "Alex Mercer"
    assert p.contact.email == "alex.mercer@example.dev"
    assert p.contact.location == "San Francisco, CA"
    assert p.contact.github == "https://github.com/alexmercer"
    assert p.contact.linkedin == "https://linkedin.com/in/alexmercer"
    assert "distributed APIs" in p.summary
    assert len(p.experience) == 1
    assert p.experience[0].company == "Acme Cloud"
    assert p.experience[0].start_date == "2022-01"
    assert p.experience[0].end_date == "Present"
    assert len(p.experience[0].quantified_impact) == 1
    assert len(p.education) == 1
    assert p.education[0].branch == "Computer Science"
    assert p.education[0].graduation_year == "2022"
    assert p.education[0].gpa == "3.85/4.0"
    assert "Algorithms" in p.education[0].relevant_coursework
    assert "PostgreSQL" in p.categorized_skills["databases"]
    assert res.parsing_confidence >= 0.8


def test_two_page_technical_resume_with_projects_and_awards():
    pdf_bytes = build_text_pdf([
        [
            (50, 740, "Priya Nair"),
            (50, 725, "priya.nair@example.org | Bengaluru, India"),
            (50, 700, "EXPERIENCE"),
            (50, 685, "Senior ML Engineer | VectorLabs | 01/2021 - 06/2024"),
            (50, 670, "- Deployed RAG pipeline with PyTorch and FAISS serving 200k requests/day."),
            (50, 645, "PROJECTS"),
            (50, 630, "OpenSearch Copilot | https://github.com/priya/copilot"),
            (50, 615, "- Hybrid retrieval with BM25 and dense vectors improving nDCG by 18%."),
            (50, 600, "Distributed Rate Limiter | Go, Redis"),
            (50, 585, "- Atomic Lua token bucket handling 10k RPS."),
        ],
        [
            (50, 740, "EDUCATION"),
            (50, 725, "M.S. in Machine Learning | Tech Institute | 2019 - 2021 | GPA: 3.9/4.0"),
            (50, 705, "B.Tech in Computer Science | National College | 2015 - 2019 | CGPA: 9.1/10"),
            (50, 680, "CERTIFICATIONS"),
            (50, 665, "- AWS Certified Machine Learning Specialty"),
            (50, 645, "AWARDS"),
            (50, 630, "- Best Paper Award at Applied NLP Symposium 2023"),
            (50, 605, "PUBLICATIONS"),
            (50, 590, "- Grounded Retrieval for Career Matching, NeurIPS Workshop 2023"),
        ],
    ])
    text, _, _, _ = parser_service.parse_document(pdf_bytes, "two_page.pdf", "application/pdf")
    res = candidate_extractor.extract_candidate_profile(text)
    p = res.profile
    assert p.contact.name == "Priya Nair"
    assert p.contact.location == "Bengaluru, India"
    assert len(p.education) == 2
    assert p.education[0].graduation_year == "2021"
    assert p.education[1].graduation_year == "2019"
    assert len(p.projects) == 2
    assert len(p.projects[0].metrics) == 1
    assert len(p.certifications) == 1
    assert len(p.awards) == 1
    assert len(p.publications) == 1
    assert p.years_of_experience == pytest.approx(3.4, abs=0.2)


def test_multi_column_pdf_extraction_preserves_section_order():
    pdf_bytes = build_text_pdf([[
        # Left column (x=40)
        (40, 740, "Jordan Lee"),
        (40, 720, "jordan.lee@example.io"),
        (40, 690, "SKILLS"),
        (40, 675, "Python, Go, Docker"),
        (40, 660, "Kubernetes, PostgreSQL"),
        (40, 630, "EDUCATION"),
        (40, 615, "B.S. in Software Engineering"),
        (40, 600, "Pacific University, 2020"),
        # Right column (x=320)
        (320, 740, "EXPERIENCE"),
        (320, 720, "Platform Engineer | CloudScale | 2020 - 2023"),
        (320, 705, "- Built CI/CD pipelines with GitHub Actions."),
        (320, 680, "PROJECTS"),
        (320, 665, "KubeWatch | Kubernetes cluster monitor"),
        (320, 650, "- Reduced alert latency by 35%."),
    ]])
    text, _, _, _ = parser_service.parse_document(pdf_bytes, "two_col.pdf", "application/pdf")
    res = candidate_extractor.extract_candidate_profile(text)
    p = res.profile
    assert p.contact.name == "Jordan Lee"
    assert p.contact.email == "jordan.lee@example.io"
    assert len(p.education) == 1
    assert len(p.experience) == 1
    assert p.experience[0].company == "CloudScale"
    assert len(p.projects) == 1


def test_employment_gaps_and_unusual_dates_merge_accurately():
    text = (
        "Samira Patel\n"
        "samira@example.com\n"
        "EXPERIENCE\n"
        "Software Engineer | Alpha Corp | 01/2020 - 01/2021\n"
        "- Built REST APIs in Node.js.\n"
        "Backend Engineer | Beta Inc | '22 - '24\n"
        "- Scaled PostgreSQL cluster.\n"
        "INTERNSHIPS\n"
        "SWE Intern | Gamma Labs | Summer 2019 - Aug 2019\n"
        "- Automated PyTest regression suite.\n"
    )
    res = candidate_extractor.extract_candidate_profile(text)
    p = res.profile
    assert len(p.experience) == 3
    assert any(e.is_internship for e in p.experience)
    # 2020-01..2021-01 (12m) + 2022-01..2024-01 (24m) + 2019-06..2019-08 (2m) = 38m (~3.2 yrs)
    assert p.years_of_experience == pytest.approx(3.2, abs=0.2)
    assert p.summary == ""  # No summary section -> must stay empty


def test_docx_document_extraction():
    doc = docx.Document()
    doc.sections[0].header.paragraphs[0].text = "Elena Rostova | elena@example.dev"
    doc.add_paragraph("SUMMARY")
    doc.add_paragraph("Full-stack engineer focused on TypeScript and Next.js.")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "SKILLS"
    table.cell(0, 1).text = "TypeScript, React, Next.js, Node.js, MongoDB"
    table.cell(1, 0).text = "EDUCATION"
    table.cell(1, 1).text = "B.S. in Computer Science | Metro University | 2021"
    buf = io.BytesIO()
    doc.save(buf)

    text, is_scanned, ocr_required, warnings = parser_service.parse_document(
        buf.getvalue(),
        "resume.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    assert not is_scanned and not ocr_required
    assert "elena@example.dev" in text
    res = candidate_extractor.extract_candidate_profile(text)
    assert res.profile.contact.email == "elena@example.dev"
    assert any(s.canonical_name == "Next.js" for s in res.profile.skills)
