import { z } from "zod";

export const updateResumeSectionsSchema = z.object({
  body: z
    .object({
      contactInfo: z
        .object({
          name: z.string().trim().max(150).optional(),
          email: z.string().trim().max(150).optional(),
          phone: z.string().trim().max(50).optional(),
          location: z.string().trim().max(150).optional(),
          linkedin: z.string().trim().max(300).optional(),
          github: z.string().trim().max(300).optional(),
          website: z.string().trim().max(300).optional(),
        })
        .optional(),
      summary: z.string().max(4000).optional(),
      skills: z.array(z.string().trim().min(1).max(100)).max(200).optional(),
      experience: z
        .array(
          z.object({
            title: z.string().trim().max(150),
            company: z.string().trim().max(150),
            location: z.string().trim().max(150).optional(),
            startDate: z.string().trim().max(50).optional(),
            endDate: z.string().trim().max(50).optional(),
            description: z.array(z.string().max(1000)).max(30),
            achievements: z.array(z.string().max(1000)).max(30).optional(),
          })
        )
        .max(50)
        .optional(),
      education: z
        .array(
          z.object({
            degree: z.string().trim().max(200),
            institution: z.string().trim().max(200),
            branch: z.string().trim().max(150).optional(),
            startYear: z.string().trim().max(30).optional(),
            graduationYear: z.string().trim().max(30).optional(),
            year: z.string().trim().max(30).optional(),
            gpa: z.string().trim().max(30).optional(),
            relevantCoursework: z.array(z.string().trim().max(150)).max(30).optional(),
          })
        )
        .max(20)
        .optional(),
      projects: z
        .array(
          z.object({
            name: z.string().trim().max(150),
            description: z.string().max(1500),
            technologies: z.array(z.string().max(100)).max(30),
            link: z.string().trim().max(300).optional(),
            url: z.string().trim().max(300).optional(),
            contributions: z.array(z.string().max(1000)).max(20).optional(),
            metrics: z.array(z.string().max(500)).max(20).optional(),
          })
        )
        .max(30)
        .optional(),
      certifications: z.array(z.string().trim().max(200)).max(50).optional(),
      awards: z.array(z.string().trim().max(300)).max(50).optional(),
      competitions: z.array(z.string().trim().max(300)).max(50).optional(),
      publications: z.array(z.string().trim().max(500)).max(50).optional(),
    })
    .strict(),
});

export type UpdateResumeSectionsInput = z.infer<typeof updateResumeSectionsSchema>["body"];
