import { Resend } from "resend";
import { logAppError } from "../logging/logger";

export const resend = new Resend(
  // Sin clave el constructor lanza y tumba la API; los envíos ya revisan la variable.
  process.env.RESEND_API_KEY || "sin_configurar"
);

/**
 * Email transaccional genérico (Resend). No lanza: errores a log.
 */
export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.warn("[email] RESEND_API_KEY not set, skip sendEmail");
    return;
  }
  const to = opts.to.trim();
  if (!to) {
    return;
  }
  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? "obras@construcasaarquitectos.com",
    to,
    subject: opts.subject,
    html: opts.html,
  });
  if (error) {
    logAppError("sendEmail", error);
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Base pública del frontend sin barra final (evita `//accept-invite`). */
export function normalizeFrontendBaseUrl(): string {
  return (process.env.FRONTEND_URL ?? "").trim().replace(/\/+$/, "");
}

/**
 * Enlace de aceptación con token (UUID) almacenado en `organization_invitations.token`.
 */
export function buildInvitationInviteLink(token: string): string {
  const base = normalizeFrontendBaseUrl();
  if (!base || !token.trim()) {
    return "";
  }
  return `${base}/accept-invite?token=${encodeURIComponent(token.trim())}`;
}

/**
 * HTML completo del correo de invitación (sin plantillas Resend).
 */
export function buildInvitationEmail(opts: {
  ownerName: string;
  organizationName: string;
  inviteLink: string;
}): string {
  const { ownerName, organizationName, inviteLink } = opts;
  const safeHref = escapeHtml(inviteLink);
  return `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #1a1a1a;">Tienes una invitación</h2>
          <p style="color: #444; font-size: 16px;">
            <strong>${escapeHtml(ownerName)}</strong> te invitó a unirte a 
            <strong>${escapeHtml(organizationName)}</strong> en Tuvia.
          </p>
          <a href="${safeHref}" 
             style="display: inline-block; margin: 24px 0; padding: 12px 24px; 
                    background: #2563eb; color: white; text-decoration: none; 
                    border-radius: 8px; font-size: 16px;">
            Aceptar invitación
          </a>
          <p style="color: #888; font-size: 14px;">
            Este enlace expira en 7 días. Si no esperabas esta invitación, ignora este correo.
          </p>
        </div>
      `;
}

export type DemoRequestNotificationPayload = {
  name: string;
  email: string;
  phone: string | null;
  message: string | null;
};

/**
 * Aviso al equipo cuando llega una solicitud de demo.
 * Requiere RESEND_API_KEY y DEMO_REQUEST_ADMIN_EMAIL (o cae en warn y no envía).
 */
export async function sendDemoRequestAdminNotification(
  data: DemoRequestNotificationPayload
): Promise<void> {
  const adminEmail = process.env.DEMO_REQUEST_ADMIN_EMAIL?.trim();
  if (!process.env.RESEND_API_KEY) {
    console.warn("[email] RESEND_API_KEY not set, skipping demo request admin email");
    return;
  }
  if (!adminEmail) {
    console.warn(
      "[email] DEMO_REQUEST_ADMIN_EMAIL not set, skipping demo request admin email"
    );
    return;
  }

  const phoneDisplay = data.phone?.trim() ? escapeHtml(data.phone) : "—";
  const messageDisplay = data.message?.trim()
    ? escapeHtml(data.message).replace(/\n/g, "<br>")
    : "—";

  const subjectName = data.name.slice(0, 120).replace(/[\r\n]/g, " ");
  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? "noreply@tuvia.com.mx",
    to: adminEmail,
    subject: `Nueva solicitud de demo — ${subjectName}`,
    html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #1a1a1a;">Nueva solicitud de demo</h2>
          <table style="border-collapse: collapse; width: 100%; font-size: 15px; color: #333;">
            <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Nombre</td>
                <td style="padding: 8px 0;">${escapeHtml(data.name)}</td></tr>
            <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Correo</td>
                <td style="padding: 8px 0;"><a href="mailto:${encodeURIComponent(data.email)}">${escapeHtml(data.email)}</a></td></tr>
            <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Teléfono</td>
                <td style="padding: 8px 0;">${phoneDisplay}</td></tr>
            <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Mensaje</td>
                <td style="padding: 8px 0;">${messageDisplay}</td></tr>
          </table>
        </div>
      `,
  });

  if (error) {
    console.error("[email] Failed to send demo request notification:", error);
  }
}

export async function sendInvitationEmail({
  toEmail,
  organizationName,
  inviterName,
  token,
}: {
  toEmail: string;
  organizationName: string;
  inviterName: string;
  token: string;
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.warn(
      "[email] RESEND_API_KEY not set — invitation emails will not be delivered. Configure RESEND_API_KEY in the API environment."
    );
    return;
  }
  if (!process.env.RESEND_FROM_EMAIL?.trim()) {
    console.warn(
      "[email] RESEND_FROM_EMAIL not set — using default from address. Set RESEND_FROM_EMAIL to a verified sender in Resend."
    );
  }
  if (!normalizeFrontendBaseUrl()) {
    console.warn(
      "[email] FRONTEND_URL not set or empty — invitation link will be invalid. Set FRONTEND_URL to your public app URL (no trailing slash)."
    );
  }

  const trimmedToken = token?.trim();
  if (!trimmedToken) {
    console.warn(
      "[email] Invitation token missing — cannot build accept-invite link. Regenerate or resend the invitation."
    );
    return;
  }

  const inviteLink = buildInvitationInviteLink(trimmedToken);
  if (!inviteLink) {
    console.warn("[email] Could not build invitation link (check FRONTEND_URL and token).");
    return;
  }

  console.log("INVITE LINK:", inviteLink);
  console.log("INVITATION EMAIL TO:", toEmail);

  const html = buildInvitationEmail({
    ownerName: inviterName,
    organizationName,
    inviteLink,
  });

  try {
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? "noreply@tuvia.com.mx",
      to: toEmail,
      subject: `Te invitaron a unirte a ${organizationName} en Tuvia`,
      html,
    });

    if (error) {
      logAppError("invite_email_failed", error, { toEmail });
    }
  } catch (err) {
    logAppError("invite_email_failed", err, { toEmail });
  }
}
