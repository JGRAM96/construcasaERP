import { prisma } from "../db/prisma";
import { logAppError } from "../logging/logger";
import { resend, escapeHtml, normalizeFrontendBaseUrl } from "./email.service";

const MS_PER_DAY = 86_400_000;

/** Días (desde el inicio del trial) en que se envía un correo. */
export const TRIAL_EMAIL_DAYS = [0, 1, 3, 5, 7, 10, 12, 14] as const;
const TRIAL_EMAIL_DAY_SET = new Set<number>(TRIAL_EMAIL_DAYS);

function billingUrl(): string {
  const base = normalizeFrontendBaseUrl();
  if (!base) return "/config/billing";
  return `${base}/config/billing`;
}

/**
 * Días completos transcurridos desde el inicio del trial (0 = el mismo día de inicio, según reloj del servidor).
 */
export function getDaysSinceTrialStart(trialStartedAt: Date, now: Date = new Date()): number {
  const start = trialStartedAt.getTime();
  if (Number.isNaN(start)) return 0;
  return Math.floor((now.getTime() - start) / MS_PER_DAY);
}

type TemplateInfo = { subject: string; html: string };

function buildEmailForDay(day: number, organizationName: string): TemplateInfo {
  const name = escapeHtml(organizationName || "tu organización");
  const href = escapeHtml(billingUrl());
  const commonFooter = `<p style="color:#6b7280;font-size:14px;">Si ya contrataste un plan, ignora este mensaje.</p>`;
  const cta = (text: string) => `
  <a href="${href}" style="display:inline-block;margin:20px 0;padding:12px 22px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;font-size:15px;">${escapeHtml(text)}</a>`;

  const bodies: Record<number, { t: string; p: string; cta: string }> = {
    0: {
      t: "Tu prueba de Tuvia ha comenzado",
      p: "Tienes 14 días para usar todas las funciones. Te iremos acompañando con consejos puntuales.",
      cta: "Ir a facturación",
    },
    1: {
      t: "Día 1 de tu prueba en Tuvia",
      p: "Explora obras, personal y nóminas. Si necesitas ayuda, responde a este correo o usa el enlace de soporte en la app.",
      cta: "Ver plan y facturación",
    },
    3: {
      t: "Llevas 3 días en tu prueba",
      p: "Aprovecha nóminas, contratos y obras. Recuerda que puedes ver planes cuando quieras (sin sorpresas, desde un solo lugar).",
      cta: "Planes y facturación",
    },
    5: {
      t: "Mitad de camino en tu prueba (día 5)",
      p: "Sigue aprovechando Tuvia. Al terminar el periodo, podrás activar un plan y seguir con todo tu historial.",
      cta: "Gestionar facturación",
    },
    7: {
      t: "Día 7: una semana con Tuvia",
      p: "A mitad de periodo, revisa obras, plantillas y reportes. Elige el plan que mejor encaje con tu operación.",
      cta: "Elegir plan",
    },
    10: {
      t: "Día 10 — te quedan pocos días de prueba",
      p: "Evita quedarte sin acceso. Elige y activa un plan antes de que finalice el trial.",
      cta: "Activar plan",
    },
    12: {
      t: "Día 12 — 2 días restantes aproximadamente",
      p: "Antes de que termine el periodo de prueba, asegúrate de tener un plan activo y seguir operando con normalidad.",
      cta: "Ir a facturación ahora",
    },
    14: {
      t: "Hoy finaliza tu prueba (día 14)",
      p: "Si aún no activas un plan, perderás el acceso a las funciones de la aplicación hasta completar el pago. Puedes hacerlo en segundos.",
      cta: "Activar o actualizar plan",
    },
  };

  const b = bodies[day];
  if (!b) {
    return {
      subject: `Tuvia — Día ${day} de prueba`,
      html: `<p><strong>${name}</strong></p><p>Seguimiento de trial.</p>${cta("Facturación")}${commonFooter}`,
    };
  }
  return {
    subject: b.t,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1f2937;">
        <h2 style="color: #111827; font-size: 20px;">${escapeHtml(b.t)}</h2>
        <p style="font-size: 16px; line-height: 1.5;">Hola, equipo de <strong>${name}</strong>.</p>
        <p style="font-size: 16px; line-height: 1.5;">${escapeHtml(b.p)}</p>
        ${cta(b.cta)}
        ${commonFooter}
      </div>`,
  };
}

export type SendTrialEmailSequenceResult =
  | { status: "skipped_not_on_schedule" }
  | { status: "skipped_invalid_email" }
  | { status: "skipped_already_sent"; day: number }
  | { status: "skipped_no_key" }
  | { status: "sent"; day: number }
  | { status: "send_failed"; day: number; error: string };

/**
 * Si el «día de calendario» actual coincide con la secuencia (0,1,3,5,7,10,12,14)
 * y no hay log previo, envía un correo y registra en `trial_email_logs`.
 */
export async function sendTrialEmailSequence(input: {
  organizationId: string;
  email: string;
  trialStartedAt: Date;
  organizationName?: string;
}): Promise<SendTrialEmailSequenceResult> {
  const to = input.email?.trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { status: "skipped_invalid_email" };
  }

  if (!process.env.RESEND_API_KEY) {
    logAppError("trial_email", new Error("RESEND_API_KEY not set"), {
      organizationId: input.organizationId,
    });
    return { status: "skipped_no_key" };
  }

  const now = new Date();
  const daysSinceStart = getDaysSinceTrialStart(input.trialStartedAt, now);
  if (!TRIAL_EMAIL_DAY_SET.has(daysSinceStart)) {
    return { status: "skipped_not_on_schedule" };
  }
  const day = daysSinceStart;

  const existing = await prisma.trialEmailLog.findUnique({
    where: {
      organizationId_daySent: { organizationId: input.organizationId, daySent: day },
    },
  });
  if (existing) {
    return { status: "skipped_already_sent", day };
  }

  const orgName =
    input.organizationName ??
    (
      await prisma.organization.findUnique({
        where: { id: input.organizationId },
        select: { name: true },
      })
    )?.name ??
    "";

  const { subject, html } = buildEmailForDay(day, orgName);
  const from = process.env.RESEND_FROM_EMAIL?.trim() ?? "noreply@tuvia.com.mx";

  try {
    const { error } = await resend.emails.send({
      from,
      to,
      subject,
      html,
    });
    if (error) {
      logAppError("trial_email", error, { organizationId: input.organizationId, day });
      return { status: "send_failed", day, error: String(error) };
    }
  } catch (err) {
    logAppError("trial_email", err, { organizationId: input.organizationId, day });
    return { status: "send_failed", day, error: err instanceof Error ? err.message : "unknown" };
  }

  try {
    await prisma.trialEmailLog.create({
      data: {
        organizationId: input.organizationId,
        daySent: day,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    logAppError("trial_email_log", err, { organizationId: input.organizationId, day });
    return { status: "send_failed", day, error: "log_create_failed" };
  }

  return { status: "sent", day };
}

/**
 * Inicio lógico del trial de 14 días: 14 días antes de `trialEndsAt` si existe; si no, `createdAt`.
 */
export function inferTrialStartedAt(org: {
  trialEndsAt: Date | null;
  createdAt: Date | null;
}): Date {
  if (org.trialEndsAt) {
    const t = new Date(org.trialEndsAt);
    t.setDate(t.getDate() - 14);
    return t;
  }
  if (org.createdAt) {
    return new Date(org.createdAt);
  }
  return new Date();
}
