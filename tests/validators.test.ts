import { describe, expect, it } from "vitest";
import { registerSchema, validateSrnFormat } from "../src/lib/validators/auth";
import { resourceSchema } from "../src/lib/validators/resource";
import { findProhibitedPhrase, serviceSchema } from "../src/lib/validators/service";

describe("Shared Zod Validators & Academic Integrity Rules", () => {
  it("enforces mandatory personal email and configurable SRN format on registration", () => {
    const valid = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      personalEmail: "aarav@gmail.com",
      collegeEmail: "",
      password: "Password1",
      confirmPassword: "Password1",
      srn: "SNPSU23CS012",
      branchId: 1,
      academicYear: 3,
      section: "A",
      classNumber: "12",
      contactNumber: "+919876543210",
      acceptTerms: true,
    });
    expect(valid.success).toBe(true);

    const missingEmail = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      personalEmail: "",
      password: "Password1",
      confirmPassword: "Password1",
      srn: "SNPSU23CS012",
      branchId: 1,
      academicYear: 3,
      section: "A",
      classNumber: "12",
      contactNumber: "+919876543210",
      acceptTerms: true,
    });
    expect(missingEmail.success).toBe(false);
    expect(validateSrnFormat("SNPSU23CS012")).toBe(true);
    expect(validateSrnFormat("bad!")).toBe(false);
  });

  it("requires exchange_wanted when sharingType is exchange", () => {
    const bad = resourceSchema.safeParse({
      title: "DBMS Textbook",
      description: "Clean edition with notes",
      categoryId: 1,
      condition: "good",
      sharingType: "exchange",
      exchangeWanted: "",
    });
    expect(bad.success).toBe(false);

    const good = resourceSchema.safeParse({
      title: "DBMS Textbook",
      description: "Clean edition with notes",
      categoryId: 1,
      condition: "good",
      sharingType: "exchange",
      exchangeWanted: "Operating Systems Textbook",
    });
    expect(good.success).toBe(true);
  });

  it("blocks academic dishonesty phrases on Student Services", () => {
    expect(findProhibitedPhrase("Can someone write my assignment for DBMS?")).toBe(
      "write my assignment"
    );
    const blocked = serviceSchema.safeParse({
      mode: "request",
      title: "Need help",
      description: "Please take my exam tomorrow morning",
      subject: "DBMS",
    });
    expect(blocked.success).toBe(false);

    const allowed = serviceSchema.safeParse({
      mode: "offer",
      title: "LaTeX formatting & diagram cleanup",
      description: "Help format seminar report headings, TOC, and clean bibliography",
      subject: "Seminar",
      pages: 20,
      amount: 150,
    });
    expect(allowed.success).toBe(true);
  });
});
