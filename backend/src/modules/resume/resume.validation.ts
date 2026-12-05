import { z } from "zod";

export const updateResumeSectionsSchema = z.object({
  body: z
    .object({
      summary: z.string().max(4000).optional(),
      skills: z.array(z.string().trim().min(1).max(100)).max(200).optional(),
      experience: z
        .array(
          z.object({
            title: z.string().trim().max(150),
            company: z.string().trim().max(150),
            startDate: z.string().trim().max(50).optional(),
            endDate: z.string().trim().max(50).optional(),
            description: z.array(z.string().max(1000)).max(30),
          })
        )
        .max(50)
        .optional(),
      education: z
        .array(
          z.object({
            degree: z.string().trim().max(200),
            institution: z.string().trim().max(200),
            year: z.string().trim().max(30).optional(),
            gpa: z.string().trim().max(30).optional(),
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
            url: z.string().trim().max(300).optional(),
          })
        )
        .max(30)
        .optional(),
      certifications: z.array(z.string().trim().max(200)).max(50).optional(),
    })
    .strict(),
});

export type UpdateResumeSectionsInput = z.infer<typeof updateResumeSectionsSchema>["body"];
