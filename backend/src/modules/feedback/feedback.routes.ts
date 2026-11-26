/**
 * POST /feedback
 */

import { Router } from "express";
import { authenticateUser } from "../../core/auth/auth.middleware";
import { createRateLimiter } from "../../core/http/rateLimit";
import { submitFeedback } from "./feedback.controller";

export const feedbackRoutes = Router();

const feedbackLimiter = createRateLimiter({
  scope: "rateLimit.feedback.user",
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.user?.id || req.ip || "unknown",
});

feedbackRoutes.post("/", authenticateUser, feedbackLimiter, submitFeedback);
