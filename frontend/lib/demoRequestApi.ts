/**
 * POST público a /demo-request (sin Bearer). Usado en landing y en la app.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export type DemoRequestPayload = {
  name: string;
  email: string;
  phone?: string;
  message?: string;
  /** Metadatos opcionales; el backend los fusiona en `message` si no hay columnas dedicadas. */
  leadType?: string;
  source?: string;
};

export async function postDemoRequest(
  payload: DemoRequestPayload
): Promise<{ ok: true }> {
  const res = await fetch(`${API_URL}/demo-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let body: unknown = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }

  if (!res.ok) {
    const msg =
      typeof (body as { message?: string }).message === "string"
        ? (body as { message: string }).message
        : `Error ${res.status}`;
    throw new Error(msg);
  }

  if ((body as { ok?: unknown }).ok !== true) {
    throw new Error("Respuesta inválida del servidor.");
  }

  return { ok: true };
}
