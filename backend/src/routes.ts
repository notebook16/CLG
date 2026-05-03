import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { config } from "./config.js";
import { fetchJobPageContent } from "./services/fetchJobPageContent.js";
import { geminiAPIcallForCL, getEssentialDetailsFromJobDesc } from "./services/gemini.js";
import { generationLimiter } from "./middleware/rateLimit.js";
import { logger } from "./logger.js";
import { sendRecruiterEmail } from "./services/sendEmail.js";

const router = Router();

const urlSchema = z.object({ url: z.string().url() });
const generateSchema = z.object({
  jobDescriptionId: z.string(),
  mood: z.enum(["Formal", "Confident", "Friendly", "Direct"]),
  recruiterName: z.string().nullable(),
  recruiterEmail: z.string().email().nullable(),
  companyName: z.string().nullable(),
  jobTitle: z.string().nullable()
});
const sendSchema = z.object({
  coverLetterId: z.string(),
  recruiterEmail: z.string().email(),
  subject: z.string().optional(),
  delivery: z.enum(["smtp", "manual"]).default("manual"),
  status: z.enum(["sent", "not_yet"]).default("sent")
});
const profileSchema = z.object({
  name: z.string().min(1),
  email: z.string().email()
});

async function getDefaultUser() {
  const existing = await prisma.user.findUnique({ where: { username: config.defaultUsername } });
  if (existing) {
    logger.info("Loaded default user", { username: existing.username, userId: existing.id });
    return existing;
  }
  logger.info("Default user not found, creating one", { username: config.defaultUsername });
  return prisma.user.create({
    data: { username: config.defaultUsername, name: "Your Name", email: "you@example.com" }
  });
}

router.post("/api/job-details-by-link", generationLimiter, async (req, res) => {
  logger.info("getJobDetailsByLink called");
  const parsed = urlSchema.safeParse(req.body);
  if (!parsed.success) {
    logger.warn("getJobDetailsByLink payload invalid", { issues: parsed.error.issues });
    return res.status(400).json({ error: "Invalid job URL" });
  }

  const fetched = await fetchJobPageContent(parsed.data.url);
  logger.info("Job fetch result", { status: fetched.status, contentLength: fetched.content.length });
  const job = await prisma.jobDescription.create({
    data: {
      sourceUrl: parsed.data.url,
      rawContent: fetched.content,
      fetchStatus: fetched.status
    }
  });

  const extracted = fetched.content ? await getEssentialDetailsFromJobDesc(fetched.content) : null;
  logger.info("Extracted recruiter details", {
    recruiterName: extracted?.recruiterName ?? null,
    recruiterEmail: extracted?.recruiterEmail ?? null,
    companyName: extracted?.companyName ?? null,
    jobTitle: extracted?.jobTitle ?? null
  });
  const missingFields = [
    !extracted?.recruiterName ? "recruiterName" : null,
    !extracted?.recruiterEmail ? "recruiterEmail" : null,
    !extracted?.companyName ? "companyName" : null,
    !extracted?.jobTitle ? "jobTitle" : null
  ].filter(Boolean) as string[];
  const isDetailsFullyExtracted = missingFields.length === 0;

  const details = await prisma.recruiterDetail.create({
    data: {
      recruiterName: extracted?.recruiterName ?? null,
      recruiterEmail: extracted?.recruiterEmail ?? null,
      companyName: extracted?.companyName ?? null,
      jobTitle: extracted?.jobTitle ?? null,
      isDetailsFullyExtracted,
      jobDescriptionId: job.id
    }
  });
  const extractionMessage =
    fetched.status === "not_found"
      ? "Details not found"
      : !isDetailsFullyExtracted
        ? `Extraction completed with missing fields: ${missingFields.join(", ")}`
        : undefined;

  return res.json({
    data: {
      recruiterName: details.recruiterName,
      recruiterEmail: details.recruiterEmail,
      companyName: details.companyName,
      jobTitle: details.jobTitle,
      jobDescription: fetched.content,
      jobDescriptionId: job.id,
      recruiterDetailsFound: Boolean(
        details.recruiterName || details.recruiterEmail || details.companyName || details.jobTitle
      ),
      isDetailsFullyExtracted: details.isDetailsFullyExtracted,
      missingFields,
      message: extractionMessage
    }
  });
});

router.post("/api/cover-letter/generate", generationLimiter, async (req, res) => {
  logger.info("generateCoverLetter called");
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    logger.warn("generateCoverLetter payload invalid", { issues: parsed.error.issues });
    return res.status(400).json({ error: "Invalid generation payload" });
  }

  const job = await prisma.jobDescription.findUnique({ where: { id: parsed.data.jobDescriptionId } });
  if (!job) {
    logger.warn("Job description not found for generation", { jobDescriptionId: parsed.data.jobDescriptionId });
    return res.status(404).json({ error: "Job description not found" });
  }

  const user = await getDefaultUser();
  const content = await geminiAPIcallForCL({
    mood: parsed.data.mood,
    recruiterName: parsed.data.recruiterName,
    companyName: parsed.data.companyName,
    jobTitle: parsed.data.jobTitle,
    jobDescription: job.rawContent,
    userName: user.name
  });

  const letter = await prisma.coverLetter.create({
    data: {
      content,
      mood: parsed.data.mood,
      generationMeta: "gemini_1_5_flash",
      userId: user.id,
      jobDescriptionId: job.id
    }
  });
  logger.info("Cover letter created", { coverLetterId: letter.id, mood: letter.mood, contentLength: letter.content.length });

  return res.json({ data: { coverLetterId: letter.id, content: letter.content } });
});

router.post("/api/email/send", generationLimiter, async (req, res) => {
  logger.info("sendEmail called", { delivery: req.body?.delivery ?? "manual" });
  const parsed = sendSchema.safeParse(req.body);
  if (!parsed.success) {
    logger.warn("sendEmail payload invalid", { issues: parsed.error.issues });
    return res.status(400).json({ error: "Invalid send payload" });
  }

  const letter = await prisma.coverLetter.findUnique({ where: { id: parsed.data.coverLetterId } });
  if (!letter) {
    logger.warn("Cover letter not found for send status", { coverLetterId: parsed.data.coverLetterId });
    return res.status(404).json({ error: "Cover letter not found" });
  }

  const subject = parsed.data.subject ?? `${config.appName} — Application`;

  if (parsed.data.delivery === "smtp") {
    const sendResult = await sendRecruiterEmail({
      to: parsed.data.recruiterEmail,
      subject,
      body: letter.content
    });
    await prisma.emailLog.create({
      data: {
        recipientEmail: parsed.data.recruiterEmail,
        subject,
        sendStatus: sendResult.accepted ? "sent_smtp" : "failed_smtp",
        providerResponse: sendResult.response,
        coverLetterId: letter.id
      }
    });
    logger.info("SMTP send finished", {
      coverLetterId: letter.id,
      accepted: sendResult.accepted
    });
    if (!sendResult.accepted) {
      return res.status(502).json({ error: sendResult.response || "Email send failed" });
    }
    return res.json({ data: { status: "sent_smtp" } });
  }

  await prisma.emailLog.create({
    data: {
      recipientEmail: parsed.data.recruiterEmail,
      subject,
      sendStatus: parsed.data.status === "sent" ? "sent_manual" : "not_yet",
      providerResponse: "gmail_manual_flow",
      coverLetterId: letter.id
    }
  });
  logger.info("Manual send status stored", {
    coverLetterId: letter.id,
    recruiterEmail: parsed.data.recruiterEmail,
    status: parsed.data.status === "sent" ? "sent_manual" : "not_yet"
  });

  return res.json({ data: { status: parsed.data.status === "sent" ? "sent_manual" : "not_yet" } });
});

router.get("/api/history", async (_req, res) => {
  logger.info("history endpoint called");
  const rows = await prisma.coverLetter.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      jobDescription: { include: { recruiterDetails: true } },
      emailLogs: { orderBy: { createdAt: "desc" }, take: 1 }
    }
  });
  logger.info("history payload prepared", { count: rows.length });
  return res.json({
    data: rows.map((r) => ({
      id: r.id,
      companyName: r.jobDescription.recruiterDetails[0]?.companyName ?? null,
      recruiterEmail: r.emailLogs[0]?.recipientEmail ?? null,
      mood: r.mood,
      sendStatus: r.emailLogs[0]?.sendStatus ?? null,
      createdAt: r.createdAt.toISOString()
    }))
  });
});

router.get("/api/profile", async (_req, res) => {
  logger.info("profile GET called");
  const user = await getDefaultUser();
  return res.json({
    data: {
      username: user.username,
      name: user.name,
      email: user.email
    }
  });
});

router.patch("/api/profile", async (req, res) => {
  logger.info("profile PATCH called");
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    logger.warn("profile PATCH payload invalid", { issues: parsed.error.issues });
    return res.status(400).json({ error: "Invalid profile payload" });
  }
  const user = await getDefaultUser();
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { name: parsed.data.name, email: parsed.data.email }
  });
  logger.info("profile updated", { userId: updated.id, username: updated.username });
  return res.json({
    data: {
      username: updated.username,
      name: updated.name,
      email: updated.email
    }
  });
});

export { router };
