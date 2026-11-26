import { Request, Response } from "express";
import { prisma } from "../../../core/db/prisma";
import { inferTrialStartedAt, sendTrialEmailSequence } from "../../../core/email/sendTrialEmailSequence";

const PAID_LIKE = new Set(["active", "trialing"]);

function isPaidLike(status: string | null | undefined): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return PAID_LIKE.has(s);
}

/**
 * `POST /internal/cron/trial-emails` — requiere `CRON_SECRET` y header `X-Cron-Secret` o `Authorization: Bearer <secret>`.
 */
export async function postTrialEmailsCronHandler(req: Request, res: Response): Promise<void> {
  try {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    res.status(503).json({ error: "CRON_NOT_CONFIGURED" });
    return;
  }
  const header = (req.get("x-cron-secret") ?? "").trim();
  const bearer = (req.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const got = header || bearer;
  if (got !== expected) {
    res.status(401).json({ error: "UNAUTHORIZED" });
    return;
  }

  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - 15);

  const organizations = await prisma.organization.findMany({
    where: {
      trialEndsAt: { gte: windowStart, not: null },
    },
    select: {
      id: true,
      name: true,
      trialEndsAt: true,
      createdAt: true,
      subscriptionStatus: true,
      owner: { select: { email: true } },
    },
  });

  const results: Array<{
    organizationId: string;
    outcome: Awaited<ReturnType<typeof sendTrialEmailSequence>>["status"] | "skipped_paid" | "skipped_no_owner_email";
    day?: number;
  }> = [];

  for (const org of organizations) {
    if (isPaidLike(org.subscriptionStatus)) {
      results.push({ organizationId: org.id, outcome: "skipped_paid" as const });
      continue;
    }
    const email = org.owner?.email?.trim();
    if (!email) {
      results.push({ organizationId: org.id, outcome: "skipped_no_owner_email" as const });
      continue;
    }
    const trialStartedAt = inferTrialStartedAt({
      trialEndsAt: org.trialEndsAt,
      createdAt: org.createdAt,
    });
    const r = await sendTrialEmailSequence({
      organizationId: org.id,
      email,
      trialStartedAt,
      organizationName: org.name,
    });
    if ("day" in r && r.day !== undefined) {
      results.push({ organizationId: org.id, outcome: r.status, day: r.day });
    } else {
      results.push({ organizationId: org.id, outcome: r.status });
    }
  }

  const sent = results.filter((x) => x.outcome === "sent").length;
  res.json({
    ok: true,
    organizationsScanned: organizations.length,
    emailsSent: sent,
    results,
  });
  } catch (err) {
    console.error("[trial-emails-cron]", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "CRON_FAILED" });
    }
  }
}
