import { z } from "zod";

export const PROHIBITED_SERVICE_PHRASES = [
  "write my assignment",
  "do my assignment",
  "complete my assignment",
  "take my exam",
  "write my exam",
  "proxy exam",
  "solve my quiz",
  "do my homework",
  "write my thesis",
  "write my lab report",
  "submit as my own",
  "ghostwrite",
  "impersonate",
] as const;

export function findProhibitedPhrase(text: string): string | null {
  const lower = text.toLowerCase();
  for (const phrase of PROHIBITED_SERVICE_PHRASES) {
    if (lower.includes(phrase)) return phrase;
  }
  return null;
}

export const serviceSchema = z
  .object({
    mode: z.enum(["request", "offer"]),
    title: z.string().trim().min(4, "Title must be 4-120 characters").max(120),
    description: z.string().trim().min(10, "Describe the assistance clearly").max(1500),
    subject: z.string().trim().min(2, "Subject is required").max(80),
    pages: z
      .union([z.coerce.number().int().positive().max(1000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    amount: z
      .union([z.coerce.number().min(0).max(50000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    deadline: z.string().optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    const hit = findProhibitedPhrase(`${data.title} ${data.description}`);
    if (hit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["description"],
        message: `Blocked for academic integrity ("${hit}"). Services may only cover note formatting, transcription, or handwriting assistance.`,
      });
    }
  });

export type ServiceInput = z.infer<typeof serviceSchema>;
