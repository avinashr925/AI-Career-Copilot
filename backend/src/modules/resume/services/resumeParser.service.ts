import { IResumeSection } from "../models/Resume.model";
import { aiClientService, AIParsingResult } from "@modules/ai/aiClient.service";
import { logger } from "@utils/logger";

const SKILL_KEYWORDS = [
  "JavaScript", "TypeScript", "Node.js", "Express", "React", "Next.js", "Vue", "Angular",
  "Python", "FastAPI", "Django", "Flask", "Java", "Spring Boot", "C++", "C#", "Go", "Rust",
  "PostgreSQL", "MongoDB", "Redis", "MySQL", "DynamoDB", "GraphQL", "REST API",
  "Docker", "Kubernetes", "AWS", "GCP", "Azure", "CI/CD", "Terraform",
  "Tailwind CSS", "Redux", "Zustand", "Jest", "PyTest", "Cypress", "Kafka",
  "Machine Learning", "Deep Learning", "PyTorch", "TensorFlow", "Scikit-Learn",
  "LLMs", "LangChain", "RAG", "FAISS", "Vector DB", "Microservices", "System Design"
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const resumeParserService = {
  /**
   * Extracts text safely: decodes text/plain as UTF-8; never decodes binary PDF/DOCX bytes as garbage text.
   */
  extractTextFromBuffer(buffer: Buffer, mimeType: string): string {
    if (mimeType === "text/plain") {
      return buffer.toString("utf-8").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ").trim();
    }
    return "";
  },

  /**
   * Parses resume using Python AI Microservice when available.
   * Preserves full Pydantic structured candidate profile without fabricating fields.
   */
  async parseWithAIService(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    userId?: string
  ): Promise<{
    rawText: string;
    sections: IResumeSection;
    isScanned: boolean;
    ocrRequired: boolean;
    warnings: string[];
  } | null> {
    try {
      const aiResult: AIParsingResult & { raw_text?: string } = await aiClientService.parseResumeFile(
        buffer,
        filename,
        mimeType,
        userId
      );
      const profile = aiResult.profile;

      const sections: IResumeSection = {
        contactInfo: {
          name: profile.contact.name || undefined,
          email: profile.contact.email,
          phone: profile.contact.phone,
          linkedin: profile.contact.linkedin,
          github: profile.contact.github,
          website: profile.contact.portfolio,
        },
        summary: profile.summary,
        skills: profile.skills.map((s) => s.canonical_name),
        experience: profile.experience.map((e) => ({
          title: e.title,
          company: e.company,
          startDate: e.start_date,
          endDate: e.end_date,
          description: e.responsibilities,
        })),
        education: profile.education.map((ed) => ({
          degree: ed.degree,
          institution: ed.institution,
          graduationYear: ed.graduation_year,
          gpa: ed.gpa,
        })),
        projects: profile.projects.map((p) => ({
          name: p.name,
          description: p.description,
          technologies: p.technologies,
          link: p.url,
        })),
        certifications: profile.certifications || [],
      };

      const synthesizedText = [
        profile.summary,
        profile.skills.length ? `Skills: ${profile.skills.map((s) => s.canonical_name).join(", ")}` : "",
        ...profile.experience.map(
          (e) => `${e.title} at ${e.company} (${e.start_date || ""} - ${e.end_date || ""}): ${e.responsibilities.join("; ")}`
        ),
        ...profile.education.map((ed) => `${ed.degree} - ${ed.institution}`),
        ...profile.projects.map((p) => `${p.name}: ${p.description}`),
      ]
        .filter(Boolean)
        .join("\n");

      const rawText = (aiResult.raw_text || "").trim() || synthesizedText;
      return {
        rawText,
        sections,
        isScanned: Boolean(aiResult.is_scanned),
        ocrRequired: Boolean(aiResult.ocr_required),
        warnings: aiResult.warnings || [],
      };
    } catch (err) {
      logger.warn({ msg: "AI microservice parse unavailable; using deterministic non-fabricating fallback", err });
      return null;
    }
  },

  /**
   * Deterministic section extractor for plain text — never fabricates missing experience, education, or dates.
   */
  parseTextToSections(rawText: string, fallbackName?: string, fallbackEmail?: string): IResumeSection {
    const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);

    const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0] : fallbackEmail;

    const phoneMatch = rawText.match(/(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
    const phone = phoneMatch ? phoneMatch[0] : undefined;

    const linkedinMatch = rawText.match(/linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
    const githubMatch = rawText.match(/github\.com\/[a-zA-Z0-9_-]+/i);

    const foundSkills = new Set<string>();
    SKILL_KEYWORDS.forEach((skill) => {
      const regex = new RegExp(`(?<!\\w)${escapeRegex(skill)}(?!\\w)`, "i");
      if (regex.test(rawText)) {
        foundSkills.add(skill);
      }
    });

    const experience: IResumeSection["experience"] = [];
    const expHeaderIndex = lines.findIndex((l) => /^(work\s+)?experience|employment|work history|internships?$/i.test(l));
    if (expHeaderIndex !== -1) {
      const expLines = lines.slice(expHeaderIndex + 1, expHeaderIndex + 20);
      const meaningfulBullets = expLines.slice(2, 8).filter((l) => l.length > 15);
      if (expLines[0]) {
        experience.push({
          title: expLines[0],
          company: expLines[1] || "",
          description: meaningfulBullets,
        });
      }
    }

    const education: IResumeSection["education"] = [];
    const eduHeaderIndex = lines.findIndex((l) => /^education|academic(\s+background)?$/i.test(l));
    if (eduHeaderIndex !== -1) {
      const eduLines = lines.slice(eduHeaderIndex + 1, eduHeaderIndex + 5);
      if (eduLines[0]) {
        education.push({
          degree: eduLines[0],
          institution: eduLines[1] || "",
        });
      }
    }

    const projects: IResumeSection["projects"] = [];
    const projHeaderIndex = lines.findIndex((l) => /^(technical\s+)?projects$/i.test(l));
    if (projHeaderIndex !== -1) {
      const projLines = lines.slice(projHeaderIndex + 1, projHeaderIndex + 6);
      if (projLines.length > 0) {
        projects.push({
          name: projLines[0],
          description: projLines.slice(1).join(" "),
          technologies: Array.from(foundSkills).slice(0, 4),
        });
      }
    }

    return {
      contactInfo: {
        name: lines[0] && lines[0].length < 40 ? lines[0] : fallbackName,
        email,
        phone,
        linkedin: linkedinMatch ? `https://${linkedinMatch[0]}` : undefined,
        github: githubMatch ? `https://${githubMatch[0]}` : undefined,
      },
      summary: lines.find((l) => l.length > 40) || "",
      skills: Array.from(foundSkills),
      experience,
      education,
      projects,
      certifications: [],
    };
  },
};
