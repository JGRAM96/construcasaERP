import { resend, escapeHtml, normalizeFrontendBaseUrl } from "./email.service";
import { logAppError } from "../logging/logger";

const DEFAULT_SHEET_PATH = "Tuvia_Control_de_Obra.xlsx";

/**
 * URL pública del Excel (lead magnet). Prioridad: LEAD_MAGNET_EXCEL_URL; si no, FRONTEND_URL + ruta.
 */
function resolveLeadMagnetSpreadsheetUrl(): string | null {
  const explicit = process.env.LEAD_MAGNET_EXCEL_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const base = normalizeFrontendBaseUrl();
  if (!base) return null;
  return `${base}/${DEFAULT_SHEET_PATH}`;
}

/**
 * Envía al lead el enlace al Excel (fire-and-forget desde el controlador: usar void + .catch()).
 * Requiere RESEND_API_KEY; si falta, no hace nada.
 */
export async function sendLeadMagnetEmail(
  name: string,
  email: string
): Promise<void> {
  const to = email?.trim().toLowerCase();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    console.warn("[lead-magnet] skip email: invalid address");
    return;
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    console.warn(
      "[lead-magnet] RESEND_API_KEY not set, skipping lead magnet email to:",
      to
    );
    return;
  }

  const sheetUrl = resolveLeadMagnetSpreadsheetUrl();
  if (!sheetUrl) {
    console.warn(
      "[lead-magnet] LEAD_MAGNET_EXCEL_URL or FRONTEND_URL not set; cannot build spreadsheet link. Skipping email to:",
      to
    );
    return;
  }

  const displayName = (name?.trim() || "hola").slice(0, 200);
  const safeName = escapeHtml(displayName);
  const safeHref = escapeHtml(sheetUrl);

  const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #333;">
          <p style="font-size: 16px; line-height: 1.5;">Hola ${safeName},</p>
          <p style="font-size: 16px; line-height: 1.5;">
            Aquí tienes tu plantilla de control de obra:
          </p>
          <p style="font-size: 16px; line-height: 1.5;">
            👉 <a href="${safeHref}" style="color: #2563eb;">${safeHref}</a>
          </p>
          <p style="font-size: 16px; line-height: 1.5;"><strong>Incluye:</strong></p>
          <ul style="font-size: 16px; line-height: 1.6;">
            <li>Control de materiales</li>
            <li>Control de nómina semanal</li>
            <li>Cálculo de utilidad</li>
          </ul>
          <p style="font-size: 15px; line-height: 1.5; color: #555;">
            Revisa también tu carpeta de spam o promociones si no lo ves.
          </p>
          <p style="font-size: 15px; line-height: 1.5; color: #555;">
            <strong>IMPORTANTE:</strong> Marca este correo como importante para recibir más herramientas como esta.
          </p>
          <p style="font-size: 15px; line-height: 1.5; color: #555;">
            En los próximos días te compartiré:
          </p>
          <ul style="font-size: 15px; line-height: 1.6; color: #555;">
            <li>Cómo detectar pérdidas en obra</li>
            <li>Cómo mejorar tu control de costos</li>
            <li>Cómo automatizar este proceso</li>
          </ul>
          <p style="font-size: 16px; margin-top: 24px; color: #1a1a1a;">— Equipo Tuvia</p>
        </div>
      `;

  try {
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? "noreply@tuvia.com.mx",
      to,
      subject: "Aquí tienes tu plantilla de control de obra",
      html,
    });

    if (error) {
      console.error("Lead magnet email failed:", error);
      logAppError("lead_magnet_email", error, { to });
      return;
    }

    console.log("Lead magnet email sent to:", to);
  } catch (err) {
    console.error("Lead magnet email failed:", err);
    logAppError("lead_magnet_email", err, { to });
  }
}
