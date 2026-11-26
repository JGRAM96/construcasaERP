/**
 * Invitations Controller
 * GET /organization/invitations/me - Pending invitations for the logged-in user
 * POST /organization/invitations/accept - Accept an invitation (body: { token })
 * POST /organization/invitations/:id/decline - Decline/reject invitation (invitee)
 * POST /organization/invitations/:id/resend - Resend invitation (org admin, requires canEdit)
 * DELETE /organization/invitations/:id - Delete invitation (org admin, requires canEdit)
 */

import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { sendInvitationEmail } from "../../../core/email/email.service";
import { prisma } from "../../../core/db/prisma";
import { runWithBypassOrganizationScope } from "../../../core/db/organizationContext";
import { logAppError, logAppInfo } from "../../../core/logging/logger";

/**
 * GET /organization/invitations/resolve-token?token=
 * Público: resuelve token → id de invitación (para `/accept-invite?token=` en el frontend).
 */
export async function getInvitationIdByTokenHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const raw =
      typeof req.query.token === "string" ? req.query.token.trim() : "";
    if (!raw) {
      res.status(400).json({
        error: "Validation error",
        message: "token es requerido",
      });
      return;
    }

    const row = await prisma.organizationInvitation.findFirst({
      where: { token: raw },
      select: { id: true, expiresAt: true },
    });

    if (!row) {
      res.status(404).json({
        code: "INVITE_INVALID",
        error: "Not found",
        message:
          "Esta invitación ya fue utilizada o ya no es válida. Pide al administrador que te envíe una nueva si la necesitas.",
      });
      return;
    }

    if (row.expiresAt <= new Date()) {
      res.status(410).json({
        code: "INVITE_EXPIRED",
        error: "Gone",
        message:
          "La invitación ha expirado. Pide al administrador de la organización que te envíe una nueva.",
      });
      return;
    }

    res.json({ id: row.id });
  } catch (err) {
    logAppError("invitations.resolveToken", err);
    res.status(500).json({
      error: "Error interno",
      message: "No se pudo resolver la invitación",
    });
  }
}

/**
 * POST /organization/invitations/accept
 * Body: { token: string }
 * Aceptación atómica por token (no exige coincidir email con la invitación).
 */
export async function acceptInvitationByTokenHandler(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.id;
  const email = req.user?.email;
  if (!userId || !email) {
    res.status(401).json({
      error: "No autorizado",
      message: "Usuario no autenticado",
    });
    return;
  }

  const raw = (req.body as { token?: string })?.token;
  const token = typeof raw === "string" ? raw.trim() : "";
  if (!token) {
    res.status(400).json({
      error: "Validation error",
      message: "token es requerido",
    });
    return;
  }

  try {
    const result = await runWithBypassOrganizationScope(() =>
      prisma.$transaction(async (tx) => {
        const inv = await tx.organizationInvitation.findFirst({
          where: { token },
        });
        if (!inv) {
          return { err: "NOT_FOUND" as const };
        }
        if (inv.expiresAt <= new Date()) {
          return { err: "EXPIRED" as const };
        }

        const emailForUser =
          typeof email === "string" && email.trim()
            ? email.trim()
            : `sync-${userId}@users.internal`;
        await tx.user.upsert({
          where: { id: userId },
          create: { id: userId, email: emailForUser, name: null },
          update: {},
        });

        await tx.organizationUser.upsert({
          where: {
            organizationId_userId: {
              organizationId: inv.organizationId,
              userId,
            },
          },
          create: {
            organizationId: inv.organizationId,
            userId,
            role: inv.role,
          },
          update: { role: inv.role },
        });
        const del = await tx.organizationInvitation.deleteMany({
          where: { token },
        });
        if (del.count < 1) {
          return { err: "NOT_FOUND" as const };
        }
        return {
          err: null,
          organizationId: inv.organizationId,
          role: inv.role,
        };
      })
    );

    if (result.err === "NOT_FOUND") {
      res.status(404).json({
        code: "INVITE_NOT_FOUND",
        error: "Not found",
        message:
          "Invitación no encontrada o ya fue utilizada. Pide al administrador que te envíe una nueva si la necesitas.",
      });
      return;
    }
    if (result.err === "EXPIRED") {
      res.status(410).json({
        code: "INVITE_EXPIRED",
        error: "Gone",
        message:
          "La invitación ha expirado. Pide al administrador de la organización que te envíe una nueva.",
      });
      return;
    }
    if (!result.err && result.organizationId && result.role != null) {
      logAppInfo("invitations.accept", "Invitation accepted", {
        organizationId: result.organizationId,
        userId,
        role: result.role,
      });
      res.json({
        success: true,
        organizationId: result.organizationId,
        role: result.role,
      });
      return;
    }

    res.status(500).json({
      error: "Error al aceptar invitación",
      message: "Respuesta inesperada",
    });
  } catch (err) {
    logAppError("invitations.accept", err, {
      userId,
    });
    res.status(500).json({
      error: "Error al aceptar invitación",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}

export async function declineInvitationHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    await runWithBypassOrganizationScope(async () => {
      const email = req.user?.email;
      if (!email) {
        res.status(401).json({
          error: "No autorizado",
          message: "Usuario no autenticado",
        });
        return;
      }

      const { id } = req.params;
      const emailNorm = email.trim().toLowerCase();
      const invitation = await prisma.organizationInvitation.findFirst({
        where: {
          id,
          email: emailNorm,
        },
      });

      if (!invitation) {
        res.status(404).json({
          error: "Not found",
          message: "Invitación no encontrada",
        });
        return;
      }

      await prisma.organizationInvitation.deleteMany({
        where: { id, email: emailNorm },
      });

      logAppInfo("invitations.decline", "Invitation declined", {
        invitationId: id,
        organizationId: invitation.organizationId,
        userId: req.user?.id,
      });

      res.json({ success: true });
    });
  } catch (err) {
    logAppError("invitations.decline", err, {
      invitationId: req.params.id,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: "Error al rechazar invitación",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}

export async function resendInvitationHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: "Forbidden",
        message: "Organización no especificada",
      });
      return;
    }

    const { id } = req.params;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const invitation = await prisma.organizationInvitation.updateMany({
      where: { id, organizationId },
      data: {
        token: randomUUID(),
        expiresAt,
      },
    });

    if (invitation.count === 0) {
      res.status(404).json({
        error: "Not found",
        message: "Invitación no encontrada",
      });
      return;
    }

    const updated = await prisma.organizationInvitation.findFirst({
      where: { id, organizationId },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            owner: { select: { email: true } },
          },
        },
      },
    });

    if (!updated) {
      res.status(404).json({
        error: "Not found",
        message: "Invitación no encontrada",
      });
      return;
    }

    await sendInvitationEmail({
      toEmail: updated.email,
      organizationName: updated.organization.name,
      inviterName: updated.organization.owner?.email ?? "El administrador",
      token: updated.token ?? "",
    });

    logAppInfo("invitations.resend", "Invitation resent", {
      invitationId: updated.id,
      organizationId: updated.organizationId,
      actorUserId: req.user?.id,
      role: updated.role,
    });

    res.json({
      id: updated.id,
      organizationId: updated.organizationId,
      organizationName: updated.organization.name,
      email: updated.email,
      role: updated.role,
      expiresAt: updated.expiresAt.toISOString().split("T")[0],
    });
  } catch (err) {
    logAppError("invitations.resend", err, {
      invitationId: req.params.id,
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
    });
    res.status(500).json({
      error: "Error al reenviar invitación",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}

export async function deleteInvitationHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: "Forbidden",
        message: "Organización no especificada",
      });
      return;
    }

    const { id } = req.params;
    const deleted = await prisma.organizationInvitation.deleteMany({
      where: { id, organizationId },
    });

    if (deleted.count === 0) {
      res.status(404).json({
        error: "Not found",
        message: "Invitación no encontrada",
      });
      return;
    }

    logAppInfo("invitations.delete", "Invitation deleted", {
      invitationId: id,
      organizationId,
      actorUserId: req.user?.id,
    });

    res.json({ success: true });
  } catch (err) {
    logAppError("invitations.delete", err, {
      invitationId: req.params.id,
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
    });
    res.status(500).json({
      error: "Error al eliminar invitación",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}

export async function getMyInvitationsHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    await runWithBypassOrganizationScope(async () => {
      const email = req.user?.email;
      if (!email) {
        res.status(401).json({
          error: "No autorizado",
          message: "Usuario no autenticado",
        });
        return;
      }

      const invitations = await prisma.organizationInvitation.findMany({
        where: {
          email: email.toLowerCase(),
          expiresAt: { gt: new Date() },
        },
        include: {
          organization: {
            select: { id: true, name: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const result = invitations.map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        organizationName: inv.organization.name,
        role: inv.role,
        expiresAt: inv.expiresAt.toISOString().split("T")[0],
        token: inv.token ?? "",
      }));

      res.json({ invitations: result });
    });
  } catch (err) {
    console.error("[Invitations] Error fetching:", err);
    res.status(500).json({
      error: "Error al obtener invitaciones",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}
