import { chromium } from "playwright";
import { logger } from "../logger.js";

function normalizeHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchViaHttpFallback(url: string): Promise<{ content: string; status: "ok" | "not_found" }> {
  try {
    logger.warn("Using HTTP fallback fetch for job page", { url });
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36"
      },
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok) {
      logger.warn("HTTP fallback failed with non-OK status", { url, status: response.status });
      return { content: "", status: "not_found" };
    }
    const html = await response.text();
    const text = normalizeHtmlToText(html);
    if (!text || text.length < 100) {
      return { content: "", status: "not_found" };
    }
    logger.info("HTTP fallback fetched successfully", { url, extractedChars: text.length });
    return { content: text.slice(0, 20_000), status: "ok" };
  } catch (error) {
    logger.error("HTTP fallback fetch failed", {
      url,
      error: error instanceof Error ? error.message : "Unknown error"
    });
    return { content: "", status: "not_found" };
  }
}

export async function fetchJobPageContent(url: string): Promise<{ content: string; status: "ok" | "not_found" }> {
  let browser;
  try {
    logger.info("Job page fetch started", { url });
    browser = await chromium.launch({ headless: true });
    const page = await (await browser.newContext()).newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    const text = await page.locator("body").innerText();
    if (!text || text.trim().length < 100) {
      logger.warn("Job page content too short or empty", { url });
      return { content: "", status: "not_found" };
    }
    logger.info("Job page fetched successfully", { url, extractedChars: text.length });
    return { content: text.slice(0, 20_000), status: "ok" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    logger.error("Job page fetch failed", {
      url,
      error: message
    });
    if (message.includes("Executable doesn't exist")) {
      logger.warn("Playwright browser missing. Run `npx playwright install` for best extraction.", { url });
    }
    return fetchViaHttpFallback(url);
  } finally {
    await browser?.close();
  }
}
