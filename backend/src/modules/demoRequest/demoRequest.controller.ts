/**
 * POST /demo-request — captura de leads (público, sin JWT).
 */

import { Request, Response } from "express";
import { sendDemoRequestAdminNotification } from "../../core/email/email.service";
import { sendLeadMagnetEmail } from "../../core/email/sendLeadMagnetEmail";
import { prisma } from "../../core/db/prisma";
import { logAppError, logAppInfo } from "../../core/logging/logger";

const MAX_NAME = 200;
const MAX_EMAIL = 320;
const MAX_PHONE = 40;
const MAX_MESSAGE = 4000;
const MAX_LEAD_TYPE = 80;
const MAX_SOURCE = 120;

function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export async function submitDemoRequest(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const name =
    typeof body.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  const emailRaw =
    typeof body.email === "string" ? body.email.trim().slice(0, MAX_EMAIL) : "";
  const email = emailRaw.toLowerCase();
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone =
    phoneRaw.length > 0 ? phoneRaw.slice(0, MAX_PHONE) : null;
  const messageRaw = typeof body.message === "string" ? body.message.trim() : "";
  let message =
    messageRaw.length > 0 ? messageRaw.slice(0, MAX_MESSAGE) : null;

  const leadTypeRaw =
    typeof body.leadType === "string" ? body.leadType.trim().slice(0, MAX_LEAD_TYPE) : "";
  const sourceRaw =
    typeof body.source === "string" ? body.source.trim().slice(0, MAX_SOURCE) : "";
  const metaLines: string[] = [];
  if (leadTypeRaw) metaLines.push(`leadType: ${leadTypeRaw}`);
  if (sourceRaw) metaLines.push(`source: ${sourceRaw}`);
  if (metaLines.length > 0) {
    const block = metaLines.join("\n");
    message = message ? `${message}\n\n---\n${block}` : `---\n${block}`;
  }

  if (!name) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "El nombre es obligatorio.",
    });
    return;
  }

  if (!email || !isValidEmail(email)) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Introduce un correo electrónico válido.",
    });
    return;
  }

  await prisma.demoRequest.create({
    data: {
      name,
      email,
      phone,
      message,
    },
  });

  const notifyPayload = { name, email, phone, message };
  logAppInfo("demoRequest.received", "New demo request received", {
    email,
    hasPhone: Boolean(phone),
    hasMessage: Boolean(message),
    leadType: leadTypeRaw || null,
    source: sourceRaw || null,
  });

  void sendDemoRequestAdminNotification(notifyPayload).catch((err) => {
    logAppError("demoRequest.adminEmail", err);
  });

  void sendLeadMagnetEmail(name, email).catch((err) => {
    logAppError("demoRequest.leadMagnetEmail", err);
    console.error("Lead magnet email failed:", err);
  });

  res.status(201).json({ ok: true });
}
