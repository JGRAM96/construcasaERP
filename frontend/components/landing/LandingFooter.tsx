"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { buildWhatsAppUrl } from "./landingConstants";

export function LandingFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-12 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-8 sm:flex-row sm:items-start">
        <div>
          <Logo variant="navbar" href="/" className="h-8 w-[120px]" />
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
            Software de construcción en México: control de obra, costos de obra
            y nómina por proyecto — en un solo lugar.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-slate-600">
          <Link href="#precios" className="hover:text-tuvia-primary">
            Planes y precios
          </Link>
          <Link href="/software-control-obra" className="hover:text-tuvia-primary">
            Control de obra
          </Link>
          <Link href="/control-costos-obra" className="hover:text-tuvia-primary">
            Costos de obra
          </Link>
          <Link href="/nomina-construccion" className="hover:text-tuvia-primary">
            Nómina construcción
          </Link>
          <a
            href={buildWhatsAppUrl("quickQuestion")}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#25D366] hover:underline"
          >
            WhatsApp
          </a>
          <Link href="/login" className="hover:text-tuvia-primary">
            Iniciar sesión
          </Link>
          <Link href="/register" className="hover:text-tuvia-primary">
            Crear cuenta
          </Link>
        </div>
      </div>
      <div className="mx-auto mt-10 max-w-6xl border-t border-slate-100 pt-8 text-center text-xs text-slate-400">
        {new Date().getFullYear()} Tuvia — software construcción México —
        control de obra — sistema de construcción
      </div>
    </footer>
  );
}
