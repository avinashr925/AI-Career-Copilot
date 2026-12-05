import { z } from "zod";

export const createJobSchema = z.object({
  body: z.object({
    company: z.string().trim().min(1, "Company name is required").max(150),
    role: z.string().trim().min(1, "Role is required").max(150),
    salary: z.string().trim().max(80).optional(),
    location: z.string().trim().max(150).optional(),
    status: z
      .enum(["wishlist", "applied", "oa", "interview", "rejected", "offer", "accepted", "archived"])
      .default("wishlist"),
    applicationUrl: z
      .string()
      .trim()
      .url("Not a valid URL")
      .optional()
      .or(z.literal("")),
    interviewDate: z
      .string()
      .datetime({ precision: 3 })
      .optional()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)) // ISO strings
      .or(z.string().date())
      .or(z.string().datetime())
      .or(z.literal(""))
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
});

export const updateJobSchema = z.object({
  body: z.object({
    company: z.string().trim().min(1).max(150).optional(),
    role: z.string().trim().min(1).max(150).optional(),
    salary: z.string().trim().max(80).optional(),
    location: z.string().trim().max(150).optional(),
    status: z
      .enum(["wishlist", "applied", "oa", "interview", "rejected", "offer", "accepted", "archived"])
      .optional(),
    applicationUrl: z
      .string()
      .trim()
      .url("Not a valid URL")
      .optional()
      .or(z.literal("")),
    interviewDate: z
      .string()
      .datetime()
      .or(z.string().date())
      .or(z.literal(""))
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
});

export type CreateJobInput = z.infer<typeof createJobSchema>["body"];
export type UpdateJobInput = z.infer<typeof updateJobSchema>["body"];
