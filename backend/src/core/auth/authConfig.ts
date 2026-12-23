/**
 * Configuración de identidad (Cloudflare Access) y validación de variables al arrancar.
 */

import { normalizeEmail } from "./email";

export type AuthConfig =
  | { mode: "access"; issuer: string; certsUrl: string; audience: string }
  | { mode: "dev"; email: string };

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function readTrimmed(env: Env, key: string): string {
  return env[key]?.trim() ?? "";
}

/** Acepta `equipo.cloudflareaccess.com` con o sin `https://` y barra final. */
function normalizeTeamDomain(raw: string): string | null {
  const host = raw.replace(/^https:\/\//i, "").replace(/\/+$/, "").toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

function parseUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Lee AUTH_MODE y sus variables. Devuelve todos los problemas juntos para no corregir de uno en uno.
 * Se evalúa en cada arranque y también en cada petición: el modo dev nunca funciona en producción.
 */
export function readAuthConfig(env: Env = process.env): {
  config: AuthConfig | null;
  errors: string[];
} {
  const errors: string[] = [];
  const mode = readTrimmed(env, "AUTH_MODE").toLowerCase() || "access";

  if (mode === "dev") {
    if (env.NODE_ENV === "production") {
      errors.push(
        "AUTH_MODE=dev está prohibido con NODE_ENV=production: dejaría entrar a cualquiera sin identificarse. Usa AUTH_MODE=access."
      );
    }
    const publicUrl = readTrimmed(env, "PUBLIC_URL");
    if (publicUrl && !LOCAL_HOSTS.has(parseUrl(publicUrl)?.hostname ?? "")) {
      errors.push("AUTH_MODE=dev solo se permite si PUBLIC_URL es localhost.");
    }
    const email = normalizeEmail(env.DEV_USER_EMAIL);
    if (!email) {
      errors.push("AUTH_MODE=dev requiere DEV_USER_EMAIL con un correo válido.");
    }
    return errors.length > 0 || !email
      ? { config: null, errors }
      : { config: { mode: "dev", email }, errors };
  }

  if (mode !== "access") {
    errors.push(`AUTH_MODE="${mode}" no es válido. Usa "access" o "dev".`);
    return { config: null, errors };
  }

  const domain = normalizeTeamDomain(readTrimmed(env, "CF_ACCESS_TEAM_DOMAIN"));
  if (!domain) {
    errors.push(
      "Falta CF_ACCESS_TEAM_DOMAIN o no es válido. Ejemplo: miempresa.cloudflareaccess.com"
    );
  }
  const audience = readTrimmed(env, "CF_ACCESS_AUD");
  if (audience.length < 32 || /\s|,/.test(audience)) {
    errors.push(
      "Falta CF_ACCESS_AUD o no es válido. Copia la etiqueta «Application Audience (AUD)» de la aplicación en Cloudflare Access."
    );
  }
  if (!domain || errors.length > 0) return { config: null, errors };

  const issuer = `https://${domain}`;
  return {
    config: {
      mode: "access",
      issuer,
      certsUrl: `${issuer}/cdn-cgi/access/certs`,
      audience,
    },
    errors,
  };
}

/** Revisa todo lo indispensable para arrancar. */
export function validateStartupEnv(env: Env = process.env): {
  errors: string[];
  warnings: string[];
} {
  const { errors } = readAuthConfig(env);
  const warnings: string[] = [];

  if (!readTrimmed(env, "DATABASE_URL")) {
    errors.push("Falta DATABASE_URL (conexión a PostgreSQL).");
  }
  if (readTrimmed(env, "FILES_SIGNING_SECRET").length < 32) {
    errors.push(
      "Falta FILES_SIGNING_SECRET o es muy corto (mínimo 32 caracteres). Genera uno con: openssl rand -hex 32"
    );
  }

  const publicUrl = readTrimmed(env, "PUBLIC_URL");
  if (publicUrl && !parseUrl(publicUrl)) {
    errors.push("PUBLIC_URL no es una dirección válida. Ejemplo: https://erp.midominio.com");
  }
  if (!publicUrl && env.NODE_ENV === "production") {
    errors.push(
      "Falta PUBLIC_URL (dirección pública del sistema). Sin ella se rechazaría todo lo que se intente guardar."
    );
  }

  const adminEmail = readTrimmed(env, "INITIAL_ADMIN_EMAIL");
  if (adminEmail && !normalizeEmail(adminEmail)) {
    errors.push("INITIAL_ADMIN_EMAIL no es un correo válido.");
  }
  if (!adminEmail) {
    warnings.push(
      "INITIAL_ADMIN_EMAIL está vacío: en una base nueva nadie podrá entrar."
    );
  }
  return { errors, warnings };
}

export function isInitialAdminEmail(email: string | null | undefined): boolean {
  const admin = normalizeEmail(process.env.INITIAL_ADMIN_EMAIL);
  return admin !== null && admin === normalizeEmail(email);
}
