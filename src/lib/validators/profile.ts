import { z } from "zod";

export const profileEditSchema = z.object({
  fullName: z.string().trim().min(2, "Min 2 characters").max(100),
  collegeEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid college email")
    .optional()
    .or(z.literal("")),
  branchId: z.coerce.number().int().positive("Select a branch"),
  academicYear: z.coerce.number().int().min(1).max(5),
  section: z.string().trim().min(1, "Section required").max(10),
  classNumber: z.string().trim().min(1, "Class number required").max(20),
  contactNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,13}$/, "Enter a valid 10-13 digit phone number"),
});

export type ProfileEditInput = z.infer<typeof profileEditSchema>;
