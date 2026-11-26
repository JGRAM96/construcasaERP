/**
 * POST /feedback — recopila mensajes del usuario con la ruta actual.
 */

import { Request, Response } from "express";
import { prisma } from "../../core/db/prisma";

const MAX_MESSAGE = 8000;
const MAX_ROUTE = 2048;
const MAX_TECHNICAL_CONTEXT = 12000;

export async function submitFeedback(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({
      error: "No autorizado",
      message: "Usuario no autenticado",
    });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const rawMessage = typeof body.message === "string" ? body.message : "";
  const message = rawMessage.trim();
  const rawRoute =
    typeof body.currentRoute === "string" ? body.currentRoute.trim() : "";
  const currentRoute =
    rawRoute.length > MAX_ROUTE ? rawRoute.slice(0, MAX_ROUTE) : rawRoute;
  const rawTechnicalContext =
    typeof body.technicalContext === "string" ? body.technicalContext.trim() : "";
  const technicalContext =
    rawTechnicalContext.length > MAX_TECHNICAL_CONTEXT
      ? rawTechnicalContext.slice(0, MAX_TECHNICAL_CONTEXT)
      : rawTechnicalContext;

  if (!message) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "El mensaje no puede estar vacío.",
    });
    return;
  }

  if (message.length > MAX_MESSAGE) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: `El mensaje no puede superar ${MAX_MESSAGE} caracteres.`,
    });
    return;
  }

  const rawEmail = (req.user as { email?: string | null })?.email;
  const userEmail =
    typeof rawEmail === "string" && rawEmail.trim() ? rawEmail.trim() : null;

  const messageToPersist = technicalContext
    ? `${message}\n\n--- CONTEXTO TECNICO ---\n${technicalContext}`
    : message;

  const row = await prisma.userFeedback.create({
    data: {
      userId,
      userEmail,
      message: messageToPersist,
      currentRoute: currentRoute || "/",
    },
  });

  console.log(
    JSON.stringify({
      scope: "feedback.received",
      feedbackId: row.id,
      userId,
      userEmail,
      currentRoute: currentRoute || "/",
      hasTechnicalContext: Boolean(technicalContext),
      ts: new Date().toISOString(),
    })
  );

  res.status(201).json({ ok: true, id: row.id });
}
