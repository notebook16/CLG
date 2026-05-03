import { PrismaClient } from "@prisma/client";
import { logger } from "./logger.js";

export const prisma = new PrismaClient();

prisma
  .$connect()
  .then(() => {
    logger.info("Database connection established");
  })
  .catch((error: unknown) => {
    logger.error("Database connection failed", {
      error: error instanceof Error ? error.message : "Unknown error"
    });
  });
