/**
 * Verificación del JWT de Cloudflare Access.
 * La cabecera `Cf-Access-Authenticated-User-Email` se ignora a propósito: cualquiera puede escribirla.
 */

import type { Request } from "express";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { AuthConfig } from "./authConfig";
import { normalizeEmail } from "./email";

type AccessConfig = Extract<AuthConfig, { mode: "access" }>;

/** No hay identidad válida → 401. */
export class InvalidIdentityError extends Error {}
/** No se pudieron descargar las llaves de Cloudflare → 503 (no es culpa del usuario). */
export class IdentityProviderUnavailableError extends Error {}

const TOKEN_HEADER = "cf-access-jwt-assertion";
const TOKEN_COOKIE = "CF_Authorization";

let remoteKeys: { url: string; getKey: JWTVerifyGetKey } | null = null;
let injectedKeys: JWTVerifyGetKey | null = null;

/** Solo para pruebas: sustituye la descarga de llaves. `null` la restaura. */
export function setAccessKeysForTesting(getKey: JWTVerifyGetKey | null): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("setAccessKeysForTesting no se puede usar en producción");
  }
  injectedKeys = getKey;
}

function getKeys(certsUrl: string): JWTVerifyGetKey {
  if (injectedKeys) return injectedKeys;
  if (remoteKeys?.url !== certsUrl) {
    // jose guarda las llaves 10 min y vuelve a pedirlas si aparece un `kid` nuevo (rotación),
    // como máximo una vez cada 30 s.
    remoteKeys = {
      url: certsUrl,
      getKey: createRemoteJWKSet(new URL(certsUrl), {
        cacheMaxAge: 10 * 60 * 1000,
        cooldownDuration: 30 * 1000,
        timeoutDuration: 5000,
      }),
    };
  }
  return remoteKeys.getKey;
}

function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return part.slice(eq + 1).trim() || null;
    }
  }
  return null;
}

export function readAccessToken(req: Request): string | null {
  const header = req.headers[TOKEN_HEADER];
  if (typeof header === "string" && header.trim()) return header.trim();
  return readCookie(req.headers.cookie, TOKEN_COOKIE);
}

function isKeyDownloadFailure(err: unknown): boolean {
  if (err instanceof errors.JWKSTimeout || err instanceof errors.JWKSInvalid) return true;
  // Respuesta no-200 al pedir las llaves: jose lanza la clase base.
  if (err instanceof errors.JOSEError) return err.code === "ERR_JOSE_GENERIC";
  // Fallo de red (DNS, conexión): no es un error de jose.
  return true;
}

/** Devuelve el correo verificado y normalizado. */
export async function verifyAccessToken(
  token: string,
  config: AccessConfig
): Promise<string> {
  let email: string | null;
  try {
    const { payload } = await jwtVerify(token, getKeys(config.certsUrl), {
      algorithms: ["RS256"],
      issuer: config.issuer,
      audience: config.audience,
      requiredClaims: ["exp"],
      clockTolerance: 5,
    });
    email = normalizeEmail(payload.email);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw isKeyDownloadFailure(err)
      ? new IdentityProviderUnavailableError(reason)
      : new InvalidIdentityError(reason);
  }
  if (!email) {
    throw new InvalidIdentityError("El token no trae un correo válido (¿service token?)");
  }
  return email;
}
