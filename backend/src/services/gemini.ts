import { z } from "zod";
import { config } from "../config.js";
import type { ExtractedRecruiterDetails } from "../types.js";
import { logger } from "../logger.js";

const extractionSchema = z.object({
  recruiterName: z.string().nullable(),
  recruiterEmail: z.string().nullable(),
  companyName: z.string().nullable(),
  jobTitle: z.string().nullable()
});

function extractJsonObject(raw: string): string {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

async function callGemini(prompt: string): Promise<string> {
  if (!config.geminiApiKey) {
    logger.warn("Gemini call skipped: GEMINI_API_KEY missing");
    return "";
  }
  const modelCandidates = [config.geminiModel, "gemini-1.5-flash-latest", "gemini-2.0-flash"];
  const tried = new Set<string>();

  logger.info("Gemini API call started", { promptLength: prompt.length, primaryModel: config.geminiModel });

  for (const model of modelCandidates) {
    if (tried.has(model)) continue;
    tried.add(model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.geminiApiKey}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const errorBody = await response.text();
      logger.error("Gemini API call failed", {
        model,
        status: response.status,
        statusText: response.statusText,
        errorBody: errorBody.slice(0, 800)
      });
      continue;
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    logger.info("Gemini API raw response", {
      model,
      rawResponse: text.slice(0, 1200),
      responseLength: text.length
    });
    return text;
  }

  return "";
}

export async function getEssentialDetailsFromJobDesc(rawText: string): Promise<ExtractedRecruiterDetails | null> {
  const prompt = `Extract recruiterName, recruiterEmail, companyName, and jobTitle from this job text.
Return ONLY valid JSON (no markdown, no explanation) with exactly these keys:
{"recruiterName":string|null,"recruiterEmail":string|null,"companyName":string|null,"jobTitle":string|null}
Use null for missing fields.
Job text:
${rawText}`;
  const output = await callGemini(prompt);
  try {
    const parsed = extractionSchema.parse(JSON.parse(extractJsonObject(output)));
    logger.info("Gemini extraction parsed successfully", parsed);
    return parsed;
  } catch (error) {
    logger.warn("Gemini extraction parsing failed", {
      error: error instanceof Error ? error.message : "Unknown error",
      rawOutput: output.slice(0, 500)
    });
    return null;
  }
}

export async function geminiAPIcallForCL(input: {
  mood: string;
  recruiterName: string | null;
  companyName: string | null;
  jobTitle: string | null;
  jobDescription: string;
  userName: string;
}): Promise<string> {
  const prompt = `Write a concise personalized cover letter in a ${input.mood} tone.
User name: ${input.userName}
Recruiter: ${input.recruiterName ?? "Hiring Team"}
Company: ${input.companyName ?? "the company"}
Role: ${input.jobTitle ?? "the role"}
Job description:
${input.jobDescription}

Keep it practical and professional.`;
  const output = await callGemini(prompt);
  if (!output) {
    logger.warn("Gemini cover letter generation empty, using fallback template");
    return `Dear ${input.recruiterName ?? "Hiring Team"},\n\nI am excited to apply for ${
      input.jobTitle ?? "this role"
    } at ${input.companyName ?? "your company"}. My background aligns well with the responsibilities in the posting and I can contribute quickly.\n\nBest regards,\n${input.userName}`;
  }
  logger.info("Gemini cover letter generation completed", { outputLength: output.length });
  return output;
}
