import { z } from "zod";

export const updateResumeSectionsSchema = z.object({
  summary: z.string().optional(),
  skills: z.array(z.string()).optional(),
  certifications: z.array(z.string()).optional(),
});

export type UpdateResumeSectionsInput = z.infer<typeof updateResumeSectionsSchema>;
