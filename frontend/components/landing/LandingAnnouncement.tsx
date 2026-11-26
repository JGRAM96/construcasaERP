"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "./landingConstants";

export function LandingAnnouncement() {
  return (
    <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
        <p className="font-semibold">
          Cupos limitados de implementación guiada esta semana.
        </p>
        <Link
          href={buildWhatsAppUrl("implementation")}
          target="_blank"
          className="inline-flex items-center gap-2 font-bold text-emerald-800 underline decoration-emerald-700/30 underline-offset-4 hover:text-emerald-950"
        >
          <MessageCircle className="h-4 w-4" />
          Apartar lugar por WhatsApp
        </Link>
      </div>
    </div>
  );
}
