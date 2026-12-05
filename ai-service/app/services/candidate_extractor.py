import re
from typing import List, Optional, Dict, Any, Tuple
from app.models.candidate import (
    CandidateProfile,
    CandidateContact,
    CandidateSkill,
    CandidateExperience,
    CandidateEducation,
    CandidateProject,
    CandidateExtractionResult
)
from app.services.taxonomy import taxonomy_service

class CandidateExtractorService:
    def extract_contact_info(self, text: str) -> CandidateContact:
        lines = [l.strip() for l in text.split("\n") if l.strip()]
        
        # 1. Email extraction (RFC 5322 compliant pattern)
        email_match = re.search(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", text)
        email = email_match.group(0) if email_match else None
        
        # 2. Phone extraction (international or US formats)
        phone_match = re.search(r"(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}", text)
        phone = phone_match.group(0).strip() if phone_match else None
        
        # 3. LinkedIn
        linkedin_match = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/([A-Za-z0-9_-]+)", text, re.IGNORECASE)
        linkedin = f"https://linkedin.com/in/{linkedin_match.group(1)}" if linkedin_match else None
        
        # 4. GitHub
        github_match = re.search(r"(?:https?://)?(?:www\.)?github\.com/([A-Za-z0-9_-]+)", text, re.IGNORECASE)
        github = f"https://github.com/{github_match.group(1)}" if github_match else None
        
        # 5. Portfolio / personal site (never match email domains like @gmail.com)
        portfolio_match = re.search(
            r"(?:https?://(?:www\.)?|www\.)([A-Za-z0-9-]+\.(?:io|dev|me|tech|com|org|net)(?:/[^\s]*)?)",
            text,
            re.IGNORECASE,
        )
        portfolio = None
        if (
            portfolio_match
            and "linkedin" not in portfolio_match.group(0).lower()
            and "github" not in portfolio_match.group(0).lower()
        ):
            portfolio = portfolio_match.group(0)
            if not portfolio.startswith("http"):
                portfolio = f"https://{portfolio}"
                
        # 6. Candidate Name
        # In standardized resumes, the name is typically on line 1 or 2, without email/phone/urls
        name = "Candidate"
        for line in lines[:5]:
            # Filter out lines that look like contact info, titles, or headers
            if (
                len(line) < 45
                and not any(c in line for c in ["@", "http", "www.", "/", "\\", ":", "|"])
                and not re.search(r"\b(resume|curriculum|vitae|page|engineer|developer|experience|education)\b", line, re.I)
                and re.search(r"^[A-Z][a-z]+(\s+[A-Z][a-z]+)+", line)
            ):
                name = line.strip()
                break
        
        # If no regex match on standard formatting, fallback to first non-contact line
        if name == "Candidate" and lines:
            first_line = lines[0]
            if len(first_line) < 40 and "@" not in first_line and "http" not in first_line:
                name = first_line

        return CandidateContact(
            name=name,
            email=email,
            phone=phone,
            linkedin=linkedin,
            github=github,
            portfolio=portfolio
        )

    def extract_sections(self, text: str) -> Dict[str, List[str]]:
        """
        Partitions resume text into semantic section blocks by identifying common headers.
        """
        section_headers = {
            "summary": ["summary", "professional summary", "about", "profile"],
            "experience": ["experience", "work experience", "employment history", "professional experience", "internships"],
            "education": ["education", "academic history", "academics", "university"],
            "skills": ["skills", "technical skills", "technologies", "competencies", "core competencies"],
            "projects": ["projects", "technical projects", "key projects", "academic projects"],
            "certifications": ["certifications", "licenses", "certificates", "credentials"]
        }
        
        lines = text.split("\n")
        current_section = "header"
        sections: Dict[str, List[str]] = {
            "header": [],
            "summary": [],
            "experience": [],
            "education": [],
            "skills": [],
            "projects": [],
            "certifications": []
        }
        
        for line in lines:
            trimmed = line.strip()
            if not trimmed:
                continue
            
            # Check if line is a section header (short line, uppercase or header keywords)
            line_lower = trimmed.lower()
            detected_sec = None
            if len(trimmed) < 40:
                for sec, aliases in section_headers.items():
                    for alias in aliases:
                        if (
                            line_lower == alias
                            or line_lower.startswith(alias + ":")
                            or line_lower.startswith(alias + " -")
                            or (line_lower.endswith(alias) and len(line_lower) < 25)
                        ):
                            detected_sec = sec
                            break
                    if detected_sec:
                        break
            
            if detected_sec:
                current_section = detected_sec
            else:
                sections[current_section].append(trimmed)
                
        return sections

    def parse_experience_blocks(self, lines: List[str]) -> List[CandidateExperience]:
        experiences: List[CandidateExperience] = []
        current_exp: Optional[Dict[str, Any]] = None
        
        # Regex to detect company/role lines or date ranges (e.g., 2021 - 2023, Jan 2020 - Present)
        date_pattern = re.compile(
            r"(\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\b\d{4})\s*[-–—to]+\s*(\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\b\d{4}|Present|Current)",
            re.IGNORECASE
        )
        
        for line in lines:
            date_match = date_pattern.search(line)
            
            # If line contains a date range, it usually starts a new job entry
            if date_match:
                if current_exp:
                    experiences.append(CandidateExperience(**current_exp))
                
                start_d = date_match.group(1).strip()
                end_d = date_match.group(2).strip()
                is_curr = "present" in end_d.lower() or "current" in end_d.lower()
                
                header_text = date_pattern.sub("", line).strip(" |,-")
                parts = [p.strip() for p in re.split(r"[|,•–—]", header_text) if p.strip()]
                if not parts:
                    continue

                title = parts[0]
                company = parts[1] if len(parts) > 1 else ""
                
                current_exp = {
                    "title": title,
                    "company": company,
                    "start_date": start_d,
                    "end_date": end_d,
                    "is_current": is_curr,
                    "responsibilities": [],
                    "technologies_used": [],
                    "quantified_impact": []
                }
            elif current_exp:
                # Add responsibility bullet point
                bullet = line.strip("•*- ").strip()
                if len(bullet) > 10:
                    current_exp["responsibilities"].append(bullet)
                    # Check for quantified impact (digits, percentages, dollar signs, latencies)
                    if re.search(r"(\d+%\b|\$\d+|\b\d+\b\s*(?:users|requests|ms|seconds|x|million|k))", bullet, re.I):
                        current_exp["quantified_impact"].append(bullet)
                    
                    # Extract technologies mentioned in the bullet
                    techs = taxonomy_service.extract_and_normalize_from_text(bullet)
                    for t in techs:
                        if t.canonical_name not in current_exp["technologies_used"]:
                            current_exp["technologies_used"].append(t.canonical_name)
                            
        if current_exp:
            experiences.append(CandidateExperience(**current_exp))
            
        return experiences

    def parse_education_blocks(self, lines: List[str]) -> List[CandidateEducation]:
        if not lines:
            return []
        educations: List[CandidateEducation] = []
        degree_patterns = [
            r"\b(B\.S\.|B\.A\.|Bachelor|Master|M\.S\.|M\.A\.|Ph\.D\.|Associate|B\.Tech|M\.Tech)\b[^\n,]*",
        ]

        full_edu_text = "\n".join(lines)
        year_match = re.search(r"\b(19\d{2}|20\d{2})\b", full_edu_text)
        grad_year = year_match.group(0) if year_match else None

        gpa_match = re.search(r"\b(?:GPA|CGPA|CPI):?\s*(\d{1,2}(?:\.\d{1,2})?(?:\s*/\s*(?:4(?:\.0)?|10(?:\.0)?))?)\b", full_edu_text, re.I)
        gpa = gpa_match.group(1) if gpa_match else None

        degree: Optional[str] = None
        institution: Optional[str] = None

        for p in degree_patterns:
            m = re.search(p, full_edu_text, re.I)
            if m:
                degree = m.group(0).strip()
                break

        for line in lines:
            if re.search(r"\b(university|college|institute|polytechnic|academy|school)\b", line, re.I):
                institution = line.strip()
                break

        if degree or institution:
            educations.append(
                CandidateEducation(
                    degree=degree or "",
                    institution=institution or "",
                    graduation_year=grad_year,
                    gpa=gpa,
                )
            )
        return educations

    def parse_projects_blocks(self, lines: List[str]) -> List[CandidateProject]:
        projects: List[CandidateProject] = []
        current_proj: Optional[Dict[str, Any]] = None
        
        for line in lines:
            # Bullet or description
            if line.startswith(("•", "-", "*")) or (current_proj and len(line) > 50):
                if current_proj:
                    desc_line = line.strip("•*- ").strip()
                    current_proj["highlights"].append(desc_line)
                    # Extract technologies
                    found_skills = taxonomy_service.extract_and_normalize_from_text(desc_line)
                    for s in found_skills:
                        if s.canonical_name not in current_proj["technologies"]:
                            current_proj["technologies"].append(s.canonical_name)
            else:
                # Likely project title line
                if current_proj:
                    projects.append(CandidateProject(**current_proj))
                
                parts = [p.strip() for p in re.split(r"[|:–—]", line) if p.strip()]
                name = parts[0] if parts else "Technical Project"
                desc = parts[1] if len(parts) > 1 else name
                
                current_proj = {
                    "name": name,
                    "description": desc,
                    "technologies": [],
                    "url": None,
                    "highlights": []
                }
                
        if current_proj:
            projects.append(CandidateProject(**current_proj))
            
        return projects

    def extract_candidate_profile(self, text: str, is_scanned: bool = False, ocr_required: bool = False, warnings: Optional[List[str]] = None) -> CandidateExtractionResult:
        warnings = warnings or []
        
        if ocr_required or len(text.strip()) == 0:
            empty_profile = CandidateProfile(
                contact=CandidateContact(name="Unextracted Document"),
                summary="Parsing halted: Optical Character Recognition required for scanned/image documents."
            )
            return CandidateExtractionResult(
                profile=empty_profile,
                is_scanned=is_scanned,
                ocr_required=ocr_required,
                warnings=warnings,
                raw_text_length=len(text)
            )

        contact = self.extract_contact_info(text)
        sections = self.extract_sections(text)
        
        # Skills extraction using normalized canonical taxonomy
        skills = taxonomy_service.extract_and_normalize_from_text(text)
        
        # Experience extraction
        experience = self.parse_experience_blocks(sections["experience"])
        
        # Education extraction
        education = self.parse_education_blocks(sections["education"])
        
        # Projects extraction
        projects = self.parse_projects_blocks(sections["projects"])
        
        # Summary
        summary = " ".join(sections["summary"][:3]) if sections["summary"] else ""
        if not summary and sections["header"]:
            summary = " ".join([l for l in sections["header"] if len(l) > 30][:2])
        if not summary:
            top_skills = ", ".join([s.canonical_name for s in skills[:5]])
            summary = f"Software Engineering candidate with competencies in {top_skills}."

        # Compute actual experience years from parsed dates (never fabricate flat 1.5/block)
        from datetime import datetime, timezone
        current_year = datetime.now(timezone.utc).year
        years_of_experience = 0.0
        for exp in experience:
            s_m = re.search(r"(19\d{2}|20\d{2})", exp.start_date or "")
            e_m = re.search(r"(19\d{2}|20\d{2})", exp.end_date or "")
            if s_m:
                start_y = int(s_m.group(1))
                end_y = current_year if exp.is_current else (int(e_m.group(1)) if e_m else start_y)
                years_of_experience += max(0.5, float(end_y - start_y) if end_y > start_y else 0.5)

        # Infer experience level
        if years_of_experience <= 1.0 or any("intern" in exp.title.lower() for exp in experience):
            exp_level = "entry"
        elif years_of_experience < 4.0:
            exp_level = "mid"
        elif years_of_experience < 7.0:
            exp_level = "senior"
        else:
            exp_level = "staff"

        # Preferred roles inferred from skills
        preferred_roles = []
        skill_names = {s.canonical_name for s in skills}
        if any(s in skill_names for s in ["FastAPI", "Node.js", "Express.js", "Django", "PostgreSQL", "Go", "Java"]):
            preferred_roles.append("Backend Engineer")
        if any(s in skill_names for s in ["React", "Next.js", "Vue.js", "TypeScript", "Tailwind CSS"]):
            preferred_roles.append("Frontend Engineer")
        if "Backend Engineer" in preferred_roles and "Frontend Engineer" in preferred_roles:
            preferred_roles.append("Full Stack Engineer")
        if any(s in skill_names for s in ["PyTorch", "TensorFlow", "LLMs", "RAG", "FAISS", "Embeddings"]):
            preferred_roles.append("AI / ML Engineer")
        if not preferred_roles:
            preferred_roles.append("Software Engineer")

        profile = CandidateProfile(
            contact=contact,
            summary=summary,
            skills=skills,
            experience=experience,
            education=education,
            projects=projects,
            preferred_roles=preferred_roles,
            experience_level=exp_level,
            years_of_experience=min(15.0, round(years_of_experience, 1))
        )

        return CandidateExtractionResult(
            profile=profile,
            is_scanned=is_scanned,
            ocr_required=ocr_required,
            warnings=warnings,
            raw_text_length=len(text)
        )

candidate_extractor = CandidateExtractorService()
