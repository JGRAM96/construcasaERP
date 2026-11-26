import type { Request, RequestHandler } from "express";
import { logAppWarn } from "../logging/logger";

type RateLimitOptions = {
  scope: string;
  windowMs: number;
  max: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

function getClientIp(req: Request): string {
  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0]!.trim();
  }
  if (Array.isArray(forwardedFor) && forwardedFor[0]) {
    return forwardedFor[0].split(",")[0]!.trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

export function rateLimitByIp(scope: string, windowMs: number, max: number): RequestHandler {
  return createRateLimiter({
    scope,
    windowMs,
    max,
    keyGenerator: (req) => getClientIp(req),
  });
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const message =
    options.message ?? "Demasiados intentos. Espera unos minutos e intenta de nuevo.";

  return (req, res, next) => {
    if (process.env.RATE_LIMIT_DISABLED === "true") {
      next();
      return;
    }

    const now = Date.now();
    const rawKey = options.keyGenerator?.(req) || getClientIp(req);
    const key = `${options.scope}:${rawKey || "unknown"}`;
    const existing = buckets.get(key);
    const bucket =
      existing && existing.resetAt > now
        ? existing
        : { count: 0, resetAt: now + options.windowMs };

    bucket.count += 1;
    buckets.set(key, bucket);

    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("RateLimit-Limit", String(options.max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, options.max - bucket.count)));
    res.setHeader("RateLimit-Reset", String(retryAfterSeconds));

    if (bucket.count > options.max) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      logAppWarn(options.scope, "Rate limit exceeded", {
        method: req.method,
        path: req.path,
        key: rawKey ? String(rawKey).slice(0, 160) : "unknown",
        retryAfterSeconds,
      });
      res.status(429).json({
        code: "RATE_LIMITED",
        message,
        retryAfterSeconds,
      });
      return;
    }

    next();
  };
}
