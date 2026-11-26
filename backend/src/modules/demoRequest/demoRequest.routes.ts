/**
 * POST /demo-request
 */

import { Router } from "express";
import { createRateLimiter, rateLimitByIp } from "../../core/http/rateLimit";
import { submitDemoRequest } from "./demoRequest.controller";

export const demoRequestRoutes = Router();

const demoRequestIpLimiter = rateLimitByIp("rateLimit.demoRequest.ip", 15 * 60 * 1000, 8);
const demoRequestEmailLimiter = createRateLimiter({
  scope: "rateLimit.demoRequest.email",
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => {
    const body = req.body as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    return email || req.ip || "unknown";
  },
});

demoRequestRoutes.post("/", demoRequestIpLimiter, demoRequestEmailLimiter, submitDemoRequest);
