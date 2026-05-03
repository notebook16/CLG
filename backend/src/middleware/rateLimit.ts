import rateLimit from "express-rate-limit";

export const generationLimiter = rateLimit({
  windowMs: 60_000,
  max: 20
});
