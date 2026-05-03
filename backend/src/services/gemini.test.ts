import { describe, expect, it } from "vitest";
import { geminiAPIcallForCL } from "./gemini.js";

describe("geminiAPIcallForCL", () => {
  it("returns a fallback letter if API key is missing", async () => {
    const text = await geminiAPIcallForCL({
      mood: "Formal",
      recruiterName: null,
      companyName: "Acme",
      jobTitle: "Frontend Engineer",
      jobDescription: "Build modern UI components",
      userName: "Alex"
    });

    expect(text).toContain("Acme");
    expect(text).toContain("Alex");
  });
});
