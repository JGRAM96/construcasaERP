"use client";

import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "./landingConstants";

/** Acceso rápido a WhatsApp; estilo secundario (borde) para no competir con el funnel demo. */
export function WhatsAppFloatingButton() {
  return (
    <a
      href={buildWhatsAppUrl("quickQuestion")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contactar por WhatsApp"
      className="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#25D366] bg-white text-[#25D366] shadow-md transition-transform hover:scale-105 hover:bg-emerald-50 sm:h-14 sm:w-14"
    >
      <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" />
    </a>
  );
}
