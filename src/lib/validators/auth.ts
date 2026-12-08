import { z } from "zod";

export const DEFAULT_SRN_PATTERN = "^[A-Za-z0-9]{6,20}$";

export function validateSrnFormat(srn: string, regexPattern = DEFAULT_SRN_PATTERN): boolean {
  const re = new RegExp(regexPattern);
  return re.test(srn.trim());
}

export const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/\d/, "Include at least one number");

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name must be under 100 characters"),
    personalEmail: z.string().trim().toLowerCase().email("Enter a valid personal email address"),
    collegeEmail: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid college email address")
      .optional()
      .or(z.literal("")),
    password: passwordRule,
    confirmPassword: z.string(),
    srn: z
      .string()
      .trim()
      .toUpperCase()
      .min(6, "SRN must be 6-20 alphanumeric characters")
      .max(20, "SRN must be 6-20 alphanumeric characters")
      .regex(/^[A-Za-z0-9]{6,20}$/, "SRN must contain only letters and numbers (6-20 chars)"),
    branchId: z.coerce.number().int().positive("Select your branch"),
    academicYear: z.coerce.number().int().min(1, "Select year 1-5").max(5, "Select year 1-5"),
    section: z.string().trim().min(1, "Section is required").max(10, "Max 10 characters"),
    classNumber: z.string().trim().min(1, "Class number is required").max(20, "Max 20 characters"),
    contactNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,13}$/, "Enter a valid 10-13 digit phone number (e.g. +919876543210)"),
    acceptTerms: z.literal(true, {
      message: "You must accept the Terms of Use and Privacy Policy",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const otpVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email required"),
  token: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Enter the 6-digit numeric OTP"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});

export const resetPasswordSchema = z
  .object({
    password: passwordRule,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const completeProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  collegeEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  srn: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Za-z0-9]{6,20}$/, "SRN must be 6-20 alphanumeric characters"),
  branchId: z.coerce.number().int().positive("Select your branch"),
  academicYear: z.coerce.number().int().min(1).max(5),
  section: z.string().trim().min(1).max(10),
  classNumber: z.string().trim().min(1).max(20),
  contactNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,13}$/, "Enter a valid 10-13 digit phone number"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;
