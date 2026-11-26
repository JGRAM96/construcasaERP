/**
 * Mensajes prearmados para WhatsApp (copy en español, UTF-8).
 * @see `@/lib/copyStandards.ts`
 */
const WHATSAPP_PHONE = "524771572202";

export const WHATSAPP_MESSAGES = {
  default:
    "Hola, vi Tuvia y quiero saber si me puede servir para controlar mis obras.",
  demo:
    "Hola, quiero ver una demo de Tuvia. Manejo obras de construcción y quiero revisar si me ayuda con pedidos, asistencia, nómina y recibos.",
  pricing:
    "Hola, quiero saber qué plan de Tuvia me conviene. Me interesa revisar precios según número de obras, trabajadores y usuarios.",
  implementation:
    "Hola, me interesa implementar Tuvia. Quiero saber qué necesitan para cargar mis obras, trabajadores y empezar en 1 día.",
  quickQuestion:
    "Hola, tengo una duda sobre Tuvia antes de agendar demo.",
  launchOffer:
    "Hola, quiero reservar la implementación de lanzamiento de Tuvia y revisar si aplica para mi empresa.",
} as const;

export type WhatsAppMessageKey = keyof typeof WHATSAPP_MESSAGES;

export function buildWhatsAppUrl(messageKey: WhatsAppMessageKey = "default"): string {
  return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(
    WHATSAPP_MESSAGES[messageKey]
  )}`;
}

export const WHATSAPP_URL = buildWhatsAppUrl("default");
