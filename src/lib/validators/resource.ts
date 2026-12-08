import { z } from "zod";

export const CONDITION_OPTIONS = [
  { value: "new", label: "Brand New" },
  { value: "like_new", label: "Like New" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "poor", label: "Well-Used / Poor" },
] as const;

export const SHARING_TYPE_OPTIONS = [
  { value: "lend", label: "Lend (Offer for temporary loan)" },
  { value: "borrow", label: "Borrow (Wanted request post)" },
  { value: "exchange", label: "Exchange (Swap items)" },
  { value: "donate", label: "Donate (Permanent giveaway)" },
] as const;

export const resourceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title must be under 120 characters"),
    description: z
      .string()
      .trim()
      .min(5, "Add a short description (at least 5 characters)")
      .max(2000, "Description must be under 2000 characters"),
    categoryId: z.coerce.number().int().positive("Select a category"),
    condition: z.enum(["new", "like_new", "good", "fair", "poor"]),
    sharingType: z.enum(["borrow", "lend", "exchange", "donate"]),
    maxLoanDays: z
      .union([z.coerce.number().int().min(1).max(90), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    exchangeWanted: z
      .string()
      .trim()
      .max(200)
      .optional()
      .or(z.literal("")),
    estimatedValue: z
      .union([z.coerce.number().min(0).max(500000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    imagePath: z.string().nullable().optional(),
  })
  .refine(
    (data) =>
      data.sharingType !== "exchange" ||
      (typeof data.exchangeWanted === "string" && data.exchangeWanted.trim().length > 0),
    {
      path: ["exchangeWanted"],
      message: "Specify what item you would like in exchange",
    }
  );

export type ResourceFormInput = z.infer<typeof resourceSchema>;
