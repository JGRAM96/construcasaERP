/**
 * Forma única de comparar correos: sin espacios y en minúsculas.
 * Solo ASCII: `toLowerCase()` convierte algunos símbolos Unicode en letras normales
 * (p. ej. el signo Kelvin "K" en "k") y un correo ajeno podría pasar por otro.
 */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim();
  if (email.length > 254 || !/^[\x21-\x3f\x41-\x7e]+@[\x21-\x3f\x41-\x7e]+$/.test(email)) {
    return null;
  }
  return email.toLowerCase();
}
