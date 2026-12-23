/** Identidad de Access de la petición entrante, para reenviarla a la API (lado servidor). */

import type { NextRequest } from "next/server";

export function identityHeaders(request: NextRequest): Record<string, string> {
  const jwt =
    request.headers.get("cf-access-jwt-assertion") ||
    request.cookies.get("CF_Authorization")?.value;
  return jwt ? { "Cf-Access-Jwt-Assertion": jwt } : {};
}

/** La identidad viaja en cookie: una escritura solo se acepta desde esta misma página. */
export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const publicUrl = process.env.PUBLIC_URL?.trim();
  if (publicUrl && URL.canParse(publicUrl) && new URL(publicUrl).origin === origin) return true;
  return originHost === request.headers.get("host");
}
