import { Request, Response } from "express";
import { runUsageRiskAlerts } from "../../../jobs/usageRisk.job";

/**
 * `POST /internal/cron/usage-risk` — misma autenticación que trial-emails (`CRON_SECRET`).
 */
export async function postUsageRiskCronHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const expected = process.env.CRON_SECRET?.trim();
    if (!expected) {
      res.status(503).json({ error: "CRON_NOT_CONFIGURED" });
      return;
    }
    const header = (req.get("x-cron-secret") ?? "").trim();
    const bearer = (req.get("authorization") ?? "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    const got = header || bearer;
    if (got !== expected) {
      res.status(401).json({ error: "UNAUTHORIZED" });
      return;
    }

    const result = await runUsageRiskAlerts();
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error("[usage-risk-cron]", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "CRON_FAILED" });
    }
  }
}
